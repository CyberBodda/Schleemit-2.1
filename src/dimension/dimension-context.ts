import { createContext, useContext } from 'react'

// The app has two dimensions. Night is the class "dark" on <html> (see index.css).
export type Dimension = 'day' | 'night'

export interface DimensionValue {
  dimension: Dimension
  // true while the switch is animating, before the dimension actually changes
  isShifting: boolean
  shift: () => void
  // Calm sky: the background is a still picture instead of an animation (lighter on the laptop)
  calmSky: boolean
  setCalmSky: (calm: boolean) => void
}

export const DimensionContext = createContext<DimensionValue | null>(null)

export function useDimension(): DimensionValue {
  const value = useContext(DimensionContext)
  if (!value) throw new Error('useDimension must be used inside <DimensionProvider>')
  return value
}
