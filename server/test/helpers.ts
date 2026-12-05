import crypto from 'node:crypto'
import request from 'supertest'
import { app } from '../src/app.ts'
import { prisma } from '../src/db.ts'

// A fake browser: Supertest's "agent" remembers cookies between requests, like a real one
export type Browser = ReturnType<typeof request.agent>
export const newBrowser = (): Browser => request.agent(app)
export const anonymous = () => request(app)

// A browser that is logged in as `username`. It does NOT go through /signup (hashing
// a password is slow on purpose, and the auth tests already cover that). It creates
// the user and a real session row in the database, then hands the browser the cookie,
// so every request still passes through the real loadUser / requireAuth code.
export async function loginAs(username: string): Promise<{ browser: Browser; userId: string }> {
  const user = await prisma.user.create({ data: { username } })
  const token = crypto.randomBytes(32).toString('base64url')
  await prisma.session.create({
    data: {
      id: crypto.createHash('sha256').update(token).digest('hex'),
      userId: user.id,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  })
  // .set() makes the agent send this header on every request it makes
  const browser = newBrowser().set('Cookie', `session=${token}`)
  return { browser, userId: user.id }
}

export const makeCommunity = (name = 'webdev') => prisma.community.create({ data: { name } })

// Create a post as `browser`'s user, through the real endpoint
export async function createPost(browser: Browser, title = 'A post', community = 'webdev') {
  const res = await browser.post('/api/posts').send({ subreddit: community, title })
  if (res.status !== 201) throw new Error(`createPost failed: ${res.status} ${res.text}`)
  return res.body as { id: string; score: number; userVote: 'up' | 'down' | null }
}
