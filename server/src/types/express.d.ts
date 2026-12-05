// Teach TypeScript that our middleware adds `user` to every request
declare global {
  namespace Express {
    interface Request {
      user?: { id: string; username: string }
    }
  }
}

export {}
