import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useFeed } from '../hooks/useFeed.ts'
import type { Community, Post } from '../types/schleemit.ts'
import { formatTimeAgo } from '../utils/time.ts'
import { planetBackground } from '../utils/worlds.ts'

// Day's home layout, "Drift": a front page to browse, not a list to scroll.
// A daily prompt, the top portal of the day, sideways shelves per world, and what is rising.

const PROMPTS = [
  "What's the weirdest thing that came through your portal this week?",
  'Which world would you move to, and what would you bring?',
  'What did you open a portal to find, and what did you find instead?',
  'Describe your favourite dimension in three words.',
  "What's the best thing you've ever fished out of a wormhole?",
]

// Gradient pairs for the cover art of shelf cards
const ART: [string, string][] = [
  ['#7CF5FF', '#B892FF'],
  ['#9DFFCF', '#7CF5FF'],
  ['#B892FF', '#FF8AD8'],
  ['#FFE27A', '#FFB86B'],
  ['#FFB86B', '#FF5FD2'],
  ['#FF8AD8', '#B892FF'],
]
const artFor = (index: number) => {
  const [a, b] = ART[index % ART.length]!
  return `radial-gradient(circle at 70% 35%, rgba(255,255,255,.9) 0 8%, transparent 9%), linear-gradient(135deg, ${a}, ${b})`
}

const formatScore = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n))
const params = { sort: 'hot', author: null, search: '' } as const

interface DriftHomeProps {
  communities: Community[]
  now: number
  onOpenPortal: (title?: string) => void
}

// One sideways shelf: the hot portals of a world
function Shelf({ community, offset }: { community: Community; offset: number }) {
  const { posts, query } = useFeed({ ...params, community: community.name })
  const cards = posts.slice(0, 4)
  if (query.isPending || cards.length === 0) return null
  return (
    <section aria-label={`sch/${community.name} shelf`} className="flex flex-col gap-3">
      {/* Text straight on the moving sky has no fixed background to measure contrast against,
          so the header sits on a frosted card, like everything else on this page */}
      <div className="card flex flex-wrap items-baseline gap-3 px-4 py-2.5">
        <h2 className="m-0 text-[22px] tracking-tight">sch/{community.name} is buzzing</h2>
        <span className="text-[13px] text-neutral-500">{community.memberCount} explorers here</span>
        <Link to={`/c/${community.name}`} className="ml-auto text-sm font-bold text-orange-700">
          See all
        </Link>
      </div>
      <div className="flex gap-3.5 overflow-x-auto pb-1.5">
        {cards.map((post, i) => (
          <Link
            key={post.id}
            to={`/posts/${post.id}`}
            className="card card-lift flex w-[250px] flex-none flex-col gap-2.5 p-4 text-neutral-900 no-underline"
          >
            <span className="block h-[110px] rounded-[14px]" style={{ background: artFor(offset + i) }} />
            <span className="text-[15px] font-bold leading-snug">{post.title}</span>
            <span className="text-[12.5px] text-neutral-500">
              ▲ {formatScore(post.score)} · {post.commentCount} {post.commentCount === 1 ? 'reply' : 'replies'}
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

function TopPortal({ post, now }: { post: Post; now: number }) {
  return (
    <article aria-label="Top portal of the day" className="card card-lift flex flex-wrap overflow-hidden">
      <div
        className="relative min-h-[280px] flex-[1_1_320px]"
        style={{
          background:
            'radial-gradient(circle at 62% 42%,#FFF4D6 0 9%,#FFD27A 10% 15%,#FF8AD8 16% 22%,#9DFFCF 23% 27%,#7CF5FF 28% 31%,#B892FF 32% 36%,transparent 37%),radial-gradient(70% 60% at 30% 100%,#FFFFFF,transparent 60%),linear-gradient(160deg,#FF5FD2,#FFB86B 70%,#FFE27A)',
        }}
      >
        <span className="absolute left-[18px] top-[18px] rounded-full bg-[#2a1650] px-3 py-1.5 text-xs font-bold tracking-[.1em] text-[#FFE27A]">
          TOP PORTAL TODAY
        </span>
      </div>
      <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-3 px-7 py-[26px]">
        <p className="m-0 text-[13px] text-neutral-500">
          <b className="text-orange-700">sch/{post.subreddit}</b> · opened by u/{post.author} ·{' '}
          {formatTimeAgo(post.createdAt, now)}
        </p>
        <h1 className="m-0 text-[32px] leading-[1.12] tracking-tight">
          <Link to={`/posts/${post.id}`} className="text-inherit no-underline hover:underline">
            {post.title}
          </Link>
        </h1>
        {post.body && <p className="m-0 line-clamp-4 text-base leading-relaxed text-neutral-700">{post.body}</p>}
        <div className="mt-auto flex flex-wrap gap-2">
          <span className="inline-flex h-11 items-center rounded-full bg-[#ff9be3] px-4 font-bold text-[#2a1650]">
            ▲ {formatScore(post.score)}
          </span>
          <Link
            to={`/posts/${post.id}`}
            className="inline-flex h-11 items-center rounded-full border border-neutral-300 bg-neutral-100 px-4 text-neutral-700 no-underline"
          >
            {post.commentCount} {post.commentCount === 1 ? 'reply' : 'replies'}
          </Link>
        </div>
      </div>
    </article>
  )
}

export function DriftHome({ communities, now, onOpenPortal }: DriftHomeProps) {
  const top = useFeed({ ...params, sort: 'top', community: null })
  const rising = useFeed({ ...params, community: null })
  const [draft, setDraft] = useState('')

  // The busiest worlds get a shelf
  const busiest = [...communities].sort((a, b) => b.memberCount - a.memberCount).slice(0, 2)
  const prompt = PROMPTS[new Date(now).getDate() % PROMPTS.length]!
  const topPost = top.posts[0]

  const handleCompose = (e: FormEvent) => {
    e.preventDefault()
    onOpenPortal(draft.trim() || undefined)
    setDraft('')
  }

  return (
    <>
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-start gap-6 px-6 pb-[120px] pt-7">
        <main id="main" tabIndex={-1} className="flex min-w-0 flex-[999_1_640px] flex-col gap-7">
          <section
            data-morph
            aria-label="Today's portal prompt"
            className="flex flex-wrap items-center gap-[18px] rounded-3xl bg-[#2a1650] px-[22px] py-5 text-white shadow-[0_20px_50px_-24px_rgba(90,20,120,.6)]"
          >
            <span className="grid size-14 flex-none place-items-center rounded-[18px] bg-gradient-to-br from-[#FFE27A] to-[#FF8AD8] font-['Bowlby_One'] text-[22px] text-[#2a1650]">
              ?
            </span>
            <div className="min-w-0 flex-[1_1_320px]">
              <p className="m-0 mb-1 text-xs font-bold uppercase tracking-[.14em] text-[#9FF3FF]">Today's portal prompt</p>
              <p className="m-0 text-xl font-bold leading-snug">{prompt}</p>
            </div>
            <button
              type="button"
              onClick={() => onOpenPortal(prompt)}
              className="h-11 rounded-full border-0 bg-[#9DFFCF] px-5 font-bold text-[#06402C]"
            >
              Answer
            </button>
          </section>

          {topPost ? (
            <TopPortal post={topPost} now={now} />
          ) : (
            !top.query.isPending && (
              <div className="card p-8 text-center text-sm text-neutral-500">
                No portals yet. Be the first to open one.
              </div>
            )
          )}

          {busiest.map((community, i) => (
            <Shelf key={community.name} community={community} offset={i * 4} />
          ))}
        </main>

        <aside className="flex max-w-[360px] flex-[1_1_300px] flex-col gap-[18px]">
          <section className="card p-5">
            <h2 className="m-0 mb-3 text-[13px] font-bold uppercase tracking-[.14em] text-neutral-500">Rising now</h2>
            {rising.posts.slice(0, 5).map((post, i) => (
              <Link
                key={post.id}
                to={`/posts/${post.id}`}
                className="flex items-start gap-3 border-t border-neutral-100 px-1 py-2.5 text-neutral-900 no-underline"
              >
                <span className="w-7 flex-none font-['Bowlby_One'] text-lg text-[#b0148f]">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-bold leading-snug">{post.title}</span>
                  <span className="text-xs font-bold text-[#0B6B49]">↗ ▲ {formatScore(post.score)}</span>
                </span>
              </Link>
            ))}
          </section>
          <section className="card p-5">
            <h2 className="m-0 mb-3.5 text-[13px] font-bold uppercase tracking-[.14em] text-neutral-500">Your worlds</h2>
            <div className="flex flex-wrap gap-2">
              {communities.map((c) => (
                <Link
                  key={c.name}
                  to={`/c/${c.name}`}
                  className="flex h-10 items-center gap-2 rounded-full border border-neutral-200 bg-neutral-100 pl-1.5 pr-3.5 text-sm font-medium text-neutral-900 no-underline"
                >
                  <span className="block size-7 rounded-full" style={{ background: planetBackground(c.name) }} />
                  sch/{c.name}
                </Link>
              ))}
              <Link to="/communities/new" className="flex h-10 items-center px-2 text-sm font-bold text-orange-700">
                Find more worlds
              </Link>
            </div>
          </section>
        </aside>
      </div>

      {/* The composer stays at the bottom of the screen while you browse */}
      <form aria-label="Open a portal" onSubmit={handleCompose} className="pointer-events-none sticky bottom-5 flex justify-center px-4">
        <label data-morph className="pointer-events-auto flex has-[input:focus-visible]:outline-[3px] has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-[#22d3ee] w-[min(680px,100%)] items-center gap-3 rounded-full bg-[rgba(42,22,80,.92)] py-2 pl-4 pr-2 shadow-[0_20px_50px_-16px_rgba(60,10,90,.7)] backdrop-blur-md">
          <span className="sr-only">Open a portal</span>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="What's leaking through your portal today?"
            className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-white outline-none placeholder:text-white/60"
          />
          <button
            type="submit"
            className="h-11 rounded-full border-0 bg-gradient-to-br from-[#ff9be3] to-[#FFE27A] px-5 font-bold text-[#2a1650]"
          >
            Open portal
          </button>
        </label>
      </form>
    </>
  )
}
