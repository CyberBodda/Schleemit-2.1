import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import type { CommentNode, Post, Vote } from '../types/schleemit.ts'
import { formatTimeAgo } from '../utils/time.ts'
import { CommentThread } from './CommentThread.tsx'
import { UserLink } from './UserLink.tsx'
import { VoteButtons } from './VoteButtons.tsx'

interface PostDetailProps {
  post: Post
  now: number
  onVote: (direction: Vote) => void
  isOwner: boolean
  onDelete: () => Promise<void>
  isLoggedIn: boolean
  comments: CommentNode[]
  commentsState: 'loading' | 'error' | 'ready'
  onAddComment: (body: string, parentId?: string) => Promise<void>
  onVoteComment: (comment: CommentNode, direction: Vote) => void
  currentUsername: string | null
  onEditComment: (id: string, body: string) => Promise<void>
  onDeleteComment: (id: string) => Promise<void>
}

export function PostDetail({
  post,
  now,
  onVote,
  isOwner,
  onDelete,
  isLoggedIn,
  comments,
  commentsState,
  onAddComment,
  onVoteComment,
  currentUsername,
  onEditComment,
  onDeleteComment,
}: PostDetailProps) {
  const [newComment, setNewComment] = useState('')
  const [isCommenting, setIsCommenting] = useState(false)
  const [commentError, setCommentError] = useState<string | null>(null)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const handleDelete = async () => {
    setIsDeleting(true)
    setDeleteError(null)
    try {
      await onDelete() // on success the page navigates away, so there is nothing to reset
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Something went wrong')
      setIsDeleting(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!newComment.trim()) return
    setIsCommenting(true)
    setCommentError(null)
    try {
      await onAddComment(newComment.trim())
      setNewComment('')
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setIsCommenting(false)
    }
  }

  return (
    <section className="space-y-4">
      <Link
        to="/"
        className="inline-block rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-neutral-700 shadow-xs ring-1 ring-neutral-200 hover:bg-neutral-50"
      >
        ← Back to feed
      </Link>

      <article className="rounded-xl border border-neutral-200 bg-white p-6">
        <div className="mb-2 flex items-center gap-1.5 text-xs text-neutral-500">
          <span className="font-semibold text-neutral-900">sch/{post.subreddit}</span>
          <span>•</span>
          <span>
            Posted by <UserLink username={post.author} />
          </span>
          <span>•</span>
          <span>{formatTimeAgo(post.createdAt, now)}</span>
        </div>

        <h1 className="mb-3 text-xl font-bold text-neutral-900">{post.title}</h1>

        {post.body && (
          <p className="mb-4 whitespace-pre-line text-sm leading-relaxed text-neutral-700">
            {post.body}
          </p>
        )}

        <div className="flex items-center gap-3 text-xs font-medium text-neutral-600">
          <VoteButtons score={post.score} userVote={post.userVote} onVote={onVote} />
          <span>
            💬 {post.commentCount} {post.commentCount === 1 ? 'comment' : 'comments'}
          </span>
        </div>

        {isOwner && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3">
            {isConfirmingDelete ? (
              <>
                <span className="text-xs font-medium text-neutral-700">
                  Delete this post for good?
                </span>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="rounded-full bg-red-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {isDeleting ? 'Deleting…' : 'Yes, delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsConfirmingDelete(false)}
                  disabled={isDeleting}
                  className="rounded-full px-3 py-1 text-xs font-semibold text-neutral-600 hover:bg-neutral-100"
                >
                  Cancel
                </button>
              </>
            ) : (
              <>
                <Link
                  to={`/posts/${post.id}/edit`}
                  className="rounded-full px-3 py-1 text-xs font-semibold text-neutral-600 ring-1 ring-neutral-200 hover:bg-neutral-100"
                >
                  Edit
                </Link>
                <button
                  type="button"
                  onClick={() => setIsConfirmingDelete(true)}
                  className="rounded-full px-3 py-1 text-xs font-semibold text-red-600 ring-1 ring-neutral-200 hover:bg-red-50"
                >
                  Delete
                </button>
              </>
            )}
            {deleteError && (
              <p role="alert" className="w-full text-xs text-red-600">
                {deleteError}
              </p>
            )}
          </div>
        )}
      </article>

      {/* Add top-level comment */}
      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        {isLoggedIn ? (
          <form onSubmit={handleSubmit} className="mb-6 space-y-2">
            <textarea
              rows={3}
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="What are your thoughts?"
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-orange-500 focus:outline-none"
            />
            {commentError && (
              <p role="alert" className="text-xs text-red-600">
                {commentError}
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isCommenting}
                className="rounded-full bg-orange-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
              >
                {isCommenting ? 'Posting…' : 'Comment'}
              </button>
            </div>
          </form>
        ) : (
          <p className="mb-6 text-sm text-neutral-600">
            <Link to="/login" state={{ from: `/posts/${post.id}` }} className="font-semibold text-orange-700 hover:underline">
              Log in
            </Link>{' '}
            to join the discussion.
          </p>
        )}

        {/* Comments thread */}
        {commentsState === 'loading' ? (
          <p className="text-center text-sm text-neutral-500">Loading comments…</p>
        ) : commentsState === 'error' ? (
          <p role="alert" className="text-center text-sm text-red-600">
            Could not load the comments.
          </p>
        ) : comments.length === 0 ? (
          <p className="text-center text-sm text-neutral-500">
            No comments yet. Be the first to share your thoughts!
          </p>
        ) : (
          <CommentThread
            comments={comments}
            now={now}
            currentUsername={currentUsername}
            onReply={onAddComment}
            onVote={onVoteComment}
            onEdit={onEditComment}
            onDelete={onDeleteComment}
          />
        )}
      </div>
    </section>
  )
}
