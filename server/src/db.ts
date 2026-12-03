import 'dotenv/config'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from './generated/prisma/client.ts'

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL is missing. Copy .env.example to .env and fill it in.')
}

// One shared client for the whole server. It manages a pool of connections.
export const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
})
