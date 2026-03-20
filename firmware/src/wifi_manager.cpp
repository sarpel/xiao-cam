#include "wifi_manager.h"

#include <WiFi.h>
#include <esp_wifi.h>

namespace {

constexpr uint32_t kBackoffBaseMs = 1000;
constexpr uint32_t kBackoffMaxMs = 30000;
constexpr uint32_t kConnectTimeoutMs = 15000;
constexpr uint32_t kReconnectMaxAttempts = 30;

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

bool wifi_configure_static_ip() {
  IPAddress ip;
  IPAddress gateway;
  IPAddress subnet;
  if (!ip.fromString(WIFI_STATIC_IP_ADDR) || !gateway.fromString(WIFI_STATIC_GATEWAY) ||
      !subnet.fromString(WIFI_STATIC_SUBNET)) {
    Serial.println("[WiFi] Invalid static IP config defines.");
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

void wifi_begin_connection() {
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  if (!wifi_configure_static_ip()) {
    Serial.println("[WiFi] Continuing with DHCP due to static IP config issue.");
  }

  Serial.printf("[WiFi] Connecting to SSID: %s\n", WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  wifi_apply_radio_settings();
}

bool wifi_wait_for_connection(const uint32_t timeout_ms) {
  const uint32_t start = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - start) < timeout_ms) {
    vTaskDelay(pdMS_TO_TICKS(250));
  }
  return WiFi.status() == WL_CONNECTED;
}

}  // namespace

void wifi_init() {
  Serial.println("[WiFi] Init start");
  wifi_begin_connection();

  if (wifi_wait_for_connection(kConnectTimeoutMs)) {
    g_failed_attempts = 0;
    g_next_retry_at_ms = 0;
    const IPAddress ip = WiFi.localIP();
    Serial.printf("[WiFi] Connected. IP: %u.%u.%u.%u RSSI: %ld\n", ip[0], ip[1], ip[2], ip[3],
                  static_cast<long>(WiFi.RSSI()));
    return;
  }

  g_failed_attempts = 1;
  g_next_retry_at_ms = millis() + compute_backoff_ms(g_failed_attempts - 1);
  Serial.println("[WiFi] Initial connection failed; watchdog will retry.");
}

void wifi_check_connection() {
  if (WiFi.status() == WL_CONNECTED) {
    if (g_failed_attempts != 0) {
      Serial.println("[WiFi] Reconnected successfully.");
    }
    g_failed_attempts = 0;
    g_next_retry_at_ms = 0;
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
  wifi_begin_connection();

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
