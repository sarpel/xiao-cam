#include "capture_handler.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <esp_camera.h>

#include "auth_middleware.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <esp_camera.h>

void capture_register_routes(AsyncWebServer* server) {
  if (server == nullptr) {
    return;
  }

  server->on("/capture", HTTP_GET, [](AsyncWebServerRequest* request) {
    char session_token[33];
    if (!auth::check_authentication(request, session_token, sizeof(session_token))) {
      auth::send_unauthorized(request);
      return;
    }

    camera_fb_t* fb = esp_camera_fb_get();
    if (fb == nullptr) {
      request->send(503, "text/plain", "Camera frame unavailable");
      return;
    }

    struct CaptureState {
      camera_fb_t* frame;
      bool returned;
    };

    auto* state = new CaptureState{fb, false};
    request->onDisconnect([state]() {
      if (!state->returned && state->frame != nullptr) {
        esp_camera_fb_return(state->frame);
        state->frame = nullptr;
      }
      delete state;
    });

    AsyncWebServerResponse* response = request->beginResponse(
        200, "image/jpeg", state->frame->len,
        [state](uint8_t* buffer, size_t max_len, size_t index) -> size_t {
          if (index >= state->frame->len) {
            if (!state->returned && state->frame != nullptr) {
              esp_camera_fb_return(state->frame);
              state->frame = nullptr;
              state->returned = true;
            }
            return 0;
          }

          const size_t remaining = state->frame->len - index;
          const size_t to_copy = remaining < max_len ? remaining : max_len;
          memcpy(buffer, state->frame->buf + index, to_copy);

          if ((index + to_copy) >= state->frame->len && !state->returned && state->frame != nullptr) {
            esp_camera_fb_return(state->frame);
            state->frame = nullptr;
            state->returned = true;
          }

          return to_copy;
        });
    response->addHeader("Content-Type", "image/jpeg");
    if (session_token[0] != '\0') {
      auth::add_session_cookie(response, session_token);
    }
    request->send(response);
    camera_fb_t* fb = esp_camera_fb_get();
    if (fb == nullptr) {
      request->send(503, "text/plain", "Camera frame unavailable");
      return;
    }

    struct CaptureState {
      camera_fb_t* frame;
      bool returned;
    };

    auto* state = new CaptureState{fb, false};
    request->onDisconnect([state]() {
      if (!state->returned && state->frame != nullptr) {
        esp_camera_fb_return(state->frame);
        state->frame = nullptr;
      }
      delete state;
    });

    AsyncWebServerResponse* response = request->beginResponse(
        200, "image/jpeg", state->frame->len,
        [state](uint8_t* buffer, size_t max_len, size_t index) -> size_t {
          if (index >= state->frame->len) {
            if (!state->returned && state->frame != nullptr) {
              esp_camera_fb_return(state->frame);
              state->frame = nullptr;
              state->returned = true;
            }
            return 0;
          }

          const size_t remaining = state->frame->len - index;
          const size_t to_copy = remaining < max_len ? remaining : max_len;
          memcpy(buffer, state->frame->buf + index, to_copy);

          if ((index + to_copy) >= state->frame->len && !state->returned && state->frame != nullptr) {
            esp_camera_fb_return(state->frame);
            state->frame = nullptr;
            state->returned = true;
          }

          return to_copy;
        });
    response->addHeader("Content-Type", "image/jpeg");
    request->send(response);
  });
}
