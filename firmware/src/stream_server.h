#pragma once

#include <Arduino.h>
#include <stdint.h>

class AsyncWebServer;

void stream_register_routes(AsyncWebServer* server);
uint32_t stream_get_fps();
