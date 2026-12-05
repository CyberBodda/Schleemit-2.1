import { execFileSync } from 'node:child_process'
import pg from 'pg'

// Runs once before all tests: make sure the test database exists and is up to date
export default async function setup() {
  const url = new URL(process.env.DATABASE_URL!)
  const dbName = url.pathname.slice(1)
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run tests against "${dbName}": its name must end in _test`)
  }

  // CREATE DATABASE can't run inside the database it creates, so connect to "postgres"
  const admin = new pg.Client({ connectionString: new URL('/postgres', url).toString() })
  await admin.connect()
  try {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName])
    if (exists.rowCount === 0) await admin.query(`CREATE DATABASE "${dbName}"`)
  } finally {
    await admin.end()
  }

  // Apply the same migrations the real database has
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: 'pipe',
  })
}
