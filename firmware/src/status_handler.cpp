#include "status_handler.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <WiFi.h>
#include <esp_camera.h>
#include <esp_timer.h>

#include "auth_middleware.h"
#include "stream_server.h"
#include "wifi_manager.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <WiFi.h>
#include <esp_camera.h>
#include <esp_timer.h>

#include "stream_server.h"
#include "wifi_manager.h"

namespace {

const char* detect_sensor_name(const uint16_t pid) {
  switch (pid) {
    case 0x26:
      return "OV2640";
    case 0x36:
      return "OV3660";
    case 0x56:
      return "OV5640";
    default:
      return "UNKNOWN";
  }
}

const char* frame_size_to_str(framesize_t size) {
  switch (size) {
    case FRAMESIZE_QQVGA:
      return "160x120";
    case FRAMESIZE_QVGA:
      return "320x240";
    case FRAMESIZE_VGA:
      return "640x480";
    case FRAMESIZE_SVGA:
      return "800x600";
    case FRAMESIZE_XGA:
      return "1024x768";
    case FRAMESIZE_HD:
      return "1280x720";
    default:
      return "unknown";
  }
}

}  // namespace

void status_register_routes(AsyncWebServer* server) {
  if (server == nullptr) {
    return;
  }

  server->on("/status", HTTP_GET, [](AsyncWebServerRequest* request) {
    char session_token[33];
    if (!auth::check_authentication(request, session_token, sizeof(session_token))) {
      auth::send_unauthorized(request);
      return;
    }

    sensor_t* sensor = esp_camera_sensor_get();
    const char* sensor_name = "UNKNOWN";
    const char* resolution = "unknown";
    int quality = -1;

    if (sensor != nullptr) {
      sensor_name = detect_sensor_name(sensor->id.PID);
      resolution = frame_size_to_str(static_cast<framesize_t>(sensor->status.framesize));
      quality = sensor->status.quality;
    }

    char ip_str[20] = "0.0.0.0";
    if (WiFi.status() == WL_CONNECTED) {
      const IPAddress ip = WiFi.localIP();
      snprintf(ip_str, sizeof(ip_str), "%u.%u.%u.%u", ip[0], ip[1], ip[2], ip[3]);
    }

    char payload[512];
    const uint64_t uptime_sec = esp_timer_get_time() / 1000000ULL;
    snprintf(payload, sizeof(payload),
             "{"
             "\"sensor\":\"%s\","
             "\"resolution\":\"%s\","
             "\"quality\":%d,"
             "\"fps\":%lu,"
             "\"wifi_rssi\":%ld,"
             "\"free_heap\":%lu,"
             "\"free_psram\":%lu,"
             "\"uptime_sec\":%llu,"
             "\"ip\":\"%s\""
             "}",
             sensor_name, resolution, quality, static_cast<unsigned long>(stream_get_fps()),
             static_cast<long>(wifi_get_rssi()), static_cast<unsigned long>(ESP.getFreeHeap()),
             static_cast<unsigned long>(ESP.getFreePsram()),
             static_cast<unsigned long long>(uptime_sec), ip_str);

    AsyncWebServerResponse* response = request->beginResponse(200, "application/json", payload);
    response->addHeader("Cache-Control", "no-store");
    if (session_token[0] != '\0') {
      auth::add_session_cookie(response, session_token);
    }
    request->send(response);
    sensor_t* sensor = esp_camera_sensor_get();
    const char* sensor_name = "UNKNOWN";
    const char* resolution = "unknown";
    int quality = -1;

    if (sensor != nullptr) {
      sensor_name = detect_sensor_name(sensor->id.PID);
      resolution = frame_size_to_str(static_cast<framesize_t>(sensor->status.framesize));
      quality = sensor->status.quality;
    }

    char ip_str[20] = "0.0.0.0";
    if (WiFi.status() == WL_CONNECTED) {
      const IPAddress ip = WiFi.localIP();
      snprintf(ip_str, sizeof(ip_str), "%u.%u.%u.%u", ip[0], ip[1], ip[2], ip[3]);
    }

    char payload[512];
    const uint64_t uptime_sec = esp_timer_get_time() / 1000000ULL;
    snprintf(payload, sizeof(payload),
             "{"
             "\"sensor\":\"%s\"," 
             "\"resolution\":\"%s\"," 
             "\"quality\":%d," 
             "\"fps\":%lu," 
             "\"wifi_rssi\":%ld," 
             "\"free_heap\":%lu," 
             "\"free_psram\":%lu," 
             "\"uptime_sec\":%llu," 
             "\"ip\":\"%s\""
             "}",
             sensor_name, resolution, quality, static_cast<unsigned long>(stream_get_fps()),
             static_cast<long>(wifi_get_rssi()), static_cast<unsigned long>(ESP.getFreeHeap()),
             static_cast<unsigned long>(ESP.getFreePsram()),
             static_cast<unsigned long long>(uptime_sec), ip_str);

    AsyncWebServerResponse* response = request->beginResponse(200, "application/json", payload);
    response->addHeader("Cache-Control", "no-store");
    request->send(response);
  });
}
