#include "stream_server.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <esp_camera.h>

#include "auth_middleware.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <esp_camera.h>

#ifndef RESPONSE_TRY_AGAIN
#define RESPONSE_TRY_AGAIN static_cast<size_t>(-1)
#endif

namespace {

constexpr char kStreamContentType[] = "multipart/x-mixed-replace; boundary=frame";
constexpr char kFrameBoundary[] = "--frame\r\n";
constexpr uint8_t kFrameTail[2] = {'\r', '\n'};

volatile uint32_t g_fps = 0;
volatile uint32_t g_frame_counter = 0;
volatile uint32_t g_last_fps_tick_ms = 0;

void update_fps() {
  const uint32_t now = millis();
  ++g_frame_counter;
  if (g_last_fps_tick_ms == 0) {
    g_last_fps_tick_ms = now;
    return;
  }

  if ((now - g_last_fps_tick_ms) >= 1000) {
    g_fps = g_frame_counter;
    g_frame_counter = 0;
    g_last_fps_tick_ms = now;
  }
}

struct StreamChunkState {
  camera_fb_t* fb = nullptr;
  size_t header_len = 0;
  size_t header_offset = 0;
  size_t frame_offset = 0;
  size_t tail_offset = 0;
  char header[96]{};

  ~StreamChunkState() {
    if (fb != nullptr) {
      esp_camera_fb_return(fb);
      fb = nullptr;
    }
  }

  void reset_frame() {
    if (fb != nullptr) {
      esp_camera_fb_return(fb);
      fb = nullptr;
    }
    header_len = 0;
    header_offset = 0;
    frame_offset = 0;
    tail_offset = 0;
  }

  bool load_next_frame() {
    reset_frame();
    fb = esp_camera_fb_get();
    if (fb == nullptr) {
      vTaskDelay(1);
      return false;
    }

    const int n = snprintf(header, sizeof(header),
                           "%sContent-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n",
                           kFrameBoundary, static_cast<unsigned>(fb->len));
    if (n <= 0 || static_cast<size_t>(n) >= sizeof(header)) {
      reset_frame();
      return false;
    }
    header_len = static_cast<size_t>(n);
    return true;
  }

  size_t fill(uint8_t* out, size_t max_len, AsyncWebServerRequest* request) {
    if (request == nullptr || request->client() == nullptr || !request->client()->connected()) {
      reset_frame();
      return 0;
    }

    if (fb == nullptr && !load_next_frame()) {
      return RESPONSE_TRY_AGAIN;
    }

    size_t written = 0;
    while (written < max_len) {
      if (header_offset < header_len) {
        const size_t remain = header_len - header_offset;
        const size_t chunk = remain < (max_len - written) ? remain : (max_len - written);
        memcpy(out + written, header + header_offset, chunk);
        header_offset += chunk;
        written += chunk;
        continue;
      }

      if (frame_offset < fb->len) {
        const size_t remain = fb->len - frame_offset;
        const size_t chunk = remain < (max_len - written) ? remain : (max_len - written);
        memcpy(out + written, fb->buf + frame_offset, chunk);
        frame_offset += chunk;
        written += chunk;
        continue;
      }

      if (tail_offset < sizeof(kFrameTail)) {
        const size_t remain = sizeof(kFrameTail) - tail_offset;
        const size_t chunk = remain < (max_len - written) ? remain : (max_len - written);
        memcpy(out + written, kFrameTail + tail_offset, chunk);
        tail_offset += chunk;
        written += chunk;
        continue;
      }

      update_fps();
      vTaskDelay(1);
      reset_frame();
      break;
    }

    return written;
  }
};

}  // namespace

void stream_register_routes(AsyncWebServer* server) {
  if (server == nullptr) {
    return;
  }

  server->on("/stream", HTTP_GET, [](AsyncWebServerRequest* request) {
    char session_token[33];
    if (!auth::check_authentication(request, session_token, sizeof(session_token))) {
      auth::send_unauthorized(request);
      return;
    }

    Serial.println("[HTTP] Registering MJPEG stream response");

    auto* state = new StreamChunkState();
    request->onDisconnect([state]() { delete state; });
    AsyncWebServerResponse* response = request->beginChunkedResponse(
        kStreamContentType,
        [state, request](uint8_t* buffer, size_t max_len, size_t) -> size_t {
          return state->fill(buffer, max_len, request);
        });

    response->setCode(200);
    response->addHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    response->addHeader("Pragma", "no-cache");
    response->addHeader("Connection", "close");
    if (session_token[0] != '\0') {
      auth::add_session_cookie(response, session_token);
    }
    request->send(response);
    Serial.println("[HTTP] Registering MJPEG stream response");

    auto* state = new StreamChunkState();
    request->onDisconnect([state]() { delete state; });
    AsyncWebServerResponse* response = request->beginChunkedResponse(
        kStreamContentType,
        [state, request](uint8_t* buffer, size_t max_len, size_t) -> size_t {
          return state->fill(buffer, max_len, request);
        });

    response->setCode(200);
    response->addHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    response->addHeader("Pragma", "no-cache");
    response->addHeader("Connection", "close");
    request->send(response);
  });
}

uint32_t stream_get_fps() { return g_fps; }
