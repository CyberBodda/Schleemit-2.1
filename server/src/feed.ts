import { z } from 'zod'
import { prisma } from './db.ts'
import { singleLine } from './sanitize.ts'
import { Prisma } from './generated/prisma/client.ts'

// What the browser may ask for: GET /api/posts?sort=top&community=webdev&q=react&limit=10&cursor=...
export const feedQuerySchema = z.object({
  sort: z.enum(['hot', 'new', 'top']).default('hot'),
  community: z.string().trim().min(1).max(50).optional(),
  // Only this user's posts (the profile page)
  author: z.string().trim().min(1).max(50).optional(),
  q: singleLine().pipe(z.string().max(100)).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  cursor: z.string().max(500).optional(),
})
export type FeedQuery = z.infer<typeof feedQuerySchema>

// A cursor is a bookmark: "the last post you saw was THIS one". It holds that
// post's sort values, so the next page can start right after it.
//   t = created_at as text (millisecond precision), id = the post's id,
//   k = its score (top) or hot value (hot); not needed for "new"
const cursorSchema = z.object({ t: z.string(), id: z.string(), k: z.number().optional() })
type Cursor = z.infer<typeof cursorSchema>

// The cursor travels as an opaque string. The browser never looks inside it.
const encodeCursor = (c: Cursor) => Buffer.from(JSON.stringify(c)).toString('base64url')

export const encodeFeedCursor = encodeCursor

export function decodeCursor(text: string, sort: FeedQuery['sort']): Cursor | null {
  try {
    const parsed = cursorSchema.parse(JSON.parse(Buffer.from(text, 'base64url').toString()))
    if (sort !== 'new' && parsed.k === undefined) return null
    return parsed
  } catch {
    return null
  }
}

// "%" and "_" mean "anything" inside LIKE, so a user searching for them literally
// would match everything. Escape them so they are plain characters.
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (ch) => `\\${ch}`)

interface Row {
  id: string
  score: number
  hot: number
  created_text: string
}

// Find one page of post ids, in order, plus the cursor for the page after it.
//
// Speed: score and hot are stored columns on posts, and each sort has an index that
// starts with exactly the columns we ORDER BY (see the @@index lines in schema.prisma).
// So Postgres walks the index and stops after 11 rows. Without them it had to add
// up every vote of every post and sort the lot for each request (~300 ms at 200k
// posts, against ~4 ms now; run EXPLAIN ANALYZE on the query to see the difference).
//
// Why not OFFSET? "Page 3 = skip 20, take 10" breaks when posts arrive or votes
// change between requests: rows shift and you see repeats or gaps. A cursor says
// "start after THIS post", which stays correct however the list changes.
//
// Why this "hot" formula? It is Reddit's: log of the score plus the post's age in
// 45000-second steps. It depends only on score and creation time, NOT on "now",
// so a post's position doesn't drift between page requests (and it can be stored).
export async function findFeedPage(query: FeedQuery, cursor: Cursor | null) {
  const conditions: Prisma.Sql[] = []
  // Look the community up first: a plain "community_id = <value>" lets Postgres use
  // the (community_id, ...) indexes. Joining on the name hides that from the planner.
  if (query.community) {
    conditions.push(
      Prisma.sql`p.community_id = (SELECT id FROM communities WHERE name = ${query.community})`,
    )
  }
  // Same idea for the author: with (author_id, created_at) indexed, a user's
  // newest posts are read straight off that index.
  if (query.author) {
    conditions.push(
      Prisma.sql`p.author_id = (SELECT id FROM users WHERE username = ${query.author})`,
    )
  }
  if (query.q) conditions.push(Prisma.sql`p.title ILIKE ${'%' + escapeLike(query.q) + '%'}`)

  // The sort decides which columns we compare and order by. These fragments are
  // fixed strings chosen by us (never user text), so Prisma.raw is safe here.
  const key = query.sort === 'top' ? 'p.score' : 'p.hot'
  const order = Prisma.raw(
    query.sort === 'new'
      ? 'p.created_at DESC, p.id DESC'
      : `${key} DESC, p.created_at DESC, p.id DESC`,
  )

  // Row comparison: "(a, b, c) < (x, y, z)" compares column by column. Since every
  // column sorts DESC, "after the cursor" simply means "smaller than the cursor".
  // The cast must match the column's type (int for score, float for hot), or
  // Postgres can no longer use the index for the comparison.
  if (cursor) {
    conditions.push(
      query.sort === 'new'
        ? Prisma.sql`(p.created_at, p.id) < (${cursor.t}::timestamp, ${cursor.id})`
        : query.sort === 'top'
          ? Prisma.sql`(p.score, p.created_at, p.id) < (${cursor.k}::int, ${cursor.t}::timestamp, ${cursor.id})`
          : Prisma.sql`(p.hot, p.created_at, p.id) < (${cursor.k}::float8, ${cursor.t}::timestamp, ${cursor.id})`,
    )
  }
  const where = conditions.length ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty

  // Ask for one extra row: if it exists there is a next page, and we don't have
  // to run a second query just to count.
  const rows = await prisma.$queryRaw<Row[]>`
    SELECT p.id, p.score, p.hot,
           to_char(p.created_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS created_text
    FROM posts p
    ${where}
    ORDER BY ${order}
    LIMIT ${query.limit + 1}`

  const page = rows.slice(0, query.limit)
  const last = page[page.length - 1]
  const nextCursor =
    rows.length > query.limit && last
      ? encodeCursor({
          t: last.created_text,
          id: last.id,
          ...(query.sort === 'new' ? {} : { k: query.sort === 'top' ? last.score : last.hot }),
        })
      : null

  return { ids: page.map((row) => row.id), nextCursor }
}
