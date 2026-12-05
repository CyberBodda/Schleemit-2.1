import type { Comment } from '../types/schleemit.ts'

export const SUBREDDITS: string[] = ['reactjs', 'typescript', 'webdev', 'tailwindcss']

// Comments stay in the browser until Milestone 4 gives them a database table.
// The keys match the post ids created by the seed script.
export const MOCK_COMMENTS: Record<string, Comment[]> = {
  'seed-post-1': [
    {
      id: 'c1',
      author: 'form_fanatic',
      body: 'Keeping step state in the URL and validating per-step with Zod has saved us so many headaches.',
      timeAgo: '3 hours ago',
      score: 48,
      replies: [
        {
          id: 'c2',
          author: 'dev_alex',
          body: 'Agreed—URL state also makes browser back/forward navigation work naturally.',
          timeAgo: '2 hours ago',
          score: 19,
        },
      ],
    },
  ],
  'seed-post-2': [
    {
      id: 'c3',
      author: 'strict_mode',
      body: '`satisfies` when I want to keep literal inference, explicit annotations on function boundaries.',
      timeAgo: '5 hours ago',
      score: 31,
    },
  ],
}