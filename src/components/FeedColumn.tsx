import { Postcard } from './Postcard.tsx'
import type { Post, SortOption, Vote } from '../types/schleemit.ts'
import { formatTimeAgo } from '../utils/time.ts'

interface FeedColumnProps {
  posts: Post[]
  now: number
  isLoading: boolean
  errorMessage: string | null
  onRetry: () => void
  votes: Record<string, Vote | null>
  onVote: (postId: string, direction: Vote) => void
  sortBy: SortOption
  onSortChange: (sort: SortOption) => void
  onPostClick?: (postId: string) => void
  onCommentClick?: (postId: string) => void
}

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'hot', label: '🔥 Hot' },
  { value: 'new', label: '✨ New' },
  { value: 'top', label: '🏆 Top' },
]

const messageCard =
  'rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500'

export function FeedColumn({
  posts,
  now,
  isLoading,
  errorMessage,
  onRetry,
  votes,
  onVote,
  sortBy,
  onSortChange,
  onPostClick,
  onCommentClick,
}: FeedColumnProps) {
  return (
    <section className="space-y-4">
      {/* Sort bar */}
      <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white p-2">
        {SORT_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onSortChange(option.value)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              sortBy === option.value
                ? 'bg-neutral-200 text-neutral-900'
                : 'text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {/* One of four things: loading, error, empty, or the posts */}
      {isLoading ? (
        <div className={messageCard}>Loading posts…</div>
      ) : errorMessage ? (
        <div role="alert" className={messageCard}>
          <p className="mb-3 text-red-600">{errorMessage}</p>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full bg-orange-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-orange-700"
          >
            Try again
          </button>
        </div>
      ) : posts.length === 0 ? (
        <div className={messageCard}>No posts match your search.</div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <Postcard
              key={post.id}
              subreddit={post.subreddit}
              title={post.title}
              author={post.author}
              score={post.score}
              userVote={votes[post.id] ?? null}
              onVote={(direction) => onVote(post.id, direction)}
              postPath={`/posts/${post.id}`}
              commentCount={post.commentCount}
              timeAgo={formatTimeAgo(post.createdAt, now)}
              onPostClick={() => onPostClick?.(post.id)}
              onCommentClick={() => onCommentClick?.(post.id)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
