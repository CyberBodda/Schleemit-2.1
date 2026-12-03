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
  timeAgo: string
  createdAt: number
}

export type SortOption = 'hot' | 'new' | 'top'

export type Vote = 'up' | 'down'
