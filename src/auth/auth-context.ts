import { createContext, useContext } from 'react'
import type { Credentials } from '../api/auth.ts'
import type { User } from '../types/schleemit.ts'

export interface AuthValue {
  user: User | null
  isLoading: boolean
  login: (credentials: Credentials) => Promise<void>
  signup: (credentials: Credentials) => Promise<void>
  logout: () => Promise<void>
}

// A context is a shared value any component can read without it being passed
// down through props. Perfect for "who is logged in", which nearly everything needs.
export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth(): AuthValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
