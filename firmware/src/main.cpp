#include <Arduino.h>
#include <ArduinoOTA.h>
#include <ESPmDNS.h>
#include <ESPAsyncWebServer.h>
#include <esp_camera.h>

#include "audio_server.h"
#include "auth_middleware.h"
#include "camera_config.h"
#include "capture_handler.h"
#include "status_handler.h"
#include "stream_server.h"
#include "wifi_manager.h"
#include <ArduinoOTA.h>
#include <ESPmDNS.h>
#include <ESPAsyncWebServer.h>
#include <esp_camera.h>

#include "audio_server.h"
#include "camera_config.h"
#include "capture_handler.h"
#include "status_handler.h"
#include "stream_server.h"
#include "wifi_manager.h"

namespace {

AsyncWebServer g_server(80);

void tune_sensor() {
  sensor_t* s = esp_camera_sensor_get();
  if (s == nullptr) {
    Serial.println("[Camera] Sensor pointer is null");
    return;
  }

  Serial.println("[Camera] Applying sensor tuning");
  s->set_brightness(s, 1);
  s->set_contrast(s, 1);
  s->set_saturation(s, 0);
  s->set_whitebal(s, 1);
  s->set_exposure_ctrl(s, 1);
  s->set_aec2(s, 1);
  s->set_ae_level(s, 0);
  s->set_gain_ctrl(s, 1);
  s->set_bpc(s, 1);
  s->set_wpc(s, 1);
  s->set_raw_gma(s, 1);
  s->set_lenc(s, 1);

  if (s->id.PID == 0x36) {
    Serial.println("[Camera] OV3660 detected, applying specific tuning");
    s->set_vflip(s, 1);
    s->set_saturation(s, -2);
  }
}

void init_camera_or_restart() {
  Serial.println("[Init] Camera init start");
  camera_config_t config = camera_board::create_camera_config();
  const esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("[Init] Camera init failed: 0x%x\n", static_cast<unsigned>(err));
    ESP.restart();
    return;
  }

  Serial.println("[Init] Camera init success");
  tune_sensor();
}

void init_mdns() {
  Serial.println("[Init] mDNS start");
  if (!MDNS.begin("esp32cam")) {
    Serial.println("[Init] mDNS failed");
    return;
  }
  MDNS.addService("http", "tcp", 80);
  Serial.println("[Init] mDNS ready: esp32cam.local");
}

void init_ota() {
  Serial.println("[Init] OTA start");
  ArduinoOTA.setPassword(OTA_PASSWORD);
  ArduinoOTA.onStart([]() { Serial.println("[OTA] Start"); });
  ArduinoOTA.onEnd([]() { Serial.println("[OTA] End"); });
  ArduinoOTA.onProgress([](unsigned int progress, unsigned int total) {
    Serial.printf("[OTA] Progress: %u%%\n", (progress * 100U) / total);
  });
  ArduinoOTA.onError([](ota_error_t error) { Serial.printf("[OTA] Error: %u\n", error); });
  ArduinoOTA.begin();
  Serial.println("[Init] OTA ready");
}

void init_routes() {
  Serial.println("[Init] Registering routes");
  stream_register_routes(&g_server);
  capture_register_routes(&g_server);
  audio_register_routes(&g_server);
  status_register_routes(&g_server);

  g_server.on("/", HTTP_GET, [](AsyncWebServerRequest* request) {
    request->send(200, "text/plain",
                  "ESP32S3 Sense\n"
                  "Endpoints:\n"
                  "  /stream\n"
                  "  /capture\n"
                  "  /audio\n"
                  "  /status\n");
  });
}

}  // namespace

void setup() {
  Serial.begin(115200);
  vTaskDelay(pdMS_TO_TICKS(100));
  Serial.println();
  Serial.println("[Boot] XIAO ESP32S3 Sense firmware starting");

  Serial.println("[Init] Auth system start");
  auth::init();

  init_camera_or_restart();

  Serial.println("[Init] WiFi start");
  wifi_init();

  init_mdns();
  init_ota();

  init_routes();
  Serial.println("[Init] Starting AsyncWebServer on port 80");
  g_server.begin();
  Serial.println("[Boot] Startup complete");
}

void loop() {
  ArduinoOTA.handle();
  wifi_check_connection();
  vTaskDelay(1);
}
