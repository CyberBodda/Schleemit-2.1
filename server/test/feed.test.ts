import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '../src/db.ts'
import { anonymous, createPost, loginAs, makeCommunity, type Browser } from './helpers.ts'

interface FeedPost {
  id: string
  title: string
  subreddit: string
  author: string
  score: number
  userVote: 'up' | 'down' | null
  createdAt: number
}
interface Feed {
  posts: FeedPost[]
  nextCursor: string | null
}

const feed = async (query = '', browser?: Browser): Promise<Feed> => {
  const res = await (browser ?? anonymous()).get(`/api/posts?${query}`)
  expect(res.status).toBe(200)
  return res.body
}
const titles = (f: Feed) => f.posts.map((p) => p.title)

// Follow nextCursor until the feed runs out, returning every post in order
async function walk(query: string, browser?: Browser): Promise<FeedPost[]> {
  const all: FeedPost[] = []
  let cursor: string | null = null
  for (let i = 0; i < 50; i++) {
    const page: Feed = await feed(`${query}${cursor ? `&cursor=${cursor}` : ''}`, browser)
    all.push(...page.posts)
    cursor = page.nextCursor
    if (!cursor) return all
  }
  throw new Error('the feed never ended')
}

// Give a post a creation time, then make the server recompute hot (it depends on the
// age). Re-sending the author's own vote does exactly that.
async function backdate(browser: Browser, postId: string, hoursAgo: number) {
  await prisma.post.update({ where: { id: postId }, data: { createdAt: new Date(Date.now() - hoursAgo * 3_600_000) } })
  await browser.put(`/api/posts/${postId}/vote`).send({ vote: 'up' })
}

let author: Awaited<ReturnType<typeof loginAs>>
beforeEach(async () => {
  await makeCommunity('webdev')
  author = await loginAs('author')
})

describe('sorting', () => {
  it('"new" is newest first, and equal timestamps are broken by id so the order is stable', async () => {
    // Many posts with the SAME timestamp: without a tie-break their order is arbitrary
    // and paging through them would skip or repeat posts.
    const same = new Date('2026-01-01T10:00:00.000Z')
    for (let i = 0; i < 15; i++) {
      const { id } = await createPost(author.browser, `tied ${i}`)
      await prisma.post.update({ where: { id }, data: { createdAt: same } })
    }
    const { id: newest } = await createPost(author.browser, 'newest')

    const all = (await feed('sort=new&limit=50')).posts
    expect(all[0]?.id).toBe(newest)
    const tiedIds = all.slice(1).map((p) => p.id)
    expect(tiedIds).toEqual([...tiedIds].sort().reverse()) // id DESC among equals

    // and paging through the tied block in small pages loses and repeats nothing
    const paged = (await walk('sort=new&limit=4')).map((p) => p.id)
    expect(paged).toEqual(all.map((p) => p.id))
  })

  it('"top" is highest score first, negatives last', async () => {
    const voters = await Promise.all(['v1', 'v2', 'v3'].map(loginAs))
    const low = await createPost(author.browser, 'low') // score 1
    const mid = await createPost(author.browser, 'mid')
    const high = await createPost(author.browser, 'high')
    const bad = await createPost(author.browser, 'bad')
    for (const v of voters) await v.browser.put(`/api/posts/${high.id}/vote`).send({ vote: 'up' }) // 4
    await voters[0]!.browser.put(`/api/posts/${mid.id}/vote`).send({ vote: 'up' }) // 2
    for (const v of voters) await v.browser.put(`/api/posts/${bad.id}/vote`).send({ vote: 'down' }) // -2
    void low

    const result = await feed('sort=top')
    expect(titles(result)).toEqual(['high', 'mid', 'low', 'bad'])
    expect(result.posts.map((p) => p.score)).toEqual([4, 2, 1, -2])
  })

  it('"hot" rewards recent posts, but a much higher score can beat a newer post', async () => {
    const voters = await Promise.all(Array.from({ length: 10 }, (_, i) => loginAs(`v${i}`)))
    await createPost(author.browser, 'fresh, score 1')
    const stale = await createPost(author.browser, 'stale, score 1')
    const popular = await createPost(author.browser, 'popular, 12h old, score 11')
    for (const v of voters) await v.browser.put(`/api/posts/${popular.id}/vote`).send({ vote: 'up' })
    await backdate(author.browser, stale.id, 14)
    await backdate(author.browser, popular.id, 12)

    // log10(11) is worth about 11 hours of age (45000 s per step), so popular edges out fresh
    expect(titles(await feed('sort=hot'))).toEqual([
      'popular, 12h old, score 11',
      'fresh, score 1',
      'stale, score 1',
    ])
  })

  it('"hot" puts a heavily downvoted post below an equally old neutral one', async () => {
    // (a score of -1, 0 or 1 is worth the same in "hot", so it takes real downvotes)
    const voters = await Promise.all(['v1', 'v2', 'v3'].map(loginAs))
    await createPost(author.browser, 'neutral')
    const hated = await createPost(author.browser, 'hated') // created AFTER, so it would win a time tie-break
    for (const v of voters) await v.browser.put(`/api/posts/${hated.id}/vote`).send({ vote: 'down' }) // 1 - 3 = -2

    const result = await feed('sort=hot')
    expect(titles(result)).toEqual(['neutral', 'hated'])
    expect(result.posts[1]?.score).toBe(-2)
  })

  it('defaults to "hot" when no sort is given', async () => {
    await createPost(author.browser, 'only')
    expect(titles(await feed())).toEqual(['only'])
  })
})

describe('paging with cursors', () => {
  beforeEach(async () => {
    const voters = await Promise.all(['p1', 'p2', 'p3'].map(loginAs))
    for (let i = 0; i < 11; i++) {
      const { id } = await createPost(author.browser, `post ${i}`)
      // some ties on time, some on score, so the tie-breakers really get used
      await prisma.post.update({ where: { id }, data: { createdAt: new Date(Date.UTC(2026, 0, 1, 10 - Math.floor(i / 3))) } })
      for (const v of voters.slice(0, i % 4)) await v.browser.put(`/api/posts/${id}/vote`).send({ vote: 'up' })
      await author.browser.put(`/api/posts/${id}/vote`).send({ vote: 'up' }) // recompute hot after the date change
    }
  })

  it.each(['new', 'top', 'hot'])('walking "%s" in pages of 3 gives exactly the one-request order', async (sort) => {
    const whole = (await feed(`sort=${sort}&limit=50`)).posts.map((p) => p.id)
    const paged = (await walk(`sort=${sort}&limit=3`)).map((p) => p.id)

    expect(whole).toHaveLength(11)
    expect(paged).toEqual(whole)
    expect(new Set(paged).size).toBe(11) // nothing repeated, nothing skipped
  })

  it('gives a next cursor only while there is more, and none on the last page', async () => {
    const first = await feed('sort=new&limit=5')
    expect(first.posts).toHaveLength(5)
    expect(first.nextCursor).toBeTruthy()

    const exact = await feed('sort=new&limit=11') // exactly everything: no phantom empty page
    expect(exact.posts).toHaveLength(11)
    expect(exact.nextCursor).toBeNull()

    const last = await feed(`sort=new&limit=5&cursor=${(await feed('sort=new&limit=10')).nextCursor}`)
    expect(last.posts).toHaveLength(1)
    expect(last.nextCursor).toBeNull()
  })

  it('does not repeat or shift posts when a new post arrives between pages', async () => {
    const page1 = await feed('sort=new&limit=4')
    await createPost(author.browser, 'arrived late') // newer than everything: it belongs BEFORE the cursor
    const page2 = await feed(`sort=new&limit=4&cursor=${page1.nextCursor}`)

    const seen = new Set(page1.posts.map((p) => p.id))
    expect(page2.posts.every((p) => !seen.has(p.id))).toBe(true)
    expect(titles(page2)).not.toContain('arrived late')
    expect(page2.posts).toHaveLength(4)
  })

  it('uses the default page size of 10', async () => {
    expect((await feed('sort=new')).posts).toHaveLength(10)
  })

  it.each([
    ['limit=0'],
    ['limit=51'],
    ['limit=abc'],
    ['limit=-1'],
    ['sort=sideways'],
    ['cursor=garbage'],
    ['cursor=' + Buffer.from('{"nope":1}').toString('base64url')],
  ])('rejects the bad query "%s" with 400', async (query) => {
    const res = await anonymous().get(`/api/posts?${query}`)
    expect(res.status).toBe(400)
  })

  it('rejects a cursor from "new" used on "top" (it lacks the score)', async () => {
    const { nextCursor } = await feed('sort=new&limit=3')
    const res = await anonymous().get(`/api/posts?sort=top&cursor=${nextCursor}`)
    expect(res.status).toBe(400)
  })
})

describe('search and filters', () => {
  beforeEach(async () => {
    await makeCommunity('reactjs')
    await createPost(author.browser, 'Learning React hooks', 'reactjs')
    await createPost(author.browser, 'Tailwind tips', 'webdev')
    await createPost(author.browser, '100% coverage is a trap', 'webdev')
    await createPost(author.browser, 'snake_case versus camelCase', 'webdev')
  })

  it('finds titles case-insensitively, anywhere in the title', async () => {
    expect(titles(await feed('q=react'))).toEqual(['Learning React hooks'])
    expect(titles(await feed('q=HOOKS'))).toEqual(['Learning React hooks'])
    expect(titles(await feed('q=ing%20re'))).toEqual(['Learning React hooks'])
  })

  it('treats % and _ as ordinary characters, not wildcards', async () => {
    expect(titles(await feed('q=%25'))).toEqual(['100% coverage is a trap'])
    expect(titles(await feed('q=_'))).toEqual(['snake_case versus camelCase'])
    expect(titles(await feed('q=%25%25'))).toEqual([]) // "%%" is not in any title
  })

  it('returns an empty list, not an error, when nothing matches', async () => {
    expect(await feed('q=zzzzzz')).toEqual({ posts: [], nextCursor: null })
  })

  it('is not fooled by SQL in the search text', async () => {
    const res = await anonymous().get('/api/posts').query({ q: "'; DROP TABLE posts; --" })
    expect(res.status).toBe(200)
    expect(res.body.posts).toEqual([])
    expect(await prisma.post.count()).toBe(4)
  })

  it('filters by community, and combines with search', async () => {
    expect(titles(await feed('community=reactjs'))).toEqual(['Learning React hooks'])
    expect((await feed('community=webdev&limit=50')).posts).toHaveLength(3)
    expect(titles(await feed('community=webdev&q=react'))).toEqual([])
    expect(await feed('community=ghost')).toEqual({ posts: [], nextCursor: null })
  })

  it("filters by author, which is what a profile page shows", async () => {
    const other = await loginAs('other')
    await createPost(other.browser, 'By someone else')
    expect(titles(await feed('author=other'))).toEqual(['By someone else'])
    expect((await feed('author=author&limit=50')).posts).toHaveLength(4)
    expect((await feed('author=nobody')).posts).toEqual([])
  })

  it('pages search results too', async () => {
    const posts = await walk('q=a&limit=1')
    expect(posts.length).toBeGreaterThan(1)
    expect(new Set(posts.map((p) => p.id)).size).toBe(posts.length)
  })
})

describe('what each viewer sees', () => {
  it("shows your own vote on each post, and nobody else's", async () => {
    const alice = await loginAs('alice')
    const bob = await loginAs('bob')
    const { id } = await createPost(alice.browser, 'Contested')
    await bob.browser.put(`/api/posts/${id}/vote`).send({ vote: 'down' })

    expect((await feed('', alice.browser)).posts[0]?.userVote).toBe('up')
    expect((await feed('', bob.browser)).posts[0]?.userVote).toBe('down')
    expect((await feed('')).posts[0]?.userVote).toBeNull()
    expect((await feed('', bob.browser)).posts[0]?.score).toBe(0) // the score is the same for all
  })
})
