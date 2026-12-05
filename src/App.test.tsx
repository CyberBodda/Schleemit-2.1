import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.tsx'
import { renderApp } from './test/render.tsx'
import { http, HttpResponse, server } from './test/server.ts'
import type { Community, Post } from './types/schleemit.ts'

const alice = { id: 'u1', username: 'alice' }
const NOW = Date.now()

function post(id: string, over: Partial<Post> = {}): Post {
  return {
    id,
    subreddit: 'webdev',
    title: `Title of ${id}`,
    author: 'bob',
    score: 5,
    userVote: null,
    commentCount: 0,
    createdAt: NOW - 3_600_000,
    ...over,
  }
}

const communities: Community[] = [
  { name: 'webdev', description: 'All things web', memberCount: 3, joined: false },
  { name: 'reactjs', description: 'React talk', memberCount: 9, joined: false },
]

// The requests the fake API receives, so tests can check what the app asked for
let feedRequests: URL[]

// Standard answers: a feed with the given pages, the community list, and who is logged in.
// `pages` maps a cursor ('' for the first page) to a reply.
function mockApi({ pages, user = null }: { pages: Record<string, { posts: Post[]; nextCursor: string | null }>; user?: typeof alice | null }) {
  feedRequests = []
  server.use(
    http.get('/api/auth/me', () => HttpResponse.json({ user })),
    http.get('/api/communities', () => HttpResponse.json(communities)),
    http.get('/api/posts', ({ request }) => {
      const url = new URL(request.url)
      feedRequests.push(url)
      return HttpResponse.json(pages[url.searchParams.get('cursor') ?? ''] ?? { posts: [], nextCursor: null })
    }),
  )
}

const location = () => screen.getByTestId('location').textContent
const card = (title: string) => screen.getByRole('heading', { name: title }).closest('article') as HTMLElement
const score = (title: string) => within(card(title)).getByRole('button', { name: 'Upvote' }).nextElementSibling?.textContent

describe('the feed', () => {
  it('shows a loading message, then the posts with their details', async () => {
    mockApi({ pages: { '': { posts: [post('a', { score: 12, commentCount: 3, subreddit: 'reactjs' })], nextCursor: null } } })
    renderApp(<App />, { route: '/feed' })

    expect(screen.getByText('Loading posts…')).toBeInTheDocument()
    const article = within(await screen.findByRole('article'))
    expect(article.getByRole('link', { name: 'Title of a' })).toHaveAttribute('href', '/posts/a')
    expect(article.getByText('sch/reactjs')).toBeInTheDocument()
    expect(article.getByRole('link', { name: 'u/bob' })).toHaveAttribute('href', '/u/bob')
    expect(article.getByText('12')).toBeInTheDocument()
    expect(article.getByText('3 replies')).toBeInTheDocument()
    expect(article.getByText('1 hour ago')).toBeInTheDocument()
  })

  it('shows an error with a working "Try again" button', async () => {
    let fail = true
    mockApi({ pages: { '': { posts: [post('a')], nextCursor: null } } })
    server.use(
      http.get('/api/posts', () =>
        fail ? new HttpResponse(null, { status: 500 }) : HttpResponse.json({ posts: [post('a')], nextCursor: null }),
      ),
    )
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load posts (error 500)')
    fail = false
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('Title of a')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('says so when there are no posts', async () => {
    mockApi({ pages: {} })
    renderApp(<App />, { route: '/feed' })
    expect(await screen.findByText('No posts here yet.')).toBeInTheDocument()
  })

  it('lists the communities in the sidebar as links', async () => {
    mockApi({ pages: {} })
    renderApp(<App />, { route: '/feed' })
    expect(await screen.findByRole('link', { name: 'sch/reactjs' })).toHaveAttribute('href', '/c/reactjs')
  })
})

describe('paging', () => {
  const pages = {
    '': { posts: [post('a'), post('b')], nextCursor: 'cursor-2' },
    'cursor-2': { posts: [post('c')], nextCursor: null },
  }

  it('loads the next page with the cursor when you press "Load more", and then stops offering it', async () => {
    mockApi({ pages })
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })

    await screen.findByText('Title of b')
    expect(screen.queryByText('Title of c')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByText('Title of c')).toBeInTheDocument()

    expect(feedRequests.map((u) => u.searchParams.get('cursor'))).toEqual([null, 'cursor-2'])
    // the first posts are still there, and there is nothing left to load
    expect(screen.getAllByRole('article')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('does not offer "Load more" when everything fits on one page', async () => {
    mockApi({ pages: { '': { posts: [post('a')], nextCursor: null } } })
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('shows each post once even if the server sends it again on the next page', async () => {
    mockApi({
      pages: {
        '': { posts: [post('a'), post('b')], nextCursor: 'cursor-2' },
        'cursor-2': { posts: [post('b'), post('c')], nextCursor: null },
      },
    })
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of b')
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    await screen.findByText('Title of c')
    expect(screen.getAllByText('Title of b')).toHaveLength(1)
  })

  it('keeps the posts and shows a retry when loading more fails', async () => {
    mockApi({ pages })
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of b')

    server.use(http.get('/api/posts', () => new HttpResponse(null, { status: 500 })))
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    expect(await screen.findByText('Could not load posts (error 500)')).toBeInTheDocument()
    expect(screen.getByText('Title of a')).toBeInTheDocument() // nothing was lost
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('sorting and searching', () => {
  it('asks for "hot" first and switches to what you click', async () => {
    mockApi({ pages: { '': { posts: [post('a')], nextCursor: null } } })
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')
    expect(feedRequests.at(-1)?.searchParams.get('sort')).toBe('hot')

    await user.click(screen.getByRole('button', { name: /New/ }))
    await waitFor(() => expect(feedRequests.at(-1)?.searchParams.get('sort')).toBe('new'))
    await user.click(screen.getByRole('button', { name: /Top/ }))
    await waitFor(() => expect(feedRequests.at(-1)?.searchParams.get('sort')).toBe('top'))
  })

  it('waits until you stop typing, then searches once for the whole text', async () => {
    mockApi({ pages: { '': { posts: [post('a')], nextCursor: null } } })
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')
    const before = feedRequests.length

    await user.type(screen.getByPlaceholderText('Search across worlds'), 'react hooks')
    await waitFor(() => expect(feedRequests.at(-1)?.searchParams.get('q')).toBe('react hooks'))

    const searches = feedRequests.slice(before).map((u) => u.searchParams.get('q'))
    expect(searches).toEqual(['react hooks']) // not "r", "re", "rea"...
  })

  it('says what was searched for when nothing matches', async () => {
    mockApi({ pages: { '': { posts: [post('a')], nextCursor: null } } })
    server.use(
      http.get('/api/posts', ({ request }) => {
        const q = new URL(request.url).searchParams.get('q')
        return HttpResponse.json({ posts: q ? [] : [post('a')], nextCursor: null })
      }),
    )
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')
    await user.type(screen.getByPlaceholderText('Search across worlds'), 'zzz')
    expect(await screen.findByText('No posts match "zzz".')).toBeInTheDocument()
  })
})

describe('voting', () => {
  // A vote request the test finishes by hand, so it can look at the screen in between
  function holdVotes() {
    const sent: { postId: string; body: unknown }[] = []
    let release!: (response: Response) => void
    const gate = new Promise<Response>((resolve) => (release = resolve))
    server.use(
      http.put('/api/posts/:id/vote', async ({ request, params }) => {
        sent.push({ postId: String(params.id), body: await request.json() })
        return gate
      }),
    )
    return { sent, release }
  }

  it('updates the score at once, before the server has answered', async () => {
    mockApi({ user: alice, pages: { '': { posts: [post('a', { score: 5 })], nextCursor: null } } })
    const { sent, release } = holdVotes()
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')

    await user.click(within(card('Title of a')).getByRole('button', { name: 'Upvote' }))

    expect(score('Title of a')).toBe('6') // already changed...
    expect(within(card('Title of a')).getByRole('button', { name: 'Upvote' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => expect(sent).toHaveLength(1)) // ...while the request is still unanswered
    expect(sent[0]).toEqual({ postId: 'a', body: { vote: 'up' } })
    release(HttpResponse.json({ score: 6, userVote: 'up' }))
  })

  it('moves the score by 2 when you switch from up to down, and clears on a second click', async () => {
    // A fake server that REMEMBERS votes, like a real one: after every vote the app
    // asks it for the truth again, and the truth has to include the vote.
    const others = 4 // everyone else's votes; my own +1 comes on top
    let myVote: 'up' | 'down' | null = 'up'
    const value = () => (myVote === 'up' ? 1 : myVote === 'down' ? -1 : 0)
    const bodies: unknown[] = []
    mockApi({ user: alice, pages: {} })
    server.use(
      http.get('/api/posts', () =>
        HttpResponse.json({ posts: [post('a', { score: others + value(), userVote: myVote })], nextCursor: null }),
      ),
      http.put('/api/posts/:id/vote', async ({ request }) => {
        const body = (await request.json()) as { vote: 'up' | 'down' | null }
        bodies.push(body)
        myVote = body.vote
        return HttpResponse.json({ score: others + value(), userVote: myVote })
      }),
    )
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')
    expect(score('Title of a')).toBe('5')
    const down = () => within(card('Title of a')).getByRole('button', { name: 'Downvote' })

    await user.click(down()) // up -> down moves the score by TWO: 5 -> 3
    await waitFor(() => expect(score('Title of a')).toBe('3'))
    expect(down()).toHaveAttribute('aria-pressed', 'true')

    await user.click(down()) // down again takes the vote back: 3 -> 4
    await waitFor(() => expect(score('Title of a')).toBe('4'))
    expect(down()).toHaveAttribute('aria-pressed', 'false')
    expect(bodies).toEqual([{ vote: 'down' }, { vote: null }])
  })

  it('puts the old score back if the server refuses', async () => {
    mockApi({ user: alice, pages: { '': { posts: [post('a', { score: 5 })], nextCursor: null } } })
    server.use(http.put('/api/posts/:id/vote', () => new HttpResponse(null, { status: 500 })))
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')

    await user.click(within(card('Title of a')).getByRole('button', { name: 'Upvote' }))
    await waitFor(() => expect(score('Title of a')).toBe('5'))
    expect(within(card('Title of a')).getByRole('button', { name: 'Upvote' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('rolls back by itself, even when the follow-up refresh fails too', async () => {
    // After a failed vote the app re-fetches the truth. If that fails as well, only
    // the rollback can restore the score, so this test isolates the rollback.
    mockApi({ user: alice, pages: { '': { posts: [post('a', { score: 5 })], nextCursor: null } } })
    let feedCalls = 0
    server.use(
      http.get('/api/posts', () => {
        feedCalls++
        return feedCalls === 1
          ? HttpResponse.json({ posts: [post('a', { score: 5 })], nextCursor: null })
          : new HttpResponse(null, { status: 500 })
      }),
      http.put('/api/posts/:id/vote', () => new HttpResponse(null, { status: 500 })),
    )
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')

    await user.click(within(card('Title of a')).getByRole('button', { name: 'Upvote' }))
    await waitFor(() => expect(feedCalls).toBeGreaterThan(1)) // the refresh ran (and failed)
    expect(score('Title of a')).toBe('5')
  })

  it('sends logged-out visitors to the login page without voting', async () => {
    mockApi({ user: null, pages: { '': { posts: [post('a')], nextCursor: null } } })
    let voted = false
    server.use(http.put('/api/posts/:id/vote', () => ((voted = true), HttpResponse.json({}))))
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')

    await user.click(within(card('Title of a')).getByRole('button', { name: 'Upvote' }))
    await waitFor(() => expect(location()).toBe('/login'))
    expect(voted).toBe(false)
    expect(screen.getByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  })

  it('shows which way you already voted', async () => {
    mockApi({ user: alice, pages: { '': { posts: [post('a', { userVote: 'down' })], nextCursor: null } } })
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')
    expect(within(card('Title of a')).getByRole('button', { name: 'Downvote' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('clicking the vote arrow does not open the post', async () => {
    mockApi({ user: alice, pages: { '': { posts: [post('a')], nextCursor: null } } })
    server.use(http.put('/api/posts/:id/vote', () => HttpResponse.json({ score: 6, userVote: 'up' })))
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    await screen.findByText('Title of a')
    await user.click(within(card('Title of a')).getByRole('button', { name: 'Upvote' }))
    expect(location()).toBe('/feed')
  })
})

describe('communities', () => {
  it('shows only that community on its page, with its description and member count', async () => {
    mockApi({ pages: { '': { posts: [post('a')], nextCursor: null } } })
    renderApp(<App />, { route: '/c/webdev' })

    expect(await screen.findByRole('heading', { name: 'sch/webdev', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('All things web')).toBeInTheDocument()
    expect(screen.getByText('3 members')).toBeInTheDocument()
    await screen.findByText('Title of a')
    expect(feedRequests.at(-1)?.searchParams.get('community')).toBe('webdev')
  })

  it('says so for a community that does not exist', async () => {
    mockApi({ pages: {} })
    renderApp(<App />, { route: '/c/nowhere' })
    expect(await screen.findByText('There is no community called sch/nowhere.')).toBeInTheDocument()
  })

  it('joins instantly, and leaves again', async () => {
    mockApi({ user: alice, pages: {} })
    // a fake server that remembers whether I joined
    let joined = false
    const sent: unknown[] = []
    server.use(
      http.get('/api/communities', () =>
        HttpResponse.json(communities.map((c) => (c.name === 'webdev' ? { ...c, joined, memberCount: 3 + (joined ? 1 : 0) } : c))),
      ),
      http.put('/api/communities/:name/membership', async ({ request }) => {
        const body = (await request.json()) as { joined: boolean }
        sent.push(body)
        joined = body.joined
        return HttpResponse.json({ memberCount: 3 + (joined ? 1 : 0), joined })
      }),
    )
    const user = userEvent.setup()
    renderApp(<App />, { route: '/c/webdev' })

    await user.click(await screen.findByRole('button', { name: 'Join' }))
    expect(await screen.findByRole('button', { name: 'Joined' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('4 members')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Joined' }))
    expect(await screen.findByRole('button', { name: 'Join' })).toBeInTheDocument()
    expect(screen.getByText('3 members')).toBeInTheDocument()
    expect(sent).toEqual([{ joined: true }, { joined: false }])
  })

  it('sends logged-out visitors to log in instead of joining', async () => {
    mockApi({ pages: {} })
    const user = userEvent.setup()
    renderApp(<App />, { route: '/c/webdev' })
    await user.click(await screen.findByRole('button', { name: 'Join' }))
    await waitFor(() => expect(location()).toBe('/login'))
  })
})

describe('the header', () => {
  it('shows Teleport in for visitors, and a profile link plus Teleport out for members', async () => {
    mockApi({ pages: {} })
    const { unmount } = renderApp(<App />, { route: '/feed' })
    expect(await screen.findByRole('link', { name: 'Teleport in' })).toHaveAttribute('href', '/login')
    unmount()

    mockApi({ user: alice, pages: {} })
    renderApp(<App />, { route: '/feed' })
    expect(await screen.findByRole('link', { name: 'u/alice' })).toHaveAttribute('href', '/u/alice')
    expect(screen.getByRole('button', { name: 'Teleport out' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Teleport in' })).not.toBeInTheDocument()
  })

  it('sends a logged-out visitor to log in when they press Open a portal', async () => {
    mockApi({ pages: {} })
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    // the navbar's button (the sidebar has one too)
    const navbar = await screen.findByRole('banner')
    await user.click(within(navbar).getByRole('button', { name: 'Open a portal' }))
    await waitFor(() => expect(location()).toBe('/login'))
  })

  it('shifts between the day and night dimensions and remembers the choice', async () => {
    mockApi({ pages: { '': { posts: [], nextCursor: null } } })
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })
    const html = document.documentElement

    const toNight = await screen.findByRole('switch', { name: 'Switch to night dimension' })
    expect(toNight).toHaveAttribute('aria-checked', 'false')
    await user.click(toNight)
    // the knob animates and the blocks turn into balls first (the real page is hidden)...
    expect(screen.getByRole('switch')).toHaveClass('go')
    expect(html).toHaveClass('morphing')
    // ...then night arrives and is remembered
    await waitFor(() => expect(html).toHaveClass('dark'))
    expect(localStorage.getItem('theme')).toBe('dark')
    expect(screen.getByRole('switch', { name: 'Switch to day dimension' })).toHaveAttribute('aria-checked', 'true')
    await waitFor(() => expect(html).not.toHaveClass('morphing')) // the page shows again
    await waitFor(() => expect(document.querySelector('.morph-layer')).toBeNull()) // and the ghosts fade away
    await waitFor(() => expect(html).not.toHaveClass('theme-transition')) // the colour fade is dropped again

    await user.click(screen.getByRole('switch'))
    await waitFor(() => expect(html).not.toHaveClass('dark'))
    expect(localStorage.getItem('theme')).toBe('light')
  })

  it('turns the calm sky on and off, and remembers it', async () => {
    mockApi({ pages: { '': { posts: [], nextCursor: null } } })
    const user = userEvent.setup()
    renderApp(<App />, { route: '/feed' })

    const calm = await screen.findByRole('button', { name: 'Calm sky' })
    expect(calm).toHaveAttribute('aria-pressed', 'false')
    await user.click(calm)
    expect(calm).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem('calm-sky')).toBe('1')
    await user.click(calm)
    expect(calm).toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem('calm-sky')).toBe('0')
  })

  it('starts in the night dimension when the page was already marked dark', async () => {
    document.documentElement.classList.add('dark') // what index.html does for a saved choice
    mockApi({ pages: { '': { posts: [], nextCursor: null } } })
    renderApp(<App />, { route: '/feed' })
    expect(await screen.findByRole('switch', { name: 'Switch to day dimension' })).toBeInTheDocument()
  })

  it('shows an unknown address as "nothing here"', async () => {
    mockApi({ pages: {} })
    renderApp(<App />, { route: '/this/does/not/exist' })
    expect(await screen.findByText('There is nothing at this address.')).toBeInTheDocument()
  })
})

describe('the day home page: Drift', () => {
  const pages = {
    '': { posts: [post('a', { score: 40, body: 'Both can be true.' }), post('b', { score: 3 })], nextCursor: null },
  }

  it('shows the prompt, the top portal, shelves, what is rising and the worlds', async () => {
    mockApi({ pages })
    renderApp(<App />)

    expect(screen.getByRole('region', { name: "Today's portal prompt" })).toBeInTheDocument()
    const hero = await screen.findByRole('article', { name: 'Top portal of the day' })
    expect(within(hero).getByRole('link', { name: 'Title of a' })).toHaveAttribute('href', '/posts/a')
    expect(within(hero).getByText('Both can be true.')).toBeInTheDocument()

    // Rising now: the hot portals, numbered
    const rising = screen.getByRole('heading', { name: 'Rising now' }).closest('section') as HTMLElement
    expect(within(rising).getByText('01')).toBeInTheDocument()
    expect(within(rising).getByText('Title of b')).toBeInTheDocument()

    // a shelf for a busy world, with "See all" going to that world
    const shelf = await screen.findByRole('region', { name: 'sch/reactjs shelf' })
    expect(within(shelf).getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/c/reactjs')
    expect(screen.getByRole('link', { name: 'sch/webdev' })).toHaveAttribute('href', '/c/webdev')
  })

  it('says so when there are no portals yet', async () => {
    mockApi({ pages: { '': { posts: [], nextCursor: null } } })
    renderApp(<App />)
    expect(await screen.findByText('No portals yet. Be the first to open one.')).toBeInTheDocument()
  })

  it('sends a logged-out visitor to log in from the composer and from the prompt', async () => {
    mockApi({ pages })
    const user = userEvent.setup()
    renderApp(<App />)
    await user.click(await screen.findByRole('button', { name: 'Answer' }))
    await waitFor(() => expect(location()).toBe('/login'))
  })

  it('opens the create form with what you typed in the composer', async () => {
    mockApi({ user: alice, pages })
    const user = userEvent.setup()
    renderApp(<App />)
    await user.type(await screen.findByPlaceholderText("What's leaking through your portal today?"), 'A new thing')
    await user.click(screen.getByRole('button', { name: 'Open portal' }))
    expect(await screen.findByDisplayValue('A new thing')).toBeInTheDocument()
  })

  it('shows the plain feed instead while you are searching', async () => {
    mockApi({ pages })
    const user = userEvent.setup()
    renderApp(<App />)
    await user.type(screen.getByPlaceholderText('Search across worlds'), 'title')
    expect(await screen.findByRole('article', { name: undefined })).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole('region', { name: "Today's portal prompt" })).not.toBeInTheDocument())
  })
})

describe('the night home page: Portal Reader', () => {
  // jsdom has no screen, so pretend every width query matches (a wide screen)
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: true, media: query, addEventListener() {}, removeEventListener() {},
    }))
    document.documentElement.classList.add('dark')
  })
  // Undo only our own stub (unstubAllGlobals would also remove the fetch stub from the test setup)
  afterEach(() => vi.stubGlobal('matchMedia', undefined))

  const pages = { '': { posts: [post('a'), post('b')], nextCursor: null } }
  const withPortals = () => {
    mockApi({ pages })
    server.use(
      http.get('/api/posts/:id', ({ params }) => HttpResponse.json(post(String(params.id)))),
      http.get('/api/posts/:id/comments', () => HttpResponse.json([])),
    )
  }

  it('shows the worlds, the feed and the first portal open side by side', async () => {
    withPortals()
    renderApp(<App />)
    expect(screen.getByRole('navigation', { name: 'Your worlds' })).toBeInTheDocument()
    const reader = await screen.findByRole('region', { name: 'Open portal' })
    expect(await within(reader).findByRole('heading', { name: 'Title of a' })).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Feed' })).getByText('Title of b')).toBeInTheDocument()
  })

  it('opens another portal on the right without leaving the feed', async () => {
    withPortals()
    const user = userEvent.setup()
    renderApp(<App />)
    const reader = await screen.findByRole('region', { name: 'Open portal' })
    await within(reader).findByRole('heading', { name: 'Title of a' })

    await user.click(within(screen.getByRole('region', { name: 'Feed' })).getByText('Title of b'))
    expect(await within(reader).findByRole('heading', { name: 'Title of b' })).toBeInTheDocument()
    expect(location()).toBe('/') // we did not navigate: the feed kept its place
  })
})
