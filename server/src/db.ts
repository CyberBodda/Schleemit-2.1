import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client.ts'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL is missing. Copy .env.example to .env and fill it in.')
}

// One shared client for the whole server. It manages a pool of connections.
// On Vercel every busy moment can start another copy of the API, each with its own pool.
// A small pool per copy keeps the total under the database's connection limit.
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString, max: process.env.VERCEL ? 3 : 10 }),
})
