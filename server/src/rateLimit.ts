import type { NextFunction, Request, RequestHandler, Response } from 'express'

// Rate limiting = "at most N requests per window, per caller". It stops one client
// (a script, a bug, an attacker) from hammering us: guessing passwords, flooding
// posts, or just burning the database.
//
// This is a FIXED WINDOW counter. For each caller we remember how many requests they
// made since their window began. The first request opens a window of `windowMs`;
// once `max` is reached, further requests get 429 until the window ends, then the
// count starts again from zero. Simple, and good enough. (Its known quirk: a caller
// can use `max` at the end of one window and `max` at the start of the next.)
//
// The counters live in this process's memory. That is fine for one server, but with
// several servers each would count separately: then the counters move to a shared
// store such as Redis. Restarting the server also forgets them.

interface Options {
  // A name for the limiter, so two limiters never share one counter
  name: string
  windowMs: number
  max: number
  // Who is the "caller"? Default: the logged-in user, else the IP address.
  key?: (req: Request) => string
  // Requests for which this limiter does not apply
  skip?: (req: Request) => boolean
  message?: string
}

interface Window {
  count: number
  resetAt: number // ms timestamp when this window ends
}

// One Map per limiter, kept here so tests can wipe them all between tests
const stores = new Set<Map<string, Window>>()

export function resetRateLimits(): void {
  for (const store of stores) store.clear()
}

const byUserOrIp = (req: Request) => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`)

export function rateLimit(options: Options): RequestHandler {
  const { name, windowMs, max, key = byUserOrIp, skip, message } = options
  const store = new Map<string, Window>()
  stores.add(store)

  // Forget windows that have ended, or the Map would grow forever.
  // unref() lets the process exit even while this timer is pending.
  setInterval(() => {
    const now = Date.now()
    for (const [id, win] of store) if (win.resetAt <= now) store.delete(id)
  }, windowMs).unref()

  return (req: Request, res: Response, next: NextFunction) => {
    if (skip?.(req)) {
      next()
      return
    }
    const now = Date.now()
    const id = `${name}|${key(req)}`
    let win = store.get(id)
    if (!win || win.resetAt <= now) {
      win = { count: 0, resetAt: now + windowMs }
      store.set(id, win)
    }
    win.count += 1

    const secondsLeft = Math.max(1, Math.ceil((win.resetAt - now) / 1000))
    // Tell well-behaved clients where they stand (the IETF "RateLimit" headers)
    res.setHeader('RateLimit-Limit', max)
    res.setHeader('RateLimit-Remaining', Math.max(0, max - win.count))
    res.setHeader('RateLimit-Reset', secondsLeft)

    if (win.count > max) {
      res.setHeader('Retry-After', secondsLeft) // standard: "try again in N seconds"
      res.status(429).json({ error: message ?? 'Too many requests. Please slow down.' })
      return
    }
    next()
  }
}

const isRead = (req: Request) => ['GET', 'HEAD', 'OPTIONS'].includes(req.method)

// ---- The limits the app uses (one place to tune them) ----

// Everything: a generous ceiling per address, checked before any database work
export const apiLimiter = rateLimit({
  name: 'api',
  windowMs: 60_000,
  max: 300,
  key: (req) => `ip:${req.ip}`,
})

// Anything that changes data: far fewer than reads. Per user once logged in.
export const writeLimiter = rateLimit({
  name: 'write',
  windowMs: 60_000,
  max: 60,
  skip: isRead,
  message: 'You are doing that too fast. Wait a moment and try again.',
})

// Login: the one place a stranger can guess passwords. Counted per address.
export const loginLimiter = rateLimit({
  name: 'login',
  windowMs: 15 * 60_000,
  max: 10,
  key: (req) => `ip:${req.ip}`,
  message: 'Too many login attempts. Try again in a few minutes.',
})

// Signup: stops one address from mass-creating accounts
export const signupLimiter = rateLimit({
  name: 'signup',
  windowMs: 60 * 60_000,
  max: 5,
  key: (req) => `ip:${req.ip}`,
  message: 'Too many accounts created from this address. Try again later.',
})
