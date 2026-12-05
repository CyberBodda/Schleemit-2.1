import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { fetchPostsPage } from '../api/posts.ts'
import type { FeedParams } from '../types/schleemit.ts'

// The feed, one page at a time. useInfiniteQuery keeps every page we have loaded
// and asks for the next one with the cursor the previous page gave us.
export function useFeed(params: FeedParams) {
  const query = useInfiniteQuery({
    // Different sort, community or search = a different cache entry
    queryKey: ['posts', 'list', params],
    queryFn: ({ pageParam }) => fetchPostsPage(params, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor, // null = no more pages
    // While a new search loads, keep showing the old results instead of a blank
    placeholderData: keepPreviousData,
  })

  // Glue the pages into one list. If a refresh shifted a post onto two pages,
  // keep only its first appearance.
  const posts = useMemo(() => {
    const seen = new Set<string>()
    return (query.data?.pages ?? [])
      .flatMap((page) => page.posts)
      .filter((post) => !seen.has(post.id) && seen.add(post.id))
  }, [query.data])

  return { query, posts }
}
