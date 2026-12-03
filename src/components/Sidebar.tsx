interface SidebarProps {
  subreddits: string[]
  selectedSubreddit: string | null
  onSelectSubreddit: (subreddit: string | null) => void
  onCreateClick: () => void
}

export function Sidebar({
  subreddits,
  selectedSubreddit,
  onSelectSubreddit,
  onCreateClick,
}: SidebarProps) {
  return (
    <aside className="order-first md:order-none md:space-y-4">
      {/* Subreddit filter list */}
      <div className="rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-neutral-500">
          Communities
        </h2>
        <nav className="flex gap-2 overflow-x-auto md:block md:space-y-1">
          <button
            type="button"
            onClick={() => onSelectSubreddit(null)}
            className={`shrink-0 rounded-lg md:w-full px-3 py-2 text-left text-sm font-medium transition ${
              selectedSubreddit === null
                ? 'bg-orange-50 text-orange-700'
                : 'text-neutral-700 hover:bg-neutral-100'
            }`}
          >
            🏠 All Posts
          </button>
          {subreddits.map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => onSelectSubreddit(sub)}
              className={`shrink-0 rounded-lg md:w-full px-3 py-2 text-left text-sm font-medium transition ${
                selectedSubreddit === sub
                  ? 'bg-orange-50 text-orange-700'
                  : 'text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              sch/{sub}
            </button>
          ))}
        </nav>
      </div>

      {/* Community info card (hidden on phones, where the header has + Create) */}
      <div className="hidden rounded-xl border border-neutral-200 bg-white p-4 md:block">
        <h2 className="mb-1 text-sm font-bold text-neutral-900">
          {selectedSubreddit ? `sch/${selectedSubreddit}` : 'Home Feed'}
        </h2>
        <p className="mb-4 text-xs leading-relaxed text-neutral-600">
          {selectedSubreddit
            ? `Browsing posts in sch/${selectedSubreddit}. Share a link, question, or discussion with the community.`
            : 'Your front page for developer discussions, UI experiments, and TypeScript tips.'}
        </p>
        <button
          type="button"
          onClick={onCreateClick}
          className="w-full rounded-full bg-orange-600 py-2 text-sm font-semibold text-white transition hover:bg-orange-700"
        >
          Create Post
        </button>
      </div>
    </aside>
  )
}
