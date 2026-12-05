import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { NotFoundError } from "../api/posts.ts";
import { fetchProfile, fetchUserComments } from "../api/users.ts";
import { useFeed } from "../hooks/useFeed.ts";
import { usePostVoting } from "../hooks/usePostVoting.ts";
import { formatTimeAgo } from "../utils/time.ts";
import { FeedColumn } from "./FeedColumn.tsx";
import { messageCard } from "./styles.ts";

type Tab = "posts" | "comments";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// A user's comments, one page at a time, newest first
function CommentsTab({ username, now }: { username: string; now: number }) {
  const query = useInfiniteQuery({
    queryKey: ["users", username, "comments"],
    queryFn: ({ pageParam }) => fetchUserComments(username, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const comments = query.data?.pages.flatMap((p) => p.comments) ?? [];

  if (query.isPending)
    return <div className={messageCard}>Loading comments…</div>;
  if (query.isError && !query.data) {
    return (
      <div role="alert" className={`${messageCard} text-red-600`}>
        {query.error.message}
      </div>
    );
  }
  if (comments.length === 0)
    return <div className={messageCard}>No comments yet.</div>;

  return (
    <div className="space-y-3">
      {comments.map((c) => (
        <article
          key={c.id}
          className="rounded-xl border border-neutral-200 bg-white p-4"
        >
          <p className="mb-2 text-xs text-neutral-500">
            Commented on{" "}
            <Link
              to={`/posts/${c.post.id}`}
              className="font-semibold text-neutral-900 hover:underline"
            >
              {c.post.title}
            </Link>{" "}
            in{" "}
            <Link
              to={`/c/${c.post.subreddit}`}
              className="font-semibold hover:underline"
            >
              sch/{c.post.subreddit}
            </Link>
          </p>
          <p className="whitespace-pre-line text-sm text-neutral-800">
            {c.body}
          </p>
          <p className="mt-2 text-xs text-neutral-500">
            {c.score} {c.score === 1 ? "point" : "points"} •{" "}
            {formatTimeAgo(c.createdAt, now)}
            {c.edited && <span className="italic"> (edited)</span>}
          </p>
        </article>
      ))}
      {query.hasNextPage && (
        <div className="py-2 text-center">
          {query.isFetchNextPageError && (
            <p role="alert" className="mb-2 text-xs text-red-600">
              {query.error.message}
            </p>
          )}
          <button
            type="button"
            onClick={() => void query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
            className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-neutral-700 ring-1 ring-neutral-200 hover:bg-neutral-50 disabled:opacity-60"
          >
            {query.isFetchingNextPage ? "Loading…" : "Load more"}
          </button>
        </div>
      )}
    </div>
  );
}

export function ProfilePage({ now }: { now: number }) {
  // The route is "/u/:username"
  const { username = "" } = useParams();
  const navigate = useNavigate();
  const toggleVote = usePostVoting();
  const [tab, setTab] = useState<Tab>("posts");

  const profile = useQuery({
    queryKey: ["users", username],
    queryFn: () => fetchProfile(username),
    // An unknown user won't exist if we ask again
    retry: (count, error) => !(error instanceof NotFoundError) && count < 1,
  });

  // Their posts reuse the feed machinery: same pages, cursors, voting and cards,
  // filtered to one author. Always newest first.
  const { query: postsQuery, posts } = useFeed({
    sort: "new",
    community: null,
    author: username,
    search: "",
  });

  if (profile.isPending)
    return <div className={messageCard}>Loading profile…</div>;
  if (profile.isError) {
    return (
      <div role="alert" className={messageCard}>
        <p className="mb-3 text-red-600">{profile.error.message}</p>
        <Link to="/" className="font-semibold text-orange-700 hover:underline">
          ← Back to feed
        </Link>
      </div>
    );
  }

  const { postCount, commentCount, createdAt } = profile.data;
  const tabClass = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-xs font-semibold transition ${
      active
        ? "bg-neutral-200 text-neutral-900"
        : "text-neutral-600 hover:bg-neutral-100"
    }`;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <h1 className="text-xl font-bold text-neutral-900">
          u/{profile.data.username}
        </h1>
        <p className="mt-0.5 text-xs text-neutral-500">
          Member since{" "}
          {new Date(createdAt).toLocaleDateString(undefined, {
            year: "numeric",
            month: "long",
            day: "numeric",
          })}
        </p>
      </div>

      <div
        className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white p-2"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "posts"}
          onClick={() => setTab("posts")}
          className={tabClass(tab === "posts")}
        >
          {plural(postCount, "Post")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "comments"}
          onClick={() => setTab("comments")}
          className={tabClass(tab === "comments")}
        >
          {plural(commentCount, "Comment")}
        </button>
      </div>

      {tab === "posts" ? (
        <FeedColumn
          posts={posts}
          now={now}
          isLoading={postsQuery.isPending}
          errorMessage={
            postsQuery.isError && !postsQuery.data
              ? postsQuery.error.message
              : null
          }
          onRetry={() => void postsQuery.refetch()}
          hasMore={postsQuery.hasNextPage}
          isLoadingMore={postsQuery.isFetchingNextPage}
          loadMoreError={
            postsQuery.isFetchNextPageError
              ? (postsQuery.error?.message ?? "Could not load more")
              : null
          }
          onLoadMore={() => void postsQuery.fetchNextPage()}
          isRefreshing={postsQuery.isPlaceholderData}
          searchText=""
          showSort={false}
          onVote={toggleVote}
          sortBy="new"
          onSortChange={() => {}}
          onPostClick={(id) => navigate(`/posts/${id}`)}
          onCommentClick={(id) => navigate(`/posts/${id}`)}
        />
      ) : (
        <CommentsTab username={username} now={now} />
      )}
    </div>
  );
}
