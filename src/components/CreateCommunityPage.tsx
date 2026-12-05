import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { createCommunity } from '../api/communities.ts'

const inputClass =
  'w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm text-neutral-900 focus:border-orange-500 focus:outline-none'

export function CreateCommunityPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')

  const mutation = useMutation({
    mutationFn: createCommunity,
    onSuccess: async (community) => {
      await queryClient.invalidateQueries({ queryKey: ['communities'] })
      navigate(`/c/${community.name}`)
    },
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    mutation.mutate({ name, description })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto w-full max-w-md space-y-4 rounded-xl border border-neutral-200 bg-white p-6"
    >
      <h1 className="text-lg font-bold text-neutral-900">Create a community</h1>

      <div>
        <label htmlFor="community-name" className="mb-1 block text-xs font-semibold text-neutral-700">
          Name
        </label>
        <div className="flex items-center gap-1">
          <span className="text-sm text-neutral-500">sch/</span>
          <input
            id="community-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </div>
        <p className="mt-1 text-xs text-neutral-500">3 to 21 letters, numbers or underscores</p>
      </div>

      <div>
        <label htmlFor="community-description" className="mb-1 block text-xs font-semibold text-neutral-700">
          Description <span className="font-normal text-neutral-500">(optional)</span>
        </label>
        <textarea
          id="community-description"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={inputClass}
        />
      </div>

      {mutation.isError && (
        <p role="alert" className="text-sm text-red-600">
          {mutation.error.message}
        </p>
      )}

      <button
        type="submit"
        disabled={mutation.isPending}
        className="w-full rounded-full bg-orange-600 py-2 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-60"
      >
        {mutation.isPending ? 'Creating…' : 'Create community'}
      </button>
    </form>
  )
}
