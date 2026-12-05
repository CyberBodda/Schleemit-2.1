import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Vote } from '../types/schleemit.ts'
import { VoteButtons } from './VoteButtons.tsx'

const setup = (score: number, userVote: Vote | null = null) => {
  const onVote = vi.fn()
  render(<VoteButtons score={score} userVote={userVote} onVote={onVote} />)
  return { onVote, user: userEvent.setup() }
}

describe('VoteButtons', () => {
  it('shows the score between the two arrows', () => {
    setup(42)
    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Upvote' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Downvote' })).toBeInTheDocument()
  })

  it.each([
    [0, '0'],
    [999, '999'],
    [-3, '-3'],
    [1000, '1k'],
    [1500, '1.5k'],
    [12_345, '12.3k'],
    [-2500, '-2.5k'],
  ])('writes the score %i as %s', (score, text) => {
    setup(score)
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it('tells assistive technology which arrow is pressed', () => {
    const { unmount } = render(<VoteButtons score={1} userVote="up" onVote={() => {}} />)
    expect(screen.getByRole('button', { name: 'Upvote' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Downvote' })).toHaveAttribute('aria-pressed', 'false')
    unmount()

    render(<VoteButtons score={-1} userVote="down" onVote={() => {}} />)
    expect(screen.getByRole('button', { name: 'Upvote' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Downvote' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('has neither arrow pressed when you have not voted', () => {
    setup(5)
    expect(screen.getByRole('button', { name: 'Upvote' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Downvote' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('reports which arrow was clicked, once per click', async () => {
    const { onVote, user } = setup(5)
    await user.click(screen.getByRole('button', { name: 'Upvote' }))
    expect(onVote).toHaveBeenCalledTimes(1)
    expect(onVote).toHaveBeenLastCalledWith('up')

    await user.click(screen.getByRole('button', { name: 'Downvote' }))
    expect(onVote).toHaveBeenCalledTimes(2)
    expect(onVote).toHaveBeenLastCalledWith('down')
  })

  it('works from the keyboard', async () => {
    const { onVote, user } = setup(5)
    await user.tab()
    expect(screen.getByRole('button', { name: 'Upvote' })).toHaveFocus()
    await user.keyboard('{Enter}')
    await user.tab()
    await user.keyboard(' ')
    expect(onVote.mock.calls).toEqual([['up'], ['down']])
  })

  it('does not let the click reach a clickable card around it', async () => {
    // On the feed the buttons sit inside a card that opens the post when clicked
    const openPost = vi.fn()
    const onVote = vi.fn()
    render(
      <div onClick={openPost}>
        <VoteButtons score={1} userVote={null} onVote={onVote} />
      </div>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Upvote' }))
    expect(onVote).toHaveBeenCalledOnce()
    expect(openPost).not.toHaveBeenCalled()
  })
})
