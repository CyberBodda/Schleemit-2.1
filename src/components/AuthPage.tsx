import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { useAuth } from '../auth/auth-context.ts'

const inputClass =
  'w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-orange-500 focus:outline-none'

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { user, login, signup } = useAuth()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const isSignup = mode === 'signup'
  // The page that sent us here, so we can go back to it afterwards
  const from = (location.state as { from?: string } | null)?.from ?? '/'

  // Logged in already, or just now: this page has nothing left to do
  if (user) return <Navigate to={from} replace />

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)
    setError(null)
    try {
      await (isSignup ? signup : login)({ username, password })
      // Success: `user` is now set, so the <Navigate> above takes over
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setIsSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto w-full max-w-sm space-y-4 rounded-xl border border-neutral-200 bg-white p-6"
    >
      <h1 className="text-lg font-bold text-neutral-900">
        {isSignup ? 'Create your account' : 'Log in'}
      </h1>

      <div>
        <label htmlFor="username" className="mb-1 block text-xs font-semibold text-neutral-700">
          Username
        </label>
        <input
          id="username"
          type="text"
          required
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className={inputClass}
        />
        {isSignup && (
          <p className="mt-1 text-xs text-neutral-500">
            3 to 20 letters, numbers or underscores
          </p>
        )}
      </div>

      <div>
        <label htmlFor="password" className="mb-1 block text-xs font-semibold text-neutral-700">
          Password
        </label>
        <input
          id="password"
          type="password"
          required
          minLength={isSignup ? 8 : undefined}
          autoComplete={isSignup ? 'new-password' : 'current-password'}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={inputClass}
        />
        {isSignup && <p className="mt-1 text-xs text-neutral-500">At least 8 characters</p>}
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full rounded-full bg-orange-600 py-2 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
      >
        {isSubmitting ? 'Please wait…' : isSignup ? 'Sign up' : 'Log in'}
      </button>

      <p className="text-center text-xs text-neutral-500">
        {isSignup ? 'Already have an account? ' : 'New here? '}
        <Link
          to={isSignup ? '/login' : '/signup'}
          state={location.state}
          className="font-semibold text-orange-700 hover:underline"
        >
          {isSignup ? 'Log in' : 'Sign up'}
        </Link>
      </p>
    </form>
  )
}
