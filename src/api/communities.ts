import type { Community } from '../types/schleemit.ts'
import { postJson, sendJson } from './http.ts'

export async function fetchCommunities(): Promise<Community[]> {
  const res = await fetch('/api/communities')
  if (!res.ok) throw new Error(`Could not load communities (error ${res.status})`)
  return res.json()
}

export interface NewCommunity {
  name: string
  description: string
}

export function createCommunity(community: NewCommunity): Promise<Community> {
  return postJson<Community>('/api/communities', community)
}

export function setMembership(
  name: string,
  joined: boolean,
): Promise<{ memberCount: number; joined: boolean }> {
  return sendJson('PUT', `/api/communities/${encodeURIComponent(name)}/membership`, { joined })
}
