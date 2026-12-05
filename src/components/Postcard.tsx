import type { MouseEvent } from 'react'
import { Link } from 'react-router'
import type { Vote } from '../types/schleemit.ts'
import { scoreWithVote } from '../utils/votes.ts'

interface PostcardProps {
  subreddit: string
  title: string
  author: string
  score: number
  userVote: Vote | null
  onVote: (direction: Vote) => void
  commentCount: number
  timeAgo: string
  postPath: string
  onPostClick?: () => void
  onCommentClick?: () => void
}

export function Postcard({
  subreddit,
  title,
  author,
  score,
  userVote,
  onVote,
  commentCount,
  timeAgo,
  postPath,
  onPostClick,
  onCommentClick,
}: PostcardProps) {
  const displayScore = scoreWithVote(score, userVote)

  const formatScore = (score: number) => {
    if (score >= 1000) {
      return `${(score / 1000).toFixed(1).replace(/\.0$/, '')}k`
    }
    return score.toString()
  }

  const handleUpvote = (e: MouseEvent) => {
    e.stopPropagation()
    onVote('up')
  }

  const handleDownvote = (e: MouseEvent) => {
    e.stopPropagation()
    onVote('down')
  }

  const handleComments = (e: MouseEvent) => {
    e.stopPropagation()
    onCommentClick?.()
  }

  return (
    <article
      onClick={onPostClick}
      className="cursor-pointer rounded-xl border border-neutral-200 bg-white p-4 transition hover:border-neutral-300 hover:bg-neutral-50"
    >
      {/* Metadata row */}
      <div className="mb-2 flex flex-wrap items-center gap-x-1.5 text-xs text-neutral-500">
        <span className="font-semibold text-neutral-900">sch/{subreddit}</span>
        <span>•</span>
        <span>Posted by u/{author}</span>
        <span>•</span>
        <span>{timeAgo}</span>
      </div>

      {/* Post title */}
      <h2 className="mb-3 text-lg font-semibold leading-snug text-neutral-900">
        {/* A real link, so it can be opened in a new tab or copied. The click is
            stopped from reaching the card, which would navigate a second time. */}
        <Link
          to={postPath}
          onClick={(e) => e.stopPropagation()}
          className="hover:underline"
        >
          {title}
        </Link>
      </h2>

      {/* Action bar */}
      <div className="flex items-center gap-2 text-xs font-medium text-neutral-600">
        <div className="flex items-center rounded-full bg-neutral-100">
          <button
            type="button"
            onClick={handleUpvote}
            aria-label="Upvote"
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
            {formatScore(displayScore)}
          </span>
          <button
            type="button"
            onClick={handleDownvote}
            aria-label="Downvote"
            className={`rounded-r-full px-2.5 py-1.5 transition hover:bg-neutral-200 ${
              userVote === 'down' ? 'text-blue-600' : ''
            }`}
          >
            ▼
          </button>
        </div>

        <button
          type="button"
          onClick={handleComments}
          className="flex items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1.5 transition hover:bg-neutral-200"
        >
          <span>💬</span>
          <span>{commentCount} {commentCount === 1 ? 'Comment' : 'Comments'}</span>
        </button>
      </div>
    </article>
  )
}
