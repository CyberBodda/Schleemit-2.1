import { Link } from 'react-router'
import type { Community } from '../types/schleemit.ts'
import { planetBackground } from '../utils/worlds.ts'

// Night's left rail: every world as a round planet. A lime ring marks the one that is open.
export function WorldsRail({ communities, active }: { communities: Community[]; active: string | null }) {
  return (
    <nav
      aria-label="Your worlds"
      className="card flex w-[68px] flex-none flex-col items-center gap-3.5 py-3.5"
    >
      {communities.map((c) => (
        <Link
          key={c.name}
          to={`/c/${c.name}`}
          aria-label={`sch/${c.name}`}
          title={`sch/${c.name}`}
          className="block size-11 rounded-full border-[2.5px] border-[#05070F] shadow-[3px_3px_0_#05070F]"
          style={{
            background: planetBackground(c.name),
            boxShadow: `${active === c.name ? '0 0 0 3px #A6E22E,' : ''}3px 3px 0 #05070F`,
          }}
        />
      ))}
      <Link
        to="/communities/new"
        aria-label="Find more worlds"
        title="Find more worlds"
        className="grid size-11 place-items-center rounded-full border-[2.5px] border-dashed border-[#A6E22E] text-[22px] font-bold text-[#A6E22E] no-underline"
      >
        +
      </Link>
    </nav>
  )
}
