import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router'
import { voteComment } from '../api/comments.ts'
import { useAuth } from '../auth/auth-context.ts'
import type { Comment, Vote } from '../types/schleemit.ts'
import { nextVote } from '../utils/votes.ts'

const valueOf = (vote: Vote | null) => (vote === 'up' ? 1 : vote === 'down' ? -1 : 0)

// Same recipe as usePostVoting, but the cache holds the flat comment list of one post
export function useCommentVoting(postId: string) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const key = ['comments', postId]

  const patch = (commentId: string, change: (c: Comment) => Comment) =>
    queryClient.setQueryData<Comment[]>(key, (list) =>
      list?.map((c) => (c.id === commentId ? change(c) : c)),
    )

  const mutation = useMutation({
    mutationKey: ['comment-vote'],
    scope: { id: 'comment-vote' },
    mutationFn: ({ commentId, vote }: { commentId: string; vote: Vote | null }) =>
      voteComment(commentId, vote),

    onMutate: async ({ commentId, vote }) => {
      await queryClient.cancelQueries({ queryKey: key })
      const before = queryClient.getQueryData<Comment[]>(key)?.find((c) => c.id === commentId)
      patch(commentId, (c) => ({
        ...c,
        score: c.score - valueOf(c.userVote) + valueOf(vote),
        userVote: vote,
      }))
      return { before }
    },
    onError: (_error, { commentId }, context) => {
      const before = context?.before
      if (before) patch(commentId, (c) => ({ ...c, score: before.score, userVote: before.userVote }))
    },
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: ['comment-vote'] }) === 1) {
        void queryClient.invalidateQueries({ queryKey: key })
      }
    },
  })

  return (comment: Comment, clicked: Vote) => {
    if (!user) {
      navigate('/login', { state: { from: location.pathname } })
      return
    }
    const fresh = queryClient.getQueryData<Comment[]>(key)?.find((c) => c.id === comment.id) ?? comment
    mutation.mutate({ commentId: comment.id, vote: nextVote(fresh.userVote, clicked) })
  }
}
