import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../auth/auth-context.ts'
import { messageCard } from './styles.ts'

// A route guard. Pages nested inside it only show for logged-in users. Everyone
// else is sent to log in, and brought back here afterwards.
export function RequireAuth() {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  // Don't send people to log in before we know whether they already are
  if (isLoading) return <div className={messageCard}>Loading…</div>

  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />

  // <Outlet /> is where the nested page goes
  return <Outlet />
}
