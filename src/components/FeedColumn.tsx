import { Postcard } from './Postcard.tsx'
import type { Post, SortOption, Vote } from '../types/schleemit.ts'


interface FeedColumnProps {
  posts: Post[]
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

export function FeedColumn({
  posts,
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

      {/* Post list or empty state */}
      {posts.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
          No posts match your search.
        </div>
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
              commentCount={post.commentCount}
              timeAgo={post.timeAgo}
              onPostClick={() => onPostClick?.(post.id)}
              onCommentClick={() => onCommentClick?.(post.id)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
