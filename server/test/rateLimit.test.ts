import express from 'express'
import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { rateLimit } from '../src/rateLimit.ts'
import { anonymous, loginAs } from './helpers.ts'

// A tiny app with ONE route and a limit of 3 per minute: easy to reason about
function tinyApp(max = 3) {
  const app = express()
  app.use(rateLimit({ name: 'tiny', windowMs: 60_000, max }))
  app.get('/', (_req, res) => void res.json({ ok: true }))
  return app
}

afterEach(() => vi.useRealTimers())

describe('rateLimit middleware', () => {
  it('lets requests through until the limit, then answers 429 with Retry-After', async () => {
    const app = tinyApp()
    for (let i = 0; i < 3; i++) expect((await request(app).get('/')).status).toBe(200)

    const blocked = await request(app).get('/')
    expect(blocked.status).toBe(429)
    expect(blocked.body.error).toMatch(/too many/i)
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
  })

  it('reports where the caller stands in RateLimit headers', async () => {
    const res = await request(tinyApp()).get('/')
    expect(res.headers['ratelimit-limit']).toBe('3')
    expect(res.headers['ratelimit-remaining']).toBe('2')
  })

  it('starts a fresh window once the old one has ended', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }) // fake the clock only, so Supertest still works
    const app = tinyApp(1)
    expect((await request(app).get('/')).status).toBe(200)
    expect((await request(app).get('/')).status).toBe(429)

    vi.setSystemTime(Date.now() + 61_000)
    expect((await request(app).get('/')).status).toBe(200)
  })
})

describe('limits on the real API', () => {
  it('blocks the 11th login attempt from one address, even with a wrong password', async () => {
    const attempt = () =>
      anonymous().post('/api/auth/login').send({ username: 'nobody', password: 'wrong-password' })
    for (let i = 0; i < 10; i++) expect((await attempt()).status).toBe(401)

    const res = await attempt()
    expect(res.status).toBe(429)
    expect(res.body.error).toMatch(/login attempts/i)
  })

  it('blocks the 6th signup from one address', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await anonymous()
        .post('/api/auth/signup')
        .send({ username: `user_${i}`, password: 'correct-horse-battery' })
      expect(res.status).toBe(201)
    }
    const res = await anonymous()
      .post('/api/auth/signup')
      .send({ username: 'user_5', password: 'correct-horse-battery' })
    expect(res.status).toBe(429)
  })

  it('limits writes per user, but never limits reading', async () => {
    const { browser } = await loginAs('alice')
    // Deleting a post that doesn't exist is a cheap write: 404, but it still counts
    for (let i = 0; i < 60; i++) {
      expect((await browser.delete('/api/posts/nope')).status).toBe(404)
    }
    expect((await browser.delete('/api/posts/nope')).status).toBe(429)

    // The same user can still read
    expect((await browser.get('/api/posts')).status).toBe(200)
  })

  it('counts each user separately', async () => {
    const alice = await loginAs('alice')
    const bob = await loginAs('bob')
    for (let i = 0; i < 61; i++) await alice.browser.delete('/api/posts/nope')
    expect((await alice.browser.delete('/api/posts/nope')).status).toBe(429)
    expect((await bob.browser.delete('/api/posts/nope')).status).toBe(404)
  })
})

describe('GET /api/health', () => {
  it('answers 200 and is never rate limited, so a host can poll it', async () => {
    for (let i = 0; i < 305; i++) {
      expect((await anonymous().get('/api/health')).status).toBe(200)
    }
    // ...and it did not use up the allowance for real requests
    expect((await anonymous().get('/api/posts')).status).toBe(200)
  })
})
