#include "wifi_manager.h"

#include <DNSServer.h>
#include <WiFi.h>
#include <esp_wifi.h>

#include "device_config.h"

namespace {

constexpr uint32_t kBackoffBaseMs = 1000;
constexpr uint32_t kBackoffMaxMs = 30000;
constexpr uint32_t kConnectTimeoutMs = 15000;
constexpr uint32_t kReconnectMaxAttempts = 30;

const IPAddress kApIp(192, 168, 4, 1);
const IPAddress kApGateway(192, 168, 4, 1);
const IPAddress kApSubnet(255, 255, 255, 0);

DNSServer g_dns_server;
bool g_captive_portal_active = false;
uint32_t g_failed_attempts = 0;
uint32_t g_next_retry_at_ms = 0;

uint32_t compute_backoff_ms(const uint32_t attempts) {
  uint32_t delay_ms = kBackoffBaseMs;
  for (uint32_t i = 0; i < attempts; ++i) {
    if (delay_ms >= kBackoffMaxMs / 2) {
      return kBackoffMaxMs;
    }
    delay_ms *= 2;
  }
  return delay_ms > kBackoffMaxMs ? kBackoffMaxMs : delay_ms;
}

bool wifi_configure_static_ip(const DeviceConfig &cfg) {
  IPAddress ip;
  IPAddress gateway;
  IPAddress subnet;
  if (!ip.fromString(cfg.wifi_static_ip) || !gateway.fromString(cfg.wifi_gateway) || !subnet.fromString(cfg.wifi_subnet)) {
    Serial.println("[WiFi] Invalid static IP config; falling back to DHCP.");
    return false;
  }
  return WiFi.config(ip, gateway, subnet);
}

void wifi_apply_radio_settings() {
  const esp_err_t ps_result = esp_wifi_set_ps(WIFI_PS_NONE);
  if (ps_result != ESP_OK) {
    Serial.printf("[WiFi] esp_wifi_set_ps failed: %d\n", static_cast<int>(ps_result));
  }

  WiFi.setTxPower(WIFI_POWER_19_5dBm);
}

void stop_captive_portal() {
  if (!g_captive_portal_active) {
    return;
  }

  g_dns_server.stop();
  WiFi.softAPdisconnect(true);
  g_captive_portal_active = false;
  Serial.println("[WiFi] Captive portal stopped");
}

void start_captive_portal(const DeviceConfig &cfg) {
  if (g_captive_portal_active) {
    return;
  }

  WiFi.mode(WIFI_AP_STA);
  WiFi.softAPConfig(kApIp, kApGateway, kApSubnet);

  const size_t pass_len = strlen(cfg.ap_pass);
  bool started = false;
  if (pass_len >= 8) {
    started = WiFi.softAP(cfg.ap_ssid, cfg.ap_pass, cfg.ap_channel);
  } else {
    started = WiFi.softAP(cfg.ap_ssid, nullptr, cfg.ap_channel);
  }

  if (!started) {
    Serial.println("[WiFi] Failed to start AP/captive portal");
    return;
  }

  g_dns_server.start(53, "*", WiFi.softAPIP());
  g_captive_portal_active = true;

  const IPAddress ap_ip = WiFi.softAPIP();
  Serial.printf("[WiFi] Captive portal active: SSID=%s IP=%u.%u.%u.%u\n", cfg.ap_ssid, ap_ip[0], ap_ip[1], ap_ip[2],
                ap_ip[3]);
}

void wifi_begin_connection(const DeviceConfig &cfg) {
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);

  if (strlen(cfg.wifi_ssid) == 0) {
    Serial.println("[WiFi] No configured SSID; entering captive portal mode");
    start_captive_portal(cfg);
    return;
  }

  if (!wifi_configure_static_ip(cfg)) {
    WiFi.config(INADDR_NONE, INADDR_NONE, INADDR_NONE);
  }

  Serial.printf("[WiFi] Connecting to SSID: %s\n", cfg.wifi_ssid);
  WiFi.begin(cfg.wifi_ssid, cfg.wifi_pass);
  wifi_apply_radio_settings();
}

bool wifi_wait_for_connection(const uint32_t timeout_ms) {
  const uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - start) < timeout_ms) {
    vTaskDelay(pdMS_TO_TICKS(250));
  }

  if (WiFi.status() != WL_CONNECTED) {
    return false;
  }

  if (WiFi.localIP() == IPAddress(0, 0, 0, 0)) {
    return false;
  }

  return true;
}

void on_wifi_connected() {
  if (g_failed_attempts != 0) {
    Serial.println("[WiFi] Reconnected successfully");
  }
  g_failed_attempts = 0;
  g_next_retry_at_ms = 0;
  stop_captive_portal();

  const IPAddress ip = WiFi.localIP();
  Serial.printf("[WiFi] Connected. IP: %u.%u.%u.%u RSSI: %ld\n", ip[0], ip[1], ip[2], ip[3],
                static_cast<long>(WiFi.RSSI()));
}

} // namespace

void wifi_init() {
  // device_config_init() must be called before wifi_init() (done in main.cpp setup()).
  const DeviceConfig &cfg = device_config_get();

  Serial.println("[WiFi] Init start");
  wifi_begin_connection(cfg);

  if (wifi_wait_for_connection(kConnectTimeoutMs)) {
    on_wifi_connected();
    return;
  }

  g_failed_attempts = 1;
  g_next_retry_at_ms = millis() + compute_backoff_ms(g_failed_attempts - 1);
  Serial.println("[WiFi] Initial connection failed; captive portal + retry enabled");
  start_captive_portal(cfg);
}

void wifi_check_connection() {
  if (g_captive_portal_active) {
    g_dns_server.processNextRequest();
  }

  // Only call on_wifi_connected() when transitioning from disconnected to connected.
  if (WiFi.status() == WL_CONNECTED && WiFi.localIP() != IPAddress(0, 0, 0, 0)) {
    if (g_failed_attempts > 0 || g_captive_portal_active) {
      on_wifi_connected();
    }
    return;
  }

  const DeviceConfig &cfg = device_config_get();

  if (strlen(cfg.wifi_ssid) == 0) {
    start_captive_portal(cfg);
    return;
  }

  const uint32_t now = millis();
  if (g_next_retry_at_ms != 0 && static_cast<int32_t>(now - g_next_retry_at_ms) < 0) {
    return;
  }

  ++g_failed_attempts;
  Serial.printf("[WiFi] Link down. Reconnect attempt %lu/%lu\n", static_cast<unsigned long>(g_failed_attempts),
                static_cast<unsigned long>(kReconnectMaxAttempts));

  if (g_failed_attempts >= kReconnectMaxAttempts) {
    Serial.println("[WiFi] Max reconnect attempts reached. Restarting.");
    ESP.restart();
    return;
  }

  WiFi.disconnect(false, false);
  wifi_begin_connection(cfg);
  if (wifi_wait_for_connection(kConnectTimeoutMs)) {
    on_wifi_connected();
    return;
  }

  start_captive_portal(cfg);

  const uint32_t backoff_ms = compute_backoff_ms(g_failed_attempts - 1);
  g_next_retry_at_ms = now + backoff_ms;
  Serial.printf("[WiFi] Next retry in %lu ms\n", static_cast<unsigned long>(backoff_ms));
}

int32_t wifi_get_rssi() {
  if (WiFi.status() != WL_CONNECTED) {
    return 0;
  }
  return WiFi.RSSI();
}

bool wifi_is_connected() {
  return WiFi.status() == WL_CONNECTED && WiFi.localIP() != IPAddress(0, 0, 0, 0);
}

bool wifi_is_captive_portal_active() {
  return g_captive_portal_active;
}

void wifi_force_reconnect() {
  g_failed_attempts = 0;
  g_next_retry_at_ms = 0;
  WiFi.disconnect(false, false);
}
