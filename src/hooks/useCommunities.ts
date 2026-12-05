import { useQuery } from '@tanstack/react-query'
import { fetchCommunities } from '../api/communities.ts'

// Every community, shared by the sidebar, the community page and the post form
export function useCommunities() {
  return useQuery({ queryKey: ['communities'], queryFn: fetchCommunities })
}
