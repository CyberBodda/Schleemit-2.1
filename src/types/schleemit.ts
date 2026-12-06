// One comment exactly as the server sends it: a FLAT list, where parentId says
// which comment this one replies to (null = top level)
export interface Comment {
  id: string
  parentId: string | null
  // A deleted comment keeps its place in the thread, but its text and author are gone
  author: string | null
  body: string | null
  deleted: boolean
  edited: boolean
  createdAt: number
  score: number
  userVote: Vote | null
}

// A comment once the flat list has been stitched into a tree
export interface CommentNode extends Comment {
  replies: CommentNode[]
}

export interface Post {
  id: string
  subreddit: string
  title: string
  body?: string
  author: string
  score: number
  // How the logged-in viewer voted on this post (null: no vote, or not logged in)
  userVote: Vote | null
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

export interface Community {
  name: string
  description: string
  memberCount: number
  // Whether the logged-in viewer has joined (false when logged out)
  joined: boolean
}

// One page of the feed, and the bookmark for the page after it (null = the last page)
export interface FeedPage {
  posts: Post[]
  nextCursor: string | null
}

// What decides which posts the feed shows
export interface FeedParams {
  sort: SortOption
  community: string | null
  // Only this user's posts (profile page); null = everyone's
  author: string | null
  search: string
}

// The numbers at the top of a profile page
export interface UserProfile {
  username: string
  createdAt: number
  postCount: number
  commentCount: number
}

// A comment as listed on a profile: it carries the post it was written on
export interface ProfileComment {
  id: string
  body: string
  createdAt: number
  edited: boolean
  score: number
  post: { id: string; title: string; subreddit: string }
}

export interface ProfileCommentsPage {
  comments: ProfileComment[]
  nextCursor: string | null
}

// One line in the notification bell
export interface AppNotification {
  id: string
  type: 'new_comment' | 'reply' | 'new_post'
  // The username of whoever caused it
  actor: string
  postId: string
  postTitle: string
  // The start of the comment, or null (a new post, or a comment since erased)
  snippet: string | null
  read: boolean
  createdAt: number
}
