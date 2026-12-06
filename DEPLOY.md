# Deploying schleemit (free tier)

```
 browser ──► Vercel (frontend + proxy) ──/api/*──► Render (Express API) ──► Neon (Postgres)
```

The browser only ever talks to the Vercel address. Vercel serves the React app itself and
forwards every `/api/...` request to the API on Render. Because it all looks like one site:
no CORS, and the login cookie stays on one domain.

Do the steps in this order: the database first, then the API (it needs the database), then
the frontend (it needs the API's address).

## 1. Database: Neon

1. Create a free project at neon.com. Pick the region closest to your Render region.
2. Copy the **direct** connection string (the one without `-pooler` in the host). It looks like
   `postgresql://USER:PASSWORD@HOST/DBNAME?sslmode=require`. Treat it like a password.
3. Create the tables, from your laptop, pointing at Neon for this one command:

   ```bash
   cd server
   DATABASE_URL='PASTE-THE-NEON-STRING-HERE' npx prisma migrate deploy
   ```

   `migrate deploy` applies the committed migrations, including `CREATE EXTENSION pg_trgm`
   that the search index needs. If that line fails, Neon is refusing the extension:
   read the error and tell me.

   Whenever a later change adds a migration, run this again **before** deploying the code
   that needs it.

## 2. API: Render

New > Web Service > connect the GitHub repo, then:

| Setting | Value |
|---|---|
| Root Directory | `server` |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Instance Type | Free |
| Health Check Path | `/api/health` |

`--include=dev` because the server runs TypeScript through `tsx` and generates the Prisma
client with the `prisma` CLI, and both are dev dependencies.

Environment variables:

| Name | Value |
|---|---|
| `DATABASE_URL` | the Neon string from step 1 |
| `NODE_ENV` | `production` (makes the login cookie HTTPS-only) |
| `TRUST_PROXY` | `2` (two proxies sit in front: Vercel's and Render's) |
| `NODE_VERSION` | `22` |

When it is live, open `https://YOUR-API-NAME.onrender.com/api/health`. You should see
`{"ok":true}`. The free tier sleeps when idle, so the first visit after a quiet spell can
take up to a minute.

## 3. Frontend: Vercel

1. In `vercel.json`, replace `YOUR-API-NAME.onrender.com` with your real Render address,
   then commit and push.
2. Vercel > Add New > Project > import the repo. Root Directory `./`, preset **Vite**
   (`vercel.json` also says so). No environment variables are needed.
3. Deploy.

## 4. Check it works

- Sign up, create a community, make a post, reload the page: you should still be logged in.
- Rate limits must count each visitor separately. Open your Vercel site on your laptop and
  on your phone (on mobile data), reload the feed a few times on the laptop, then look at the
  `RateLimit-Remaining` response header of an `/api/posts` call on the phone (browser dev
  tools, Network tab). If the phone's number is also lower, every visitor looks like one
  address: change `TRUST_PROXY` (try `1`, then `3`) until each device counts alone.
- Make sure no secret is in git: `git ls-files | grep -i env` should list only `.env.example`.

## Limits of the free setup

- The API sleeps when idle, so the first request after a quiet period is slow.
- Rate-limit counters live in the API's memory and reset when it restarts or sleeps.
- Vercel's free plan is for personal, non-commercial use.
- Neon's free database is capped at 1 GB: past that, writes fail rather than billing you.
