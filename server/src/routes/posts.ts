import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../db.ts'
import type { Prisma } from '../generated/prisma/client.ts'

export const postsRouter = Router()

// Load the author and community rows along with each post
const withNames = { author: true, community: true } as const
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

// Everyone posts as this user until we add accounts in Milestone 3
const PLACEHOLDER_USERNAME = 'you'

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

// POST /posts: create a post
postsRouter.post('/', async (req, res) => {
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
      author: {
        connectOrCreate: {
          where: { username: PLACEHOLDER_USERNAME },
          create: { username: PLACEHOLDER_USERNAME },
        },
      },
    },
    include: withNames,
  })
  res.status(201).json(toApiPost(post))
})
