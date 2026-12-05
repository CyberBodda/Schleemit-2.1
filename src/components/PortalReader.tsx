import type { ReactNode } from 'react'
import type { Community } from '../types/schleemit.ts'
import { PostPage } from './PostPage.tsx'
import { WorldsRail } from './WorldsRail.tsx'

interface PortalReaderProps {
  communities: Community[]
  now: number
  // The feed list, already wired so that clicking a portal opens it on the right
  feed: ReactNode
  // The open portal, or null when the feed is empty
  openId: string | null
}

// Night's home layout, "Portal Reader": worlds rail | feed | the open portal.
// Reading never loses your place in the feed.
export function PortalReader({ communities, now, feed, openId }: PortalReaderProps) {
  return (
    <main id="main" tabIndex={-1} className="mx-auto flex max-w-[1440px] items-start gap-5 px-5 pb-9 pt-[22px]">
      <div className="sticky top-24 flex-none">
        <WorldsRail communities={communities} active={null} />
      </div>
      <section aria-label="Feed" className="w-[min(520px,40%)] min-w-0 flex-none">
        {feed}
      </section>
      <section aria-label="Open portal" className="sticky top-24 max-h-[calc(100vh-7.5rem)] min-w-0 flex-1 overflow-y-auto overscroll-contain">
        {openId ? (
          <PostPage now={now} postId={openId} />
        ) : (
          <div className="card p-8 text-center text-sm text-neutral-500">No portal is open yet.</div>
        )}
      </section>
    </main>
  )
}
