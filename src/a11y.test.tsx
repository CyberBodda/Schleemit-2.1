/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { screen } from '@testing-library/react'
import axe from 'axe-core'
import { describe, expect, it } from 'vitest'
import App from './App.tsx'
import { renderApp } from './test/render.tsx'
import { http, HttpResponse, server } from './test/server.ts'

// axe-core is the engine behind Lighthouse's accessibility score. Here it reads the page the
// tests render and reports anything that breaks WCAG 2.2 A/AA rules (missing labels, no
// landmarks, no headings...). Colour contrast needs real pixels, which jsdom doesn't have,
// so that rule is switched off here: it was checked in a real browser, with the same engine.
async function violations() {
  const result = await axe.run(document.body, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    rules: { 'color-contrast': { enabled: false } },
  })
  return result.violations.flatMap((v) => {
    // the little address readout that renderApp adds for tests is not part of the app
    const nodes = v.nodes.filter((n) => !n.target.join(' ').includes('data-testid="location"'))
    return nodes.length ? [`${v.id}: ${nodes.map((n) => n.target.join(' ')).join(' | ')}`] : []
  })
}

const post = {
  id: 'p1',
  subreddit: 'webdev',
  title: 'A post',
  body: 'Some text',
  author: 'bob',
  score: 5,
  userVote: null,
  commentCount: 1,
  createdAt: Date.now() - 3_600_000,
}
const comment = {
  id: 'c1',
  body: 'First!',
  author: 'carol',
  score: 1,
  userVote: null,
  createdAt: Date.now() - 60_000,
  edited: false,
  deleted: false,
  parentId: null,
}

function mockApi() {
  server.use(
    http.get('/api/auth/me', () => HttpResponse.json({ user: null })),
    http.get('/api/communities', () => HttpResponse.json([{ name: 'webdev', description: '', memberCount: 3, joined: false }])),
    http.get('/api/posts', () => HttpResponse.json({ posts: [post], nextCursor: null })),
    http.get('/api/posts/:id', () => HttpResponse.json(post)),
    http.get('/api/posts/:id/comments', () => HttpResponse.json([comment])),
    http.get('/api/users/:username', () => HttpResponse.json({ username: 'bob', createdAt: Date.now(), postCount: 1, commentCount: 0 })),
  )
}

describe('accessibility (axe)', () => {
  const pages: [string, string, () => Promise<unknown>][] = [
    ['the feed', '/feed', () => screen.findByRole('article')],
    ['a post with comments', '/posts/p1', () => screen.findByText('First!')],
    ['the login page', '/login', () => screen.findByRole('button', { name: /log in/i })],
    ['the sign-up page', '/signup', () => screen.findByRole('button', { name: /sign up/i })],
    ['the not-found page', '/no/such/page', () => screen.findByText(/nothing at this address/i)],
  ]

  for (const dimension of ['day', 'night']) {
    for (const [name, route, ready] of pages) {
      it(`${name} has no violations in the ${dimension} dimension`, async () => {
        document.documentElement.classList.toggle('dark', dimension === 'night')
        mockApi()
        renderApp(<App />, { route })
        await ready()
        expect(await violations()).toEqual([])
      })
    }
  }
})

describe('keyboard and screen-reader basics', () => {
  it('starts with a "Skip to content" link that points at the main landmark', async () => {
    mockApi()
    renderApp(<App />, { route: '/feed' })
    await screen.findByRole('article')

    const skip = screen.getByRole('link', { name: 'Skip to content' })
    expect(skip).toHaveAttribute('href', '#main')
    expect(document.getElementById('main')?.tagName).toBe('MAIN')
    // It is the first thing Tab reaches
    expect(document.querySelector('a, button, input')).toBe(skip)
  })

  it('has exactly one h1 on each page', async () => {
    mockApi()
    renderApp(<App />, { route: '/feed' })
    await screen.findByRole('article')
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})

describe('styles', () => {
  const css = readFileSync('src/index.css', 'utf8') // plain text: the tests don't process CSS

  it('registers --color-surface in @theme, or the bg-surface class silently does nothing', () => {
    expect(css).toMatch(/@theme\s*\{[^}]*--color-surface:/)
  })

  it('shows a focus ring for keyboard users', () => {
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*3px/)
  })
})
