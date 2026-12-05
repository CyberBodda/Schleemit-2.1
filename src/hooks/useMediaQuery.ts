import { useSyncExternalStore } from 'react'

// true while the screen matches a CSS media query, e.g. useMediaQuery('(min-width: 1024px)').
// Without matchMedia (the test environment) it is always false.
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      if (typeof matchMedia !== 'function') return () => {}
      const list = matchMedia(query)
      list.addEventListener('change', notify)
      return () => list.removeEventListener('change', notify)
    },
    () => typeof matchMedia === 'function' && matchMedia(query).matches,
    () => false,
  )
}
