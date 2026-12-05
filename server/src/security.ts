import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express'

// Headers that switch off risky browser behaviour. (The `helmet` package sets many more
// and is the usual choice; these are the ones that matter for a JSON API.)
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff') // never guess a response's type
  res.setHeader('X-Frame-Options', 'DENY') // no other site may put us in an <iframe>
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store') // API answers can hold private data
  next()
}

// "%00" in an address decodes to a NUL character, which Postgres cannot store or compare.
// No honest request contains one, so refuse it at the door with a clear 400.
export function rejectNulBytes(req: Request, res: Response, next: NextFunction): void {
  if (/%00/i.test(req.url)) {
    res.status(400).json({ error: 'Invalid characters in the address' })
    return
  }
  next()
}

// The last stop for any error. Without it Express answers with an HTML page that
// can include a stack trace: a map of our code for anyone probing us.
// It must declare four parameters, that is how Express knows it is an error handler.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Express counts parameters, so _next must stay
export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const type = (error as { type?: string })?.type
  if (type === 'entity.parse.failed') {
    res.status(400).json({ error: 'The request body is not valid JSON' })
    return
  }
  if (type === 'entity.too.large') {
    res.status(413).json({ error: 'The request is too large' })
    return
  }
  // Anything else is our bug: log the details for us, tell the visitor nothing
  if (process.env.NODE_ENV !== 'test') console.error(error)
  res.status(500).json({ error: 'Something went wrong' })
}
