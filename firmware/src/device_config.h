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

#ifndef AP_SSID
#define AP_SSID "XIAO-CAM-Setup"
#endif

#ifndef AP_PASS
#error "AP_PASS must be defined at compile time via build configuration"
#endif

#if defined(AP_PASS) && (strlen(AP_PASS) == 0)
#error "AP_PASS cannot be empty - open AP networks are not allowed for security reasons"
#endif

#ifndef OTA_PASSWORD
// OTA_PASSWORD intentionally has no default. Set it via secrets.ini build flags or configure
// at runtime through the config portal. OTA is disabled when no password is configured.
#define OTA_PASSWORD ""
#endif

#ifndef OTA_HOSTNAME
#define OTA_HOSTNAME "esp32cam"
#endif

#ifndef AUTH_USERNAME
#error "AUTH_USERNAME must be defined at compile time via build configuration"
#endif

#ifndef AUTH_PASSWORD
#error "AUTH_PASSWORD must be defined at compile time via build configuration"
#endif

struct DeviceConfig
{
  char wifi_ssid[33];
  char wifi_pass[65];
  char wifi_static_ip[16];
  char wifi_gateway[16];
  char wifi_subnet[16];

  char ap_ssid[33];
  char ap_pass[65];
  uint8_t ap_channel;

  char ota_password[65];
  char ota_hostname[33];

  char backend_url[128];
  char backend_api_key[65];

  char auth_username[33];
  char auth_password[65];

  bool scheduler_enabled;
  uint8_t scheduler_start_hour;
  uint8_t scheduler_end_hour;
  uint16_t scheduler_segment_minutes;
};

void device_config_init();
const DeviceConfig &device_config_get();
bool device_config_set(const DeviceConfig &candidate, String *error);
void device_config_load_defaults(DeviceConfig *out);
