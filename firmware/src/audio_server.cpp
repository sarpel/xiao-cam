#include "audio_server.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <driver/i2s_pdm.h>

#include "auth_middleware.h"
#include "camera_config.h"

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <driver/i2s_pdm.h>

#include "camera_config.h"

namespace {

constexpr uint32_t kSampleRateHz = 16000;
constexpr uint8_t kBitsPerSample = 16;
constexpr uint8_t kChannelCount = 1;
constexpr size_t kPcmBufferBytes = 2048;

bool g_i2s_ready = false;
i2s_chan_handle_t g_i2s_rx = nullptr;

void write_le16(uint8_t* out, const uint16_t value) {
  out[0] = static_cast<uint8_t>(value & 0xFF);
  out[1] = static_cast<uint8_t>((value >> 8) & 0xFF);
}

void write_le32(uint8_t* out, const uint32_t value) {
  out[0] = static_cast<uint8_t>(value & 0xFF);
  out[1] = static_cast<uint8_t>((value >> 8) & 0xFF);
  out[2] = static_cast<uint8_t>((value >> 16) & 0xFF);
  out[3] = static_cast<uint8_t>((value >> 24) & 0xFF);
}

void build_wav_header(uint8_t* out) {
  memcpy(out + 0, "RIFF", 4);
  write_le32(out + 4, 0x7FFFFFFF);
  memcpy(out + 8, "WAVE", 4);
  memcpy(out + 12, "fmt ", 4);
  write_le32(out + 16, 16);
  write_le16(out + 20, 1);
  write_le16(out + 22, kChannelCount);
  write_le32(out + 24, kSampleRateHz);

  const uint32_t byte_rate = kSampleRateHz * kChannelCount * (kBitsPerSample / 8);
  write_le32(out + 28, byte_rate);
  write_le16(out + 32, kChannelCount * (kBitsPerSample / 8));
  write_le16(out + 34, kBitsPerSample);
  memcpy(out + 36, "data", 4);
  write_le32(out + 40, 0x7FFFFFFF - 36);
}

bool audio_i2s_init() {
  if (g_i2s_ready) {
    return true;
  }

  Serial.println("[Audio] Init I2S PDM input");

  i2s_chan_config_t chan_cfg = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
  const esp_err_t chan_err = i2s_new_channel(&chan_cfg, nullptr, &g_i2s_rx);
  if (chan_err != ESP_OK || g_i2s_rx == nullptr) {
    Serial.printf("[Audio] i2s_new_channel failed: %d\n", static_cast<int>(chan_err));
    g_i2s_rx = nullptr;
    return false;
  }

  i2s_pdm_rx_config_t pdm_cfg = {
      .clk_cfg = I2S_PDM_RX_CLK_DEFAULT_CONFIG(kSampleRateHz),
      .slot_cfg =
          I2S_PDM_RX_SLOT_PCM_FMT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_MONO),
      .gpio_cfg =
          {
              .clk = static_cast<gpio_num_t>(camera_board::PDM_CLK_PIN),
              .din = static_cast<gpio_num_t>(camera_board::PDM_DATA_PIN),
              .invert_flags =
                  {
                      .clk_inv = false,
                  },
          },
  };

  const esp_err_t init_err = i2s_channel_init_pdm_rx_mode(g_i2s_rx, &pdm_cfg);
  if (init_err != ESP_OK) {
    Serial.printf("[Audio] i2s_channel_init_pdm_rx_mode failed: %d\n", static_cast<int>(init_err));
    i2s_del_channel(g_i2s_rx);
    g_i2s_rx = nullptr;
    return false;
  }

  const esp_err_t enable_err = i2s_channel_enable(g_i2s_rx);
  if (enable_err != ESP_OK) {
    Serial.printf("[Audio] i2s_channel_enable failed: %d\n", static_cast<int>(enable_err));
    i2s_del_channel(g_i2s_rx);
    g_i2s_rx = nullptr;
    return false;
  }

  g_i2s_ready = true;
  Serial.println("[Audio] I2S ready");
  return true;
}

struct AudioChunkState {
  bool header_done = false;
  size_t header_offset = 0;
  uint8_t wav_header[44]{};

  size_t pcm_available = 0;
  size_t pcm_offset = 0;
  uint8_t pcm[kPcmBufferBytes]{};

  AudioChunkState() { build_wav_header(wav_header); }
};

}  // namespace

void audio_register_routes(AsyncWebServer* server) {
  if (server == nullptr) {
    return;
  }

  (void)audio_i2s_init();

  server->on("/audio", HTTP_GET, [](AsyncWebServerRequest* request) {
    char session_token[33];
    if (!auth::check_authentication(request, session_token, sizeof(session_token))) {
      auth::send_unauthorized(request);
      return;
    }

    if (!audio_i2s_init()) {
      request->send(503, "text/plain", "Audio unavailable");
      return;
    }

    auto* state = new AudioChunkState();
    request->onDisconnect([state]() { delete state; });

    AsyncWebServerResponse* response = request->beginChunkedResponse(
        "audio/wav", [state, request](uint8_t* out, size_t max_len, size_t) -> size_t {
          if (request->client() == nullptr || !request->client()->connected()) {
            return 0;
          }

          if (!state->header_done) {
            const size_t remain = sizeof(state->wav_header) - state->header_offset;
            const size_t to_copy = remain < max_len ? remain : max_len;
            memcpy(out, state->wav_header + state->header_offset, to_copy);
            state->header_offset += to_copy;
            if (state->header_offset >= sizeof(state->wav_header)) {
              state->header_done = true;
            }
            return to_copy;
          }

          if (state->pcm_offset < state->pcm_available) {
            const size_t remain = state->pcm_available - state->pcm_offset;
            const size_t to_copy = remain < max_len ? remain : max_len;
            memcpy(out, state->pcm + state->pcm_offset, to_copy);
            state->pcm_offset += to_copy;
            return to_copy;
          }

          state->pcm_available = 0;
          state->pcm_offset = 0;

          size_t bytes_read = 0;
          const esp_err_t read_err = i2s_channel_read(g_i2s_rx, state->pcm, sizeof(state->pcm),
                                                      &bytes_read, pdMS_TO_TICKS(50));
          if (read_err != ESP_OK || bytes_read == 0) {
            vTaskDelay(1);
            return 0;
          }

          state->pcm_available = bytes_read;
          const size_t to_copy = bytes_read < max_len ? bytes_read : max_len;
          memcpy(out, state->pcm, to_copy);
          state->pcm_offset = to_copy;
          return to_copy;
        });

    response->setCode(200);
    response->addHeader("Cache-Control", "no-store");
    if (session_token[0] != '\0') {
      auth::add_session_cookie(response, session_token);
    }
    request->send(response);
    if (!audio_i2s_init()) {
      request->send(503, "text/plain", "Audio unavailable");
      return;
    }

    auto* state = new AudioChunkState();
    request->onDisconnect([state]() { delete state; });

    AsyncWebServerResponse* response = request->beginChunkedResponse(
        "audio/wav", [state, request](uint8_t* out, size_t max_len, size_t) -> size_t {
          if (request->client() == nullptr || !request->client()->connected()) {
            return 0;
          }

          if (!state->header_done) {
            const size_t remain = sizeof(state->wav_header) - state->header_offset;
            const size_t to_copy = remain < max_len ? remain : max_len;
            memcpy(out, state->wav_header + state->header_offset, to_copy);
            state->header_offset += to_copy;
            if (state->header_offset >= sizeof(state->wav_header)) {
              state->header_done = true;
            }
            return to_copy;
          }

          if (state->pcm_offset < state->pcm_available) {
            const size_t remain = state->pcm_available - state->pcm_offset;
            const size_t to_copy = remain < max_len ? remain : max_len;
            memcpy(out, state->pcm + state->pcm_offset, to_copy);
            state->pcm_offset += to_copy;
            return to_copy;
          }

          state->pcm_available = 0;
          state->pcm_offset = 0;

          size_t bytes_read = 0;
          const esp_err_t read_err = i2s_channel_read(g_i2s_rx, state->pcm, sizeof(state->pcm),
                                                      &bytes_read, pdMS_TO_TICKS(50));
          if (read_err != ESP_OK || bytes_read == 0) {
            vTaskDelay(1);
            return 0;
          }

          state->pcm_available = bytes_read;
          const size_t to_copy = bytes_read < max_len ? bytes_read : max_len;
          memcpy(out, state->pcm, to_copy);
          state->pcm_offset = to_copy;
          return to_copy;
        });

    response->setCode(200);
    response->addHeader("Cache-Control", "no-store");
    request->send(response);
  });
}
