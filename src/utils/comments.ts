import type { Comment } from '../types/schleemit.ts'

// Comments still live in the browser, so we count them here, replies included.
// In Milestone 4 the server will send the count.
export function countComments(comments: Comment[]): number {
  return comments.reduce((total, c) => total + 1 + countComments(c.replies ?? []), 0)
}
