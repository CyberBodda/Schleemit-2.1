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
  return (
    <header className="sticky top-0 z-10 border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-6 py-3">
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
        <div className="relative flex-1 max-w-md">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search posts or subreddits..."
            className="w-full rounded-full border border-neutral-200 bg-neutral-100 px-4 py-1.5 text-sm text-neutral-900 placeholder:text-neutral-500 focus:border-orange-500 focus:bg-white focus:outline-none"
          />
        </div>

        {/* Action button */}
        <button
          type="button"
          onClick={onCreateClick}
          className="rounded-full bg-orange-600 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-orange-700"
        >
          + Create
        </button>
      </div>
    </header>
  )
}