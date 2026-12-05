export interface Comment {
  id: string
  author: string
  body: string
  timeAgo: string
  score: number
  replies?: Comment[]
}

export interface Post {
  id: string
  subreddit: string
  title: string
  body?: string
  author: string
  score: number
  commentCount: number
  createdAt: number
}

export type SortOption = 'hot' | 'new' | 'top'

export type Vote = 'up' | 'down'

// The logged-in user, as the server describes them
export interface User {
  id: string
  username: string
}
