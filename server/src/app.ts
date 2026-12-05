import cookieParser from 'cookie-parser'
import express from 'express'
import { loadUser } from './auth/session.ts'
import { authRouter } from './routes/auth.ts'
import { communitiesRouter } from './routes/communities.ts'
import { commentsRouter } from './routes/comments.ts'
import { usersRouter } from './routes/users.ts'
import { postsRouter } from './routes/posts.ts'

// The whole API, built but NOT listening on a port. index.ts starts it for real;
// the tests hand it straight to Supertest, which calls it without any network.
export const app = express()

// Middleware runs on every request, in this order, before the route handlers
app.use(express.json()) // read JSON request bodies into req.body
app.use(cookieParser()) // read cookies into req.cookies
app.use(loadUser) // if the cookie is a live session, set req.user

app.use('/api/auth', authRouter)
app.use('/api/posts', postsRouter)
app.use('/api/communities', communitiesRouter)
app.use('/api/users', usersRouter)
app.use('/api', commentsRouter)
