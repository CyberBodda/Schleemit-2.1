import { useEffect, useRef } from "react";
import { Postcard } from "./Postcard.tsx";
import type { Post, SortOption, Vote } from "../types/schleemit.ts";
import { formatTimeAgo } from "../utils/time.ts";
import { messageCard } from "./styles.ts";

interface FeedColumnProps {
  posts: Post[];
  now: number;
  isLoading: boolean;
  errorMessage: string | null;
  onRetry: () => void;
  hasMore: boolean;
  isLoadingMore: boolean;
  loadMoreError: string | null;
  onLoadMore: () => void;
  // True while a new sort or search is loading and the old list is still on screen
  isRefreshing: boolean;
  searchText: string;
  // The sort buttons (hidden on a profile, which is always newest first)
  showSort?: boolean;
  onVote: (post: Post, direction: Vote) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  onPostClick?: (postId: string) => void;
  onCommentClick?: (postId: string) => void;
}

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "hot", label: "🔥 Hot" },
  { value: "new", label: "✨ New" },
  { value: "top", label: "🏆 Top" },
];

export function FeedColumn({
  posts,
  now,
  isLoading,
  errorMessage,
  onRetry,
  hasMore,
  isLoadingMore,
  loadMoreError,
  onLoadMore,
  isRefreshing,
  searchText,
  showSort = true,
  onVote,
  sortBy,
  onSortChange,
  onPostClick,
  onCommentClick,
}: FeedColumnProps) {
  // Infinite scroll: an invisible marker under the last post. When it scrolls into
  // view, load the next page. (The button below does the same, for keyboards.)
  const marker = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = marker.current;
    if (!el || !hasMore || isLoadingMore || loadMoreError) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) onLoadMore();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, isLoadingMore, loadMoreError, onLoadMore, posts.length]);

  return (
    <section className="space-y-4">
      {/* Sort bar */}
      {showSort && (
        <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white p-2">
          {SORT_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => onSortChange(option.value)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                sortBy === option.value
                  ? "bg-neutral-200 text-neutral-900"
                  : "text-neutral-600 hover:bg-neutral-100"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}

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
        <div className={messageCard}>
          {searchText
            ? `No posts match "${searchText}".`
            : "No posts here yet."}
        </div>
      ) : (
        <div
          className={`space-y-3 transition-opacity ${isRefreshing ? "opacity-60" : ""}`}
        >
          {posts.map((post) => (
            <Postcard
              key={post.id}
              subreddit={post.subreddit}
              title={post.title}
              author={post.author}
              score={post.score}
              userVote={post.userVote}
              onVote={(direction) => onVote(post, direction)}
              postPath={`/posts/${post.id}`}
              commentCount={post.commentCount}
              timeAgo={formatTimeAgo(post.createdAt, now)}
              onPostClick={() => onPostClick?.(post.id)}
              onCommentClick={() => onCommentClick?.(post.id)}
            />
          ))}
          {hasMore && (
            <div ref={marker} className="py-2 text-center">
              {loadMoreError && (
                <p role="alert" className="mb-2 text-xs text-red-600">
                  {loadMoreError}
                </p>
              )}
              <button
                type="button"
                onClick={onLoadMore}
                disabled={isLoadingMore}
                className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-neutral-700 ring-1 ring-neutral-200 hover:bg-neutral-50 disabled:opacity-60"
              >
                {isLoadingMore
                  ? "Loading…"
                  : loadMoreError
                    ? "Try again"
                    : "Load more"}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
