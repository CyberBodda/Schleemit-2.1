import type { InfiniteData, QueryClient } from '@tanstack/react-query'
import type { FeedPage, Post } from '../types/schleemit.ts'

// The same post can sit in several caches at once: the single-post copy, and every
// feed we have loaded (home, each community, each search, each sort), each split
// into pages. These helpers read and change it in all of them.
type FeedData = InfiniteData<FeedPage, string | null>
const FEEDS = ['posts', 'list']

export function findCachedPost(queryClient: QueryClient, postId: string): Post | undefined {
  const single = queryClient.getQueryData<Post>(['posts', postId])
  if (single) return single
  for (const [, data] of queryClient.getQueriesData<FeedData>({ queryKey: FEEDS })) {
    for (const page of data?.pages ?? []) {
      const found = page.posts.find((p) => p.id === postId)
      if (found) return found
    }
  }
  return undefined
}

export function patchCachedPost(
  queryClient: QueryClient,
  postId: string,
  change: (post: Post) => Post,
) {
  queryClient.setQueriesData<FeedData>({ queryKey: FEEDS }, (data) =>
    data && {
      ...data,
      pages: data.pages.map((page) => ({
        ...page,
        posts: page.posts.map((p) => (p.id === postId ? change(p) : p)),
      })),
    },
  )
  queryClient.setQueryData<Post>(['posts', postId], (post) => post && change(post))
}
