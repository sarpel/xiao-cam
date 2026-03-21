#include "audio_server.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>

#include "auth_middleware.h"

namespace
{

  // Audio is temporarily disabled due to ESP-IDF migration issues

} // namespace

void audio_register_routes(AsyncWebServer *server)
{
  if (server == nullptr)
  {
    return;
  }

  server->on("/audio", HTTP_GET, [](AsyncWebServerRequest *request)
             {
    char session_token[33];
    if (!auth::check_authentication(request, session_token, sizeof(session_token))) {
      auth::send_unauthorized(request);
      return;
    }

    AsyncWebServerResponse* response = request->beginResponse(
        503, "text/plain",
        "Audio functionality temporarily disabled due to ESP-IDF driver migration");
    response->setCode(503);
    if (session_token[0] != '\0') {
      auth::add_session_cookie(response, session_token);
    }
    request->send(response); });
}
