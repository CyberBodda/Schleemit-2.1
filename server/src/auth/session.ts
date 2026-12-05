import crypto from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'
import { prisma } from '../db.ts'

const COOKIE_NAME = 'session'
const SESSION_MS = 30 * 24 * 60 * 60 * 1000 // 30 days

// The database stores only a hash of the token. If the database ever leaked,
// the hashes could not be used as cookies.
function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

const baseCookieOptions = {
  httpOnly: true, // JavaScript in the page can't read it, so an injected script can't steal it
  sameSite: 'lax', // not sent along with requests started by other websites
  secure: process.env.NODE_ENV === 'production', // HTTPS only once deployed
  path: '/',
} as const

// Log a user in: remember a new random token in the database and give the browser a cookie
export async function startSession(res: Response, userId: string): Promise<void> {
  const token = crypto.randomBytes(32).toString('base64url')
  await prisma.session.create({
    data: { id: hashToken(token), userId, expiresAt: new Date(Date.now() + SESSION_MS) },
  })
  res.cookie(COOKIE_NAME, token, { ...baseCookieOptions, maxAge: SESSION_MS })
}

// Log out: forget the session on the server, so the old cookie is useless even if copied
export async function endSession(req: Request, res: Response): Promise<void> {
  const token: unknown = req.cookies?.[COOKIE_NAME]
  if (typeof token === 'string') {
    await prisma.session.deleteMany({ where: { id: hashToken(token) } })
  }
  res.clearCookie(COOKIE_NAME, baseCookieOptions)
}

// Runs on every request: if the cookie matches a live session, set req.user
export async function loadUser(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token: unknown = req.cookies?.[COOKIE_NAME]
  if (typeof token === 'string') {
    const session = await prisma.session.findUnique({
      where: { id: hashToken(token) },
      // Ask only for what we need, never the password hash
      include: { user: { select: { id: true, username: true } } },
    })
    if (session && session.expiresAt > new Date()) {
      req.user = session.user
    } else if (session) {
      await prisma.session.delete({ where: { id: session.id } }) // expired: tidy up
    }
  }
  next()
}

// Put this in front of a route that needs a logged-in user
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Log in to do that' })
    return
  }
  next()
}
