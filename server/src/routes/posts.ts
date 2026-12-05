import { Router } from 'express'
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

// What the browser must send to create a post
const createPostSchema = z.object({
  subreddit: z.string().trim().min(1, 'Choose a community'),
  title: z.string().trim().min(1, 'Title is required').max(300, 'Title is too long'),
  body: z.string().trim().max(10_000, 'Body is too long').optional(),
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
