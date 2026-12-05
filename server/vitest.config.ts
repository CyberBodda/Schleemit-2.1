import 'dotenv/config'
import { defineConfig } from 'vitest/config'

// The tests get their OWN database, named after yours with "_test" on the end
// (schleemit -> schleemit_test). Tests wipe their tables constantly, so they must
// never be pointed at the real one. test/setup.ts double-checks that.
const real = process.env.DATABASE_URL
if (!real) throw new Error('DATABASE_URL is missing. Copy .env.example to .env and fill it in.')
const url = new URL(real)
const name = url.pathname.slice(1)
url.pathname = '/' + (name.endsWith('_test') ? name : `${name}_test`)

// From here on, nothing in this process (global setup, workers) can see the real URL
process.env.DATABASE_URL = url.toString()

export default defineConfig({
  test: {
    env: { DATABASE_URL: url.toString(), NODE_ENV: 'test' },
    globalSetup: ['./test/global-setup.ts'], // create + migrate the test database once
    setupFiles: ['./test/setup.ts'], // before each test file
    // All test files share one database, so they take turns instead of running together
    fileParallelism: false,
    testTimeout: 15_000,
  },
})
