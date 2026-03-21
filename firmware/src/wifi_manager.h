#pragma once

#include <Arduino.h>
#include <stdint.h>

void wifi_init();
void wifi_check_connection();
int32_t wifi_get_rssi();
bool wifi_is_connected();
bool wifi_is_captive_portal_active();
void wifi_force_reconnect();
