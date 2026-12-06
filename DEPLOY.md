# Deploying schleemit (free, no credit card): Vercel + Neon

```
 browser ──► Vercel ──┬─ everything else ─► the React app (web service)
                      └─ /api/*          ─► the Express API (api service) ──► Neon (Postgres)
```

One Vercel project runs two **services** (Vercel's name for the parts of one repo): `web` is
the Vite frontend and `api` is the Express server in `server/`. Both sit behind one address, so
there is no CORS and the login cookie stays on one domain. `vercel.json` describes this.

Vercel passes the full original path to Express (`/api/posts` arrives as `/api/posts`), which
is exactly how the server's routes are already written.

> Services are a **beta** Vercel feature, and this is the first time this repo runs on it.
> If a step below fails, the "If something fails" section lists the likely causes.

## 1. Database: Neon (once)

1. Create a free project at neon.com.
2. Create the tables from your laptop, with the **direct** connection string (host has no `-pooler`):

   ```bash
   cd server
   DATABASE_URL='PASTE-THE-DIRECT-STRING' npx prisma migrate deploy
   ```

   `migrate deploy` applies the committed migrations, including `CREATE EXTENSION pg_trgm`.
   Run it again, **before** deploying, whenever a change adds a migration.
3. For the running app, copy the **pooled** connection string (host contains `-pooler`).
   Vercel can start many copies of the API at once, and the pooler keeps their connections
   from using up the database's limit.

Never paste either string in chat, in an issue, or into git. If one leaks, reset the role's
password in the Neon console.

## 2. Vercel

1. Vercel > Add New > Project > import the GitHub repo. It should detect two services
   (`web` and `api`) from `vercel.json`.
2. Before deploying, add these environment variables (Production and Preview):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the **pooled** Neon string |
   | `TRUST_PROXY` | `1` (Vercel is the one proxy in front of the API) |

   Vercel sets `NODE_ENV=production` itself, which makes the login cookie HTTPS-only.
3. Deploy. Each later push to `main` redeploys; other branches get their own preview address.

## 3. Check it works

- Open `https://YOUR-SITE.vercel.app/api/health`: you should see `{"ok":true}`.
- Open the site, then **reload a deep link** such as `/posts/some-id`: it must show the page,
  not a 404 (this checks the single-page-app fallback).
- Sign up, create a community, make a post, reload: you should still be logged in.
- Rate limits must count each visitor separately. On your laptop reload the feed a few times,
  then on your phone (mobile data) open dev tools or a header viewer and compare the
  `RateLimit-Remaining` header of an `/api/posts` call. If the phone's number is also lower,
  every visitor looks like one address: try `TRUST_PROXY=2`.
- `git ls-files | grep -i env` should list only `.env.example`.

## If something fails

| Symptom | Likely cause |
|---|---|
| Build fails in the `api` service on `prisma` | `DATABASE_URL` is missing at build time (Prisma reads it even to generate), or devDependencies were not installed. `vercel.json` runs `npm ci --include=dev`. |
| Build fails on `.ts` imports | Vercel's compiler may not accept the `./app.ts` import style. Tell me the exact error. |
| `/api/...` returns 404 | The path was changed on the way in. Check the build log for how the service was routed. |
| `/api/...` returns 500 | Open the deployment's **Runtime Logs**. Usually `DATABASE_URL` or the `argon2` native module. |
| Deep links 404 | The `web` service's rewrite to `/index.html` was not applied. |
| Login works then is forgotten | The cookie is not being kept: check it is `Secure` and the site is on `https`. |

## Limits of this free setup

- The in-memory rate limiter keeps its counts per running copy of the API. Vercel reuses a
  copy for concurrent requests, but a copy that goes idle or restarts forgets its counts, and
  two copies count separately. Treat the limits as a speed bump, not a wall. For a hard limit
  the counters would move to a shared store.
- The first request after a quiet spell is slower (a cold start).
- Vercel's free (Hobby) plan is for personal, non-commercial use.
- Neon's free database is capped at 1 GB: past that, writes fail rather than billing you.
