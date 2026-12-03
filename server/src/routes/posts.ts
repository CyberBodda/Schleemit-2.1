import { Router } from 'express'
import { prisma } from '../db.ts'

export const postsRouter = Router()

// GET /posts: every post, newest first
postsRouter.get('/', async (_req, res) => {
  const posts = await prisma.post.findMany({
    orderBy: { createdAt: 'desc' },
    include: { author: true, community: true },
  })

  // Turn database rows into the shape the frontend's Post type expects
  res.json(
    posts.map((post) => ({
      id: post.id,
      subreddit: post.community.name,
      title: post.title,
      body: post.body ?? undefined,
      author: post.author.username,
      score: 0, // Milestone 4: count the votes table
      commentCount: 0, // Milestone 4: count the comments table
      createdAt: post.createdAt.getTime(),
    })),
  )
})
