import type { Vote } from '../types/schleemit.ts'

// The score to show: everyone else's votes plus the current user's own vote.
export function scoreWithVote(score: number, userVote: Vote | null): number {
  if (userVote === 'up') return score + 1
  if (userVote === 'down') return score - 1
  return score
}
