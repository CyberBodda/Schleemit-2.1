import type { ProfileCommentsPage, UserProfile } from '../types/schleemit.ts'
import { NotFoundError } from './posts.ts'

export async function fetchProfile(username: string): Promise<UserProfile> {
  const res = await fetch(`/api/users/${encodeURIComponent(username)}`)
  if (res.status === 404) throw new NotFoundError('There is no user with that name')
  if (!res.ok) throw new Error(`Could not load the profile (error ${res.status})`)
  return res.json()
}

export async function fetchUserComments(
  username: string,
  cursor: string | null,
): Promise<ProfileCommentsPage> {
  const query = new URLSearchParams()
  if (cursor) query.set('cursor', cursor)
  const res = await fetch(`/api/users/${encodeURIComponent(username)}/comments?${query}`)
  if (!res.ok) throw new Error(`Could not load comments (error ${res.status})`)
  return res.json()
}
