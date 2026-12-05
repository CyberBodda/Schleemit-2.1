import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { updatePost } from '../api/posts.ts'
import { useAuth } from '../auth/auth-context.ts'
import { usePost } from '../hooks/usePost.ts'
import type { Post } from '../types/schleemit.ts'
import { messageCard } from './styles.ts'

const inputClass =
  'w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-orange-500 focus:outline-none'

export function EditPostPage() {
  const { postId = '' } = useParams()
  const { user } = useAuth()
  const postQuery = usePost(postId)

  if (postQuery.isPending) return <div className={messageCard}>Loading post…</div>

  if (postQuery.isError) {
    return (
      <div role="alert" className={messageCard}>
        <p className="mb-3 text-red-600">{postQuery.error.message}</p>
        <Link to="/" className="font-semibold text-orange-700 hover:underline">
          ← Back to feed
        </Link>
      </div>
    )
  }

  const post = postQuery.data

  // A courtesy: the server is what really refuses edits to other people's posts
  if (post.author !== user?.username) {
    return (
      <div role="alert" className={messageCard}>
        <p className="mb-3">You can only edit your own posts.</p>
        <Link to={`/posts/${post.id}`} className="font-semibold text-orange-700 hover:underline">
          ← Back to post
        </Link>
      </div>
    )
  }

  return <EditPostForm post={post} />
}

// Split out so its fields start with the post's current text, once it has loaded
function EditPostForm({ post }: { post: Post }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState(post.title)
  const [body, setBody] = useState(post.body ?? '')

  // useMutation also tracks the request for us: isPending while it runs, and
  // error if it fails. The create form did this by hand with try/catch.
  const saveMutation = useMutation({
    mutationFn: () => updatePost(post.id, { title, body }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(['posts', post.id], updated)
      await queryClient.invalidateQueries({ queryKey: ['posts'], exact: true })
      navigate(`/posts/${post.id}`)
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    saveMutation.mutate()
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl border border-neutral-200 bg-white p-6"
    >
      <div>
        <h1 className="text-lg font-bold text-neutral-900">Edit post</h1>
        <p className="text-xs text-neutral-500">
          in sch/{post.subreddit} (the community can't be changed)
        </p>
      </div>

      <div>
        <label htmlFor="title" className="mb-1 block text-xs font-semibold text-neutral-700">
          Title
        </label>
        <input
          id="title"
          type="text"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass}
        />
      </div>

      <div>
        <label htmlFor="body" className="mb-1 block text-xs font-semibold text-neutral-700">
          Body (optional)
        </label>
        <textarea
          id="body"
          rows={6}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className={inputClass}
        />
      </div>

      {saveMutation.isError && (
        <p role="alert" className="text-sm text-red-600">
          {saveMutation.error.message}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Link
          to={`/posts/${post.id}`}
          className="rounded-full px-4 py-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={saveMutation.isPending}
          className="rounded-full bg-orange-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
        >
          {saveMutation.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  )
}
