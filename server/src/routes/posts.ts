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

// Turn a database row into the shape the frontend's Post type expects
function toApiPost(post: PostWithNames) {
  return {
    id: post.id,
    subreddit: post.community.name,
    title: post.title,
    body: post.body ?? undefined,
    author: post.author.username,
    score: 0, // Milestone 4: count the votes table
    commentCount: 0, // Milestone 4: count the comments table
    createdAt: post.createdAt.getTime(),
  }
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
postsRouter.get('/', async (_req, res) => {
  const posts = await prisma.post.findMany({
    orderBy: { createdAt: 'desc' },
    include: withNames,
  })
  res.json(posts.map(toApiPost))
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
  res.json(toApiPost(post))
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
    },
    include: withNames,
  })
  res.status(201).json(toApiPost(post))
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
  res.json(toApiPost(updated))
})

// DELETE /posts/:id: delete your own post
postsRouter.delete<{ id: string }>('/:id', requireAuth, async (req, res) => {
  const post = await findOwnPost(req.params.id, req.user!.id, res, 'delete')
  if (!post) return

  await prisma.post.delete({ where: { id: post.id } })
  res.status(204).end()
})
