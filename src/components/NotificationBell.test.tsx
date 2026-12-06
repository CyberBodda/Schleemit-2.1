import { focusManager } from '@tanstack/react-query'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { http, HttpResponse, server } from '../test/server.ts'
import { renderApp } from '../test/render.tsx'
import type { AppNotification } from '../types/schleemit.ts'
import { NotificationBell } from './NotificationBell.tsx'

const item = (over: Partial<AppNotification>): AppNotification => ({
  id: 'n1',
  type: 'new_comment',
  actor: 'bob',
  postId: 'p1',
  postTitle: 'Hello world',
  snippet: 'Nice post!',
  read: false,
  createdAt: 0,
  ...over,
})

function mockInbox(items: AppNotification[], count = items.filter((n) => !n.read).length) {
  server.use(
    http.get('/api/notifications/unread-count', () => HttpResponse.json({ count })),
    http.get('/api/notifications', () => HttpResponse.json({ unreadCount: count, items })),
  )
}

describe('NotificationBell', () => {
  it('shows the unread count on the button', async () => {
    mockInbox([item({}), item({ id: 'n2' })])
    renderApp(<NotificationBell />)
    expect(await screen.findByRole('button', { name: 'Notifications, 2 unread' })).toBeInTheDocument()
  })

  it('has no count when everything is read', async () => {
    mockInbox([item({ read: true })])
    renderApp(<NotificationBell />)
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument()
  })

  it('lists what happened, in words', async () => {
    mockInbox([
      item({}),
      item({ id: 'n2', type: 'reply', actor: 'carol', snippet: 'Agreed' }),
      item({ id: 'n3', type: 'new_post', actor: 'dave', snippet: null, read: true }),
    ])
    renderApp(<NotificationBell />)
    await userEvent.click(await screen.findByRole('button', { name: /Notifications/ }))

    const panel = await screen.findByRole('region', { name: 'Notifications' })
    expect(within(panel).getByText(/bob commented on your post/)).toBeInTheDocument()
    expect(within(panel).getByText(/carol replied to your comment/)).toBeInTheDocument()
    expect(within(panel).getByText(/dave posted in a world you joined/)).toBeInTheDocument()
    expect(within(panel).getByText('“Nice post!”')).toBeInTheDocument()
  })

  it('says so when there is nothing', async () => {
    mockInbox([])
    renderApp(<NotificationBell />)
    await userEvent.click(await screen.findByRole('button', { name: 'Notifications' }))
    expect(await screen.findByText(/Nothing yet/)).toBeInTheDocument()
  })

  it('marks one read and goes to its post when you press it', async () => {
    mockInbox([item({})])
    let marked = ''
    server.use(
      http.put('/api/notifications/:id/read', ({ params }) => {
        marked = String(params.id)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderApp(<NotificationBell />)
    await userEvent.click(await screen.findByRole('button', { name: /Notifications/ }))
    await userEvent.click(await screen.findByRole('link', { name: /bob commented on your post/ }))

    await waitFor(() => expect(marked).toBe('n1'))
    expect(screen.getByTestId('location')).toHaveTextContent('/posts/p1')
    expect(screen.queryByRole('region', { name: 'Notifications' })).not.toBeInTheDocument() // closed
  })

  it('marks everything read', async () => {
    mockInbox([item({}), item({ id: 'n2' })])
    let called = false
    server.use(
      http.post('/api/notifications/read-all', () => {
        called = true
        return new HttpResponse(null, { status: 204 })
      }),
    )
    renderApp(<NotificationBell />)
    await userEvent.click(await screen.findByRole('button', { name: /Notifications/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Mark all read' }))
    await waitFor(() => expect(called).toBe(true))
  })

  it('closes with Escape', async () => {
    mockInbox([item({})])
    renderApp(<NotificationBell />)
    await userEvent.click(await screen.findByRole('button', { name: /Notifications/ }))
    expect(await screen.findByRole('region', { name: 'Notifications' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('region', { name: 'Notifications' })).not.toBeInTheDocument()
  })

  it('lights up the creature while anything is unread, and plays the arrival when a new one comes', async () => {
    let count = 1
    server.use(http.get('/api/notifications/unread-count', () => HttpResponse.json({ count })))
    renderApp(<NotificationBell />)
    const creature = await screen.findByRole('button', { name: 'Notifications, 1 unread' })
    expect(creature).toHaveClass('unread')
    expect(creature).not.toHaveClass('arrive') // the first answer is not an arrival

    // another one arrives; the tab regaining focus is what makes the bell ask again
    count = 2
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    const after = await screen.findByRole('button', { name: 'Notifications, 2 unread' })
    expect(after).toHaveClass('arrive')

    // and reading them all ends the signalling
    count = 0
    act(() => {
      focusManager.setFocused(false)
      focusManager.setFocused(true)
    })
    const quiet = await screen.findByRole('button', { name: 'Notifications' })
    expect(quiet).not.toHaveClass('unread')
    expect(quiet).not.toHaveClass('arrive')
  })
})
