import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { setMembership } from '../api/communities.ts'
import { useAuth } from '../auth/auth-context.ts'
import { useCommunities } from '../hooks/useCommunities.ts'
import type { Community } from '../types/schleemit.ts'
import { messageCard } from './styles.ts'

// The top of a community's page. The feed itself comes in as children, so it is
// the same feed (sorting, voting, search) as the home page.
export function CommunityPage({ name, children }: { name: string; children: ReactNode }) {
  const communities = useCommunities()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const { user } = useAuth()

  const membership = useMutation({
    mutationFn: (joined: boolean) => setMembership(name, joined),
    // Optimistic, like voting: flip the button and the count now, fix up after
    onMutate: (joined) => {
      queryClient.setQueryData<Community[]>(['communities'], (list) =>
        list?.map((c) =>
          c.name === name ? { ...c, joined, memberCount: c.memberCount + (joined ? 1 : -1) } : c,
        ),
      )
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['communities'] }),
  })

  if (communities.isPending) return <div className={messageCard}>Loading community…</div>
  if (communities.isError) {
    return (
      <div role="alert" className={`${messageCard} text-red-600`}>
        {communities.error.message}
      </div>
    )
  }

  const community = communities.data.find((c) => c.name === name)
  if (!community) {
    return (
      <div className={messageCard}>
        <p className="mb-3">There is no community called sch/{name}.</p>
        <Link to="/" className="font-semibold text-orange-700 hover:underline">
          ← Back to feed
        </Link>
      </div>
    )
  }

  const toggleMembership = () => {
    if (!user) {
      navigate('/login', { state: { from: location.pathname } })
      return
    }
    membership.mutate(!community.joined)
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-neutral-900">sch/{community.name}</h1>
            <p className="mt-0.5 text-xs text-neutral-500">
              {community.memberCount} {community.memberCount === 1 ? 'member' : 'members'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleMembership}
            aria-pressed={community.joined}
            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
              community.joined
                ? 'text-neutral-700 ring-1 ring-neutral-300 hover:bg-neutral-100'
                : 'bg-orange-600 text-white hover:bg-orange-700'
            }`}
          >
            {community.joined ? 'Joined' : 'Join'}
          </button>
        </div>
        {community.description && (
          <p className="mt-3 text-sm text-neutral-700">{community.description}</p>
        )}
        {membership.isError && (
          <p role="alert" className="mt-2 text-xs text-red-600">
            {membership.error.message}
          </p>
        )}
      </div>
      {children}
    </div>
  )
}
