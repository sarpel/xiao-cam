#pragma once

#include <Arduino.h>
#include <ESPAsyncWebServer.h>
#include <mbedtls/md5.h>

namespace auth
{

#ifndef AUTH_USERNAME
#define AUTH_USERNAME "sarpel"
#endif

#ifndef AUTH_PASSWORD
#define AUTH_PASSWORD "penguen1988"
#endif

#ifndef AUTH_COOKIE_NAME
#define AUTH_COOKIE_NAME "esp32session"
#endif

  // Session expires in 1 year (never ask again)
  constexpr uint32_t kSessionExpiryDays = 365;
  constexpr uint32_t kSessionExpirySec = kSessionExpiryDays * 24 * 60 * 60;

  // Session storage (simple in-memory map)
  struct Session
  {
    char token[33]; // MD5 hex + null
    uint32_t expiry;
  };

  constexpr size_t kMaxSessions = 8;
  extern Session g_sessions[kMaxSessions];

  // Generate random session token
  inline void generate_session_token(char *out, size_t len)
  {
    const char charset[] = "0123456789abcdef";
    const uint32_t seed = esp_random();
    for (size_t i = 0; i < len - 1; ++i)
    {
      out[i] = charset[(seed + i * 17) % 16];
    }
    out[len - 1] = '\0';
  }

  // Compute MD5 hash
  inline void md5_hash(const char *input, char *output)
  {
    uint8_t hash[16];
    mbedtls_md5_context ctx;
    mbedtls_md5_init(&ctx);
    mbedtls_md5_starts(&ctx);
    mbedtls_md5_update(&ctx, reinterpret_cast<const uint8_t *>(input), strlen(input));
    mbedtls_md5_finish(&ctx, hash);
    mbedtls_md5_free(&ctx);

    for (int i = 0; i < 16; ++i)
    {
      sprintf(output + (i * 2), "%02x", hash[i]);
    }
    output[32] = '\0';
  }

  // Extract cookie value from header
  inline bool get_cookie_value(const String &cookie_header, const char *name, char *out, size_t out_len)
  {
    const String search = String(name) + "=";
    const int start = cookie_header.indexOf(search);
    if (start == -1)
    {
      return false;
    }
    const int val_start = start + search.length();
    int val_end = cookie_header.indexOf(';', val_start);
    if (val_end == -1)
    {
      val_end = cookie_header.length();
    }
    const String value = cookie_header.substring(val_start, val_end);
    if (value.length() >= static_cast<int>(out_len))
    {
      return false;
    }
    strncpy(out, value.c_str(), out_len - 1);
    out[out_len - 1] = '\0';
    return true;
  }

  // Check if session is valid
  inline bool is_valid_session(const char *token)
  {
    if (strlen(token) != 32)
    {
      return false;
    }
    const uint32_t now = millis() / 1000;
    for (size_t i = 0; i < kMaxSessions; ++i)
    {
      if (strcmp(g_sessions[i].token, token) == 0 && g_sessions[i].expiry > now)
      {
        return true;
      }
    }
    return false;
  }

  // Create new session
  inline void create_session(char *out_token, size_t out_len)
  {
    // Find expired slot or oldest
    size_t slot = 0;
    uint32_t oldest_expiry = UINT32_MAX;
    const uint32_t now = millis() / 1000;

    for (size_t i = 0; i < kMaxSessions; ++i)
    {
      if (g_sessions[i].expiry <= now)
      {
        slot = i;
        break;
      }
      if (g_sessions[i].expiry < oldest_expiry)
      {
        oldest_expiry = g_sessions[i].expiry;
        slot = i;
      }
    }

    generate_session_token(g_sessions[slot].token, sizeof(g_sessions[slot].token));
    g_sessions[slot].expiry = now + kSessionExpirySec;

    strncpy(out_token, g_sessions[slot].token, out_len - 1);
    out_token[out_len - 1] = '\0';
  }

  // Implementation of base64_decode
  inline String base64_decode(const String &input)
  {
    const char *b64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    String output;
    int val = 0;
    int valb = -8;
    for (unsigned char c : input)
    {
      if (c == '=')
        break;
      const char *p = strchr(b64, c);
      if (!p)
        continue;
      val = (val << 6) + (p - b64);
      valb += 6;
      if (valb >= 0)
      {
        output += char((val >> valb) & 0xFF);
        valb -= 8;
      }
    }
    return output;
  }

  // Parse Basic Auth header
  inline bool parse_basic_auth(const String &auth_header, char *out_user, char *out_pass, size_t out_len)
  {
    if (!auth_header.startsWith("Basic "))
    {
      return false;
    }
    const String base64 = auth_header.substring(6);
    const String decoded = base64_decode(base64);
    const int sep = decoded.indexOf(':');
    if (sep == -1)
    {
      return false;
    }
    const String user = decoded.substring(0, sep);
    const String pass = decoded.substring(sep + 1);
    if (user.length() >= static_cast<int>(out_len) || pass.length() >= static_cast<int>(out_len))
    {
      return false;
    }
    strncpy(out_user, user.c_str(), out_len - 1);
    out_user[out_len - 1] = '\0';
    strncpy(out_pass, pass.c_str(), out_len - 1);
    out_pass[out_len - 1] = '\0';
    return true;
  }

  // Check credentials
  inline bool check_credentials(const char *user, const char *pass)
  {
    return strcmp(user, AUTH_USERNAME) == 0 && strcmp(pass, AUTH_PASSWORD) == 0;
  }

  // Main auth check - returns true if authenticated
  inline bool check_authentication(AsyncWebServerRequest *request, char *session_token_out, size_t token_len)
  {
    session_token_out[0] = '\0';

    // Check for session cookie first
    const AsyncWebHeader *cookie_header = request->getHeader("Cookie");
    if (cookie_header != nullptr)
    {
      char token[33];
      if (get_cookie_value(cookie_header->value(), AUTH_COOKIE_NAME, token, sizeof(token)))
      {
        if (is_valid_session(token))
        {
          strncpy(session_token_out, token, token_len - 1);
          session_token_out[token_len - 1] = '\0';
          return true;
        }
      }
    }

    // Check Basic Auth
    const AsyncWebHeader *auth_header = request->getHeader("Authorization");
    if (auth_header != nullptr)
    {
      char user[32];
      char pass[64];
      if (parse_basic_auth(auth_header->value(), user, pass, sizeof(user)))
      {
        if (check_credentials(user, pass))
        {
          create_session(session_token_out, token_len);
          return true;
        }
      }
    }

    return false;
  }

  // Send 401 Unauthorized response
  inline void send_unauthorized(AsyncWebServerRequest *request)
  {
    AsyncWebServerResponse *response = request->beginResponse(401, "text/plain", "Unauthorized");
    response->addHeader("WWW-Authenticate", "Basic realm=\"ESP32CAM\"");
    request->send(response);
  }

  // Add session cookie to response
  inline void add_session_cookie(AsyncWebServerResponse *response, const char *token)
  {
    char cookie_header[128];
    snprintf(cookie_header, sizeof(cookie_header),
             "%s=%s; Path=/; Max-Age=%lu; HttpOnly; SameSite=Strict",
             AUTH_COOKIE_NAME, token, static_cast<unsigned long>(kSessionExpirySec));
    response->addHeader("Set-Cookie", cookie_header);
  }

  // Init session storage
  inline void init()
  {
    for (size_t i = 0; i < kMaxSessions; ++i)
    {
      g_sessions[i].token[0] = '\0';
      g_sessions[i].expiry = 0;
    }
  }

} // namespace auth
