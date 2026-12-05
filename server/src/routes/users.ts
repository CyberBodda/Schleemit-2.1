import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.ts'
import { decodeCursor, encodeFeedCursor } from '../feed.ts'

export const usersRouter = Router()

// GET /users/:username: the numbers at the top of a profile page.
// Only public facts: never the password hash, never anything private.
usersRouter.get<{ username: string }>('/:username', async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { username: req.params.username },
    select: { id: true, username: true, createdAt: true },
  })
  if (!user) {
    res.status(404).json({ error: 'User not found' })
    return
  }

  // Both counts are answered from the (author_id, ...) indexes
  const [postCount, commentCount] = await Promise.all([
    prisma.post.count({ where: { authorId: user.id } }),
    prisma.comment.count({ where: { authorId: user.id, deletedAt: null } }), // "[deleted]" ones aren't theirs any more
  ])
  res.json({ username: user.username, createdAt: user.createdAt.getTime(), postCount, commentCount })
})

const commentsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
  cursor: z.string().optional(),
})

// GET /users/:username/comments: their comments, newest first, one page at a time,
// each with the post it was written on. Same cursor idea as the feed.
usersRouter.get<{ username: string }>('/:username/comments', async (req, res) => {
  const query = commentsQuerySchema.safeParse(req.query)
  if (!query.success) {
    res.status(400).json({ error: query.error.issues[0]?.message ?? 'Invalid query' })
    return
  }
  const { limit } = query.data
  const cursor = query.data.cursor ? decodeCursor(query.data.cursor, 'new') : null
  if (query.data.cursor && !cursor) {
    res.status(400).json({ error: 'Invalid cursor' })
    return
  }

  const user = await prisma.user.findUnique({
    where: { username: req.params.username },
    select: { id: true },
  })
  if (!user) {
    res.status(404).json({ error: 'User not found' })
    return
  }

  // Newest first; id breaks ties, exactly as in the feed. A deleted comment has no
  // text left, so it is not listed.
  const comments = await prisma.comment.findMany({
    where: {
      authorId: user.id,
      deletedAt: null,
      ...(cursor
        ? {
            OR: [
              { createdAt: { lt: new Date(cursor.t + 'Z') } },
              { createdAt: new Date(cursor.t + 'Z'), id: { lt: cursor.id } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    include: { post: { select: { id: true, title: true, community: { select: { name: true } } } } },
  })

  const page = comments.slice(0, limit)
  const last = page[page.length - 1]
  const nextCursor =
    comments.length > limit && last
      ? encodeFeedCursor({ t: last.createdAt.toISOString().slice(0, 23), id: last.id })
      : null

  // Score of each comment: one grouped query for the page
  const sums = await prisma.commentVote.groupBy({
    by: ['commentId'],
    where: { commentId: { in: page.map((c) => c.id) } },
    _sum: { value: true },
  })
  const scores = new Map<string, number>(sums.map((row) => [row.commentId, row._sum.value ?? 0]))

  res.json({
    comments: page.map((c) => ({
      id: c.id,
      body: c.body,
      createdAt: c.createdAt.getTime(),
      edited: c.editedAt !== null,
      score: scores.get(c.id) ?? 0,
      post: { id: c.post.id, title: c.post.title, subreddit: c.post.community.name },
    })),
    nextCursor,
  })
})
