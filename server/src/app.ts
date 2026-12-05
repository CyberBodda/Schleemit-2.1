import cookieParser from 'cookie-parser'
import express from 'express'
import { loadUser } from './auth/session.ts'
import { apiLimiter, writeLimiter } from './rateLimit.ts'
import { errorHandler, rejectNulBytes, securityHeaders } from './security.ts'
import { authRouter } from './routes/auth.ts'
import { communitiesRouter } from './routes/communities.ts'
import { commentsRouter } from './routes/comments.ts'
import { usersRouter } from './routes/users.ts'
import { postsRouter } from './routes/posts.ts'

// The whole API, built but NOT listening on a port. index.ts starts it for real;
// the tests hand it straight to Supertest, which calls it without any network.
export const app = express()

// Behind a proxy (a host's load balancer) every request seems to come from the proxy.
// TRUST_PROXY=1 says "believe the X-Forwarded-For header from 1 hop", so req.ip is
// the real visitor. Leave it unset locally: trusting it unasked lets anyone fake an IP.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY))

// Middleware runs on every request, in this order, before the route handlers
app.disable('x-powered-by') // don't advertise "Express" to scanners
app.use(securityHeaders)
app.use(rejectNulBytes)
app.use('/api', apiLimiter) // cheapest check first: too many from one address? stop here
// read JSON request bodies into req.body; bigger than 100kb is refused (413)
app.use(express.json({ limit: '100kb' }))
app.use(cookieParser()) // read cookies into req.cookies
app.use(loadUser) // if the cookie is a live session, set req.user
app.use('/api', writeLimiter) // after loadUser, so writes are counted per user

app.use('/api/auth', authRouter)
app.use('/api/posts', postsRouter)
app.use('/api/communities', communitiesRouter)
app.use('/api/users', usersRouter)
app.use('/api', commentsRouter)

// Must come last: it catches whatever the routes above throw
app.use(errorHandler)
