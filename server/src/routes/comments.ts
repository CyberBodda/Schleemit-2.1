import { Router, type Response } from 'express'
import { z } from 'zod'
import { requireAuth } from '../auth/session.ts'
import { prisma } from '../db.ts'
import type { Prisma } from '../generated/prisma/client.ts'
import { multiLine } from '../sanitize.ts'

// Mounted at /api, so the paths below are written in full
export const commentsRouter = Router()

const voteOf = (value: number | undefined) => (value === 1 ? 'up' : value === -1 ? 'down' : null)

type CommentWithAuthor = Prisma.CommentGetPayload<{
  include: { author: { select: { username: true } } }
}>

// The shape the browser receives. A deleted comment keeps its place in the tree
// (its replies hang under it) but loses its text and author.
function toApiComment(c: CommentWithAuthor, score: number, userVote: 'up' | 'down' | null) {
  const deleted = c.deletedAt !== null
  return {
    id: c.id,
    parentId: c.parentId,
    author: deleted ? null : c.author.username,
    body: deleted ? null : c.body,
    deleted,
    edited: c.editedAt !== null,
    createdAt: c.createdAt.getTime(),
    score: deleted ? 0 : score,
    userVote: deleted ? null : userVote,
  }
}

const bodySchema = z.object({
  body: multiLine().pipe(
    z.string().min(1, 'Write something first').max(5_000, 'Comment is too long'),
  ),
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

  res.json(comments.map((c) => toApiComment(c, scores.get(c.id) ?? 0, voteOf(myVotes.get(c.id)))))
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

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true },
  })
  if (!post) {
    res.status(404).json({ error: 'Post not found' })
    return
  }
  // Who should hear about this: the author of the comment being replied to, or, for a
  // top-level comment, the author of the post. Never yourself.
  let notifyUserId = post.authorId
  if (parentId) {
    // The parent must exist AND be on this same post, or a reply could be
    // smuggled into a thread on a different post.
    const parent = await prisma.comment.findUnique({ where: { id: parentId } })
    if (!parent || parent.postId !== postId || parent.deletedAt) {
      res.status(404).json({ error: 'The comment you are replying to does not exist' })
      return
    }
    notifyUserId = parent.authorId
  }

  const comment = await prisma.comment.create({
    data: {
      body,
      post: { connect: { id: postId } },
      author: { connect: { id: userId } }, // from the session, never from the request
      ...(parentId ? { parent: { connect: { id: parentId } } } : {}),
      votes: { create: { value: 1, user: { connect: { id: userId } } } },
      // Written in the same database call as the comment, so one can't exist without the other
      ...(notifyUserId !== userId
        ? {
            notifications: {
              create: {
                type: parentId ? 'reply' : 'new_comment',
                user: { connect: { id: notifyUserId } },
                actor: { connect: { id: userId } },
                post: { connect: { id: postId } },
              },
            },
          }
        : {}),
    },
    include: { author: { select: { username: true } } },
  })
  res.status(201).json(toApiComment(comment, 1, 'up'))
})

const editSchema = z.object({ body: bodySchema.shape.body })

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

  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { deletedAt: true },
  })
  if (!comment || comment.deletedAt) {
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

// Find a comment and make sure it is the logged-in user's. Otherwise this sends
// the 404 or 403 itself and returns null. (Same pattern as findOwnPost.)
async function findOwnComment(id: string, userId: string, res: Response, action: 'edit' | 'delete') {
  const comment = await prisma.comment.findUnique({
    where: { id },
    include: { author: { select: { username: true } } },
  })
  // A deleted comment is treated as gone: nobody can edit or delete it again
  if (!comment || comment.deletedAt) {
    res.status(404).json({ error: 'Comment not found' })
    return null
  }
  if (comment.authorId !== userId) {
    res.status(403).json({ error: `You can only ${action} your own comments` })
    return null
  }
  return comment
}

// PATCH /comments/:id: edit your own comment
commentsRouter.patch<{ id: string }>('/comments/:id', requireAuth, async (req, res) => {
  const comment = await findOwnComment(req.params.id, req.user!.id, res, 'edit')
  if (!comment) return

  const result = editSchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: result.error.issues[0]?.message ?? 'Invalid comment' })
    return
  }

  const updated = await prisma.comment.update({
    where: { id: comment.id },
    data: { body: result.data.body, editedAt: new Date() },
    include: { author: { select: { username: true } } },
  })
  // Votes are untouched by an edit, so read the current score and my vote
  const total = await prisma.commentVote.aggregate({
    where: { commentId: comment.id },
    _sum: { value: true },
  })
  const mine = await prisma.commentVote.findUnique({
    where: { userId_commentId: { userId: req.user!.id, commentId: comment.id } },
  })
  res.json(toApiComment(updated, total._sum.value ?? 0, voteOf(mine?.value)))
})

// DELETE /comments/:id: delete your own comment.
// With replies under it: keep the row as "[deleted]" so the replies keep their place.
// Without replies: remove it for real, and also any "[deleted]" ancestors that
// were only still here to hold this one up.
commentsRouter.delete<{ id: string }>('/comments/:id', requireAuth, async (req, res) => {
  const comment = await findOwnComment(req.params.id, req.user!.id, res, 'delete')
  if (!comment) return

  const replyCount = await prisma.comment.count({ where: { parentId: comment.id } })
  if (replyCount > 0) {
    await prisma.comment.update({
      where: { id: comment.id },
      data: { deletedAt: new Date(), body: '' }, // the text is really erased, not just hidden
    })
    // Their votes mean nothing now
    await prisma.commentVote.deleteMany({ where: { commentId: comment.id } })
  } else {
    let id: string | null = comment.id
    while (id) {
      const row: { parentId: string | null } = await prisma.comment.delete({
        where: { id },
        select: { parentId: true },
      })
      id = null
      if (row.parentId) {
        const parent = await prisma.comment.findUnique({
          where: { id: row.parentId },
          include: { _count: { select: { replies: true } } },
        })
        // A "[deleted]" parent with nothing left under it has no reason to stay
        if (parent?.deletedAt && parent._count.replies === 0) id = parent.id
      }
    }
  }
  res.status(204).end()
})
