import { Router } from 'express'
import { z } from 'zod'
import { requireAuth } from '../auth/session.ts'
import { prisma } from '../db.ts'
import { singleLine } from '../sanitize.ts'

export const communitiesRouter = Router()

// Postgres error code for "that value must be unique and it already exists"
function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}

// Names end up in web addresses (/c/webdev), so keep them short and URL-safe.
// We store them lowercase so "WebDev" and "webdev" can't be two communities.
const createSchema = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,21}$/, 'Name must be 3 to 21 letters, numbers or underscores'),
  description: singleLine().pipe(z.string().max(500, 'Description is too long')).default(''),
})

// GET /communities: every community with its member count, biggest first.
// If you are logged in, each one also says whether you have joined.
communitiesRouter.get('/', async (req, res) => {
  const communities = await prisma.community.findMany({
    include: { _count: { select: { members: true } } },
  })

  const viewerId = req.user?.id
  const mine = viewerId
    ? await prisma.communityMember.findMany({ where: { userId: viewerId } })
    : []
  const joinedIds = new Set(mine.map((m) => m.communityId))

  const result = communities
    .map((c) => ({
      name: c.name,
      description: c.description,
      memberCount: c._count.members,
      joined: joinedIds.has(c.id),
    }))
    .sort((a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name))
  res.json(result)
})

// POST /communities: create one. The creator joins it automatically.
communitiesRouter.post('/', requireAuth, async (req, res) => {
  const result = createSchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: result.error.issues[0]?.message ?? 'Invalid community' })
    return
  }
  const { name, description } = result.data
  const userId = req.user!.id

  try {
    await prisma.community.create({
      data: {
        name,
        description,
        createdBy: { connect: { id: userId } },
        members: { create: { userId } },
      },
    })
  } catch (error) {
    // The unique constraint on name is the real check: it also catches two people
    // creating the same name at the same moment.
    if (isUniqueViolation(error)) {
      res.status(409).json({ error: `sch/${name} already exists` })
      return
    }
    throw error
  }
  res.status(201).json({ name, description, memberCount: 1, joined: true })
})

const membershipSchema = z.object({ joined: z.boolean() })

// PUT /communities/:name/membership: set whether I am a member.
// Like voting, it SETS a state, so sending it twice is harmless.
communitiesRouter.put<{ name: string }>('/:name/membership', requireAuth, async (req, res) => {
  const result = membershipSchema.safeParse(req.body)
  if (!result.success) {
    res.status(400).json({ error: 'joined must be true or false' })
    return
  }
  const { joined } = result.data
  const userId = req.user!.id

  const community = await prisma.community.findUnique({ where: { name: req.params.name } })
  if (!community) {
    res.status(404).json({ error: 'Community not found' })
    return
  }

  const communityId = community.id
  if (joined) {
    await prisma.communityMember.upsert({
      where: { userId_communityId: { userId, communityId } },
      create: { userId, communityId },
      update: {},
    })
  } else {
    await prisma.communityMember.deleteMany({ where: { userId, communityId } })
  }

  const memberCount = await prisma.communityMember.count({ where: { communityId } })
  res.json({ memberCount, joined })
})
