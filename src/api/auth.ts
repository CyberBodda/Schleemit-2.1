import type { User } from '../types/schleemit.ts'
import { postJson } from './http.ts'

export interface Credentials {
  username: string
  password: string
}

// "Who am I?" The browser sends the session cookie by itself with every request;
// our code never touches it (it is httpOnly), which is the point.
export async function fetchMe(): Promise<User | null> {
  const res = await fetch('/api/auth/me')
  if (!res.ok) throw new Error(`Could not check your login (error ${res.status})`)
  const data: { user: User | null } = await res.json()
  return data.user
}

export async function signup(credentials: Credentials): Promise<User> {
  const data = await postJson<{ user: User }>('/api/auth/signup', credentials)
  return data.user
}

export async function login(credentials: Credentials): Promise<User> {
  const data = await postJson<{ user: User }>('/api/auth/login', credentials)
  return data.user
}

export async function logout(): Promise<void> {
  await postJson<void>('/api/auth/logout')
}
