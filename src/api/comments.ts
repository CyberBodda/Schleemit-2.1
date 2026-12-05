import type { Comment, Vote } from '../types/schleemit.ts'
import { postJson, sendJson } from './http.ts'

export async function fetchComments(postId: string): Promise<Comment[]> {
  const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/comments`)
  if (!res.ok) throw new Error(`Could not load comments (error ${res.status})`)
  return res.json()
}

export interface NewComment {
  body: string
  parentId?: string
}

export function addComment(postId: string, comment: NewComment): Promise<Comment> {
  return postJson<Comment>(`/api/posts/${encodeURIComponent(postId)}/comments`, comment)
}

export function editComment(commentId: string, body: string): Promise<Comment> {
  return sendJson<Comment>('PATCH', `/api/comments/${encodeURIComponent(commentId)}`, { body })
}

export function deleteComment(commentId: string): Promise<void> {
  return sendJson<void>('DELETE', `/api/comments/${encodeURIComponent(commentId)}`)
}

export function voteComment(
  commentId: string,
  vote: Vote | null,
): Promise<{ score: number; userVote: Vote | null }> {
  return sendJson('PUT', `/api/comments/${encodeURIComponent(commentId)}/vote`, { vote })
}
