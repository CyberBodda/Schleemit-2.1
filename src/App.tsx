import { useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, Route, Routes, useLocation, useMatch, useNavigate } from 'react-router'
import { createPost, type NewPost } from './api/posts.ts'
import { useAuth } from './auth/auth-context.ts'
import { AuthPage } from './components/AuthPage.tsx'
import { EditPostPage } from './components/EditPostPage.tsx'
import { CommunityPage } from './components/CommunityPage.tsx'
import { CreateCommunityPage } from './components/CreateCommunityPage.tsx'
import { CreatePostModal } from './components/CreatePostModal.tsx'
import { FeedColumn } from './components/FeedColumn.tsx'
import { Header } from './components/Header.tsx'
import { PostPage } from './components/PostPage.tsx'
import { ProfilePage } from './components/ProfilePage.tsx'
import { RequireAuth } from './components/RequireAuth.tsx'
import { Sidebar } from './components/Sidebar.tsx'
import { DriftHome } from './components/DriftHome.tsx'
import { PortalReader } from './components/PortalReader.tsx'
import { Sky } from './components/Sky.tsx'
import { useDimension } from './dimension/dimension-context.ts'
import { useMediaQuery } from './hooks/useMediaQuery.ts'
import { useCommunities } from './hooks/useCommunities.ts'
import { useDebouncedValue } from './hooks/useDebouncedValue.ts'
import { useFeed } from './hooks/useFeed.ts'
import { useNow } from './hooks/useNow.ts'
import { usePostVoting } from './hooks/usePostVoting.ts'
import type { SortOption } from './types/schleemit.ts'
import './index.css'

// Shown for any address we have no page for
function NotFound() {
  return (
    <div className="card p-8 text-center text-sm text-neutral-500">
      <h1 className="mb-3 text-base font-normal">There is nothing at this address.</h1>
      <Link to="/" className="font-semibold text-orange-700 hover:underline">
        ← Back to feed
      </Link>
    </div>
  )
}

// The feed pages have no visible title (the sort tabs are the heading), but every page needs
// one h1 so screen-reader users can find the top of the page and jump between headings.
function FeedPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h1 className="sr-only">{title}</h1>
      {children}
    </>
  )
}

function App() {
  const queryClient = useQueryClient()
  // navigate('/posts/abc') changes the address and shows that page, without a reload
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()
  const { dimension } = useDimension()
  const isWide = useMediaQuery('(min-width: 1024px)')

  // Sending a new post to the API
  const createPostMutation = useMutation({
    mutationFn: createPost,
    // The server has a new post, so our cached list is out of date: fetch it again
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['posts'] }),
  })

  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('hot')
  // The community page's address is /c/<name>, so the address says which one is open
  const selectedSubreddit = useMatch('/c/:name')?.params.name ?? null
  const communitiesQuery = useCommunities()
  const communities = useMemo(() => communitiesQuery.data ?? [], [communitiesQuery.data])
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  // Text typed in the home composer, and a counter so each opening starts a fresh form
  const [draftTitle, setDraftTitle] = useState('')
  const [modalOpenings, setModalOpenings] = useState(0)
  // The portal open on the right of the night reader (null: the first one in the feed)
  const [readerPick, setReaderPick] = useState<string | null>(null)
  const toggleVote = usePostVoting()
  // The current time, refreshed every minute
  const now = useNow()

  // Sorting, filtering and searching now happen on the server. We only describe
  // what we want; changing any of these makes useFeed fetch a different list.
  const search = useDebouncedValue(searchQuery.trim()) // wait until typing pauses
  const { query: feedQuery, posts } = useFeed({
    sort: sortBy,
    community: selectedSubreddit,
    author: null,
    search,
  })

  // Returns a promise so the modal can wait for the server, and show an error
  // if the server says no
  const handleCreatePost = async (post: NewPost) => {
    await createPostMutation.mutateAsync(post)
    // Stay in the community you posted to
    navigate(`/c/${post.subreddit}`)
  }

  // Posting needs an account. Anyone else is sent to log in and then brought back.
  // (The server checks this too: this is only the friendly version.)
  const openCreateModal = (title = '') => {
    if (!user) {
      navigate('/login', { state: { from: location.pathname } })
      return
    }
    setDraftTitle(title)
    setModalOpenings((n) => n + 1)
    setIsCreateModalOpen(true)
  }

  // The same feed is shown on the home page and inside each community page.
  // `open` says what clicking a portal does: go to its page, or open it in the reader.
  const buildFeed = (open: (postId: string) => void) => (
    <FeedColumn
      posts={posts}
      now={now}
      isLoading={feedQuery.isPending}
      errorMessage={
        // If a refresh fails we keep showing the posts we already have
        feedQuery.isError && !feedQuery.data ? feedQuery.error.message : null
      }
      onRetry={() => void feedQuery.refetch()}
      hasMore={feedQuery.hasNextPage}
      isLoadingMore={feedQuery.isFetchingNextPage}
      loadMoreError={feedQuery.isFetchNextPageError ? feedQuery.error?.message ?? 'Could not load more' : null}
      onLoadMore={() => void feedQuery.fetchNextPage()}
      isRefreshing={feedQuery.isPlaceholderData}
      searchText={search}
      onVote={toggleVote}
      sortBy={sortBy}
      onSortChange={setSortBy}
      onPostClick={open}
      onCommentClick={(id) => navigate(`/posts/${id}`)}
    />
  )
  const feed = buildFeed((id) => navigate(`/posts/${id}`))

  // Which home layout: Drift by day, the Portal Reader at night (wide screens). Searching, or a
  // narrow night screen, shows the plain feed instead.
  const onHome = location.pathname === '/' && search === ''
  const homeLayout = !onHome ? null : dimension === 'day' ? 'drift' : isWide ? 'reader' : null

  const routes = (
    <Routes>
      <Route path="/" element={<FeedPage title="The feed">{feed}</FeedPage>} />
      {/* The plain, paged feed: the "See all" destination in every dimension */}
      <Route path="/feed" element={<FeedPage title="All portals">{feed}</FeedPage>} />
      <Route path="/c/:name" element={<CommunityPage name={selectedSubreddit ?? ''}>{feed}</CommunityPage>} />
      <Route path="/u/:username" element={<ProfilePage now={now} />} />
      <Route path="/posts/:postId" element={<PostPage now={now} />} />
      {/* Pages inside RequireAuth are for logged-in users only */}
      <Route element={<RequireAuth />}>
        <Route path="/posts/:postId/edit" element={<EditPostPage />} />
        <Route path="/communities/new" element={<CreateCommunityPage />} />
      </Route>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )

  return (
    <div className="min-h-screen">
      <Sky />
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onLogoClick={() => {
          setSearchQuery('')
          navigate('/')
        }}
        onCreateClick={() => openCreateModal()}
      />

      {/* Whichever layout shows, it sits in the morph stage: the dimension shift turns the
          blocks in here into balls and flies them to the other layout (dimension/morph.ts) */}
      <div className="morph-stage">
      {homeLayout === 'drift' ? (
        <DriftHome communities={communities} now={now} onOpenPortal={openCreateModal} />
      ) : homeLayout === 'reader' ? (
        <PortalReader
          communities={communities}
          now={now}
          feed={buildFeed(setReaderPick)}
          openId={readerPick ?? posts[0]?.id ?? null}
        />
      ) : (
        <main id="main" tabIndex={-1} className="mx-auto grid max-w-5xl grid-cols-1 gap-4 p-4 md:gap-6 md:p-6 md:grid-cols-[1fr_280px]">
          {/* The address decides which page shows here. The header, sidebar and
              all our state stay put while this part changes. */}
          <div>{routes}</div>
          <Sidebar
            communities={communities}
            activeCommunity={selectedSubreddit}
            onCreateClick={() => openCreateModal()}
          />
        </main>
      )}
      </div>

      <CreatePostModal
        key={modalOpenings}
        isOpen={isCreateModalOpen}
        subreddits={communities.map((c) => c.name)}
        defaultSubreddit={selectedSubreddit}
        initialTitle={draftTitle}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreatePost}
      />
    </div>
  )
}

export default App
