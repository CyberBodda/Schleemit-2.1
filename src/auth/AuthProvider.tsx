import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { fetchMe, login, logout, signup } from '../api/auth.ts'
import { AuthContext, type AuthValue } from './auth-context.ts'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()

  // "Who am I?" is asked once and cached under ['me']. Everything else reads it from there.
  const meQuery = useQuery({ queryKey: ['me'], queryFn: fetchMe })

  const value: AuthValue = {
    user: meQuery.data ?? null,
    isLoading: meQuery.isPending,
    login: async (credentials) => {
      // The server set the cookie. We put the user in the cache so the screen updates.
      queryClient.setQueryData(['me'], await login(credentials))
      // Votes are per viewer: re-ask the server so the arrows show MY votes
      void queryClient.invalidateQueries({ queryKey: ['posts'] })
      void queryClient.invalidateQueries({ queryKey: ['communities'] }) // the "joined" state is per viewer
    },
    signup: async (credentials) => {
      queryClient.setQueryData(['me'], await signup(credentials))
      void queryClient.invalidateQueries({ queryKey: ['posts'] })
      void queryClient.invalidateQueries({ queryKey: ['communities'] }) // the "joined" state is per viewer
    },
    logout: async () => {
      await logout()
      queryClient.setQueryData(['me'], null)
      void queryClient.invalidateQueries({ queryKey: ['posts'] })
      void queryClient.invalidateQueries({ queryKey: ['communities'] }) // the "joined" state is per viewer
    },
  }

  return <AuthContext value={value}>{children}</AuthContext>
}
