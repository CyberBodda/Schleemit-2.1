import type { Comment, Post } from '../types/schleemit.ts'

export const SUBREDDITS: string[] = ['reactjs', 'typescript', 'webdev', 'tailwindcss']

export const MOCK_POSTS: Post[] = [
  {
    id: '1',
    subreddit: 'reactjs',
    title: 'What are your favorite patterns for managing complex form state in 2026?',
    body: 'Curious how everyone is handling multi-step forms with async validation lately.',
    author: 'dev_alex',
    score: 1420,
    commentCount: 2,
    timeAgo: '4 hours ago',
    createdAt: Date.now() - 4 * 60 * 60 * 1000,
  },
  {
    id: '2',
    subreddit: 'typescript',
    title: 'Satisfies operator vs explicit type annotations: when do you use each?',
    author: 'type_wizard',
    score: 642,
    commentCount: 1,
    timeAgo: '7 hours ago',
    createdAt: Date.now() - 7 * 60 * 60 * 1000,
  },
  {
    id: '3',
    subreddit: 'webdev',
    title: 'Showoff Saturday: I built a zero-dependency markdown editor in 300 lines',
    body: 'Built with vanilla TypeScript and a small AST parser. Happy to share how undo/redo history works.',
    author: 'minimal_ui',
    score: 2150,
    commentCount: 0,
    timeAgo: '1 hour ago',
    createdAt: Date.now() - 1 * 60 * 60 * 1000,
  },
  {
    id: '4',
    subreddit: 'tailwindcss',
    title: 'Cleanest way to handle dark mode tokens without duplicating utility classes?',
    author: 'css_craft',
    score: 389,
    commentCount: 0,
    timeAgo: '9 hours ago',
    createdAt: Date.now() - 9 * 60 * 60 * 1000,
  },
]

export const MOCK_COMMENTS: Record<string, Comment[]> = {
  '1': [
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
  '2': [
    {
      id: 'c3',
      author: 'strict_mode',
      body: '`satisfies` when I want to keep literal inference, explicit annotations on function boundaries.',
      timeAgo: '5 hours ago',
      score: 31,
    },
  ],
}