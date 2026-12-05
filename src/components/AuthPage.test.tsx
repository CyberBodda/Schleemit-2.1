import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'
import { http, HttpResponse, server } from '../test/server.ts'
import { renderApp } from '../test/render.tsx'
import { AuthPage } from './AuthPage.tsx'

const alice = { id: 'u1', username: 'alice' }

function renderAuth(route: Parameters<typeof renderApp>[1] = { route: '/login' }) {
  return renderApp(
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
      <Route path="*" element={<p>Landed somewhere else</p>} />
    </Routes>,
    route,
  )
}

async function fillIn(user: ReturnType<typeof userEvent.setup>, username: string, password: string) {
  await user.type(screen.getByLabelText('Username'), username)
  await user.type(screen.getByLabelText('Password'), password)
}

const location = () => screen.getByTestId('location').textContent

describe('logging in', () => {
  it('sends the username and password, then leaves the page', async () => {
    let received: unknown
    server.use(
      http.post('/api/auth/login', async ({ request }) => {
        received = await request.json()
        return HttpResponse.json({ user: alice })
      }),
    )
    const user = userEvent.setup()
    renderAuth()

    await fillIn(user, 'alice', 'hunter2hunter2')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByText('Landed somewhere else')).toBeInTheDocument()
    expect(received).toEqual({ username: 'alice', password: 'hunter2hunter2' })
    expect(location()).toBe('/')
  })

  it('goes back to the page that sent you here', async () => {
    server.use(http.post('/api/auth/login', () => HttpResponse.json({ user: alice })))
    const user = userEvent.setup()
    renderAuth({ route: { pathname: '/login', state: { from: '/posts/42' } } })

    await fillIn(user, 'alice', 'hunter2hunter2')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    await waitFor(() => expect(location()).toBe('/posts/42'))
  })

  it("shows the server's message and stays put when the password is wrong", async () => {
    server.use(
      http.post('/api/auth/login', () => HttpResponse.json({ error: 'Wrong username or password' }, { status: 401 })),
    )
    const user = userEvent.setup()
    renderAuth()

    await fillIn(user, 'alice', 'nope-nope-nope')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong username or password')
    expect(location()).toBe('/login')
    // and you can try again: the button is usable, the form is not wiped
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled()
    expect(screen.getByLabelText('Username')).toHaveValue('alice')
  })

  it('disables the button while waiting, so a double click cannot send twice', async () => {
    let calls = 0
    let release!: () => void
    const gate = new Promise<void>((resolve) => (release = resolve))
    server.use(
      http.post('/api/auth/login', async () => {
        calls++
        await gate
        return HttpResponse.json({ user: alice })
      }),
    )
    const user = userEvent.setup()
    renderAuth()
    await fillIn(user, 'alice', 'hunter2hunter2')

    await user.click(screen.getByRole('button', { name: 'Log in' }))
    const waiting = await screen.findByRole('button', { name: 'Please wait…' })
    expect(waiting).toBeDisabled()
    await user.click(waiting)
    release()

    expect(await screen.findByText('Landed somewhere else')).toBeInTheDocument()
    expect(calls).toBe(1)
  })

  it('shows an error, not a crash, when the server cannot be reached', async () => {
    server.use(http.post('/api/auth/login', () => HttpResponse.error()))
    const user = userEvent.setup()
    renderAuth()
    await fillIn(user, 'alice', 'hunter2hunter2')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled()
  })

  it('does not ask people who are already logged in to log in again', async () => {
    server.use(http.get('/api/auth/me', () => HttpResponse.json({ user: alice })))
    renderAuth()
    expect(await screen.findByText('Landed somewhere else')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Log in' })).not.toBeInTheDocument()
  })

  it('does not show the sign-up hints, and links to sign up', () => {
    renderAuth()
    expect(screen.queryByText('At least 8 characters')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup')
  })
})

describe('signing up', () => {
  it('explains the rules and enforces the password length in the form', () => {
    renderAuth({ route: '/signup' })
    expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument()
    expect(screen.getByText('3 to 20 letters, numbers or underscores')).toBeInTheDocument()
    expect(screen.getByText('At least 8 characters')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toHaveAttribute('minlength', '8')
  })

  it('creates the account and leaves the page', async () => {
    let received: unknown
    server.use(
      http.post('/api/auth/signup', async ({ request }) => {
        received = await request.json()
        return HttpResponse.json({ user: alice }, { status: 201 })
      }),
    )
    const user = userEvent.setup()
    renderAuth({ route: '/signup' })
    await fillIn(user, 'alice', 'a-long-password')
    await user.click(screen.getByRole('button', { name: 'Sign up' }))

    expect(await screen.findByText('Landed somewhere else')).toBeInTheDocument()
    expect(received).toEqual({ username: 'alice', password: 'a-long-password' })
  })

  it('shows "taken" when the name is already used', async () => {
    server.use(http.post('/api/auth/signup', () => HttpResponse.json({ error: 'That username is taken' }, { status: 409 })))
    const user = userEvent.setup()
    renderAuth({ route: '/signup' })
    await fillIn(user, 'alice', 'a-long-password')
    await user.click(screen.getByRole('button', { name: 'Sign up' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('That username is taken')
  })

  it('links to log in', () => {
    renderAuth({ route: '/signup' })
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
  })
})
