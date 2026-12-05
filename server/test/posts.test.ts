import { describe, expect, it } from 'vitest'
import { prisma } from '../src/db.ts'
import { anonymous, createPost, loginAs, makeCommunity } from './helpers.ts'

describe('POST /api/posts', () => {
  it('requires a login', async () => {
    await makeCommunity()
    const res = await anonymous().post('/api/posts').send({ subreddit: 'webdev', title: 'Hi' })
    expect(res.status).toBe(401)
    expect(await prisma.post.count()).toBe(0)
  })

  it('creates a post whose author is the logged-in user, with their upvote already on it', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const res = await browser.post('/api/posts').send({ subreddit: 'webdev', title: 'Hello', body: 'World' })

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({
      title: 'Hello',
      body: 'World',
      subreddit: 'webdev',
      author: 'alice',
      score: 1,
      userVote: 'up',
      commentCount: 0,
    })
    expect(typeof res.body.createdAt).toBe('number')
  })

  it('ignores an author sent by the browser: you cannot post as someone else', async () => {
    await makeCommunity()
    await prisma.user.create({ data: { username: 'victim' } })
    const { browser } = await loginAs('mallory')
    const res = await browser
      .post('/api/posts')
      .send({ subreddit: 'webdev', title: 'Forged', author: 'victim', authorId: 'victim', score: 9999 })

    expect(res.status).toBe(201)
    expect(res.body.author).toBe('mallory')
    expect(res.body.score).toBe(1) // and you cannot pick your own score either
  })

  it('trims whitespace, and the body is optional', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const res = await browser.post('/api/posts').send({ subreddit: 'webdev', title: '   padded   ' })
    expect(res.status).toBe(201)
    expect(res.body.title).toBe('padded')
    expect(res.body.body).toBeUndefined()
  })

  it.each([
    ['an empty title', { subreddit: 'webdev', title: '' }],
    ['a title of only spaces', { subreddit: 'webdev', title: '    ' }],
    ['a title over 300 characters', { subreddit: 'webdev', title: 'x'.repeat(301) }],
    ['a body over 10,000 characters', { subreddit: 'webdev', title: 'ok', body: 'x'.repeat(10_001) }],
    ['no community', { title: 'ok' }],
    ['a title that is not text', { subreddit: 'webdev', title: 42 }],
  ])('rejects %s with 400', async (_name, body) => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const res = await browser.post('/api/posts').send(body)
    expect(res.status).toBe(400)
    expect(await prisma.post.count()).toBe(0)
  })

  it('answers 404 for a community that does not exist', async () => {
    const { browser } = await loginAs('alice')
    const res = await browser.post('/api/posts').send({ subreddit: 'nowhere', title: 'Hi' })
    expect(res.status).toBe(404)
  })
})

describe('GET /api/posts/:id', () => {
  it('returns the post, and never anything secret about the author', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const { id } = await createPost(browser, 'Readable')

    const res = await anonymous().get(`/api/posts/${id}`)
    expect(res.status).toBe(200)
    expect(res.body.title).toBe('Readable')
    expect(res.body.userVote).toBeNull() // an anonymous viewer has no vote
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|session/i)
  })

  it('answers 404 for an unknown id', async () => {
    const res = await anonymous().get('/api/posts/does-not-exist')
    expect(res.status).toBe(404)
  })

  it('counts comments and replies, but not deleted ones', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const { id } = await createPost(browser)
    const first = await browser.post(`/api/posts/${id}/comments`).send({ body: 'one' })
    await browser.post(`/api/posts/${id}/comments`).send({ body: 'reply', parentId: first.body.id })
    expect((await anonymous().get(`/api/posts/${id}`)).body.commentCount).toBe(2)

    await browser.delete(`/api/comments/${first.body.id}`) // has a reply, so it becomes "[deleted]"
    expect((await anonymous().get(`/api/posts/${id}`)).body.commentCount).toBe(1)
  })
})

describe('PATCH /api/posts/:id', () => {
  it('lets the author edit the title and body, but not the community', async () => {
    await makeCommunity('webdev')
    await makeCommunity('reactjs')
    const { browser } = await loginAs('alice')
    const { id } = await createPost(browser, 'Old title')

    const res = await browser.patch(`/api/posts/${id}`).send({ title: 'New title', body: 'New body', subreddit: 'reactjs' })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ title: 'New title', body: 'New body', subreddit: 'webdev' })
  })

  it('clears the body when given an empty one', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const created = await browser.post('/api/posts').send({ subreddit: 'webdev', title: 'T', body: 'text' })
    const res = await browser.patch(`/api/posts/${created.body.id}`).send({ title: 'T', body: '' })
    expect(res.status).toBe(200)
    expect(res.body.body).toBeUndefined()
  })

  it("forbids editing someone else's post with 403, and changes nothing", async () => {
    await makeCommunity()
    const alice = await loginAs('alice')
    const bob = await loginAs('bob')
    const { id } = await createPost(alice.browser, 'Alice wrote this')

    const res = await bob.browser.patch(`/api/posts/${id}`).send({ title: 'Hacked' })
    expect(res.status).toBe(403)
    expect((await prisma.post.findUniqueOrThrow({ where: { id } })).title).toBe('Alice wrote this')
  })

  it('answers 401 when logged out, 404 for an unknown post, 400 for a bad title', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const { id } = await createPost(browser)

    expect((await anonymous().patch(`/api/posts/${id}`).send({ title: 'x' })).status).toBe(401)
    expect((await browser.patch('/api/posts/nope').send({ title: 'x' })).status).toBe(404)
    expect((await browser.patch(`/api/posts/${id}`).send({ title: '' })).status).toBe(400)
  })
})

describe('DELETE /api/posts/:id', () => {
  it('lets the author delete, and takes the votes and comments with it', async () => {
    await makeCommunity()
    const alice = await loginAs('alice')
    const bob = await loginAs('bob')
    const { id } = await createPost(alice.browser)
    await bob.browser.put(`/api/posts/${id}/vote`).send({ vote: 'up' })
    await bob.browser.post(`/api/posts/${id}/comments`).send({ body: 'nice' })

    const res = await alice.browser.delete(`/api/posts/${id}`)
    expect(res.status).toBe(204)
    expect((await anonymous().get(`/api/posts/${id}`)).status).toBe(404)
    expect(await prisma.postVote.count()).toBe(0)
    expect(await prisma.comment.count()).toBe(0)
  })

  it("forbids deleting someone else's post with 403, and the post survives", async () => {
    await makeCommunity()
    const alice = await loginAs('alice')
    const bob = await loginAs('bob')
    const { id } = await createPost(alice.browser)

    expect((await bob.browser.delete(`/api/posts/${id}`)).status).toBe(403)
    expect(await prisma.post.count()).toBe(1)
  })

  it('answers 401 when logged out and 404 for an unknown post', async () => {
    await makeCommunity()
    const { browser } = await loginAs('alice')
    const { id } = await createPost(browser)
    expect((await anonymous().delete(`/api/posts/${id}`)).status).toBe(401)
    expect((await browser.delete('/api/posts/nope')).status).toBe(404)
    expect(await prisma.post.count()).toBe(1)
  })
})
