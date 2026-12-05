import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { fetchComments } from '../api/comments.ts'
import { buildTree } from '../utils/comments.ts'

// The comments of one post, as a tree. The cache keeps the flat list (that is
// what the server sends, and what voting patches); the tree is derived from it.
export function useComments(postId: string) {
  const query = useQuery({ queryKey: ['comments', postId], queryFn: () => fetchComments(postId) })
  const tree = useMemo(() => buildTree(query.data ?? []), [query.data])
  return { query, tree }
}
