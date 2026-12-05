import { Router } from 'express'
import { z } from 'zod'
import { requireAuth } from '../auth/session.ts'
import { prisma } from '../db.ts'

// Mounted at /api, so the paths below are written in full
export const commentsRouter = Router()

const voteOf = (value: number | undefined) => (value === 1 ? 'up' : value === -1 ? 'down' : null)

const bodySchema = z.object({
  body: z.string().trim().min(1, 'Write something first').max(5_000, 'Comment is too long'),
  // null/missing = a top-level comment; an id = a reply to that comment
  parentId: z.string().nullish(),
})

// GET /posts/:id/comments: every comment on a post as a FLAT list. Each one knows
// its parentId, and the browser stitches them into a tree. One query instead of
// one per level of replies, and it works however deep the thread goes.
commentsRouter.get<{ id: string }>('/posts/:id/comments', async (req, res) => {
  const postId = req.params.id
  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } })
  if (!post) {
    res.status(404).json({ error: 'Post not found' })
    return
  }

  const comments = await prisma.comment.findMany({
    where: { postId },
    orderBy: { createdAt: 'asc' },
    include: { author: { select: { username: true } } },
  })
  const ids = comments.map((c) => c.id)

  const sums = await prisma.commentVote.groupBy({
    by: ['commentId'],
    where: { commentId: { in: ids } },
    _sum: { value: true },
  })
  const scores = new Map<string, number>(sums.map((row) => [row.commentId, row._sum.value ?? 0]))

  const viewerId = req.user?.id
  const mine = viewerId
    ? await prisma.commentVote.findMany({ where: { userId: viewerId, commentId: { in: ids } } })
    : []
  const myVotes = new Map<string, number>(mine.map((v) => [v.commentId, v.value]))

  res.json(
    comments.map((c) => ({
      id: c.id,
      parentId: c.parentId,
      author: c.author.username,
      body: c.body,
      createdAt: c.createdAt.getTime(),
      score: scores.get(c.id) ?? 0,
      userVote: voteOf(myVotes.get(c.id)),
    })),
  )
})

// POST /posts/:id/comments: write a comment or a reply
commentsRouter.post<{ id: string }>('/posts/:id/comments', requireAuth, async (req, res) => {
  const result = bodySchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: result.error.issues[0]?.message ?? 'Invalid comment' })
    return
  }
  const { body, parentId } = result.data
  const postId = req.params.id
  const userId = req.user!.id

  const post = await prisma.post.findUnique({ where: { id: postId }, select: { id: true } })
  if (!post) {
    res.status(404).json({ error: 'Post not found' })
    return
  }
  if (parentId) {
    // The parent must exist AND be on this same post, or a reply could be
    // smuggled into a thread on a different post.
    const parent = await prisma.comment.findUnique({ where: { id: parentId } })
    if (!parent || parent.postId !== postId) {
      res.status(404).json({ error: 'The comment you are replying to does not exist' })
      return
    }
  }

  const comment = await prisma.comment.create({
    data: {
      body,
      post: { connect: { id: postId } },
      author: { connect: { id: userId } }, // from the session, never from the request
      ...(parentId ? { parent: { connect: { id: parentId } } } : {}),
      votes: { create: { value: 1, user: { connect: { id: userId } } } },
    },
    include: { author: { select: { username: true } } },
  })
  res.status(201).json({
    id: comment.id,
    parentId: comment.parentId,
    author: comment.author.username,
    body: comment.body,
    createdAt: comment.createdAt.getTime(),
    score: 1,
    userVote: 'up',
  })
})

const voteSchema = z.object({ vote: z.enum(['up', 'down']).nullable() })

// PUT /comments/:id/vote: same idea as voting on a post
commentsRouter.put<{ id: string }>('/comments/:id/vote', requireAuth, async (req, res) => {
  const result = voteSchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: 'vote must be "up", "down" or null' })
    return
  }
  const { vote } = result.data
  const commentId = req.params.id
  const userId = req.user!.id

  const comment = await prisma.comment.findUnique({ where: { id: commentId }, select: { id: true } })
  if (!comment) {
    res.status(404).json({ error: 'Comment not found' })
    return
  }

  if (vote === null) {
    await prisma.commentVote.deleteMany({ where: { userId, commentId } })
  } else {
    const value = vote === 'up' ? 1 : -1
    await prisma.commentVote.upsert({
      where: { userId_commentId: { userId, commentId } },
      create: { userId, commentId, value },
      update: { value },
    })
  }

  const total = await prisma.commentVote.aggregate({ where: { commentId }, _sum: { value: true } })
  res.json({ score: total._sum.value ?? 0, userVote: vote })
})
