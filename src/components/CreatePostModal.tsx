import { useState, type FormEvent } from 'react'

interface CreatePostModalProps {
  isOpen: boolean
  subreddits: string[]
  defaultSubreddit?: string | null
  // Text to start the title with, e.g. what was typed in the home composer
  initialTitle?: string
  onClose: () => void
  // Returns a promise: it resolves when the post is saved and rejects if it fails
  onSubmit: (data: { subreddit: string; title: string; body: string }) => Promise<void>
}

export function CreatePostModal({
  isOpen,
  subreddits,
  defaultSubreddit,
  initialTitle = '',
  onClose,
  onSubmit,
}: CreatePostModalProps) {
  // null means the user hasn't picked a community, so we use the default
  const [chosenSubreddit, setChosenSubreddit] = useState<string | null>(null)
  const subreddit = chosenSubreddit ?? defaultSubreddit ?? subreddits[0] ?? 'reactjs'
  const [title, setTitle] = useState(initialTitle)
  const [body, setBody] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleClose = () => {
    setChosenSubreddit(null)
    setError(null)
    onClose()
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !subreddit.trim()) return

    setIsSubmitting(true)
    setError(null)
    try {
      // Wait for the server. Only clear the form if the post was really saved.
      await onSubmit({
        subreddit: subreddit.trim().replace(/^r\//, ''),
        title: title.trim(),
        body: body.trim(),
      })
      setTitle('')
      setBody('')
      handleClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-surface p-6 shadow-xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-neutral-900">Create a Post</h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close modal"
            className="rounded-full px-2.5 py-1 text-sm text-neutral-500 hover:bg-neutral-100"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700">
              Community
            </label>
            <select
              value={subreddit}
              onChange={(e) => setChosenSubreddit(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-surface px-3 py-2 text-sm text-neutral-900 focus:border-orange-500 focus:outline-none"
            >
              {subreddits.map((sub) => (
                <option key={sub} value={sub}>
                  sch/{sub}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700">
              Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="An interesting title..."
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-orange-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-neutral-700">
              Body (optional)
            </label>
            <textarea
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share more details..."
              className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-orange-500 focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleClose}
              className="rounded-full px-4 py-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-full bg-orange-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
            >
              {isSubmitting ? 'Posting…' : 'Post'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
