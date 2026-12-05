import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import type { CommentNode } from '../types/schleemit.ts'
import { CommentThread } from './CommentThread.tsx'

const NOW = 1_800_000_000_000

// Build a comment with sensible defaults; each test only states what matters to it
function comment(id: string, over: Partial<CommentNode> = {}): CommentNode {
  return {
    id,
    parentId: null,
    author: 'alice',
    body: `body of ${id}`,
    deleted: false,
    edited: false,
    createdAt: NOW - 3_600_000,
    score: 1,
    userVote: null,
    replies: [],
    ...over,
  }
}

// root -> child -> grandchild -> great-grandchild: four levels deep
const deepThread = (): CommentNode[] => [
  comment('root', {
    replies: [
      comment('child', {
        author: 'bob',
        replies: [comment('grandchild', { author: 'carol', replies: [comment('great', { author: 'dave' })] })],
      }),
    ],
  }),
]

function setup(comments: CommentNode[], { currentUsername = null as string | null } = {}) {
  const handlers = {
    onReply: vi.fn().mockResolvedValue(undefined),
    onVote: vi.fn(),
    onEdit: vi.fn().mockResolvedValue(undefined),
    onDelete: vi.fn().mockResolvedValue(undefined),
  }
  render(
    <MemoryRouter>
      <CommentThread comments={comments} now={NOW} currentUsername={currentUsername} {...handlers} />
    </MemoryRouter>,
  )
  return { ...handlers, user: userEvent.setup() }
}

// The submit button of the reply form that is open (scoped to the form: the page also
// has a "Reply" button on every comment)
const submitReply = async (user: ReturnType<typeof userEvent.setup>) => {
  const form = screen.getByPlaceholderText('Write a reply...').closest('form') as HTMLElement
  await user.click(within(form).getByRole('button', { name: 'Reply' }))
}

// The block for one comment, found by its text (each comment is a div with its own border)
const itemOf = (text: string) => screen.getByText(text).closest('div.border-l-2') as HTMLElement

describe('nesting', () => {
  it('shows replies to any depth', () => {
    setup(deepThread())
    for (const id of ['root', 'child', 'grandchild', 'great']) {
      expect(screen.getByText(`body of ${id}`)).toBeInTheDocument()
    }
  })

  it('puts each reply inside its parent', () => {
    setup(deepThread())
    expect(within(itemOf('body of root')).getByText('body of great')).toBeInTheDocument()
    expect(within(itemOf('body of child')).queryByText('body of root')).not.toBeInTheDocument()
  })

  it('links each author to their profile', () => {
    setup(deepThread())
    expect(screen.getByRole('link', { name: 'u/bob' })).toHaveAttribute('href', '/u/bob')
  })

  it('shows the age, score and an "(edited)" mark', () => {
    setup([comment('a', { edited: true, score: 7 })])
    expect(screen.getByText('1 hour ago')).toBeInTheDocument()
    expect(screen.getByText('(edited)')).toBeInTheDocument()
    expect(screen.getByText('7')).toBeInTheDocument()
  })
})

describe('collapsing', () => {
  it('hides the text and every reply, and says how many are hidden', async () => {
    const { user } = setup(deepThread())
    await user.click(within(itemOf('body of root')).getAllByRole('button', { name: 'Collapse thread' })[0]!)

    expect(screen.queryByText('body of root')).not.toBeInTheDocument()
    expect(screen.queryByText('body of great')).not.toBeInTheDocument()
    expect(screen.getByText('1 pts, 3 replies hidden')).toBeInTheDocument()
  })

  it('uses the singular for one hidden reply', async () => {
    const { user } = setup([comment('a', { replies: [comment('b')] })])
    await user.click(screen.getAllByRole('button', { name: 'Collapse thread' })[0]!)
    expect(screen.getByText('1 pts, 1 reply hidden')).toBeInTheDocument()
  })

  it('brings everything back on expand', async () => {
    const { user } = setup(deepThread())
    await user.click(screen.getAllByRole('button', { name: 'Collapse thread' })[0]!)
    await user.click(screen.getByRole('button', { name: 'Expand thread' }))
    expect(screen.getByText('body of great')).toBeInTheDocument()
  })

  it('collapsing a middle comment leaves its parent and the rest alone', async () => {
    const { user } = setup(deepThread())
    await user.click(within(itemOf('body of child')).getAllByRole('button', { name: 'Collapse thread' })[0]!)
    expect(screen.getByText('body of root')).toBeInTheDocument()
    expect(screen.queryByText('body of child')).not.toBeInTheDocument()
    expect(screen.queryByText('body of grandchild')).not.toBeInTheDocument()
  })

  it('reports its state to assistive technology', async () => {
    const { user } = setup([comment('a')])
    const toggle = screen.getByRole('button', { name: 'Collapse thread' })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.click(toggle)
    expect(screen.getByRole('button', { name: 'Expand thread' })).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('deleted comments', () => {
  const thread = () => [
    comment('gone', { deleted: true, author: null, body: null, replies: [comment('survivor', { author: 'bob' })] }),
  ]

  it('shows [deleted] but keeps the replies in place', () => {
    setup(thread())
    expect(screen.getAllByText('[deleted]')).toHaveLength(2) // the name and the text
    expect(screen.getByText('body of survivor')).toBeInTheDocument()
  })

  it('offers nothing to do with the deleted comment itself', () => {
    setup(thread(), { currentUsername: 'alice' })
    // Only the surviving reply has controls: one of each, none for the deleted comment
    expect(screen.getAllByRole('button', { name: 'Reply' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Upvote' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })
})

describe('replying', () => {
  it('sends the text and the parent id, then closes the form', async () => {
    const { user, onReply } = setup([comment('a')])
    await user.click(screen.getByRole('button', { name: 'Reply' }))
    await user.type(screen.getByPlaceholderText('Write a reply...'), '  nice one  ')
    await submitReply(user)

    expect(onReply).toHaveBeenCalledExactlyOnceWith('nice one', 'a')
    expect(screen.queryByPlaceholderText('Write a reply...')).not.toBeInTheDocument()
  })

  it('ignores a reply that is only spaces', async () => {
    const { user, onReply } = setup([comment('a')])
    await user.click(screen.getByRole('button', { name: 'Reply' }))
    await user.type(screen.getByPlaceholderText('Write a reply...'), '    ')
    await submitReply(user)
    expect(onReply).not.toHaveBeenCalled()
  })

  it('keeps what you typed and shows the error when the server says no', async () => {
    const { user, onReply } = setup([comment('a')])
    onReply.mockRejectedValueOnce(new Error('Log in to do that'))
    await user.click(screen.getByRole('button', { name: 'Reply' }))
    await user.type(screen.getByPlaceholderText('Write a reply...'), 'my words')
    await submitReply(user)

    expect(await screen.findByRole('alert')).toHaveTextContent('Log in to do that')
    expect(screen.getByPlaceholderText('Write a reply...')).toHaveValue('my words')
  })

  it('cannot be sent twice while the first send is still in flight', async () => {
    const { user, onReply } = setup([comment('a')])
    let finish!: () => void
    onReply.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)))
    await user.click(screen.getByRole('button', { name: 'Reply' }))
    await user.type(screen.getByPlaceholderText('Write a reply...'), 'once')
    await submitReply(user)

    const sending = await screen.findByRole('button', { name: 'Sending…' })
    expect(sending).toBeDisabled()
    await user.click(sending)
    expect(onReply).toHaveBeenCalledTimes(1)
    finish()
  })

  it('can be cancelled', async () => {
    const { user } = setup([comment('a')])
    await user.click(screen.getByRole('button', { name: 'Reply' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByPlaceholderText('Write a reply...')).not.toBeInTheDocument()
  })

  it('replies to the right comment when several are open', async () => {
    const { user, onReply } = setup(deepThread())
    await user.click(within(itemOf('body of grandchild')).getAllByRole('button', { name: 'Reply' })[0]!)
    await user.type(screen.getByPlaceholderText('Write a reply...'), 'deep reply')
    await submitReply(user)
    expect(onReply).toHaveBeenCalledWith('deep reply', 'grandchild')
  })
})

describe('voting', () => {
  it('reports which comment and which arrow', async () => {
    const { user, onVote } = setup(deepThread())
    await user.click(within(itemOf('body of child')).getAllByRole('button', { name: 'Downvote' })[0]!)
    expect(onVote).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'child' }), 'down')
  })
})

describe('who may edit or delete', () => {
  const thread = () => [comment('mine', { author: 'alice', replies: [comment('theirs', { author: 'bob' })] })]

  it('offers Edit and Delete only on your own comments', () => {
    setup(thread(), { currentUsername: 'alice' })
    const mine = itemOf('body of mine')
    expect(within(mine).getAllByRole('button', { name: 'Edit' })).toHaveLength(1) // not the reply inside it
    expect(within(itemOf('body of theirs')).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(within(itemOf('body of theirs')).queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('offers neither to someone who is logged out', () => {
    setup(thread())
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('edits: prefilled, saves the trimmed text, and Cancel leaves the old text', async () => {
    const { user, onEdit } = setup([comment('mine', { body: 'old text' })], { currentUsername: 'alice' })
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const box = screen.getByLabelText('Edit comment')
    expect(box).toHaveValue('old text')

    await user.clear(box)
    await user.type(box, '  new text ')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onEdit).toHaveBeenCalledExactlyOnceWith('mine', 'new text')

    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByLabelText('Edit comment')).not.toBeInTheDocument()
  })

  it('shows the error and stays in edit mode when saving fails', async () => {
    const { user, onEdit } = setup([comment('mine')], { currentUsername: 'alice' })
    onEdit.mockRejectedValueOnce(new Error('You can only edit your own comments'))
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('You can only edit your own comments')
    expect(screen.getByLabelText('Edit comment')).toBeInTheDocument()
  })

  it('asks before deleting, and does nothing if you back out', async () => {
    const { user, onDelete } = setup([comment('mine')], { currentUsername: 'alice' })
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete this comment?')).toBeInTheDocument()
    expect(onDelete).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByText('Delete this comment?')).not.toBeInTheDocument()
    expect(onDelete).not.toHaveBeenCalled()
  })

  it('deletes after confirmation', async () => {
    const { user, onDelete } = setup([comment('mine')], { currentUsername: 'alice' })
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(onDelete).toHaveBeenCalledExactlyOnceWith('mine')
  })

  it('shows the server error if the delete is refused', async () => {
    const { user, onDelete } = setup([comment('mine')], { currentUsername: 'alice' })
    onDelete.mockRejectedValueOnce(new Error('Comment not found'))
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Comment not found')
  })
})
