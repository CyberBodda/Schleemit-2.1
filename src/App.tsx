import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createPost, fetchPosts, type NewPost } from './api/posts.ts'
import { CreatePostModal } from './components/CreatePostModal.tsx'
import { FeedColumn } from './components/FeedColumn.tsx'
import { Header } from './components/Header.tsx'
import { PostDetail } from './components/PostDetails.tsx'
import { Sidebar } from './components/Sidebar.tsx'
import { MOCK_COMMENTS, SUBREDDITS } from './data/mockData.ts'
import { useNow } from './hooks/useNow.ts'
import type { Comment, SortOption, Vote } from './types/schleemit.ts'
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

// Comments still live in the browser, so we count them here.
// In Milestone 4 the server will send the count.
function countComments(comments: Comment[]): number {
  return comments.reduce((total, c) => total + 1 + countComments(c.replies ?? []), 0)
}

function App() {
  const queryClient = useQueryClient()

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
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null)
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

  const selectedPost = posts.find((p) => p.id === selectedPostId) ?? null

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
              now={now}
              userVote={votes[selectedPost.id] ?? null}
              comments={commentsByPostId[selectedPost.id] ?? []}
              onBack={() => setSelectedPostId(null)}
              onAddComment={handleAddComment}
            />
          ) : (
            <FeedColumn
              posts={visiblePosts}
              now={now}
              isLoading={postsQuery.isPending}
              errorMessage={
                // If a refresh fails we keep showing the posts we already have
                postsQuery.isError && !postsQuery.data ? postsQuery.error.message : null
              }
              onRetry={() => void postsQuery.refetch()}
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
