import { afterAll, beforeEach } from 'vitest'
import { prisma } from '../src/db.ts'
import { resetRateLimits } from '../src/rateLimit.ts'

// Last line of defence: tests delete everything, so refuse any database not meant for it
const dbName = new URL(process.env.DATABASE_URL!).pathname.slice(1)
if (!dbName.endsWith('_test')) {
  throw new Error(`Refusing to run tests against "${dbName}": its name must end in _test`)
}

// Every test starts from an empty database, so tests can't affect each other.
// CASCADE empties the tables that point at these ones too.
beforeEach(async () => {
  resetRateLimits() // every test starts with fresh counters too
  await prisma.$executeRawUnsafe(
    'TRUNCATE users, communities, posts, post_votes, comments, comment_votes, community_members, sessions, notifications CASCADE',
  )
})

afterAll(async () => {
  await prisma.$disconnect()
})
