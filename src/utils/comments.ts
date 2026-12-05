import type { Comment, CommentNode } from '../types/schleemit.ts'

// The server sends comments as a flat list. Each knows its parent's id, so we
// build the tree in two passes: make a node for each, then hang each node under
// its parent. Siblings are ordered best-first (highest score, then oldest).
export function buildTree(comments: Comment[]): CommentNode[] {
  const nodes = new Map<string, CommentNode>(comments.map((c) => [c.id, { ...c, replies: [] }]))
  const roots: CommentNode[] = []
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined
    // A reply whose parent is missing is shown at the top level rather than lost
    ;(parent ? parent.replies : roots).push(node)
  }
  const sortLevel = (list: CommentNode[]) => {
    list.sort((a, b) => b.score - a.score || a.createdAt - b.createdAt)
    list.forEach((n) => sortLevel(n.replies))
  }
  sortLevel(roots)
  return roots
}

// How many comments are hidden when a thread is collapsed: all its descendants
export function countReplies(node: CommentNode): number {
  return node.replies.reduce((total, r) => total + 1 + countReplies(r), 0)
}
