import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/auth-context.ts'

interface HeaderProps {
  searchQuery: string
  onSearchChange: (value: string) => void
  onCreateClick?: () => void
  onLogoClick?: () => void
}

export function Header({
  searchQuery,
  onSearchChange,
  onCreateClick,
  onLogoClick,
}: HeaderProps) {
  const { user, isLoading, logout } = useAuth()
  const location = useLocation()

  return (
    <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-3 md:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-2 text-lg font-bold tracking-tight text-neutral-900"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-600 text-sm font-bold text-white">
            sch/
          </span>
          <span>schleemit</span>
        </button>

        {/* Search bar */}
        <div className="relative order-last w-full sm:order-none sm:w-auto sm:max-w-md sm:flex-1">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search post titles..."
            className="w-full rounded-full border border-neutral-200 bg-neutral-100 px-4 py-1.5 text-sm text-neutral-900 placeholder:text-neutral-500 focus:border-orange-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          {/* Wait until we know who you are, so "Log in" doesn't flash for a second */}
          {!isLoading &&
            (user ? (
              <>
                <Link
                  to={`/u/${user.username}`}
                  className="hidden text-sm font-medium text-neutral-700 hover:underline sm:inline"
                >
                  u/{user.username}
                </Link>
                <button
                  type="button"
                  onClick={() => logout().catch(console.error)}
                  className="rounded-full px-3 py-1.5 text-sm font-semibold text-neutral-600 transition hover:bg-neutral-100"
                >
                  Log out
                </button>
              </>
            ) : (
              <Link
                to="/login"
                state={{ from: location.pathname }}
                className="rounded-full px-3 py-1.5 text-sm font-semibold text-neutral-600 transition hover:bg-neutral-100"
              >
                Log in
              </Link>
            ))}

          <button
            type="button"
            onClick={onCreateClick}
            className="rounded-full bg-orange-600 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-orange-700"
          >
            + Create
          </button>
        </div>
      </div>
    </header>
  )
}
