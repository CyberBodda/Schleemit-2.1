import { useState, type MouseEvent } from 'react'

interface PostcardProps {
  subreddit: string
  title: string
  author: string
  initialScore: number
  commentCount: number
  timeAgo: string
  onPostClick?: () => void
  onCommentClick?: () => void
}

export function Postcard({
  subreddit,
  title,
  author,
  initialScore,
  commentCount,
  timeAgo,
  onPostClick,
  onCommentClick,
}: PostcardProps) {
  const [userVote, setUserVote] = useState<'up' | 'down' | null>(null)

  const displayScore =
    initialScore + (userVote === 'up' ? 1 : userVote === 'down' ? -1 : 0)

  const formatScore = (score: number) => {
    if (score >= 1000) {
      return `${(score / 1000).toFixed(1).replace(/\.0$/, '')}k`
    }
    return score.toString()
  }

  const handleUpvote = (e: MouseEvent) => {
    e.stopPropagation()
    setUserVote((prev) => (prev === 'up' ? null : 'up'))
  }

  const handleDownvote = (e: MouseEvent) => {
    e.stopPropagation()
    setUserVote((prev) => (prev === 'down' ? null : 'down'))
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
      <div className="mb-2 flex items-center gap-1.5 text-xs text-neutral-500">
        <span className="font-semibold text-neutral-900">sch/{subreddit}</span>
        <span>•</span>
        <span>Posted by u/{author}</span>
        <span>•</span>
        <span>{timeAgo}</span>
      </div>

      {/* Post title */}
      <h2 className="mb-3 text-lg font-semibold leading-snug text-neutral-900">
        {title}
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
          <span>{commentCount} Comments</span>
        </button>
      </div>
    </article>
  )
}