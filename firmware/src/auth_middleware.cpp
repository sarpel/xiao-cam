#include "auth_middleware.h"

namespace auth
{

    // Session storage
    // NOTE: This is single-threaded - all auth operations occur in the same FreeRTOS task context.
    // If multithreading is introduced in the future, g_sessions must be protected with a mutex.
    Session g_sessions[kMaxSessions];

} // namespace auth
