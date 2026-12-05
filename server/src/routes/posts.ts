import { Router, type Response } from 'express'
import { z } from 'zod'
import { requireAuth } from '../auth/session.ts'
import { prisma } from '../db.ts'
import type { Prisma } from '../generated/prisma/client.ts'

export const postsRouter = Router()

// Load the author and community along with each post. For the author we select
// only the username, so the password hash never leaves the database.
const withNames = { author: { select: { username: true } }, community: true } as const
type PostWithNames = Prisma.PostGetPayload<{ include: typeof withNames }>

type UserVote = 'up' | 'down' | null

// Turn a database row into the shape the frontend's Post type expects.
// The score and the viewer's own vote are worked out from post_votes by the caller.
function toApiPost(post: PostWithNames, score: number, userVote: UserVote, commentCount: number) {
  return {
    id: post.id,
    subreddit: post.community.name,
    title: post.title,
    body: post.body ?? undefined,
    author: post.author.username,
    score,
    userVote,
    commentCount,
    createdAt: post.createdAt.getTime(),
  }
}

// Score = the sum of every vote on the post (+1 and -1). We never store the score
// itself: a stored counter can drift out of sync, a sum over the votes can't.
// One grouped query covers the whole list, so it's 2 extra queries, not 1 per post.
async function withVotes(posts: PostWithNames[], viewerId: string | undefined) {
  const ids = posts.map((post) => post.id)
  const sums = await prisma.postVote.groupBy({
    by: ['postId'],
    where: { postId: { in: ids } },
    _sum: { value: true },
  })
  const scores = new Map<string, number>(sums.map((row) => [row.postId, row._sum.value ?? 0]))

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
    return toApiPost(post, scores.get(post.id) ?? 0, userVote, commentCounts.get(post.id) ?? 0)
  })
}

async function withVote(post: PostWithNames, viewerId: string | undefined) {
  const [result] = await withVotes([post], viewerId)
  return result!
}

// The rules for each field, shared by creating and editing
const titleSchema = z.string().trim().min(1, 'Title is required').max(300, 'Title is too long')
const bodySchema = z.string().trim().max(10_000, 'Body is too long')

// What the browser must send to create a post
const createPostSchema = z.object({
  subreddit: z.string().trim().min(1, 'Choose a community'),
  title: titleSchema,
  body: bodySchema.optional(),
})

// What it may send to edit one. The community can't be changed afterwards.
const updatePostSchema = z.object({
  title: titleSchema,
  body: bodySchema.optional(),
})

// GET /posts: every post, newest first
postsRouter.get('/', async (req, res) => {
  const posts = await prisma.post.findMany({
    orderBy: { createdAt: 'desc' },
    include: withNames,
  })
  res.json(await withVotes(posts, req.user?.id))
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

  const post = await prisma.post.create({
    data: {
      title,
      body: body || null,
      community: { connect: { id: community.id } },
      // The author is whoever is logged in. The browser can't choose it.
      author: { connect: { id: req.user!.id } },
      // Like Reddit, your own post starts with your upvote
      votes: { create: { value: 1, user: { connect: { id: req.user!.id } } } },
    },
    include: withNames,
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

  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } })
  if (!post) {
    res.status(404).json({ error: 'Post not found' })
    return
  }

  if (vote === null) {
    await prisma.postVote.deleteMany({ where: { userId, postId } })
  } else {
    const value = vote === 'up' ? 1 : -1
    // upsert = insert, or if (user, post) already exists, update. The composite
    // primary key makes "already exists" a database fact, not a guess.
    await prisma.postVote.upsert({
      where: { userId_postId: { userId, postId } },
      create: { userId, postId, value },
      update: { value },
    })
  }

  const total = await prisma.postVote.aggregate({ where: { postId }, _sum: { value: true } })
  res.json({ score: total._sum.value ?? 0, userVote: vote })
})
