#pragma once

#include <Arduino.h>
#include <stdint.h>

#ifndef WIFI_SSID
#define WIFI_SSID ""
#endif

#ifndef WIFI_PASS
#define WIFI_PASS ""
#endif

#ifndef WIFI_STATIC_IP_ADDR
#define WIFI_STATIC_IP_ADDR "192.168.1.100"
#endif

#ifndef WIFI_STATIC_GATEWAY
#define WIFI_STATIC_GATEWAY "192.168.1.1"
#endif

#ifndef WIFI_STATIC_SUBNET
#define WIFI_STATIC_SUBNET "255.255.255.0"
#endif

void wifi_init();
void wifi_check_connection();
int32_t wifi_get_rssi();
