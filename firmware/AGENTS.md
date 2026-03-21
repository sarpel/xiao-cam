# firmware/ — ESP32S3 Firmware

**Toolchain:** PlatformIO + Arduino framework
**Board:** `seeed_xiao_esp32s3` (Seeed Studio XIAO ESP32S3 Sense)
**Source:** all C++ in `src/` → see `firmware/src/AGENTS.md`

## BUILD CONFIGURATION (`platformio.ini`)

| Setting | Value | Why |
|---------|-------|-----|
| `board_build.arduino.memory_type` | `qio_opi` | 8MB OPI PSRAM required for frame buffers |
| `board_build.f_flash` | `80MHz` | Camera framerate needs fast flash |
| `-DBOARD_HAS_PSRAM` | mandatory | Without this, camera init silently fails |
| `-DCAMERA_MODEL_XIAO_ESP32S3` | mandatory | Selects correct pin mapping |
| `lib_ignore = AsyncTCP_RP2040W` | mandatory | Prevents link conflict on ESP32 |

## DEPENDENCIES

| Library | Version | Purpose |
|---------|---------|---------|
| `esp32async/AsyncTCP` | 3.4.10 | Non-blocking TCP for async web server |
| `ESP Async WebServer` | 3.0.6 | HTTP server with MJPEG chunked responses |
| `esp_camera` | (built-in ESP32 Arduino core) | DVP camera driver |
| `ArduinoOTA` | (built-in) | Wireless firmware update |
| `ESPmDNS` | (built-in) | Advertises as `esp32cam.local` |

## COMMANDS

```bash
# from firmware/
pio run                    # Compile only
pio run -t upload          # Compile + flash
pio device monitor         # Serial monitor (115200 baud)
pio run -t clean           # Clean build artifacts
```

**Upload port**: `COM4` in `platformio.ini` — change to `/dev/ttyUSB0` or `/dev/ttyACM0` on Linux.

## HARDWARE NOTES

- Camera pins are **hardwired** on the Sense expansion board — never change `camera_config.h` pin values.
- PDM microphone: CLK=42, DATA=41 — audio currently disabled pending ESP-IDF driver migration.
- Supported sensors: OV2640 (default), OV3660 (auto-detected, applies vflip), OV5640.
- PSRAM is mandatory for `CAMERA_FB_IN_PSRAM` and 2-buffer mode; without it camera init fails.

## CREDENTIALS (SECURITY)

WiFi SSID/pass and OTA password are in `build_flags` as `-D` defines:
```
-DWIFI_SSID=\"...\", -DWIFI_PASS=\"...\", -DOTA_PASSWORD=\"...\"
```
**Never commit real credentials.** Consider moving to a gitignored `secrets.ini` with `extra_configs`.

## ANTI-PATTERNS

- Do NOT move source files out of `src/` — PlatformIO expects this layout.
- Do NOT use `delay()` in `loop()` — use `vTaskDelay()` to avoid blocking the async server task.
- Do NOT call `ESP.restart()` except in `init_camera_or_restart()` failure path.
- Do NOT add Arduino libraries that conflict with `AsyncTCP_RP2040W` (already ignored).
