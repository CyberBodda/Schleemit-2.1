import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useDimension } from '../dimension/dimension-context.ts'
import { useMarkRead, useNotificationList, useUnreadCount } from '../hooks/useNotifications.ts'
import type { AppNotification } from '../types/schleemit.ts'
import { Logo } from './Logo.tsx'

function describe(n: AppNotification): string {
  if (n.type === 'new_comment') return `${n.actor} commented on your post`
  if (n.type === 'reply') return `${n.actor} replied to your comment`
  return `${n.actor} posted in a world you joined`
}

// Notifications are carried by the logo creature (design: schleemit-creature-notification).
// While anything is unread its antennae glow by day and its spots blink by night, and a
// slime-drop badge shows the count. When a new one arrives it hops and a drop falls in.
// Press it to open the latest notifications; pressing one marks it read and goes to its post.
export function NotificationBell() {
  const { dimension } = useDimension()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const unread = useUnreadCount(true)
  const count = unread.data ?? 0

  // A new notification has arrived when the count goes UP between two answers. The first
  // answer is only "where we are", so it never counts. (Adjusting state while rendering,
  // guarded so it settles after one extra pass, the same way Logo.tsx does.)
  const [seen, setSeen] = useState<number | null>(null)
  const [arriving, setArriving] = useState(false)
  if (unread.data !== undefined && seen !== unread.data) {
    setSeen(unread.data)
    setArriving(seen !== null && unread.data > seen)
  }
  useEffect(() => {
    if (!arriving) return
    const timer = window.setTimeout(() => setArriving(false), 900)
    return () => window.clearTimeout(timer)
  }, [arriving])
  const list = useNotificationList(open)
  const { markOne, markAll } = useMarkRead()

  // Close on Escape or a press anywhere outside
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onPress = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPress)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPress)
    }
  }, [open])

  const items = list.data?.items ?? []

  return (
    <div className="bell" ref={wrapRef}>
      <button
        type="button"
        className={`logo${count > 0 ? ' unread' : ''}${arriving ? ' arrive' : ''}`}
        aria-label={count > 0 ? `Notifications, ${count} unread` : 'Notifications'}
        aria-expanded={open}
        aria-controls="notification-panel"
        onClick={() => setOpen((o) => !o)}
      >
        <Logo dimension={dimension} />
        <span className="ping" />
        <span className="ping p2" />
        <svg className="zapsvg" viewBox="0 0 60 22" aria-hidden="true">
          <path d="M12 18l-5-6M30 11V2M48 18l5-6" fill="none" stroke="#F5E663" strokeWidth="3" strokeLinecap="round" />
        </svg>
        <span className="sig-badge" aria-hidden="true">
          <b>{count > 99 ? '99+' : count}</b>
          <i className="drip" />
        </span>
        {arriving && <span className="fall" aria-hidden="true" />}
      </button>

      {open && (
        <section id="notification-panel" className="bell-panel" aria-label="Notifications">
          <div className="bell-head">
            <h2>Notifications</h2>
            <button
              type="button"
              className="bell-link"
              disabled={count === 0 || markAll.isPending}
              onClick={() => markAll.mutate()}
            >
              Mark all read
            </button>
          </div>

          {list.isPending ? (
            <p className="bell-empty">Loading…</p>
          ) : list.isError ? (
            <p className="bell-empty" role="alert">Could not load notifications.</p>
          ) : items.length === 0 ? (
            <p className="bell-empty">Nothing yet. Replies and new posts will show up here.</p>
          ) : (
            <ul>
              {items.map((n) => (
                <li key={n.id}>
                  <Link
                    to={`/posts/${n.postId}`}
                    className={`bell-item${n.read ? '' : ' unread'}`}
                    onClick={() => {
                      if (!n.read) markOne.mutate(n.id)
                      setOpen(false)
                    }}
                  >
                    <span className="bell-what">
                      {describe(n)}
                      {!n.read && <span className="sr-only"> (unread)</span>}
                    </span>
                    <span className="bell-post">{n.postTitle}</span>
                    {n.snippet && <span className="bell-snippet">“{n.snippet}”</span>}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
