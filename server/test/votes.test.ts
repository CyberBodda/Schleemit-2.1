import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '../src/db.ts'
import { anonymous, createPost, loginAs, makeCommunity } from './helpers.ts'

let alice: Awaited<ReturnType<typeof loginAs>>
let bob: Awaited<ReturnType<typeof loginAs>>
let postId: string

const vote = (who: typeof alice, value: unknown, id = postId) =>
  who.browser.put(`/api/posts/${id}/vote`).send({ vote: value })

// The stored score must always equal the real sum of the votes. That is the promise
// the whole fast-feed design rests on, so most tests below check it.
async function expectScoreMatchesVotes(id = postId) {
  const post = await prisma.post.findUniqueOrThrow({ where: { id } })
  const sum = await prisma.postVote.aggregate({ where: { postId: id }, _sum: { value: true } })
  expect(post.score).toBe(sum._sum.value ?? 0)
  return post
}

beforeEach(async () => {
  await makeCommunity()
  alice = await loginAs('alice')
  bob = await loginAs('bob')
  postId = (await createPost(alice.browser, 'Vote on me')).id // alice's own upvote: score 1
})

describe('PUT /api/posts/:id/vote', () => {
  it('upvotes, downvotes and clears, answering with the new score and your vote', async () => {
    expect((await vote(bob, 'up')).body).toEqual({ score: 2, userVote: 'up' })
    expect((await vote(bob, null)).body).toEqual({ score: 1, userVote: null })
    expect((await vote(bob, 'down')).body).toEqual({ score: 0, userVote: 'down' })
    await expectScoreMatchesVotes()
  })

  it('switching from up to down moves the score by 2, not 1', async () => {
    await vote(bob, 'up') // alice 1 + bob 1 = 2
    const res = await vote(bob, 'down') // alice 1 + bob -1 = 0
    expect(res.body.score).toBe(0)
    await expectScoreMatchesVotes()
  })

  it('is idempotent: sending the same vote again changes nothing', async () => {
    const first = await vote(bob, 'up')
    const second = await vote(bob, 'up')
    const third = await vote(bob, 'up')
    expect([second.body, third.body]).toEqual([first.body, first.body])
    expect(await prisma.postVote.count({ where: { postId, userId: bob.userId } })).toBe(1)
    await vote(bob, null)
    expect((await vote(bob, null)).body.score).toBe(1) // clearing twice is fine too
  })

  it('keeps exactly one vote per user per post, however many times they change their mind', async () => {
    for (const v of ['up', 'down', 'up', null, 'down', 'up']) await vote(bob, v)
    expect(await prisma.postVote.count({ where: { postId, userId: bob.userId } })).toBe(1)
    await expectScoreMatchesVotes()
  })

  it("never lets one user's vote count as another's", async () => {
    await vote(bob, 'down')
    const mine = await alice.browser.get(`/api/posts/${postId}`)
    const his = await bob.browser.get(`/api/posts/${postId}`)
    expect(mine.body.userVote).toBe('up') // alice's own auto-upvote, untouched
    expect(his.body.userVote).toBe('down')
    expect(mine.body.score).toBe(his.body.score)
  })

  it('requires a login', async () => {
    const res = await anonymous().put(`/api/posts/${postId}/vote`).send({ vote: 'up' })
    expect(res.status).toBe(401)
    await expectScoreMatchesVotes()
  })

  it.each([['sideways'], [1], [true], ['UP'], [undefined]])('rejects the vote %j with 400', async (value) => {
    const res = await vote(bob, value)
    expect(res.status).toBe(400)
    await expectScoreMatchesVotes()
  })

  it('answers 404 for a post that does not exist, and records nothing', async () => {
    const res = await vote(bob, 'up', 'no-such-post')
    expect(res.status).toBe(404)
    expect(await prisma.postVote.count()).toBe(1) // only alice's original
  })

  it('cannot be tricked into voting as someone else', async () => {
    const res = await bob.browser.put(`/api/posts/${postId}/vote`).send({ vote: 'down', userId: alice.userId, value: 100 })
    expect(res.body).toEqual({ score: 0, userVote: 'down' }) // alice's +1 and bob's -1
    expect(await prisma.postVote.findUniqueOrThrow({ where: { userId_postId: { userId: alice.userId, postId } } })).toMatchObject({ value: 1 })
  })

  it('moves the post up and down the "hot" ranking', async () => {
    // "hot" uses log10(|score|), so scores of -1, 0 and 1 are all worth exactly 0:
    // one vote can't change it. It takes a few voters to see it move.
    const crowd = await Promise.all(['h1', 'h2', 'h3'].map(loginAs))
    const hotNow = async () => (await prisma.post.findUniqueOrThrow({ where: { id: postId } })).hot

    const baseline = await hotNow() // score 1
    expect((await vote(bob, 'down')).body.score).toBe(0)
    expect(await hotNow()).toBe(baseline) // 1 and 0 are equally hot

    for (const v of crowd) await vote(v, 'up')
    await vote(bob, 'up') // score 5
    const popular = await hotNow()
    expect(popular).toBeGreaterThan(baseline)

    for (const v of [...crowd, bob]) await vote(v, 'down') // 1 - 4 = -3
    expect(await hotNow()).toBeLessThan(baseline)
  })
})

describe('many voters at once', () => {
  it('ends with the right score when 25 people vote at the same instant', async () => {
    const crowd = await Promise.all(Array.from({ length: 25 }, (_, i) => loginAs(`voter${i}`)))
    const results = await Promise.all(crowd.map((v) => vote(v, 'up')))

    expect(results.every((r) => r.status === 200)).toBe(true)
    const post = await expectScoreMatchesVotes()
    expect(post.score).toBe(26) // alice + 25
  })

  it('mixed ups and downs at once still add up', async () => {
    const crowd = await Promise.all(Array.from({ length: 20 }, (_, i) => loginAs(`mixed${i}`)))
    await Promise.all(crowd.map((v, i) => vote(v, i % 2 === 0 ? 'up' : 'down')))
    const post = await expectScoreMatchesVotes()
    expect(post.score).toBe(1) // alice +1, ten ups, ten downs
  })

  it('survives one user hammering the button: one row, consistent score', async () => {
    await Promise.all(['up', 'down', 'up', 'down', null, 'up', 'down', 'up'].map((v) => vote(bob, v)))
    expect(await prisma.postVote.count({ where: { postId, userId: bob.userId } })).toBeLessThanOrEqual(1)
    await expectScoreMatchesVotes()
  })
})

describe('database rules behind the votes', () => {
  it('refuses a vote value other than +1 or -1, even if the API were bypassed', async () => {
    await expect(prisma.postVote.create({ data: { userId: bob.userId, postId, value: 5 } })).rejects.toThrow()
    await expect(prisma.postVote.create({ data: { userId: bob.userId, postId, value: 0 } })).rejects.toThrow()
  })

  it('refuses a second vote row for the same user and post', async () => {
    await prisma.postVote.create({ data: { userId: bob.userId, postId, value: 1 } })
    await expect(prisma.postVote.create({ data: { userId: bob.userId, postId, value: -1 } })).rejects.toThrow()
  })

  it('removes the votes when the post is deleted', async () => {
    await vote(bob, 'up')
    await alice.browser.delete(`/api/posts/${postId}`)
    expect(await prisma.postVote.count()).toBe(0)
  })
})

describe('PUT /api/comments/:id/vote', () => {
  it('works like post voting, and the score matches the votes', async () => {
    const comment = await alice.browser.post(`/api/posts/${postId}/comments`).send({ body: 'hello' })
    const id = comment.body.id as string

    expect((await bob.browser.put(`/api/comments/${id}/vote`).send({ vote: 'down' })).body).toEqual({ score: 0, userVote: 'down' })
    expect((await bob.browser.put(`/api/comments/${id}/vote`).send({ vote: null })).body).toEqual({ score: 1, userVote: null })
    expect((await anonymous().put(`/api/comments/${id}/vote`).send({ vote: 'up' })).status).toBe(401)
    expect((await bob.browser.put(`/api/comments/${id}/vote`).send({ vote: 'x' })).status).toBe(400)
    expect((await bob.browser.put('/api/comments/nope/vote').send({ vote: 'up' })).status).toBe(404)
  })

  it('does not accept votes on a deleted comment', async () => {
    const comment = await alice.browser.post(`/api/posts/${postId}/comments`).send({ body: 'bye' })
    const reply = await bob.browser.post(`/api/posts/${postId}/comments`).send({ body: 'r', parentId: comment.body.id })
    void reply
    await alice.browser.delete(`/api/comments/${comment.body.id}`) // has a reply: becomes "[deleted]"
    const res = await bob.browser.put(`/api/comments/${comment.body.id}/vote`).send({ vote: 'up' })
    expect(res.status).toBe(404)
  })
})
