import cookieParser from 'cookie-parser'
import express from 'express'
import { loadUser } from './auth/session.ts'
import { authRouter } from './routes/auth.ts'
import { communitiesRouter } from './routes/communities.ts'
import { commentsRouter } from './routes/comments.ts'
import { usersRouter } from './routes/users.ts'
import { postsRouter } from './routes/posts.ts'

const app = express()
const port = Number(process.env.PORT ?? 3000)

// Middleware runs on every request, in this order, before the route handlers
app.use(express.json()) // read JSON request bodies into req.body
app.use(cookieParser()) // read cookies into req.cookies
app.use(loadUser) // if the cookie is a live session, set req.user

app.use('/api/auth', authRouter)
app.use('/api/posts', postsRouter)
app.use('/api/communities', communitiesRouter)
app.use('/api/users', usersRouter)
app.use('/api', commentsRouter)

app.listen(port, (error) => {
  // Express also calls this if it couldn't start, e.g. the port is taken
  if (error) throw error
  console.log(`API running at http://localhost:${port}`)
})
