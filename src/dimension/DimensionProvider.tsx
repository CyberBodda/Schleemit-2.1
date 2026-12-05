import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { DimensionContext, type Dimension } from './dimension-context.ts'
import { morphLayout } from './morph.ts'

// The balls take the colours of the switch knob's spiral arms in each dimension
const BALL_COLOURS: Record<Dimension, string[]> = {
  day: ['#FF8AD8', '#7CF5FF', '#FFE27A', '#B892FF'],
  night: ['#C6FF5E', '#3DDC84', '#7CF5FF', '#FF5FD2'],
}

const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function DimensionProvider({ children }: { children: ReactNode }) {
  // index.html already put (or didn't put) the "dark" class on <html> before React started
  const [dimension, setDimension] = useState<Dimension>(() =>
    document.documentElement.classList.contains('dark') ? 'night' : 'day',
  )
  const [isShifting, setIsShifting] = useState(false)
  const [calmSky, setCalmSkyState] = useState(() => localStorage.getItem('calm-sky') === '1')
  const setCalmSky = useCallback((calm: boolean) => {
    localStorage.setItem('calm-sky', calm ? '1' : '0')
    setCalmSkyState(calm)
  }, [])
  const timers = useRef<number[]>([])

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach(window.clearTimeout)
  }, [])

  // The dimension shift (INSTRUCTIONS.txt section 6): the switch's knob slides and spins while
  // every block on the page turns into a ball and flies to its place in the other layout
  // (see morph.ts). With reduced motion there is no animation and the change is instant.
  // A ref, not state, guards against a second click: the knob's `isShifting` ends at the
  // swap, but the balls are still flying after it.
  const busy = useRef(false)
  const shift = useCallback(() => {
    if (busy.current) return
    const root = document.documentElement
    const next: Dimension = dimension === 'night' ? 'day' : 'night'
    const apply = () => {
      root.classList.add('theme-transition') // colours fade for a moment (see navbar.css)
      root.classList.toggle('dark', next === 'night')
      localStorage.setItem('theme', next === 'night' ? 'dark' : 'light')
      setDimension(next)
      timers.current.push(window.setTimeout(() => root.classList.remove('theme-transition'), 450))
    }

    if (prefersReducedMotion()) {
      apply()
      return
    }
    busy.current = true
    setIsShifting(true)
    void morphLayout({
      swap: () => {
        apply()
        setIsShifting(false)
      },
      from: BALL_COLOURS[dimension],
      to: BALL_COLOURS[next],
    }).finally(() => {
      busy.current = false
    })
  }, [dimension])

  return (
    <DimensionContext.Provider value={{ dimension, isShifting, shift, calmSky, setCalmSky }}>
      {children}
    </DimensionContext.Provider>
  )
}
