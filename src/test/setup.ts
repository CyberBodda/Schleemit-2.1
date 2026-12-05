import '@testing-library/jest-dom/vitest' // adds matchers like toBeInTheDocument()
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, vi } from 'vitest'
import { server } from './server.ts'

// Node's fetch can't resolve '/api/posts' (a browser would add the page's address),
// so give it an origin. MSW then intercepts the full address.
const realFetch = globalThis.fetch
vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) =>
  realFetch(typeof input === 'string' && input.startsWith('/') ? `${location.origin}${input}` : input, init),
)

// jsdom has no IntersectionObserver (the infinite-scroll marker uses one). A stand-in
// that never reports "visible" is enough: tests load more pages with the button.
vi.stubGlobal(
  'IntersectionObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
// jsdom cannot draw on a canvas, so the animated sky simply stays off in tests
HTMLCanvasElement.prototype.getContext = () => null

afterEach(() => {
  cleanup() // remove what the test rendered
  server.resetHandlers() // forget the test's special answers
  localStorage.clear() // and any saved theme
  document.documentElement.classList.remove('dark')
})
afterAll(() => server.close())
