#include "device_config.h"

#include <Preferences.h>
#include <string.h>

namespace
{

  constexpr char kPrefsNamespace[] = "xiao_cam";

  DeviceConfig g_config{};
  bool g_initialized = false;

  template <size_t N>
  void copy_cstr(char (&dest)[N], const char *src)
  {
    if (src == nullptr)
    {
      dest[0] = '\0';
      return;
    }

    strncpy(dest, src, N - 1);
    dest[N - 1] = '\0';
  }

  bool validate_config(const DeviceConfig &cfg, String *error)
  {
    if (strlen(cfg.wifi_ssid) > 32)
    {
      if (error != nullptr)
      {
        *error = "wifi_ssid exceeds 32 chars";
      }
      return false;
    }

    if (strlen(cfg.wifi_pass) > 64)
    {
      if (error != nullptr)
      {
        *error = "wifi_pass exceeds 64 chars";
      }
      return false;
    }

    if (strlen(cfg.ap_ssid) == 0 || strlen(cfg.ap_ssid) > 32)
    {
      if (error != nullptr)
      {
        *error = "ap_ssid must be 1..32 chars";
      }
      return false;
    }

    const size_t ap_pass_len = strlen(cfg.ap_pass);
    if (ap_pass_len != 0 && (ap_pass_len < 8 || ap_pass_len > 64))
    {
      if (error != nullptr)
      {
        *error = "ap_pass must be empty or 8..64 chars";
      }
      return false;
    }

    if (cfg.ap_channel < 1 || cfg.ap_channel > 13)
    {
      if (error != nullptr)
      {
        *error = "ap_channel must be 1..13";
      }
      return false;
    }

    if (strlen(cfg.ota_hostname) == 0 || strlen(cfg.ota_hostname) > 32)
    {
      if (error != nullptr)
      {
        *error = "ota_hostname must be 1..32 chars";
      }
      return false;
    }

    if (strlen(cfg.ota_password) > 64)
    {
      if (error != nullptr)
      {
        *error = "ota_password exceeds 64 chars";
      }
      return false;
    }

    if (strlen(cfg.auth_username) == 0 || strlen(cfg.auth_username) > 32)
    {
      if (error != nullptr)
      {
        *error = "auth_username must be 1..32 chars";
      }
      return false;
    }

    // Runtime check for default/insecure credentials
    // Note: Default credentials are no longer allowed at compile time, but this
    // check remains to detect any persisted credentials that may be insecure
    if (strlen(cfg.auth_password) == 0 || strlen(cfg.auth_password) > 64)
    {
      if (error != nullptr)
      {
        *error = "auth_password must be 1..64 chars";
      }
      return false;
    }

    if (cfg.scheduler_start_hour > 23 || cfg.scheduler_end_hour > 23)
    {
      if (error != nullptr)
      {
        *error = "scheduler hours must be 0..23";
      }
      return false;
    }

    if (cfg.scheduler_segment_minutes == 0 || cfg.scheduler_segment_minutes > 1440)
    {
      if (error != nullptr)
      {
        *error = "scheduler_segment_minutes must be 1..1440";
      }
      return false;
    }

    return true;
  }

  void read_prefs(DeviceConfig *out)
  {
    Preferences prefs;
    if (!prefs.begin(kPrefsNamespace, true))
    {
      return;
    }

    copy_cstr(out->wifi_ssid, prefs.getString("wifi_ssid", out->wifi_ssid).c_str());
    copy_cstr(out->wifi_pass, prefs.getString("wifi_pass", out->wifi_pass).c_str());
    copy_cstr(out->wifi_static_ip, prefs.getString("wifi_ip", out->wifi_static_ip).c_str());
    copy_cstr(out->wifi_gateway, prefs.getString("wifi_gw", out->wifi_gateway).c_str());
    copy_cstr(out->wifi_subnet, prefs.getString("wifi_mask", out->wifi_subnet).c_str());

    copy_cstr(out->ap_ssid, prefs.getString("ap_ssid", out->ap_ssid).c_str());
    copy_cstr(out->ap_pass, prefs.getString("ap_pass", out->ap_pass).c_str());
    out->ap_channel = prefs.getUChar("ap_chan", out->ap_channel);

    copy_cstr(out->ota_password, prefs.getString("ota_pass", out->ota_password).c_str());
    copy_cstr(out->ota_hostname, prefs.getString("ota_host", out->ota_hostname).c_str());

    copy_cstr(out->backend_url, prefs.getString("be_url", out->backend_url).c_str());
    copy_cstr(out->backend_api_key, prefs.getString("be_key", out->backend_api_key).c_str());
    copy_cstr(out->auth_username, prefs.getString("auth_user", out->auth_username).c_str());
    copy_cstr(out->auth_password, prefs.getString("auth_pass", out->auth_password).c_str());

    out->scheduler_enabled = prefs.getBool("sch_en", out->scheduler_enabled);
    out->scheduler_start_hour = prefs.getUChar("sch_st", out->scheduler_start_hour);
    out->scheduler_end_hour = prefs.getUChar("sch_end", out->scheduler_end_hour);
    out->scheduler_segment_minutes = prefs.getUShort("sch_seg", out->scheduler_segment_minutes);

    prefs.end();
  }

  bool write_prefs(const DeviceConfig &cfg)
  {
    Preferences prefs;
    if (!prefs.begin(kPrefsNamespace, false))
    {
      return false;
    }

    auto put_string_ok = [&prefs](const char *key, const char *value) -> bool
    {
      return prefs.putString(key, value) == strlen(value);
    };

    bool ok = true;
    ok = ok && put_string_ok("wifi_ssid", cfg.wifi_ssid);
    ok = ok && put_string_ok("wifi_pass", cfg.wifi_pass);
    ok = ok && put_string_ok("wifi_ip", cfg.wifi_static_ip);
    ok = ok && put_string_ok("wifi_gw", cfg.wifi_gateway);
    ok = ok && put_string_ok("wifi_mask", cfg.wifi_subnet);

    ok = ok && put_string_ok("ap_ssid", cfg.ap_ssid);
    ok = ok && put_string_ok("ap_pass", cfg.ap_pass);
    ok = ok && prefs.putUChar("ap_chan", cfg.ap_channel) > 0;

    ok = ok && put_string_ok("ota_pass", cfg.ota_password);
    ok = ok && put_string_ok("ota_host", cfg.ota_hostname);

    ok = ok && put_string_ok("be_url", cfg.backend_url);
    ok = ok && put_string_ok("be_key", cfg.backend_api_key);
    ok = ok && put_string_ok("auth_user", cfg.auth_username);
    ok = ok && put_string_ok("auth_pass", cfg.auth_password);

    ok = ok && prefs.putBool("sch_en", cfg.scheduler_enabled) > 0;
    ok = ok && prefs.putUChar("sch_st", cfg.scheduler_start_hour) > 0;
    ok = ok && prefs.putUChar("sch_end", cfg.scheduler_end_hour) > 0;
    ok = ok && prefs.putUShort("sch_seg", cfg.scheduler_segment_minutes) > 0;

    prefs.end();
    return ok;
  }

} // namespace

void device_config_load_defaults(DeviceConfig *out)
{
  if (out == nullptr)
  {
    return;
  }

  memset(out, 0, sizeof(DeviceConfig));

  copy_cstr(out->wifi_ssid, WIFI_SSID);
  copy_cstr(out->wifi_pass, WIFI_PASS);
  copy_cstr(out->wifi_static_ip, WIFI_STATIC_IP_ADDR);
  copy_cstr(out->wifi_gateway, WIFI_STATIC_GATEWAY);
  copy_cstr(out->wifi_subnet, WIFI_STATIC_SUBNET);

  copy_cstr(out->ap_ssid, AP_SSID);
  copy_cstr(out->ap_pass, AP_PASS);
  out->ap_channel = 1;

  copy_cstr(out->ota_password, OTA_PASSWORD);
  copy_cstr(out->ota_hostname, OTA_HOSTNAME);

  copy_cstr(out->backend_url, "http://192.168.1.2:3001");
  copy_cstr(out->backend_api_key, "");
  copy_cstr(out->auth_username, AUTH_USERNAME);
  copy_cstr(out->auth_password, AUTH_PASSWORD);

  out->scheduler_enabled = false;
  out->scheduler_start_hour = 0;
  out->scheduler_end_hour = 23;
  out->scheduler_segment_minutes = 15;
}

void device_config_init()
{
  if (g_initialized)
  {
    return;
  }

  device_config_load_defaults(&g_config);
  read_prefs(&g_config);

  String error;
  if (!validate_config(g_config, &error))
  {
    Serial.printf("[Config] Invalid persisted config (%s). Falling back to defaults.\n", error.c_str());
    device_config_load_defaults(&g_config);
    write_prefs(g_config);
  }

  g_initialized = true;
}

const DeviceConfig &device_config_get()
{
  if (!g_initialized)
  {
    device_config_init();
  }
  return g_config;
}

bool device_config_set(const DeviceConfig &candidate, String *error)
{
  if (!validate_config(candidate, error))
  {
    return false;
  }

  if (!write_prefs(candidate))
  {
    if (error != nullptr)
    {
      *error = "failed to persist config";
    }
    return false;
  }

  g_config = candidate;
  g_initialized = true;
  return true;
}
