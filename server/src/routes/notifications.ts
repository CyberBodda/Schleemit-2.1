import { Router } from 'express'
import { requireAuth } from '../auth/session.ts'
import { prisma } from '../db.ts'

// Mounted at /api/notifications. Everything here is about the logged-in user's own
// notifications, and the user id always comes from the session, never from the request.
export const notificationsRouter = Router()
notificationsRouter.use(requireAuth)

const LIST_SIZE = 30
const SNIPPET_LENGTH = 140

const snippetOf = (body: string) =>
  body.length > SNIPPET_LENGTH ? `${body.slice(0, SNIPPET_LENGTH).trimEnd()}…` : body

// GET /notifications: the newest 30, and how many unread there are in total
notificationsRouter.get('/', async (req, res) => {
  const userId = req.user!.id
  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: LIST_SIZE,
      include: {
        actor: { select: { username: true } },
        post: { select: { title: true } },
        comment: { select: { body: true, deletedAt: true } },
      },
    }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ])
  res.json({
    unreadCount,
    items: rows.map((n) => ({
      id: n.id,
      type: n.type,
      actor: n.actor.username,
      postId: n.postId,
      postTitle: n.post.title,
      // A comment deleted after the fact keeps no text
      snippet: n.comment && !n.comment.deletedAt ? snippetOf(n.comment.body) : null,
      read: n.readAt !== null,
      createdAt: n.createdAt.getTime(),
    })),
  })
})

// GET /notifications/unread-count: just the number. The bell asks for this every minute,
// so it is as cheap as a query can be.
notificationsRouter.get('/unread-count', async (req, res) => {
  const count = await prisma.notification.count({ where: { userId: req.user!.id, readAt: null } })
  res.json({ count })
})

// POST /notifications/read-all: mark everything read
notificationsRouter.post('/read-all', async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user!.id, readAt: null },
    data: { readAt: new Date() },
  })
  res.status(204).end()
})

// PUT /notifications/:id/read: mark one read. Matching on userId too means you can't touch
// someone else's, and you can't even tell whether their id exists (404 either way).
notificationsRouter.put<{ id: string }>('/:id/read', async (req, res) => {
  const result = await prisma.notification.updateMany({
    where: { id: req.params.id, userId: req.user!.id, readAt: null },
    data: { readAt: new Date() },
  })
  if (result.count === 0) {
    // Either not yours / not found, or already read. Already read is fine.
    const exists = await prisma.notification.count({
      where: { id: req.params.id, userId: req.user!.id },
    })
    if (exists === 0) {
      res.status(404).json({ error: 'Notification not found' })
      return
    }
  }
  res.status(204).end()
})
