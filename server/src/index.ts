import express from 'express'
import { postsRouter } from './routes/posts.ts'

const app = express()
const port = Number(process.env.PORT ?? 3000)

// Read JSON request bodies into req.body
app.use(express.json())

// Any request starting with /api/posts is handled by postsRouter
app.use('/api/posts', postsRouter)

app.listen(port, (error) => {
  // Express also calls this if it couldn't start, e.g. the port is taken
  if (error) throw error
  console.log(`API running at http://localhost:${port}`)
})
