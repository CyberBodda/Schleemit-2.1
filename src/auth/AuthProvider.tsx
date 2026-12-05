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
    },
    signup: async (credentials) => {
      queryClient.setQueryData(['me'], await signup(credentials))
    },
    logout: async () => {
      await logout()
      queryClient.setQueryData(['me'], null)
    },
  }

  return <AuthContext value={value}>{children}</AuthContext>
}
