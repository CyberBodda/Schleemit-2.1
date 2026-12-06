import { app } from './app.ts'

// On Vercel the platform runs the app itself (it only needs the default export below),
// and a function must not open a port. Everywhere else (your laptop, any normal host) we listen.
if (!process.env.VERCEL) {
  const port = Number(process.env.PORT ?? 3000)

  app.listen(port, (error) => {
    // Express also calls this if it couldn't start, e.g. the port is taken
    if (error) throw error
    console.log(`API running at http://localhost:${port}`)
  })
}

export default app
