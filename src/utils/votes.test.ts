import { describe, expect, it } from 'vitest'
import type { Post } from '../types/schleemit.ts'
import { nextVote, withVote } from './votes.ts'

const post = (score: number, userVote: Post['userVote']): Post => ({
  id: 'p', subreddit: 's', title: 't', author: 'a', score, userVote, commentCount: 0, createdAt: 0,
})

describe('nextVote (what a click does)', () => {
  it.each([
    [null, 'up', 'up'],
    [null, 'down', 'down'],
    ['up', 'up', null], // the same arrow again takes it back
    ['down', 'down', null],
    ['up', 'down', 'down'], // the other arrow switches
    ['down', 'up', 'up'],
  ] as const)('from %s, clicking %s gives %s', (current, clicked, expected) => {
    expect(nextVote(current, clicked)).toBe(expected)
  })
})

describe('withVote (the post as it will look)', () => {
  it.each([
    // [score now, my vote now, my next vote, score after]
    [5, null, 'up', 6],
    [5, null, 'down', 4],
    [5, 'up', null, 4], // the score includes my +1: taking it back removes it
    [5, 'down', null, 6],
    [5, 'up', 'down', 3], // a switch moves it by two
    [5, 'down', 'up', 7],
    [5, 'up', 'up', 5], // no change
    [0, null, 'down', -1],
  ] as const)('score %i with vote %s -> %s becomes %i', (score, now, next, after) => {
    expect(withVote(post(score, now), next)).toMatchObject({ score: after, userVote: next })
  })

  it('does not change the post it was given', () => {
    const original = post(5, null)
    withVote(original, 'up')
    expect(original).toEqual(post(5, null))
  })
})
