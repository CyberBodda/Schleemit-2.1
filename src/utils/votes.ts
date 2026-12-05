import type { Post, Vote } from '../types/schleemit.ts'

const valueOf = (vote: Vote | null) => (vote === 'up' ? 1 : vote === 'down' ? -1 : 0)

// What a click does: clicking the arrow you already chose takes your vote back,
// clicking the other arrow switches it.
export function nextVote(current: Vote | null, clicked: Vote): Vote | null {
  return current === clicked ? null : clicked
}

// The post as it will look once the server agrees. The score already contains my
// old vote, so swap it for the new one: up -> down is a change of 2, not 1.
export function withVote(post: Post, next: Vote | null): Post {
  return { ...post, score: post.score - valueOf(post.userVote) + valueOf(next), userVote: next }
}
