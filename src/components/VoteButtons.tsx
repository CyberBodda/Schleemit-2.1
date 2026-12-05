import type { MouseEvent } from 'react'
import type { Vote } from '../types/schleemit.ts'

interface VoteButtonsProps {
  score: number
  userVote: Vote | null
  onVote: (direction: Vote) => void
}

const formatScore = (score: number) =>
  Math.abs(score) >= 1000 ? `${(score / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(score)

// The ▲ score ▼ pill, used on the feed cards and on the post page
export function VoteButtons({ score, userVote, onVote }: VoteButtonsProps) {
  // The pill sits inside a clickable card: stop the click from also opening the post
  const click = (direction: Vote) => (e: MouseEvent) => {
    e.stopPropagation()
    onVote(direction)
  }

  return (
    <div className="flex items-center rounded-full bg-neutral-100">
      <button
        type="button"
        onClick={click('up')}
        aria-label="Upvote"
        aria-pressed={userVote === 'up'}
        className={`rounded-l-full px-2.5 py-1.5 transition hover:bg-neutral-200 ${
          userVote === 'up' ? 'text-orange-600' : ''
        }`}
      >
        ▲
      </button>
      <span
        className={`px-1 tabular-nums ${
          userVote === 'up'
            ? 'text-orange-600'
            : userVote === 'down'
              ? 'text-blue-600'
              : 'text-neutral-800'
        }`}
      >
        {formatScore(score)}
      </span>
      <button
        type="button"
        onClick={click('down')}
        aria-label="Downvote"
        aria-pressed={userVote === 'down'}
        className={`rounded-r-full px-2.5 py-1.5 transition hover:bg-neutral-200 ${
          userVote === 'down' ? 'text-blue-600' : ''
        }`}
      >
        ▼
      </button>
    </div>
  )
}
