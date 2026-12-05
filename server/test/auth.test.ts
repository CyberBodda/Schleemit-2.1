import { describe, expect, it } from 'vitest'
import { prisma } from '../src/db.ts'
import { anonymous, newBrowser } from './helpers.ts'

const credentials = { username: 'alice', password: 'correct-horse-battery' }

describe('POST /api/auth/signup', () => {
  it('creates the account, logs you in and returns the user without the password', async () => {
    const browser = newBrowser()
    const res = await browser.post('/api/auth/signup').send(credentials)

    expect(res.status).toBe(201)
    expect(res.body.user).toMatchObject({ username: 'alice' })
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i)

    // The same browser is now logged in
    const me = await browser.get('/api/auth/me')
    expect(me.body.user.username).toBe('alice')
  })

  it('stores a hash, never the password itself', async () => {
    await anonymous().post('/api/auth/signup').send(credentials)
    const user = await prisma.user.findUniqueOrThrow({ where: { username: 'alice' } })
    expect(user.passwordHash).toBeTruthy()
    expect(user.passwordHash).not.toContain(credentials.password)
    expect(user.passwordHash).toMatch(/^\$argon2id\$/)
  })

  it('sets a session cookie that page scripts cannot read', async () => {
    const res = await anonymous().post('/api/auth/signup').send(credentials)
    const cookie = res.headers['set-cookie']?.[0] ?? ''
    expect(cookie).toMatch(/^session=/)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Lax/i)
  })

  it('keeps only a hash of the session token in the database', async () => {
    const res = await anonymous().post('/api/auth/signup').send(credentials)
    const token = /session=([^;]+)/.exec(res.headers['set-cookie']?.[0] ?? '')?.[1]
    const session = await prisma.session.findFirstOrThrow()
    expect(token).toBeTruthy()
    expect(session.id).not.toBe(token) // a leaked database must not leak working cookies
  })

  it('treats usernames as case-insensitive', async () => {
    await anonymous().post('/api/auth/signup').send({ ...credentials, username: 'Alice' })
    const again = await anonymous().post('/api/auth/signup').send(credentials)
    expect(again.status).toBe(409)
    expect(again.body.error).toMatch(/taken/i)
  })

  it('rejects a taken username with 409', async () => {
    await anonymous().post('/api/auth/signup').send(credentials)
    const res = await anonymous().post('/api/auth/signup').send(credentials)
    expect(res.status).toBe(409)
  })

  it('lets only one of two simultaneous sign-ups for the same name win', async () => {
    const results = await Promise.all([
      anonymous().post('/api/auth/signup').send(credentials),
      anonymous().post('/api/auth/signup').send(credentials),
    ])
    expect(results.map((r) => r.status).sort()).toEqual([201, 409])
    expect(await prisma.user.count()).toBe(1)
  })

  it.each([
    ['a username that is too short', { username: 'ab', password: 'longenough1' }],
    ['a username that is too long', { username: 'a'.repeat(21), password: 'longenough1' }],
    ['a username with spaces or symbols', { username: 'bad name!', password: 'longenough1' }],
    ['a password under 8 characters', { username: 'alice', password: 'short' }],
    ['a password over 128 characters', { username: 'alice', password: 'x'.repeat(129) }],
    ['no body at all', {}],
    ['a password that is not text', { username: 'alice', password: 12345678 }],
  ])('rejects %s with 400 and creates nothing', async (_name, body) => {
    const res = await anonymous().post('/api/auth/signup').send(body)
    expect(res.status).toBe(400)
    expect(typeof res.body.error).toBe('string')
    expect(await prisma.user.count()).toBe(0)
  })
})

describe('POST /api/auth/login', () => {
  async function accountExists() {
    await anonymous().post('/api/auth/signup').send(credentials)
  }

  it('logs in with the right password', async () => {
    await accountExists()
    const browser = newBrowser()
    const res = await browser.post('/api/auth/login').send(credentials)
    expect(res.status).toBe(200)
    expect(res.body.user.username).toBe('alice')
    expect((await browser.get('/api/auth/me')).body.user.username).toBe('alice')
  })

  it('accepts the username in any letter case', async () => {
    await accountExists()
    const res = await anonymous().post('/api/auth/login').send({ ...credentials, username: 'ALICE' })
    expect(res.status).toBe(200)
  })

  it('gives the same answer for a wrong password and for an unknown user', async () => {
    await accountExists()
    const wrongPassword = await anonymous().post('/api/auth/login').send({ ...credentials, password: 'wrong-password' })
    const unknownUser = await anonymous().post('/api/auth/login').send({ username: 'nobody', password: 'whatever123' })

    // If these differed, an attacker could use the login form to find out who has an account
    expect(wrongPassword.status).toBe(401)
    expect(unknownUser.status).toBe(401)
    expect(wrongPassword.body).toEqual(unknownUser.body)
  })

  it('does not start a session when the login fails', async () => {
    await accountExists()
    const browser = newBrowser()
    await browser.post('/api/auth/login').send({ ...credentials, password: 'wrong-password' })
    expect((await browser.get('/api/auth/me')).body.user).toBeNull()
  })

  it('refuses the placeholder accounts that have no password (the seeded users)', async () => {
    await prisma.user.create({ data: { username: 'seeded' } })
    const res = await anonymous().post('/api/auth/login').send({ username: 'seeded', password: '' })
    expect(res.status).toBeGreaterThanOrEqual(400)
    const res2 = await anonymous().post('/api/auth/login').send({ username: 'seeded', password: 'anything123' })
    expect(res2.status).toBe(401)
  })

  it('rejects a missing username or password with 400', async () => {
    const res = await anonymous().post('/api/auth/login').send({ username: 'alice' })
    expect(res.status).toBe(400)
  })
})

describe('GET /api/auth/me', () => {
  it('says null when nobody is logged in', async () => {
    const res = await anonymous().get('/api/auth/me')
    expect(res.status).toBe(200)
    expect(res.body.user).toBeNull()
  })

  it('ignores a cookie that was made up', async () => {
    const res = await anonymous().get('/api/auth/me').set('Cookie', 'session=not-a-real-token')
    expect(res.body.user).toBeNull()
  })

  it('stops recognising a session once it has expired, and tidies it away', async () => {
    const browser = newBrowser()
    await browser.post('/api/auth/signup').send(credentials)
    await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } })

    expect((await browser.get('/api/auth/me')).body.user).toBeNull()
    expect(await prisma.session.count()).toBe(0)
  })
})

describe('POST /api/auth/logout', () => {
  it('ends the session on the server, so a copied cookie stops working too', async () => {
    const browser = newBrowser()
    const signup = await browser.post('/api/auth/signup').send(credentials)
    const stolenCookie = signup.headers['set-cookie']?.[0]?.split(';')[0] ?? ''

    const res = await browser.post('/api/auth/logout')
    expect(res.status).toBe(204)
    expect((await browser.get('/api/auth/me')).body.user).toBeNull()

    // Someone who copied the cookie before logout gets nothing from it
    const replay = await anonymous().get('/api/auth/me').set('Cookie', stolenCookie)
    expect(replay.body.user).toBeNull()
    expect(await prisma.session.count()).toBe(0)
  })

  it('is harmless when you were not logged in', async () => {
    const res = await anonymous().post('/api/auth/logout')
    expect(res.status).toBe(204)
  })

  it('only ends your own session, not other people\'s', async () => {
    const a = newBrowser()
    const b = newBrowser()
    await a.post('/api/auth/signup').send(credentials)
    await b.post('/api/auth/signup').send({ username: 'bob', password: 'another-long-one' })
    await a.post('/api/auth/logout')
    expect((await b.get('/api/auth/me')).body.user.username).toBe('bob')
  })
})
