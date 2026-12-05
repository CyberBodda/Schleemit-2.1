import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { deletePost } from '../api/posts.ts'
import { useAuth } from '../auth/auth-context.ts'
import { usePost } from '../hooks/usePost.ts'
import type { Comment, Vote } from '../types/schleemit.ts'
import { countComments } from '../utils/comments.ts'
import { PostDetail } from './PostDetails.tsx'
import { messageCard } from './styles.ts'

interface PostPageProps {
  now: number
  votes: Record<string, Vote | null>
  commentsByPostId: Record<string, Comment[]>
  onAddComment: (postId: string, body: string, parentId?: string) => void
}

export function PostPage({ now, votes, commentsByPostId, onAddComment }: PostPageProps) {
  // The route is "/posts/:postId", so the :postId part of the address lands here
  const { postId = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const postQuery = usePost(postId)

  const deleteMutation = useMutation({
    mutationFn: () => deletePost(postId),
    onSuccess: async () => {
      navigate('/')
      // The post is gone: forget our copy, and refresh the feed so it disappears there too
      queryClient.removeQueries({ queryKey: ['posts', postId], exact: true })
      await queryClient.invalidateQueries({ queryKey: ['posts'], exact: true })
    },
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

  const post = postQuery.data
  const comments = commentsByPostId[postId] ?? []

  return (
    <PostDetail
      post={{ ...post, commentCount: countComments(comments) }}
      now={now}
      userVote={votes[postId] ?? null}
      // Only used to decide whether to show the buttons. The server decides for real.
      isOwner={user?.username === post.author}
      onDelete={() => deleteMutation.mutateAsync()}
      comments={comments}
      onAddComment={(body, parentId) => onAddComment(postId, body, parentId)}
    />
  )
}
