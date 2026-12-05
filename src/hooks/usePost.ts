import { useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchPost, NotFoundError } from '../api/posts.ts'
import { findCachedPost } from '../utils/postCache.ts'

// One post by id. The post page and the edit page both use this, so they share
// one cached copy instead of each asking the server.
export function usePost(postId: string) {
  const queryClient = useQueryClient()

  return useQuery({
    // ['posts', 'abc'] sits under ['posts'], so refreshing the feed refreshes this too
    queryKey: ['posts', postId],
    queryFn: () => fetchPost(postId),
    // If the post is already in a loaded feed, show that copy while we fetch the fresh one
    placeholderData: () => findCachedPost(queryClient, postId),
    // A post that doesn't exist won't appear if we ask again, so only retry other errors
    retry: (failureCount, error) => !(error instanceof NotFoundError) && failureCount < 1,
  })
}
