#include "config_portal.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>

#include "auth_middleware.h"
#include "device_config.h"
#include "wifi_manager.h"

namespace {

bool arg_or_keep(AsyncWebServerRequest *request, const char *name, char *dest, size_t dest_size, String *error) {
  if (!request->hasArg(name)) {
    return true;
  }

  const String value = request->arg(name);
  if (value.length() >= static_cast<int>(dest_size)) {
    if (error != nullptr) {
      *error = String(name) + " too long";
    }
    return false;
  }

  strncpy(dest, value.c_str(), dest_size - 1);
  dest[dest_size - 1] = '\0';
  return true;
}

uint8_t parse_hour_or_default(AsyncWebServerRequest *request, const char *name, uint8_t current) {
  if (!request->hasArg(name)) {
    return current;
  }
  const int value = request->arg(name).toInt();
  if (value < 0 || value > 23) {
    return current;
  }
  return static_cast<uint8_t>(value);
}

uint16_t parse_segment_or_default(AsyncWebServerRequest *request, uint16_t current) {
  if (!request->hasArg("scheduler_segment_minutes")) {
    return current;
  }
  const int value = request->arg("scheduler_segment_minutes").toInt();
  if (value < 1 || value > 1440) {
    return current;
  }
  return static_cast<uint16_t>(value);
}

// Redact value: return "****" if the field is non-empty, "" if empty.
const char* redact(const char* value) {
  return (value != nullptr && value[0] != '\0') ? "****" : "";
}

void send_config_json(AsyncWebServerRequest *request) {
  // Require authentication on the JSON config endpoint.
  // When the captive portal is active (no WiFi configured), allow unauthenticated access
  // so that first-time provisioning works from the AP's browser.
  if (!wifi_is_captive_portal_active()) {
    char session_token[33];
    if (!auth::check_authentication(request, session_token, sizeof(session_token))) {
      auth::send_unauthorized(request);
      return;
    }
  }

  const DeviceConfig &cfg = device_config_get();

  // Sensitive fields (passwords, keys) are redacted: return "****" when set, "" when empty.
  char payload[1024];
  snprintf(payload, sizeof(payload),
           "{"
           "\"wifi_ssid\":\"%s\","
           "\"wifi_pass\":\"%s\","
           "\"wifi_static_ip\":\"%s\","
           "\"wifi_gateway\":\"%s\","
           "\"wifi_subnet\":\"%s\","
           "\"ap_ssid\":\"%s\","
           "\"ap_pass\":\"%s\","
           "\"ap_channel\":%u,"
           "\"ota_password\":\"%s\","
           "\"ota_hostname\":\"%s\","
           "\"backend_url\":\"%s\","
           "\"backend_api_key\":\"%s\","
           "\"auth_username\":\"%s\","
           "\"auth_password\":\"%s\","
           "\"scheduler_enabled\":%s,"
           "\"scheduler_start_hour\":%u,"
           "\"scheduler_end_hour\":%u,"
           "\"scheduler_segment_minutes\":%u,"
           "\"wifi_connected\":%s,"
           "\"captive_portal_active\":%s"
           "}",
           cfg.wifi_ssid,
           redact(cfg.wifi_pass),
           cfg.wifi_static_ip, cfg.wifi_gateway, cfg.wifi_subnet,
           cfg.ap_ssid,
           redact(cfg.ap_pass),
           static_cast<unsigned>(cfg.ap_channel),
           redact(cfg.ota_password),
           cfg.ota_hostname,
           cfg.backend_url,
           redact(cfg.backend_api_key),
           cfg.auth_username,
           redact(cfg.auth_password),
           cfg.scheduler_enabled ? "true" : "false",
           static_cast<unsigned>(cfg.scheduler_start_hour),
           static_cast<unsigned>(cfg.scheduler_end_hour),
           static_cast<unsigned>(cfg.scheduler_segment_minutes),
           wifi_is_connected() ? "true" : "false",
           wifi_is_captive_portal_active() ? "true" : "false");

  request->send(200, "application/json", payload);
}

void send_config_page(AsyncWebServerRequest *request) {
  // Require auth when not in captive portal mode
  if (!wifi_is_captive_portal_active()) {
    char session_token[33];
    if (!auth::check_authentication(request, session_token, sizeof(session_token))) {
      auth::send_unauthorized(request);
      return;
    }
  }

  const char page[] PROGMEM = R"HTML(
<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>XIAO CAM Setup</title>
  <style>
    body{font-family:system-ui,Arial,sans-serif;background:#0f172a;color:#e2e8f0;margin:0;padding:24px}
    h1{margin:0 0 12px 0}
    .wrap{max-width:860px;margin:0 auto}
    .card{background:#1e293b;padding:16px;border-radius:12px;margin-bottom:12px}
    label{display:block;font-size:12px;margin-bottom:4px;color:#93c5fd}
    input,select{width:100%;padding:10px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#e2e8f0;margin-bottom:8px}
    button{background:#22c55e;border:0;color:#0b1220;padding:10px 14px;border-radius:8px;font-weight:600;cursor:pointer}
    .row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .note{font-size:12px;color:#94a3b8}
  </style>
</head>
<body>
  <div class="wrap">
    <h1>XIAO CAM Provisioning</h1>
    <p class="note">Edit all runtime credentials and behavior here. Saving applies after restart/reconnect.</p>
    <form method="POST" action="/config/save">
      <div class="card">
        <h3>WiFi Station</h3>
        <label>SSID</label><input name="wifi_ssid" />
        <label>Password</label><input name="wifi_pass" type="password" />
        <div class="row">
          <div><label>Static IP</label><input name="wifi_static_ip" /></div>
          <div><label>Gateway</label><input name="wifi_gateway" /></div>
        </div>
        <label>Subnet</label><input name="wifi_subnet" />
      </div>

      <div class="card">
        <h3>Fallback AP / Captive</h3>
        <label>AP SSID</label><input name="ap_ssid" />
        <label>AP Password (empty=open, else 8+)</label><input name="ap_pass" type="password" />
        <label>AP Channel (1-13)</label><input name="ap_channel" type="number" min="1" max="13" />
      </div>

      <div class="card">
        <h3>OTA</h3>
        <label>OTA Hostname</label><input name="ota_hostname" />
        <label>OTA Password</label><input name="ota_password" type="password" />
      </div>

      <div class="card">
        <h3>Backend + Scheduler Metadata</h3>
        <label>Backend URL</label><input name="backend_url" />
        <label>Backend API Key</label><input name="backend_api_key" />
        <label>Dashboard Username</label><input name="auth_username" />
        <label>Dashboard Password</label><input name="auth_password" type="password" />
        <label>Scheduler Enabled</label>
        <select name="scheduler_enabled"><option value="0">Disabled</option><option value="1">Enabled</option></select>
        <div class="row">
          <div><label>Start Hour (0-23)</label><input name="scheduler_start_hour" type="number" min="0" max="23" /></div>
          <div><label>End Hour (0-23)</label><input name="scheduler_end_hour" type="number" min="0" max="23" /></div>
        </div>
        <label>Segment Minutes</label><input name="scheduler_segment_minutes" type="number" min="1" max="1440" />
      </div>

      <button type="submit">Save configuration</button>
    </form>
  </div>
</body>
</html>
)HTML";

  request->send(200, "text/html", page);
}

void handle_save(AsyncWebServerRequest *request) {
  // Require auth when not in captive portal mode
  if (!wifi_is_captive_portal_active()) {
    char session_token[33];
    if (!auth::check_authentication(request, session_token, sizeof(session_token))) {
      auth::send_unauthorized(request);
      return;
    }
  }

  DeviceConfig next = device_config_get();
  String error;

  if (!arg_or_keep(request, "wifi_ssid", next.wifi_ssid, sizeof(next.wifi_ssid), &error) ||
      !arg_or_keep(request, "wifi_pass", next.wifi_pass, sizeof(next.wifi_pass), &error) ||
      !arg_or_keep(request, "wifi_static_ip", next.wifi_static_ip, sizeof(next.wifi_static_ip), &error) ||
      !arg_or_keep(request, "wifi_gateway", next.wifi_gateway, sizeof(next.wifi_gateway), &error) ||
      !arg_or_keep(request, "wifi_subnet", next.wifi_subnet, sizeof(next.wifi_subnet), &error) ||
      !arg_or_keep(request, "ap_ssid", next.ap_ssid, sizeof(next.ap_ssid), &error) ||
      !arg_or_keep(request, "ap_pass", next.ap_pass, sizeof(next.ap_pass), &error) ||
      !arg_or_keep(request, "ota_hostname", next.ota_hostname, sizeof(next.ota_hostname), &error) ||
      !arg_or_keep(request, "ota_password", next.ota_password, sizeof(next.ota_password), &error) ||
      !arg_or_keep(request, "backend_url", next.backend_url, sizeof(next.backend_url), &error) ||
      !arg_or_keep(request, "backend_api_key", next.backend_api_key, sizeof(next.backend_api_key), &error) ||
      !arg_or_keep(request, "auth_username", next.auth_username, sizeof(next.auth_username), &error) ||
      !arg_or_keep(request, "auth_password", next.auth_password, sizeof(next.auth_password), &error)) {
    request->send(400, "text/plain", error);
    return;
  }

  if (request->hasArg("ap_channel")) {
    const int channel = request->arg("ap_channel").toInt();
    if (channel >= 1 && channel <= 13) {
      next.ap_channel = static_cast<uint8_t>(channel);
    }
  }

  if (request->hasArg("scheduler_enabled")) {
    next.scheduler_enabled = request->arg("scheduler_enabled") == "1";
  }

  next.scheduler_start_hour = parse_hour_or_default(request, "scheduler_start_hour", next.scheduler_start_hour);
  next.scheduler_end_hour = parse_hour_or_default(request, "scheduler_end_hour", next.scheduler_end_hour);
  next.scheduler_segment_minutes = parse_segment_or_default(request, next.scheduler_segment_minutes);

  if (!device_config_set(next, &error)) {
    request->send(400, "text/plain", error);
    return;
  }

  wifi_force_reconnect();
  request->send(200, "text/plain", "Configuration saved. WiFi reconnect scheduled.");
}

void handle_captive_redirect(AsyncWebServerRequest *request) {
  if (wifi_is_connected()) {
    request->redirect("/status");
    return;
  }
  request->redirect("/config");
}

} // namespace

void config_portal_register_routes(AsyncWebServer *server) {
  if (server == nullptr) {
    return;
  }

  server->on("/config", HTTP_GET, send_config_page);
  server->on("/config/json", HTTP_GET, send_config_json);
  server->on("/config/save", HTTP_POST, handle_save);

  server->on("/generate_204", HTTP_GET, handle_captive_redirect);
  server->on("/gen_204", HTTP_GET, handle_captive_redirect);
  server->on("/fwlink", HTTP_GET, handle_captive_redirect);
  server->on("/connecttest.txt", HTTP_GET, handle_captive_redirect);
  server->on("/hotspot-detect.html", HTTP_GET, handle_captive_redirect);
  server->on("/canonical.html", HTTP_GET, handle_captive_redirect);

  server->onNotFound([](AsyncWebServerRequest *request) {
    if (wifi_is_captive_portal_active()) {
      request->redirect("/config");
      return;
    }
    request->send(404, "text/plain", "Not found");
  });
}
