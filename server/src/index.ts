import { app } from './app.ts'

const port = Number(process.env.PORT ?? 3000)

app.listen(port, (error) => {
  // Express also calls this if it couldn't start, e.g. the port is taken
  if (error) throw error
  console.log(`API running at http://localhost:${port}`)
})
