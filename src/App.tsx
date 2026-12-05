import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Route, Routes, useLocation, useNavigate } from 'react-router'
import { createPost, fetchPosts, type NewPost } from './api/posts.ts'
import { useAuth } from './auth/auth-context.ts'
import { AuthPage } from './components/AuthPage.tsx'
import { EditPostPage } from './components/EditPostPage.tsx'
import { CreatePostModal } from './components/CreatePostModal.tsx'
import { FeedColumn } from './components/FeedColumn.tsx'
import { Header } from './components/Header.tsx'
import { PostPage } from './components/PostPage.tsx'
import { RequireAuth } from './components/RequireAuth.tsx'
import { Sidebar } from './components/Sidebar.tsx'
import { MOCK_COMMENTS, SUBREDDITS } from './data/mockData.ts'
import { useNow } from './hooks/useNow.ts'
import type { Comment, SortOption, Vote } from './types/schleemit.ts'
import { countComments } from './utils/comments.ts'
import './index.css'

function addReplyRecursive(
  comments: Comment[],
  parentId: string,
  newComment: Comment,
): Comment[] {
  return comments.map((c) => {
    if (c.id === parentId) {
      return { ...c, replies: [...(c.replies ?? []), newComment] }
    }
    if (c.replies) {
      return { ...c, replies: addReplyRecursive(c.replies, parentId, newComment) }
    }
    return c
  })
}

// Shown for any address we have no page for
function NotFound() {
  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
      <p className="mb-3">There is nothing at this address.</p>
      <Link to="/" className="font-semibold text-orange-700 hover:underline">
        ← Back to feed
      </Link>
    </div>
  )
}

function App() {
  const queryClient = useQueryClient()
  // navigate('/posts/abc') changes the address and shows that page, without a reload
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()

  // Ask the API for the posts. TanStack Query runs fetchPosts, keeps the answer
  // in a cache under the key ['posts'], and tracks loading and error for us.
  const postsQuery = useQuery({ queryKey: ['posts'], queryFn: fetchPosts })

  // Sending a new post to the API
  const createPostMutation = useMutation({
    mutationFn: createPost,
    // The server has a new post, so our cached list is out of date: fetch it again
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['posts'] }),
  })

  const [commentsByPostId, setCommentsByPostId] =
    useState<Record<string, Comment[]>>(MOCK_COMMENTS)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('hot')
  const [selectedSubreddit, setSelectedSubreddit] = useState<string | null>(null)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  // The current user's votes, keyed by post id, e.g. { 'seed-post-1': 'up' }
  const [votes, setVotes] = useState<Record<string, Vote | null>>({})
  // The current time, refreshed every minute
  const now = useNow()

  // The posts from the server, plus the comment counts we work out locally
  const posts = useMemo(
    () =>
      (postsQuery.data ?? []).map((p) => ({
        ...p,
        commentCount: countComments(commentsByPostId[p.id] ?? []),
      })),
    [postsQuery.data, commentsByPostId],
  )

  const visiblePosts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const filtered = posts.filter((p) => {
      if (selectedSubreddit && p.subreddit !== selectedSubreddit) return false
      if (!query) return true
      return (
        p.title.toLowerCase().includes(query) ||
        p.subreddit.toLowerCase().includes(query) ||
        p.author.toLowerCase().includes(query)
      )
    })

    return [...filtered].sort((a, b) => {
      if (sortBy === 'new') return b.createdAt - a.createdAt
      if (sortBy === 'top') return b.score - a.score
      const ageHoursA = Math.max(1, (now - a.createdAt) / 3_600_000)
      const ageHoursB = Math.max(1, (now - b.createdAt) / 3_600_000)
      return b.score / ageHoursB - a.score / ageHoursA
    })
  }, [posts, searchQuery, sortBy, selectedSubreddit, now])

  const handleVote = (postId: string, direction: Vote) => {
    setVotes((prev) => ({
      ...prev,
      // Clicking the same arrow twice clears the vote
      [postId]: prev[postId] === direction ? null : direction,
    }))
  }

  // Returns a promise so the modal can wait for the server, and show an error
  // if the server says no
  const handleCreatePost = async (post: NewPost) => {
    await createPostMutation.mutateAsync(post)
    navigate('/')
  }

  const handleAddComment = (postId: string, body: string, parentId?: string) => {
    const newComment: Comment = {
      id: crypto.randomUUID(),
      author: user?.username ?? 'you',
      body,
      timeAgo: 'Just now',
      score: 1,
    }

    setCommentsByPostId((prev) => {
      const existing = prev[postId] ?? []
      const updated = parentId
        ? addReplyRecursive(existing, parentId, newComment)
        : [newComment, ...existing]
      return { ...prev, [postId]: updated }
    })
  }

  // Posting needs an account. Anyone else is sent to log in and then brought back.
  // (The server checks this too: this is only the friendly version.)
  const openCreateModal = () => {
    if (!user) {
      navigate('/login', { state: { from: location.pathname } })
      return
    }
    setIsCreateModalOpen(true)
  }

  return (
    <div className="min-h-screen bg-neutral-100">
      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onLogoClick={() => {
          setSearchQuery('')
          setSelectedSubreddit(null)
          navigate('/')
        }}
        onCreateClick={openCreateModal}
      />

      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-4 p-4 md:gap-6 md:p-6 md:grid-cols-[1fr_280px]">
        <div>
          {/* The address decides which page shows here. The header, sidebar and
              all our state stay put while this part changes. */}
          <Routes>
            <Route
              path="/"
              element={
                <FeedColumn
                  posts={visiblePosts}
                  now={now}
                  isLoading={postsQuery.isPending}
                  errorMessage={
                    // If a refresh fails we keep showing the posts we already have
                    postsQuery.isError && !postsQuery.data
                      ? postsQuery.error.message
                      : null
                  }
                  onRetry={() => void postsQuery.refetch()}
                  votes={votes}
                  onVote={handleVote}
                  sortBy={sortBy}
                  onSortChange={setSortBy}
                  onPostClick={(id) => navigate(`/posts/${id}`)}
                  onCommentClick={(id) => navigate(`/posts/${id}`)}
                />
              }
            />
            <Route
              path="/posts/:postId"
              element={
                <PostPage
                  now={now}
                  votes={votes}
                  commentsByPostId={commentsByPostId}
                  onAddComment={handleAddComment}
                />
              }
            />
            {/* Pages inside RequireAuth are for logged-in users only */}
            <Route element={<RequireAuth />}>
              <Route path="/posts/:postId/edit" element={<EditPostPage />} />
            </Route>
            <Route path="/login" element={<AuthPage mode="login" />} />
            <Route path="/signup" element={<AuthPage mode="signup" />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>

        <Sidebar
          subreddits={SUBREDDITS}
          selectedSubreddit={selectedSubreddit}
          onSelectSubreddit={(sub) => {
            setSelectedSubreddit(sub)
            navigate('/')
          }}
          onCreateClick={openCreateModal}
        />
      </main>

      <CreatePostModal
        isOpen={isCreateModalOpen}
        subreddits={SUBREDDITS}
        defaultSubreddit={selectedSubreddit}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreatePost}
      />
    </div>
  )
}

export default App
