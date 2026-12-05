import { Link } from 'react-router'
import type { Community } from '../types/schleemit.ts'

interface SidebarProps {
  communities: Community[]
  // The community whose page is open, or null on the home feed
  activeCommunity: string | null
  onCreateClick: () => void
}

const itemClass = (active: boolean) =>
  `shrink-0 rounded-lg md:w-full px-3 py-2 text-left text-sm font-medium transition ${
    active ? 'bg-orange-50 text-orange-700' : 'text-neutral-700 hover:bg-neutral-100'
  }`

export function Sidebar({ communities, activeCommunity, onCreateClick }: SidebarProps) {
  return (
    <aside className="order-first md:order-none md:space-y-4">
      <div className="card p-4">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-500">
          Your worlds
        </h2>
        {/* Real links: each community has its own address, /c/<name> */}
        <nav className="flex gap-2 overflow-x-auto md:block md:space-y-1">
          <Link to="/" className={`block ${itemClass(activeCommunity === null)}`}>
            🏠 All portals
          </Link>
          {communities.map((c) => (
            <Link
              key={c.name}
              to={`/c/${c.name}`}
              aria-current={activeCommunity === c.name ? 'page' : undefined}
              className={`block ${itemClass(activeCommunity === c.name)}`}
            >
              sch/{c.name}
            </Link>
          ))}
          <Link
            to="/communities/new"
            className="block shrink-0 rounded-lg px-3 py-2 text-sm font-semibold text-orange-700 transition hover:bg-orange-50 md:w-full"
          >
            + New world
          </Link>
        </nav>
      </div>

      {/* Hidden on phones, where the header has + Create */}
      <div className="hidden card p-4 md:block">
        <h2 className="mb-1 text-sm font-bold text-neutral-900">
          {activeCommunity ? `sch/${activeCommunity}` : 'All portals'}
        </h2>
        <p className="mb-4 text-xs leading-relaxed text-neutral-600">
          {activeCommunity
            ? `Browsing portals in sch/. Open one to share a link, question or story with this world.`
            : 'Every portal from every world, in one place.'}
        </p>
        <button
          type="button"
          onClick={onCreateClick}
          className="w-full rounded-full bg-orange-600 py-2 text-sm font-semibold text-white transition hover:bg-orange-700"
        >
          Open a portal
        </button>
      </div>
    </aside>
  )
}
