# schleemit

A Reddit-style community site, built from scratch as a full-stack learning project: communities
("worlds"), posts, threaded comments, voting, search, user profiles and accounts.

**Live demo:** https://schleemit-2-1.vercel.app/

It has two looks, called **dimensions**, switchable from the navbar:

- **Day**: soft glowing pastels and frosted glass, with a "Drift" front page to browse.
- **Night**: flat colour and thick outlines, with a three-column "Portal Reader" on wide screens.

Both sit on an animated sky drawn on a canvas. If it makes your machine hot, the navbar has a
**Calm sky** switch that draws a single still frame.

## What it does

- Sign up, log in and log out (passwords are hashed with Argon2, sessions are cookie-based)
- Create communities, join them, browse each one
- Post, edit and delete your own posts
- Threaded comments with unlimited nesting, collapse, edit and delete
- Up and down votes on posts and comments, with the score kept correct under simultaneous voting
- Feed sorted by hot, new or top, with cursor pagination and infinite scroll
- Search inside titles, and user profile pages

## Tech

| Part | What |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query |
| API | Node 22+, Express 5, Zod for validation |
| Database | PostgreSQL through Prisma 7 (the `pg_trgm` extension powers title search) |
| Tests | Vitest, Testing Library, MSW (frontend), Supertest (API), axe-core (accessibility) |
| CI | GitHub Actions: types, lint, tests and a build on every push |

## Run it on your machine

You need **Node 22 or newer** and a running **PostgreSQL**.

```bash
# 1. Install both halves
npm install
npm install --prefix server

# 2. Create an empty database
createdb schleemit

# 3. Tell the API where it is
cp server/.env.example server/.env
#    then edit server/.env: put your own username in DATABASE_URL

# 4. Create the tables and the typed database client
cd server
npx prisma migrate deploy
npx prisma generate

# 5. (Optional) fill it with demo communities and posts
npx prisma db seed
cd ..
```

Then start the two servers, each in its own terminal:

```bash
npm run dev                    # frontend, http://localhost:5173
npm run dev --prefix server    # API, http://localhost:3000
```

The frontend forwards every `/api/...` request to the API (see `vite.config.ts`), so the
browser only ever talks to one address.

## Tests and checks

```bash
npm test                       # frontend: components, pages, accessibility
npm test --prefix server       # API: every endpoint, against a real Postgres
npx tsc -b && npx eslint .     # types and lint
```

The API tests create and wipe a separate database named after yours with `_test` on the end
(`schleemit` becomes `schleemit_test`). They refuse to run against any database whose name
doesn't end in `_test`, so your real data is never touched.

## How it is organised

```
src/                 the React app
  components/          pages and pieces of UI
  api/                 one small file per kind of request to the API
  hooks/               data loading and voting, built on TanStack Query
  dimension/           the day/night state and the transition between them
  sky/                 the two canvas skies
server/
  src/routes/          the endpoints: auth, posts, comments, communities, users
  src/feed.ts          the feed query: sorting, search and cursors
  src/rateLimit.ts     request limits (login, signup, writes, everything)
  src/sanitize.ts      cleaning of text before it is stored
  prisma/              the schema and the migrations
  test/                API tests
.github/workflows/   CI
DEPLOY.md            putting it online for free
```

A few decisions worth knowing about:

- **Scores are stored, not counted.** Each post keeps its score and "hot" rank in columns,
  recomputed from the votes inside the same transaction as every vote, so the feed can sort
  by index instead of adding up votes on each request.
- **Pagination uses cursors, not page numbers.** "Start after this post" stays correct when
  new posts arrive between requests, where "skip 20" would show repeats or gaps.
- **Input is cleaned on the server.** Control characters, invisible text tricks and odd Unicode
  forms are removed before storing. HTML is kept as plain text and never rendered as HTML.
- **The API limits itself.** Requests per minute, login attempts and signups are all capped.
  The counters live in memory, which is right for one server.

## Putting it online

[DEPLOY.md](DEPLOY.md) walks through a free setup with no credit card: the frontend and the
API together on Vercel, the database on Neon.
