import { describe, expect, it } from 'vitest'
import { formatTimeAgo } from './time.ts'

const NOW = 1_800_000_000_000
const ago = (ms: number) => formatTimeAgo(NOW - ms, NOW)
const S = 1000, M = 60 * S, H = 60 * M, D = 24 * H

describe('formatTimeAgo', () => {
  it.each([
    [0, 'Just now'],
    [59 * S, 'Just now'],
    [60 * S, '1 minute ago'],
    [2 * M, '2 minutes ago'],
    [59 * M, '59 minutes ago'],
    [H, '1 hour ago'],
    [23 * H, '23 hours ago'],
    [D, '1 day ago'],
    [30 * D, '30 days ago'],
  ])('%i ms ago reads "%s"', (ms, text) => {
    expect(ago(ms)).toBe(text)
  })

  it('never says a negative time if the clocks disagree slightly', () => {
    expect(formatTimeAgo(NOW + 5 * M, NOW)).toBe('Just now')
  })
})
