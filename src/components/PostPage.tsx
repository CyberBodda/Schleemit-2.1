import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router'
import { deletePost } from '../api/posts.ts'
import { useAuth } from '../auth/auth-context.ts'
import { addComment, deleteComment, editComment } from '../api/comments.ts'
import { useCommentVoting } from '../hooks/useCommentVoting.ts'
import { useComments } from '../hooks/useComments.ts'
import { usePost } from '../hooks/usePost.ts'
import { usePostVoting } from '../hooks/usePostVoting.ts'
import { PostDetail } from './PostDetails.tsx'
import { messageCard } from './styles.ts'

interface PostPageProps {
  now: number
  // Set when the page sits inside another layout (the night reader); otherwise it comes from the address
  postId?: string
}

export function PostPage({ now, postId: openId }: PostPageProps) {
  // The route is "/posts/:postId", so the :postId part of the address lands here
  const params = useParams()
  const postId = openId ?? params.postId ?? ''
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const postQuery = usePost(postId)
  const toggleVote = usePostVoting()
  const { query: commentsQuery, tree } = useComments(postId)
  const toggleCommentVote = useCommentVoting(postId)

  const commentMutation = useMutation({
    mutationFn: (c: { body: string; parentId?: string }) => addComment(postId, c),
    // New comment: refresh the thread, and the post's comment count in the feed
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ['comments', postId] }),
        queryClient.invalidateQueries({ queryKey: ['posts'] }),
      ]),
  })

  const deleteMutation = useMutation({
    mutationFn: () => deletePost(postId),
    onSuccess: async () => {
      navigate('/')
      // The post is gone: forget our copy, and refresh the feed so it disappears there too
      queryClient.removeQueries({ queryKey: ['posts', postId], exact: true })
      await queryClient.invalidateQueries({ queryKey: ['posts', 'list'] })
    },
  })

  // Edited or deleted: the thread changed, and deleting also changes the post's count
  const refreshThread = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['comments', postId] }),
      queryClient.invalidateQueries({ queryKey: ['posts'] }),
    ])
  const editCommentMutation = useMutation({
    mutationFn: (c: { id: string; body: string }) => editComment(c.id, c.body),
    onSuccess: refreshThread,
  })
  const deleteCommentMutation = useMutation({
    mutationFn: (id: string) => deleteComment(id),
    onSuccess: refreshThread,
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

  return (
    <PostDetail
      post={post}
      now={now}
      onVote={(direction) => toggleVote(post, direction)}
      // Only used to decide whether to show the buttons. The server decides for real.
      isOwner={user?.username === post.author}
      onDelete={() => deleteMutation.mutateAsync()}
      isLoggedIn={user !== null}
      comments={tree}
      commentsState={commentsQuery.isPending ? 'loading' : commentsQuery.isError ? 'error' : 'ready'}
      onAddComment={async (body, parentId) => {
        await commentMutation.mutateAsync(parentId ? { body, parentId } : { body })
      }}
      currentUsername={user?.username ?? null}
      onEditComment={async (id, body) => {
        await editCommentMutation.mutateAsync({ id, body })
      }}
      onDeleteComment={(id) => deleteCommentMutation.mutateAsync(id)}
      onVoteComment={toggleCommentVote}
    />
  )
}
