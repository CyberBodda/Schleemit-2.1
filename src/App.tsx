import { useMemo, useState } from 'react'
import { CreatePostModal } from './components/CreatePostModal.tsx'
import { FeedColumn } from './components/FeedColumn.tsx'
import { Header } from './components/Header.tsx'
import { PostDetail } from './components/PostDetails.tsx'
import { Sidebar } from './components/Sidebar.tsx'
import { MOCK_COMMENTS, MOCK_POSTS, SUBREDDITS } from './data/mockData.ts'
import type { Comment, Post, SortOption, Vote } from './types/schleemit.ts'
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

function App() {
  const [posts, setPosts] = useState<Post[]>(MOCK_POSTS)
  const [commentsByPostId, setCommentsByPostId] =
    useState<Record<string, Comment[]>>(MOCK_COMMENTS)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('hot')
  const [selectedSubreddit, setSelectedSubreddit] = useState<string | null>(null)
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null)
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  // The current user's votes, keyed by post id, e.g. { '1': 'up' }
  const [votes, setVotes] = useState<Record<string, Vote | null>>({})
  // Read the clock once, when the app loads, so rendering stays predictable
  const [loadedAt] = useState(() => Date.now())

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
      const ageHoursA = Math.max(1, (loadedAt - a.createdAt) / 3_600_000)
      const ageHoursB = Math.max(1, (loadedAt - b.createdAt) / 3_600_000)
      return b.score / ageHoursB - a.score / ageHoursA
    })
  }, [posts, searchQuery, sortBy, selectedSubreddit, loadedAt])

  const selectedPost = posts.find((p) => p.id === selectedPostId) ?? null

  const handleVote = (postId: string, direction: Vote) => {
    setVotes((prev) => ({
      ...prev,
      // Clicking the same arrow twice clears the vote
      [postId]: prev[postId] === direction ? null : direction,
    }))
  }

  const handleCreatePost = ({
    subreddit,
    title,
    body,
  }: {
    subreddit: string
    title: string
    body: string
  }) => {
    const newPost: Post = {
      id: crypto.randomUUID(),
      subreddit,
      title,
      body: body || undefined,
      author: 'you',
      score: 1,
      commentCount: 0,
      timeAgo: 'Just now',
      createdAt: Date.now(),
    }
    setPosts((prev) => [newPost, ...prev])
    setSelectedPostId(null)
  }

  const handleAddComment = (body: string, parentId?: string) => {
    if (!selectedPostId) return

    const newComment: Comment = {
      id: crypto.randomUUID(),
      author: 'you',
      body,
      timeAgo: 'Just now',
      score: 1,
    }

    setCommentsByPostId((prev) => {
      const existing = prev[selectedPostId] ?? []
      const updated = parentId
        ? addReplyRecursive(existing, parentId, newComment)
        : [newComment, ...existing]
      return { ...prev, [selectedPostId]: updated }
    })

    setPosts((prev) =>
      prev.map((p) =>
        p.id === selectedPostId ? { ...p, commentCount: p.commentCount + 1 } : p,
      ),
    )
  }

  return (
    <div className="min-h-screen bg-neutral-100">
      <Header
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onLogoClick={() => {
          setSearchQuery('')
          setSelectedSubreddit(null)
          setSelectedPostId(null)
        }}
        onCreateClick={() => setIsCreateModalOpen(true)}
      />

      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-4 p-4 md:gap-6 md:p-6 md:grid-cols-[1fr_280px]">
        <div>
          {selectedPost ? (
            <PostDetail
              post={selectedPost}
              userVote={votes[selectedPost.id] ?? null}
              comments={commentsByPostId[selectedPost.id] ?? []}
              onBack={() => setSelectedPostId(null)}
              onAddComment={handleAddComment}
            />
          ) : (
            <FeedColumn
              posts={visiblePosts}
              votes={votes}
              onVote={handleVote}
              sortBy={sortBy}
              onSortChange={setSortBy}
              onPostClick={(id) => setSelectedPostId(id)}
              onCommentClick={(id) => setSelectedPostId(id)}
            />
          )}
        </div>

        <Sidebar
          subreddits={SUBREDDITS}
          selectedSubreddit={selectedSubreddit}
          onSelectSubreddit={(sub) => {
            setSelectedSubreddit(sub)
            setSelectedPostId(null)
          }}
          onCreateClick={() => setIsCreateModalOpen(true)}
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
