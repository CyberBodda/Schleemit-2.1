import { useEffect, useState } from 'react'

// Follows `value`, but only after it has stopped changing for `delay` ms.
// Used for search: type "react" and we ask the server once, not five times.
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer) // a new keystroke cancels the pending update
  }, [value, delay])
  return debounced
}
