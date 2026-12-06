import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useAuth } from '../auth/auth-context.ts'
import { useDimension } from '../dimension/dimension-context.ts'
import { DimensionSwitch } from './DimensionSwitch.tsx'
import { Logo } from './Logo.tsx'
import { NotificationBell } from './NotificationBell.tsx'
import './navbar.css'

interface HeaderProps {
  searchQuery: string
  onSearchChange: (value: string) => void
  onCreateClick?: () => void
  onLogoClick?: () => void
}

const SearchIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
)

const Wordmark = () => (
  <span className="wordmark">
    schleem<span className="it">it</span>
  </span>
)

export function Header({ searchQuery, onSearchChange, onCreateClick, onLogoClick }: HeaderProps) {
  const { user, isLoading, logout } = useAuth()
  const location = useLocation()
  const { dimension, calmSky, setCalmSky } = useDimension()
  const searchRef = useRef<HTMLInputElement>(null)
  // On a phone the search is hidden until you press the magnifier
  const [searchOpen, setSearchOpen] = useState(false)

  // Press "/" anywhere (except while typing in a field) to jump to the search box
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const typing = target.matches('input, textarea, select, [contenteditable]')
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        setSearchOpen(true)
        searchRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <header className={`navbar${searchOpen ? ' search-open' : ''}`}>
      {/* Logged in, the creature is the notification button and the wordmark takes over as
          the way home (design: schleemit-creature-notification). Logged out, it is one home button. */}
      {user ? (
        <div className="brand-wrap">
          <NotificationBell />
          <button type="button" className="home" onClick={onLogoClick} aria-label="schleemit home">
            <Wordmark />
          </button>
        </div>
      ) : (
        <button type="button" className="logo" onClick={onLogoClick} aria-label="schleemit home">
          <Logo dimension={dimension} />
          <Wordmark />
        </button>
      )}

      <label className="search">
        <SearchIcon />
        <span className="sr-only">Search schleemit</span>
        <input
          ref={searchRef}
          type="search"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search across worlds"
        />
        <span className="kbd" aria-hidden="true">/</span>
      </label>

      <div className="actions">
        <button
          type="button"
          className="icon-btn search-mini"
          aria-label="Search"
          aria-expanded={searchOpen}
          onClick={() => {
            setSearchOpen((open) => !open)
            // wait for the bar to appear, then put the cursor in it
            setTimeout(() => searchRef.current?.focus(), 0)
          }}
        >
          <SearchIcon />
        </button>

        <button
          type="button"
          className="icon-btn calm-btn"
          aria-label="Calm sky"
          aria-pressed={calmSky}
          title={calmSky ? 'Calm sky is on: the background is still' : 'Calm sky: freeze the background to save battery'}
          onClick={() => setCalmSky(!calmSky)}
        >
          {/* a leaf when calm, a sparkle when the sky is animated */}
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {calmSky ? (
              <path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14M5 19l7-7" />
            ) : (
              <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" />
            )}
          </svg>
        </button>
        <DimensionSwitch />

        {/* Wait until we know who you are, so "Log in" doesn't flash for a second */}
        {!isLoading &&
          (user ? (
            <>
              <Link to={`/u/${user.username}`} className="profile-link">
                u/{user.username}
              </Link>
              <button type="button" className="btn ghost" onClick={() => logout().catch(console.error)}>
                Teleport out
              </button>
            </>
          ) : (
            <Link to="/login" state={{ from: location.pathname }} className="btn ghost">
              Teleport in
            </Link>
          ))}

        <button type="button" className="btn cta" onClick={onCreateClick} aria-label="Open a portal">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <ellipse cx="12" cy="15" rx="9" ry="4" />
            <path d="M12 3v8M8.5 7.5 12 11l3.5-3.5" />
          </svg>
          <span>
            Open<span className="cta-long"> a portal</span>
          </span>
        </button>
      </div>
    </header>
  )
}
