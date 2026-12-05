import { useState, type FormEvent } from 'react'
import type { CommentNode, Vote } from '../types/schleemit.ts'
import { countReplies } from '../utils/comments.ts'
import { formatTimeAgo } from '../utils/time.ts'
import { UserLink } from './UserLink.tsx'
import { VoteButtons } from './VoteButtons.tsx'

interface ThreadProps {
  now: number
  onReply: (body: string, parentId: string) => Promise<void>
  onVote: (comment: CommentNode, direction: Vote) => void
  currentUsername: string | null
  onEdit: (id: string, body: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
}

// A comment renders its replies by rendering CommentItem again for each one.
// A component that uses itself is recursion: it handles any depth with no extra code.
function CommentItem({
  comment,
  now,
  currentUsername,
  onReply,
  onVote,
  onEdit,
  onDelete,
}: ThreadProps & { comment: CommentNode }) {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [isReplying, setIsReplying] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [editText, setEditText] = useState('')
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  // Only decides whether to SHOW the buttons. The server enforces ownership.
  const isOwner = !comment.deleted && currentUsername === comment.author

  // Run an edit or delete, showing "busy" meanwhile and any server error after
  const runAction = async (action: () => Promise<void>) => {
    setIsBusy(true)
    setActionError(null)
    try {
      await action()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setIsBusy(false)
    }
  }

  const handleEditSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!editText.trim()) return
    void runAction(async () => {
      await onEdit(comment.id, editText.trim())
      setIsEditing(false)
    })
  }

  const handleReplySubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!replyText.trim()) return
    setIsSending(true)
    setError(null)
    try {
      await onReply(replyText.trim(), comment.id)
      setReplyText('')
      setIsReplying(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setIsSending(false)
    }
  }

  const hidden = countReplies(comment)

  return (
    <div className="border-l-2 border-neutral-200 pl-4">
      <div className="mb-1 flex items-center gap-1.5 text-xs text-neutral-500">
        <button
          type="button"
          onClick={() => setIsCollapsed((c) => !c)}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? 'Expand thread' : 'Collapse thread'}
          className="w-4 rounded font-mono font-bold text-neutral-500 hover:text-neutral-900"
        >
          {isCollapsed ? '+' : '–'}
        </button>
        <span className="font-semibold text-neutral-800">
          {comment.deleted || comment.author === null ? (
            '[deleted]'
          ) : (
            <UserLink username={comment.author} />
          )}
        </span>
        <span>•</span>
        <span>{formatTimeAgo(comment.createdAt, now)}</span>
        {comment.edited && <span className="italic">(edited)</span>}
        {isCollapsed && (
          <>
            <span>•</span>
            <span>
              {[
                !comment.deleted && `${comment.score} pts`,
                hidden > 0 && `${hidden} ${hidden === 1 ? 'reply' : 'replies'} hidden`,
              ]
                .filter(Boolean)
                .join(', ')}
            </span>
          </>
        )}
      </div>

      {!isCollapsed && (
        <>
          {comment.deleted ? (
            <p className="mb-2 text-sm italic text-neutral-400">[deleted]</p>
          ) : isEditing ? (
            <form onSubmit={handleEditSubmit} className="mb-3 space-y-2">
              <textarea
                rows={3}
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                aria-label="Edit comment"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={isBusy}
                  className="rounded-full bg-orange-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
                >
                  {isBusy ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setIsEditing(false)
                    setActionError(null)
                  }}
                  className="rounded-full px-3 py-1 text-xs font-semibold text-neutral-600 hover:bg-neutral-100"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <p className="mb-2 whitespace-pre-line text-sm text-neutral-800">{comment.body}</p>
          )}

          {!comment.deleted && !isEditing && (
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-medium text-neutral-600">
              <VoteButtons
                score={comment.score}
                userVote={comment.userVote}
                onVote={(direction) => onVote(comment, direction)}
              />
              <button
                type="button"
                onClick={() => setIsReplying((prev) => !prev)}
                className="font-semibold text-neutral-500 hover:text-neutral-800"
              >
                {isReplying ? 'Cancel' : 'Reply'}
              </button>
              {isOwner &&
                (isConfirmingDelete ? (
                  <>
                    <span className="text-neutral-700">Delete this comment?</span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void runAction(() => onDelete(comment.id))}
                      className="rounded-full bg-red-600 px-3 py-0.5 font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {isBusy ? 'Deleting…' : 'Yes, delete'}
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setIsConfirmingDelete(false)}
                      className="font-semibold text-neutral-500 hover:text-neutral-800"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditText(comment.body ?? '')
                        setIsEditing(true)
                      }}
                      className="font-semibold text-neutral-500 hover:text-neutral-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsConfirmingDelete(true)}
                      className="font-semibold text-red-600 hover:text-red-700"
                    >
                      Delete
                    </button>
                  </>
                ))}
            </div>
          )}
          {actionError && (
            <p role="alert" className="mb-2 text-xs text-red-600">
              {actionError}
            </p>
          )}

          {isReplying && !comment.deleted && (
            <form onSubmit={handleReplySubmit} className="mb-3 space-y-2">
              <textarea
                rows={2}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply..."
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
              />
              {error && (
                <p role="alert" className="text-xs text-red-600">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={isSending}
                className="rounded-full bg-orange-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {isSending ? 'Sending…' : 'Reply'}
              </button>
            </form>
          )}

          {comment.replies.length > 0 && (
            <div className="mt-3 space-y-3">
              {comment.replies.map((reply) => (
                <CommentItem
                  key={reply.id}
                  comment={reply}
                  now={now}
                  currentUsername={currentUsername}
                  onReply={onReply}
                  onVote={onVote}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export function CommentThread({ comments, ...rest }: ThreadProps & { comments: CommentNode[] }) {
  return (
    <div className="space-y-4">
      {comments.map((comment) => (
        <CommentItem key={comment.id} comment={comment} {...rest} />
      ))}
    </div>
  )
}
