import { Link } from 'react-router'

// "u/alice", linking to her profile. The click is kept from reaching a clickable
// card around it (like a post card), which would open the post instead.
export function UserLink({ username, className = '' }: { username: string; className?: string }) {
  return (
    <Link
      to={`/u/${encodeURIComponent(username)}`}
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex min-h-6 items-center hover:underline ${className}`}
    >
      u/{username}
    </Link>
  )
}
