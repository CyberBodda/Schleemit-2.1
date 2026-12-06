import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api/notifications.ts'

const POLL_MS = 60_000

// The number on the bell. There are no push messages here: the browser simply asks again
// every minute (and when you come back to the tab), which is plenty for a forum.
export function useUnreadCount(enabled: boolean) {
  return useQuery({
    queryKey: ['notifications', 'count'],
    queryFn: fetchUnreadCount,
    enabled,
    refetchInterval: POLL_MS, // by default TanStack pauses this while the tab is hidden
  })
}

// The list inside the panel: fetched only while it is open
export function useNotificationList(enabled: boolean) {
  return useQuery({ queryKey: ['notifications', 'list'], queryFn: fetchNotifications, enabled })
}

// Both mutations just refresh everything under ['notifications'] afterwards
export function useMarkRead() {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['notifications'] })
  return {
    markOne: useMutation({ mutationFn: markNotificationRead, onSuccess: refresh }),
    markAll: useMutation({ mutationFn: markAllNotificationsRead, onSuccess: refresh }),
  }
}
