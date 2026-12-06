import { Router, type Response } from 'express'
import { z } from 'zod'
import { requireAuth } from '../auth/session.ts'
import { prisma } from '../db.ts'
import { decodeCursor, feedQuerySchema, findFeedPage } from '../feed.ts'
import type { Prisma } from '../generated/prisma/client.ts'
import { multiLine, singleLine } from '../sanitize.ts'

export const postsRouter = Router()

// Load the author and community along with each post. For the author we select
// only the username, so the password hash never leaves the database.
const withNames = { author: { select: { username: true } }, community: true } as const
type PostWithNames = Prisma.PostGetPayload<{ include: typeof withNames }>

type UserVote = 'up' | 'down' | null

// Turn a database row into the shape the frontend's Post type expects.
// The viewer's own vote and the comment count are worked out by the caller.
function toApiPost(post: PostWithNames, userVote: UserVote, commentCount: number) {
  return {
    id: post.id,
    subreddit: post.community.name,
    title: post.title,
    body: post.body ?? undefined,
    author: post.author.username,
    score: post.score,
    userVote,
    commentCount,
    createdAt: post.createdAt.getTime(),
  }
}

// Add the viewer's own vote and the comment count to each post.
// The score needs no query: it is a stored column (see recalculatePostScore).
// Each lookup below is one grouped query for the whole list, not one per post.
async function withVotes(posts: PostWithNames[], viewerId: string | undefined) {
  const ids = posts.map((post) => post.id)

  // How many comments each post has (replies included): one grouped count
  const counts = await prisma.comment.groupBy({
    by: ['postId'],
    where: { postId: { in: ids }, deletedAt: null }, // "[deleted]" placeholders don't count
    _count: { _all: true },
  })
  const commentCounts = new Map<string, number>(counts.map((row) => [row.postId, row._count._all]))

  // The viewer's own votes, so the arrows can be highlighted. Anonymous: none.
  const mine = viewerId
    ? await prisma.postVote.findMany({ where: { userId: viewerId, postId: { in: ids } } })
    : []
  const myVotes = new Map<string, number>(mine.map((vote) => [vote.postId, vote.value]))

  return posts.map((post) => {
    const value = myVotes.get(post.id)
    const userVote = value === 1 ? 'up' : value === -1 ? 'down' : null
    return toApiPost(post, userVote, commentCounts.get(post.id) ?? 0)
  })
}

async function withVote(post: PostWithNames, viewerId: string | undefined) {
  const [result] = await withVotes([post], viewerId)
  return result!
}

// The post's score is the sum of its votes, and "hot" is built from the score. Both
// are stored on the post so the feed can sort and index by them (see feed.ts).
// A stored copy can drift from the truth if it is ever nudged ("+1") and a request
// fails or repeats. So we never nudge: after every change to the votes we
// RECOMPUTE both from post_votes, inside the same transaction as the change.
// The hot formula is Reddit's: log of the score, plus the post's age in 45000-second
// steps. It is written in the migration backfill too: keep the two in step.
async function recalculatePostScore(tx: Prisma.TransactionClient, postId: string) {
  await tx.$executeRaw`
    UPDATE posts p
    SET score = t.total,
        hot = sign(t.total::float8) * log(greatest(abs(t.total::float8), 1))
              + extract(epoch FROM p.created_at) / 45000.0
    FROM (SELECT COALESCE(SUM(value), 0)::int AS total FROM post_votes WHERE post_id = ${postId}) t
    WHERE p.id = ${postId}`
}

// The rules for each field, shared by creating and editing
const titleSchema = singleLine().pipe(
  z.string().min(1, 'Title is required').max(300, 'Title is too long'),
)
const bodySchema = multiLine().pipe(z.string().max(10_000, 'Body is too long'))

// What the browser must send to create a post
const createPostSchema = z.object({
  subreddit: singleLine().pipe(z.string().min(1, 'Choose a community')),
  title: titleSchema,
  body: bodySchema.optional(),
})

// What it may send to edit one. The community can't be changed afterwards.
const updatePostSchema = z.object({
  title: titleSchema,
  body: bodySchema.optional(),
})

// GET /posts: one page of the feed. The sort, the community, the search text and
// the page size all arrive in the address (?sort=top&community=webdev&q=react).
postsRouter.get('/', async (req, res) => {
  const query = feedQuerySchema.safeParse(req.query)
  if (!query.success) {
    res.status(400).json({ error: query.error.issues[0]?.message ?? 'Invalid query' })
    return
  }
  const cursor = query.data.cursor ? decodeCursor(query.data.cursor, query.data.sort) : null
  if (query.data.cursor && !cursor) {
    res.status(400).json({ error: 'Invalid cursor' })
    return
  }

  // Step 1: SQL decides WHICH posts, in what order. Step 2: Prisma loads them.
  const { ids, nextCursor } = await findFeedPage(query.data, cursor)
  const loaded = await prisma.post.findMany({ where: { id: { in: ids } }, include: withNames })
  const byId = new Map(loaded.map((post) => [post.id, post]))
  // findMany doesn't keep our order, so put the posts back in the SQL order
  const posts = ids.flatMap((id) => byId.get(id) ?? [])

  res.json({ posts: await withVotes(posts, req.user?.id), nextCursor })
})

// GET /posts/:id: one post. The :id part of the address arrives in req.params.
postsRouter.get('/:id', async (req, res) => {
  const post = await prisma.post.findUnique({
    where: { id: req.params.id },
    include: withNames,
  })
  if (!post) {
    res.status(404).json({ error: 'Post not found' })
    return
  }
  res.json(await withVote(post, req.user?.id))
})

// POST /posts: create a post. requireAuth answers 401 before our code runs if
// nobody is logged in.
postsRouter.post('/', requireAuth, async (req, res) => {
  const result = createPostSchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: result.error.issues[0]?.message ?? 'Invalid post' })
    return
  }
  const { subreddit, title, body } = result.data

  const community = await prisma.community.findUnique({ where: { name: subreddit } })
  if (!community) {
    res.status(404).json({ error: `There is no community called ${subreddit}` })
    return
  }

  // One transaction: the post, its first vote and its score succeed or fail together
  const post = await prisma.$transaction(async (tx) => {
    const created = await tx.post.create({
      data: {
        title,
        body: body || null,
        community: { connect: { id: community.id } },
        // The author is whoever is logged in. The browser can't choose it.
        author: { connect: { id: req.user!.id } },
        // Like Reddit, your own post starts with your upvote
        votes: { create: { value: 1, user: { connect: { id: req.user!.id } } } },
      },
    })
    await recalculatePostScore(tx, created.id)
    // Tell everyone who joined this community (except the author) about the new post
    const members = await tx.communityMember.findMany({
      where: { communityId: community.id, userId: { not: req.user!.id } },
      select: { userId: true },
    })
    if (members.length > 0) {
      await tx.notification.createMany({
        data: members.map((m) => ({
          type: 'new_post' as const,
          userId: m.userId,
          actorId: req.user!.id,
          postId: created.id,
        })),
      })
    }
    // Read it back so the response carries the freshly stored score
    return tx.post.findUniqueOrThrow({ where: { id: created.id }, include: withNames })
  })
  res.status(201).json(await withVote(post, req.user!.id))
})

// Look up a post and make sure it belongs to the logged-in user. If it doesn't
// exist or isn't theirs, this sends the error itself and returns null.
async function findOwnPost(id: string, userId: string, res: Response, action: 'edit' | 'delete') {
  const post = await prisma.post.findUnique({ where: { id } })
  if (!post) {
    res.status(404).json({ error: 'Post not found' })
    return null
  }
  // 401 means "I don't know who you are". This is 403: "I know who you are,
  // and you are not allowed". We compare ids, not names, and the id comes from
  // the session, so the browser has no way to pretend to be someone else.
  if (post.authorId !== userId) {
    res.status(403).json({ error: `You can only ${action} your own posts` })
    return null
  }
  return post
}

// PATCH /posts/:id: edit your own post
postsRouter.patch<{ id: string }>('/:id', requireAuth, async (req, res) => {
  const post = await findOwnPost(req.params.id, req.user!.id, res, 'edit')
  if (!post) return // the 404 or 403 has already been sent

  const result = updatePostSchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: result.error.issues[0]?.message ?? 'Invalid post' })
    return
  }
  const { title, body } = result.data

  // Only change the body if one was sent. An empty body clears it.
  const data: Prisma.PostUpdateInput = { title }
  if (body !== undefined) data.body = body || null

  const updated = await prisma.post.update({
    where: { id: post.id },
    data,
    include: withNames,
  })
  res.json(await withVote(updated, req.user!.id))
})

// DELETE /posts/:id: delete your own post
postsRouter.delete<{ id: string }>('/:id', requireAuth, async (req, res) => {
  const post = await findOwnPost(req.params.id, req.user!.id, res, 'delete')
  if (!post) return

  await prisma.post.delete({ where: { id: post.id } })
  res.status(204).end()
})

// What the browser sends to vote. null means "take my vote back".
const voteSchema = z.object({ vote: z.enum(['up', 'down']).nullable() })

// PUT /posts/:id/vote: set my vote on a post.
// PUT, not POST, because it SETS a state instead of "adding one more vote": sending
// the same request twice leaves the same result. That makes retries and double
// clicks harmless. The toggle logic (click up twice = remove) lives in the browser.
postsRouter.put<{ id: string }>('/:id/vote', requireAuth, async (req, res) => {
  const result = voteSchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: 'vote must be "up", "down" or null' })
    return
  }
  const { vote } = result.data
  const postId = req.params.id
  const userId = req.user!.id

  const score = await prisma.$transaction(async (tx) => {
    // Lock the post's row first. Two people voting at the same moment then take
    // turns, and the second one's recalculation sees the first one's vote.
    // Without the lock, both could add up the votes before seeing each other's and
    // the stored score would end up one short. An empty answer = no such post.
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM posts WHERE id = ${postId} FOR UPDATE`
    if (locked.length === 0) return null

    if (vote === null) {
      await tx.postVote.deleteMany({ where: { userId, postId } })
    } else {
      const value = vote === 'up' ? 1 : -1
      // upsert = insert, or if (user, post) already exists, update. The composite
      // primary key makes "already exists" a database fact, not a guess.
      await tx.postVote.upsert({
        where: { userId_postId: { userId, postId } },
        create: { userId, postId, value },
        update: { value },
      })
    }
    await recalculatePostScore(tx, postId)
    const updated = await tx.post.findUniqueOrThrow({ where: { id: postId }, select: { score: true } })
    return updated.score
  })

  if (score === null) {
    res.status(404).json({ error: 'Post not found' })
    return
  }
  res.json({ score, userVote: vote })
})
