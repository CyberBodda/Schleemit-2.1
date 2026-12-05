import type { Post } from '../types/schleemit.ts'

export interface NewPost {
  subreddit: string
  title: string
  body: string
}

// fetch() only throws when the network itself fails. A 400 or 500 reply still
// counts as a "successful" fetch, so we check res.ok ourselves.
export async function fetchPosts(): Promise<Post[]> {
  const res = await fetch('/api/posts')
  if (!res.ok) throw new Error(`Could not load posts (error ${res.status})`)
  return res.json()
}

export async function createPost(post: NewPost): Promise<Post> {
  const res = await fetch('/api/posts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(post),
  })
  if (!res.ok) {
    // Our server explains what was wrong, e.g. { "error": "Title is required" }
    const data: { error?: string } | null = await res.json().catch(() => null)
    throw new Error(data?.error ?? `Could not create the post (error ${res.status})`)
  }
  return res.json()
}

// Thrown when the server says a post doesn't exist (404)
export class NotFoundError extends Error {}

export async function fetchPost(id: string): Promise<Post> {
  const res = await fetch(`/api/posts/${encodeURIComponent(id)}`)
  if (res.status === 404) throw new NotFoundError('That post does not exist')
  if (!res.ok) throw new Error(`Could not load the post (error ${res.status})`)
  return res.json()
}
