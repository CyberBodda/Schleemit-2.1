import { describe, expect, it } from 'vitest'
import { cleanBlock, cleanLine } from '../src/sanitize.ts'
import { anonymous, createPost, loginAs, makeCommunity } from './helpers.ts'

describe('cleanLine', () => {
  it('collapses whitespace and line breaks into single spaces', () => {
    expect(cleanLine('  Hello \n\n  world\t!  ')).toBe('Hello world !')
  })
  it('removes NUL and control characters', () => {
    expect(cleanLine('a\u0000b\u0007c\u007fd')).toBe('abcd')
  })
  it('removes zero-width spaces and bidi overrides', () => {
    expect(cleanLine('pay​pal ‮gpj.exe')).toBe('paypal gpj.exe')
  })
  it('keeps emoji families, Arabic and Persian text intact', () => {
    const family = '👨‍👩‍👧' // uses zero-width joiners
    expect(cleanLine(family)).toBe(family)
    expect(cleanLine('مرحبا بالعالم')).toBe('مرحبا بالعالم')
    expect(cleanLine('می‌خواهم')).toBe('می‌خواهم') // zero-width non-joiner
  })
  it('stores one form of "é", whichever way it was typed', () => {
    expect(cleanLine('café')).toBe('café')
  })
  it('does NOT strip HTML: escaping happens when it is shown, not here', () => {
    expect(cleanLine('use <div> not <span>')).toBe('use <div> not <span>')
  })
})

describe('cleanBlock', () => {
  it('keeps paragraphs but limits blank lines and tidies line endings', () => {
    expect(cleanBlock('one  \r\ntwo\r\n\r\n\r\n\r\nthree\n')).toBe('one\ntwo\n\nthree')
  })
})

describe('sanitizing through the API', () => {
  it('turns a NUL byte in a post into clean text instead of a server error', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const res = await browser
      .post('/api/posts')
      .send({ subreddit: 'webdev', title: 'Hel\u0000lo\n  there', body: 'line\r\n\r\n\r\n\r\nend' })
    expect(res.status).toBe(201)
    expect(res.body.title).toBe('Hello there')
    expect(res.body.body).toBe('line\n\nend')
  })

  it('rejects a title that is empty once cleaned', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const res = await browser.post('/api/posts').send({ subreddit: 'webdev', title: '​ \u0000 ' })
    expect(res.status).toBe(400)
    expect(res.body.error).toBe('Title is required')
  })

  it('cleans comments too', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const post = await createPost(browser)
    const res = await browser.post(`/api/posts/${post.id}/comments`).send({ body: 'hi\u0000 there' })
    expect(res.status).toBe(201)
    expect(res.body.body).toBe('hi there')
  })

  it('stores HTML as plain text, untouched', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const res = await browser
      .post('/api/posts')
      .send({ subreddit: 'webdev', title: '<img src=x onerror=alert(1)>' })
    expect(res.body.title).toBe('<img src=x onerror=alert(1)>')
  })

  it('refuses %00 in the address with a 400, not a 500', async () => {
    expect((await anonymous().get('/api/posts/abc%00def')).status).toBe(400)
    expect((await anonymous().get('/api/posts?q=a%00b')).status).toBe(400)
  })

  it('treats % and _ in a search as plain characters', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    await createPost(browser, '100% sure')
    await createPost(browser, 'something else')
    const res = await anonymous().get('/api/posts').query({ q: '%' })
    expect(res.body.posts.map((p: { title: string }) => p.title)).toEqual(['100% sure'])
  })
})

describe('hardening', () => {
  it('answers malformed JSON with a clean 400', async () => {
    const res = await anonymous()
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"username": ')
    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/json/i)
    expect(res.text).not.toMatch(/at .*node_modules|SyntaxError/)
  })

  it('refuses a body over 100kb with 413', async () => {
    const res = await anonymous()
      .post('/api/auth/login')
      .send({ username: 'a', password: 'x'.repeat(200_000) })
    expect(res.status).toBe(413)
  })

  it('sends security headers and hides that we use Express', async () => {
    const res = await anonymous().get('/api/posts')
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['x-frame-options']).toBe('DENY')
    expect(res.headers['x-powered-by']).toBeUndefined()
  })
})
