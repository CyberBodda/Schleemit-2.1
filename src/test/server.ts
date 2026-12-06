import { setupServer } from 'msw/node'
import { http, HttpResponse } from 'msw'

// A fake API. Components call fetch('/api/...') exactly as in the real app, and this
// answers instead of the real server, so tests need no backend and no database.
// Each test adds the answers it needs with server.use(...). Anything it did NOT
// plan for makes the test fail loudly (see onUnhandledFrame in setup.ts).
export const server = setupServer(
  // Nearly every screen asks "who am I?": by default, nobody is logged in
  http.get('/api/auth/me', () => HttpResponse.json({ user: null })),
  // Logged-in screens show the bell, which asks how many notifications are unread
  http.get('/api/notifications/unread-count', () => HttpResponse.json({ count: 0 })),
)

export { http, HttpResponse }
