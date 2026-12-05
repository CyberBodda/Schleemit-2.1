import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import type { Comment, Post, Vote } from '../types/schleemit.ts'
import { formatTimeAgo } from '../utils/time.ts'
import { scoreWithVote } from '../utils/votes.ts'

interface PostDetailProps {
  post: Post
  now: number
  userVote: Vote | null
  isOwner: boolean
  onDelete: () => Promise<void>
  comments: Comment[]
  onAddComment: (body: string, parentId?: string) => void
}

function CommentItem({
  comment,
  onReply,
}: {
  comment: Comment
  onReply: (body: string, parentId: string) => void
}) {
  const [isReplying, setIsReplying] = useState(false)
  const [replyText, setReplyText] = useState('')

  const handleReplySubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!replyText.trim()) return
    onReply(replyText.trim(), comment.id)
    setReplyText('')
    setIsReplying(false)
  }

  return (
    <div className="border-l-2 border-neutral-200 pl-4">
      <div className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500">
        <span className="font-semibold text-neutral-800">u/{comment.author}</span>
        <span>•</span>
        <span>{comment.timeAgo}</span>
        <span>•</span>
        <span>{comment.score} pts</span>
      </div>

      <p className="mb-2 text-sm text-neutral-800">{comment.body}</p>

      <button
        type="button"
        onClick={() => setIsReplying((prev) => !prev)}
        className="mb-2 text-xs font-semibold text-neutral-500 hover:text-neutral-800"
      >
        {isReplying ? 'Cancel' : 'Reply'}
      </button>

      {isReplying && (
        <form onSubmit={handleReplySubmit} className="mb-3 space-y-2">
          <textarea
            rows={2}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder="Write a reply..."
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-full bg-orange-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-orange-700"
          >
            Reply
          </button>
        </form>
      )}

      {comment.replies && comment.replies.length > 0 && (
        <div className="mt-3 space-y-3">
          {comment.replies.map((reply) => (
            <CommentItem key={reply.id} comment={reply} onReply={onReply} />
          ))}
        </div>
      )}
    </div>
  )
}

export function PostDetail({
  post,
  now,
  userVote,
  isOwner,
  onDelete,
  comments,
  onAddComment,
}: PostDetailProps) {
  const [newComment, setNewComment] = useState('')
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!newComment.trim()) return
    onAddComment(newComment.trim())
    setNewComment('')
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
          <span>Posted by u/{post.author}</span>
          <span>•</span>
          <span>{formatTimeAgo(post.createdAt, now)}</span>
        </div>

        <h1 className="mb-3 text-xl font-bold text-neutral-900">{post.title}</h1>

        {post.body && (
          <p className="mb-4 whitespace-pre-line text-sm leading-relaxed text-neutral-700">
            {post.body}
          </p>
        )}

        <div className="text-xs font-medium text-neutral-500">
          ▲ {scoreWithVote(post.score, userVote)} points • 💬 {post.commentCount}{' '}
          {post.commentCount === 1 ? 'comment' : 'comments'}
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
        <form onSubmit={handleSubmit} className="mb-6 space-y-2">
          <textarea
            rows={3}
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="What are your thoughts?"
            className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-orange-500 focus:outline-none"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-full bg-orange-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-orange-700"
            >
              Comment
            </button>
          </div>
        </form>

        {/* Comments thread */}
        {comments.length === 0 ? (
          <p className="text-center text-sm text-neutral-500">
            No comments yet. Be the first to share your thoughts!
          </p>
        ) : (
          <div className="space-y-4">
            {comments.map((comment) => (
              <CommentItem
                key={comment.id}
                comment={comment}
                onReply={(body, parentId) => onAddComment(body, parentId)}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
