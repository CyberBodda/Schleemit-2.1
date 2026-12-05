import { useEffect, useState } from 'react'

// The current time, refreshed every minute so "4 minutes ago" stays accurate
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id) // stop the timer when the component goes away
  }, [intervalMs])

  return now
}
