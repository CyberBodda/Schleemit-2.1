import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { DimensionContext, type Dimension } from './dimension-context.ts'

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

  // The dimension shift (INSTRUCTIONS.txt section 6): the switch's knob slides and spins and the
  // page gets a 0.45s colour surge; 480ms in, the dimension really changes.
  // With reduced motion there is no animation and the change is instant.
  const shift = useCallback(() => {
    if (isShifting) return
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
    setIsShifting(true)
    root.classList.add('dimension-surge')
    timers.current.push(
      window.setTimeout(() => {
        apply()
        setIsShifting(false)
        timers.current.push(window.setTimeout(() => root.classList.remove('dimension-surge'), 60))
      }, 480),
    )
  }, [dimension, isShifting])

  return (
    <DimensionContext.Provider value={{ dimension, isShifting, shift, calmSky, setCalmSky }}>
      {children}
    </DimensionContext.Provider>
  )
}
