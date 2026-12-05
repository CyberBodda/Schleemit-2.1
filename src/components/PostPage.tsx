import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { fetchPost, NotFoundError } from '../api/posts.ts'
import type { Comment, Post, Vote } from '../types/schleemit.ts'
import { countComments } from '../utils/comments.ts'
import { PostDetail } from './PostDetails.tsx'

interface PostPageProps {
  now: number
  votes: Record<string, Vote | null>
  commentsByPostId: Record<string, Comment[]>
  onAddComment: (postId: string, body: string, parentId?: string) => void
}

const messageCard =
  'rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500'

export function PostPage({ now, votes, commentsByPostId, onAddComment }: PostPageProps) {
  // The route is "/posts/:postId", so the :postId part of the address lands here
  const { postId = '' } = useParams()
  const queryClient = useQueryClient()

  const postQuery = useQuery({
    // ['posts', 'abc'] sits under ['posts'], so refreshing the feed refreshes this too
    queryKey: ['posts', postId],
    queryFn: () => fetchPost(postId),
    // If the feed is already loaded, show that copy at once while we fetch the fresh one
    placeholderData: () =>
      queryClient.getQueryData<Post[]>(['posts'])?.find((p) => p.id === postId),
    // A post that doesn't exist won't appear if we ask again, so only retry other errors
    retry: (failureCount, error) => !(error instanceof NotFoundError) && failureCount < 1,
  })

  if (postQuery.isPending) {
    return <div className={messageCard}>Loading post…</div>
  }

  if (postQuery.isError) {
    return (
      <div role="alert" className={messageCard}>
        <p className="mb-3 text-red-600">{postQuery.error.message}</p>
        <Link to="/" className="font-semibold text-orange-700 hover:underline">
          ← Back to feed
        </Link>
      </div>
    )
  }

  const comments = commentsByPostId[postId] ?? []

  return (
    <PostDetail
      post={{ ...postQuery.data, commentCount: countComments(comments) }}
      now={now}
      userVote={votes[postId] ?? null}
      comments={comments}
      onAddComment={(body, parentId) => onAddComment(postId, body, parentId)}
    />
  )
}
