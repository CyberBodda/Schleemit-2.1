import type { FeedPage, FeedParams, Post, Vote } from '../types/schleemit.ts'
import { postJson, sendJson } from './http.ts'

export interface NewPost {
  subreddit: string
  title: string
  body: string
}

// fetch() only throws when the network itself fails. A 400 or 500 reply still
// counts as a "successful" fetch, so we check res.ok ourselves.
// One page of the feed. `cursor` is the bookmark from the previous page (null = first page).
export async function fetchPostsPage(params: FeedParams, cursor: string | null): Promise<FeedPage> {
  const query = new URLSearchParams({ sort: params.sort })
  if (params.community) query.set('community', params.community)
  if (params.author) query.set('author', params.author)
  if (params.search) query.set('q', params.search)
  if (cursor) query.set('cursor', cursor)
  const res = await fetch(`/api/posts?${query}`) // URLSearchParams escapes the text for us
  if (!res.ok) throw new Error(`Could not load posts (error ${res.status})`)
  return res.json()
}

export function createPost(post: NewPost): Promise<Post> {
  return postJson<Post>('/api/posts', post)
}

// Thrown when the server says a post doesn't exist (404)
export class NotFoundError extends Error {}

export async function fetchPost(id: string): Promise<Post> {
  const res = await fetch(`/api/posts/${encodeURIComponent(id)}`)
  if (res.status === 404) throw new NotFoundError('That post does not exist')
  if (!res.ok) throw new Error(`Could not load the post (error ${res.status})`)
  return res.json()
}

export interface PostEdit {
  title: string
  body: string
}

export function updatePost(id: string, edit: PostEdit): Promise<Post> {
  return sendJson<Post>('PATCH', `/api/posts/${encodeURIComponent(id)}`, edit)
}

export function deletePost(id: string): Promise<void> {
  return sendJson<void>('DELETE', `/api/posts/${encodeURIComponent(id)}`)
}

// Set my vote on a post. The server answers with the real score.
export function votePost(
  id: string,
  vote: Vote | null,
): Promise<{ score: number; userVote: Vote | null }> {
  return sendJson('PUT', `/api/posts/${encodeURIComponent(id)}/vote`, { vote })
}
