import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router'
import { votePost } from '../api/posts.ts'
import { useAuth } from '../auth/auth-context.ts'
import type { Post, Vote } from '../types/schleemit.ts'
import { nextVote, withVote } from '../utils/votes.ts'

interface VoteVariables {
  postId: string
  vote: Vote | null
}

// Returns a function: toggleVote(post, 'up'). It updates the screen immediately
// (optimistic update) and tells the server in the background.
export function usePostVoting() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()

  // Change one post inside BOTH caches: the feed list and the single-post copy.
  const patchPost = (postId: string, change: (post: Post) => Post) => {
    queryClient.setQueryData<Post[]>(['posts'], (list) =>
      list?.map((p) => (p.id === postId ? change(p) : p)),
    )
    queryClient.setQueryData<Post>(['posts', postId], (post) => post && change(post))
  }

  const mutation = useMutation({
    mutationKey: ['vote'],
    // One vote request at a time. Click five times fast and the requests go out
    // in order, so the last click is the one the server ends up with.
    scope: { id: 'vote' },
    mutationFn: ({ postId, vote }: VoteVariables) => votePost(postId, vote),

    onMutate: async ({ postId, vote }) => {
      // Cancel any refetch in flight, or its old answer would overwrite our guess
      await queryClient.cancelQueries({ queryKey: ['posts'] })
      const current =
        queryClient.getQueryData<Post>(['posts', postId]) ??
        queryClient.getQueryData<Post[]>(['posts'])?.find((p) => p.id === postId)
      patchPost(postId, (post) => withVote(post, vote))
      // Remember how it was, so a failure can put it back
      return { previous: current && { score: current.score, userVote: current.userVote } }
    },

    onError: (_error, { postId }, context) => {
      if (context?.previous) patchPost(postId, (post) => ({ ...post, ...context.previous }))
    },

    // Success or failure, fetch the truth from the server once the last click is done
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: ['vote'] }) === 1) {
        void queryClient.invalidateQueries({ queryKey: ['posts'] })
      }
    },
  })

  return (post: Post, clicked: Vote) => {
    // Voting needs an account. (The server checks too: this is the friendly version.)
    if (!user) {
      navigate('/login', { state: { from: location.pathname } })
      return
    }
    // Read the freshest copy of the post, so a quick second click sees the first
    const fresh =
      queryClient.getQueryData<Post>(['posts', post.id]) ??
      queryClient.getQueryData<Post[]>(['posts'])?.find((p) => p.id === post.id) ??
      post
    mutation.mutate({ postId: post.id, vote: nextVote(fresh.userVote, clicked) })
  }
}
