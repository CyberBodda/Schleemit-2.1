import type { AppNotification } from '../types/schleemit.ts'
import { postJson, sendJson } from './http.ts'

export async function fetchNotifications(): Promise<{ unreadCount: number; items: AppNotification[] }> {
  const res = await fetch('/api/notifications')
  if (!res.ok) throw new Error(`Could not load notifications (error ${res.status})`)
  return res.json()
}

export async function fetchUnreadCount(): Promise<number> {
  const res = await fetch('/api/notifications/unread-count')
  if (!res.ok) throw new Error(`Could not load notifications (error ${res.status})`)
  return (await res.json()).count
}

export function markNotificationRead(id: string): Promise<void> {
  return sendJson<void>('PUT', `/api/notifications/${encodeURIComponent(id)}/read`)
}

export function markAllNotificationsRead(): Promise<void> {
  return postJson<void>('/api/notifications/read-all')
}
