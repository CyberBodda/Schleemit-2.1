import type { MouseEvent } from 'react'
import { Link } from 'react-router'
import type { Vote } from '../types/schleemit.ts'
import { UserLink } from './UserLink.tsx'
import { VoteButtons } from './VoteButtons.tsx'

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
  const handleComments = (e: MouseEvent) => {
    e.stopPropagation()
    onCommentClick?.()
  }

  return (
    <article
      onClick={onPostClick}
      className="card card-lift cursor-pointer p-4"
    >
      {/* Metadata row */}
      <div className="mb-2 flex flex-wrap items-center gap-x-1.5 text-xs text-neutral-500">
        <span className="font-semibold text-neutral-900">sch/{subreddit}</span>
        <span>•</span>
        <span>
          opened by <UserLink username={author} />
        </span>
        <span>•</span>
        <span>{timeAgo}</span>
      </div>

      {/* Post title */}
      <h2 className="mb-3 text-lg font-semibold leading-snug text-neutral-900">
        {/* A real link, so it can be opened in a new tab or copied. The click is
            stopped from reaching the card, which would navigate a second time. */}
        <Link
          to={postPath}
          onClick={(e) => {
            e.stopPropagation()
            // A plain click does what the card does (the night reader opens the portal beside
            // the feed). Ctrl/Cmd/middle clicks keep the browser's "open in a new tab".
            if (onPostClick && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
              e.preventDefault()
              onPostClick()
            }
          }}
          className="hover:underline"
        >
          {title}
        </Link>
      </h2>

      {/* Action bar */}
      <div className="flex items-center gap-2 text-xs font-medium text-neutral-600">
        <VoteButtons score={score} userVote={userVote} onVote={onVote} />

        <button
          type="button"
          onClick={handleComments}
          className="flex items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1.5 transition hover:bg-neutral-200"
        >
          <span>💬</span>
          <span>{commentCount} {commentCount === 1 ? 'reply' : 'replies'}</span>
        </button>
      </div>
    </article>
  )
}
