import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '../src/db.ts'
import { anonymous, createPost, loginAs, makeCommunity, type Browser } from './helpers.ts'

type Who = Awaited<ReturnType<typeof loginAs>>
let alice: Who // writes the post
let bob: Who // comments
let postId: string

const comment = async (who: Who, body: string, parentId?: string, id = postId) => {
  const res = await who.browser.post(`/api/posts/${id}/comments`).send({ body, parentId })
  if (res.status !== 201) throw new Error(`comment failed: ${res.status} ${res.text}`)
  return res.body as { id: string }
}
const inbox = async (browser: Browser) => (await browser.get('/api/notifications')).body

beforeEach(async () => {
  await makeCommunity()
  alice = await loginAs('alice')
  bob = await loginAs('bob')
  postId = (await createPost(alice.browser, 'Hello world')).id
})

describe('who gets notified', () => {
  it('tells the post author when someone comments on their post', async () => {
    await comment(bob, 'Nice post!')
    const { items, unreadCount } = await inbox(alice.browser)
    expect(unreadCount).toBe(1)
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({
      type: 'new_comment',
      actor: 'bob',
      postId,
      postTitle: 'Hello world',
      snippet: 'Nice post!',
      read: false,
    })
  })

  it('tells the comment author when someone replies, not the post author', async () => {
    const first = await comment(bob, 'First!')
    const carol = await loginAs('carol')
    await comment(carol, 'Replying to bob', first.id)

    const bobs = await inbox(bob.browser)
    expect(bobs.items.map((n: { type: string }) => n.type)).toEqual(['reply'])
    expect(bobs.items[0]).toMatchObject({ actor: 'carol', snippet: 'Replying to bob' })

    // alice heard about bob's comment, but not about carol's reply
    const alices = await inbox(alice.browser)
    expect(alices.items.map((n: { actor: string }) => n.actor)).toEqual(['bob'])
  })

  it('never notifies you about your own actions', async () => {
    const mine = await comment(alice, 'Talking to myself')
    await comment(alice, 'Still me', mine.id)
    expect((await inbox(alice.browser)).items).toEqual([])
    expect(await prisma.notification.count()).toBe(0)
  })

  it('tells members of a community about a new post, but not the author or non-members', async () => {
    await prisma.communityMember.createMany({
      data: [
        { userId: alice.userId, communityId: (await prisma.community.findFirstOrThrow()).id },
        { userId: bob.userId, communityId: (await prisma.community.findFirstOrThrow()).id },
      ],
    })
    const carol = await loginAs('carol') // never joined

    const fresh = await createPost(alice.browser, 'Big news')
    const bobs = await inbox(bob.browser)
    expect(bobs.items[0]).toMatchObject({
      type: 'new_post',
      actor: 'alice',
      postId: fresh.id,
      postTitle: 'Big news',
      snippet: null,
    })
    expect((await inbox(alice.browser)).items).toEqual([]) // the author
    expect((await inbox(carol.browser)).items).toEqual([]) // not a member
  })

  it('lists newest first and shortens a long comment', async () => {
    await comment(bob, 'one')
    await comment(bob, 'x'.repeat(500))
    const { items } = await inbox(alice.browser)
    expect(items).toHaveLength(2)
    expect(items[0].snippet).toHaveLength(141) // 140 characters and the ellipsis
    expect(items[0].snippet.endsWith('…')).toBe(true)
    expect(items[1].snippet).toBe('one')
  })

  it('only shows your own notifications', async () => {
    await comment(bob, 'for alice')
    expect((await inbox(bob.browser)).items).toEqual([])
  })
})

describe('reading them', () => {
  it('counts unread, and marks one or all as read', async () => {
    await comment(bob, 'a')
    await comment(bob, 'b')
    await comment(bob, 'c')
    expect((await alice.browser.get('/api/notifications/unread-count')).body).toEqual({ count: 3 })

    const { items } = await inbox(alice.browser)
    expect((await alice.browser.put(`/api/notifications/${items[0].id}/read`)).status).toBe(204)
    expect((await alice.browser.get('/api/notifications/unread-count')).body).toEqual({ count: 2 })
    // Marking it again is harmless
    expect((await alice.browser.put(`/api/notifications/${items[0].id}/read`)).status).toBe(204)

    expect((await alice.browser.post('/api/notifications/read-all')).status).toBe(204)
    expect((await alice.browser.get('/api/notifications/unread-count')).body).toEqual({ count: 0 })
    const after = await inbox(alice.browser)
    expect(after.items).toHaveLength(3) // read ones stay in the list
    expect(after.items.every((n: { read: boolean }) => n.read)).toBe(true)
  })

  it("won't let you mark someone else's notification", async () => {
    await comment(bob, 'hi')
    const { items } = await inbox(alice.browser)
    expect((await bob.browser.put(`/api/notifications/${items[0].id}/read`)).status).toBe(404)
    expect((await inbox(alice.browser)).unreadCount).toBe(1)
  })

  it('answers 404 for an id that does not exist', async () => {
    expect((await alice.browser.put('/api/notifications/nope/read')).status).toBe(404)
  })

  it('read-all only touches your own', async () => {
    await comment(bob, 'for alice')
    await comment(alice, 'for bob', undefined) // alice comments on her own post: nothing
    await bob.browser.post('/api/notifications/read-all')
    expect((await inbox(alice.browser)).unreadCount).toBe(1)
  })

  it('needs a login', async () => {
    expect((await anonymous().get('/api/notifications')).status).toBe(401)
    expect((await anonymous().get('/api/notifications/unread-count')).status).toBe(401)
    expect((await anonymous().post('/api/notifications/read-all')).status).toBe(401)
    expect((await anonymous().put('/api/notifications/x/read')).status).toBe(401)
  })
})

describe('clean-up', () => {
  it('removes the notification when the comment is deleted', async () => {
    const c = await comment(bob, 'oops')
    await bob.browser.delete(`/api/comments/${c.id}`)
    expect((await inbox(alice.browser)).items).toEqual([])
  })

  it('removes them when the post is deleted', async () => {
    await comment(bob, 'hi')
    await alice.browser.delete(`/api/posts/${postId}`)
    expect(await prisma.notification.count()).toBe(0)
  })

  it('hides the text of a comment that was deleted but kept for its replies', async () => {
    const c = await comment(bob, 'secret')
    await comment(alice, 'a reply keeps it alive', c.id)
    await bob.browser.delete(`/api/comments/${c.id}`)
    const { items } = await inbox(alice.browser)
    // the notification about bob's comment survives, without the erased text
    expect(items.find((n: { actor: string }) => n.actor === 'bob')?.snippet).toBeNull()
  })
})
