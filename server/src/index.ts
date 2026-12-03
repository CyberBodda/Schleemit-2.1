import express from 'express'
import { postsRouter } from './routes/posts.ts'

const app = express()
const port = Number(process.env.PORT ?? 3000)

// Any request starting with /posts is handled by postsRouter
app.use('/posts', postsRouter)

app.listen(port, (error) => {
  // Express also calls this if it couldn't start, e.g. the port is taken
  if (error) throw error
  console.log(`API running at http://localhost:${port}`)
})
