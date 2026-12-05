import { Router } from 'express'
import { z } from 'zod'
import { hashPassword, verifyPassword } from '../auth/password.ts'
import { endSession, startSession } from '../auth/session.ts'
import { prisma } from '../db.ts'
import { loginLimiter, signupLimiter } from '../rateLimit.ts'

export const authRouter = Router()

const signupSchema = z.object({
  // Usernames are stored in lowercase, so "Alice" and "alice" are the same person
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Username must be at least 3 characters')
    .max(20, 'Username must be at most 20 characters')
    .regex(/^[a-z0-9_]+$/, 'Username can only use letters, numbers and underscores'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
})

// Logging in is looser: we don't judge the format, we just check the answer
const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1),
  password: z.string().min(1).max(128),
})

// Postgres error code for "that value must be unique and it already exists"
function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}

// POST /api/auth/signup
authRouter.post('/signup', signupLimiter, async (req, res) => {
  const result = signupSchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: result.error.issues[0]?.message ?? 'Invalid sign up' })
    return
  }
  const { username, password } = result.data

  try {
    const user = await prisma.user.create({
      data: { username, passwordHash: await hashPassword(password) },
      select: { id: true, username: true }, // never send the hash back
    })
    await startSession(res, user.id) // signing up also logs you in
    res.status(201).json({ user })
  } catch (error) {
    // We don't check "is it taken?" first, because two people could sign up at the
    // same moment. The database's unique rule is the one that can't be raced.
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: 'That username is taken' })
      return
    }
    throw error
  }
})

// POST /api/auth/login
authRouter.post('/login', loginLimiter, async (req, res) => {
  const result = loginSchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: 'Enter your username and password' })
    return
  }
  const { username, password } = result.data

  const user = await prisma.user.findUnique({ where: { username } })
  // Always check a hash, even for an unknown user, and give one answer for both
  // mistakes. Otherwise an attacker could find out which usernames exist.
  const passwordOk = await verifyPassword(user?.passwordHash ?? null, password)
  if (!user || !passwordOk) {
    res.status(401).json({ error: 'Wrong username or password' })
    return
  }

  await startSession(res, user.id)
  res.json({ user: { id: user.id, username: user.username } })
})

// POST /api/auth/logout
authRouter.post('/logout', async (req, res) => {
  await endSession(req, res)
  res.status(204).end()
})

// GET /api/auth/me: who am I? React asks this when the page loads.
authRouter.get('/me', (req, res) => {
  res.json({ user: req.user ?? null })
})
