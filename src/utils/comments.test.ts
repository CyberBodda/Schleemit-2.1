import { describe, expect, it } from 'vitest'
import type { Comment } from '../types/schleemit.ts'
import { buildTree, countReplies } from './comments.ts'

function c(id: string, parentId: string | null = null, over: Partial<Comment> = {}): Comment {
  return { id, parentId, author: 'a', body: id, deleted: false, edited: false, createdAt: 1000, score: 1, userVote: null, ...over }
}

describe('buildTree', () => {
  it('turns a flat list into nested replies', () => {
    const tree = buildTree([c('r'), c('a', 'r'), c('b', 'a'), c('d', 'r')])
    expect(tree.map((n) => n.id)).toEqual(['r'])
    expect(tree[0]!.replies.map((n) => n.id).sort()).toEqual(['a', 'd'])
    expect(tree[0]!.replies.find((n) => n.id === 'a')!.replies.map((n) => n.id)).toEqual(['b'])
  })

  it('does not care what order the list arrives in (a reply may come before its parent)', () => {
    const tree = buildTree([c('b', 'a'), c('a', 'r'), c('r')])
    expect(tree[0]!.id).toBe('r')
    expect(tree[0]!.replies[0]!.replies[0]!.id).toBe('b')
  })

  it('puts the best-scored comment first at every level, and the oldest first when tied', () => {
    const tree = buildTree([
      c('low', null, { score: 1, createdAt: 5 }),
      c('high', null, { score: 9, createdAt: 9 }),
      c('tie-new', null, { score: 3, createdAt: 8 }),
      c('tie-old', null, { score: 3, createdAt: 2 }),
      c('reply-low', 'high', { score: -2 }),
      c('reply-high', 'high', { score: 4 }),
    ])
    expect(tree.map((n) => n.id)).toEqual(['high', 'tie-old', 'tie-new', 'low'])
    expect(tree[0]!.replies.map((n) => n.id)).toEqual(['reply-high', 'reply-low'])
  })

  it('shows a reply whose parent is missing at the top level instead of losing it', () => {
    expect(buildTree([c('orphan', 'gone')]).map((n) => n.id)).toEqual(['orphan'])
  })

  it('handles an empty list, and does not change the list it was given', () => {
    expect(buildTree([])).toEqual([])
    const input = [c('r'), c('a', 'r')]
    buildTree(input)
    expect(input).toEqual([c('r'), c('a', 'r')])
  })
})

describe('countReplies', () => {
  it('counts every descendant, not just direct children', () => {
    const [root] = buildTree([c('r'), c('a', 'r'), c('b', 'a'), c('d', 'a'), c('e', 'r')])
    expect(countReplies(root!)).toBe(4)
  })

  it('is 0 for a comment nobody answered', () => {
    expect(countReplies(buildTree([c('r')])[0]!)).toBe(0)
  })
})
