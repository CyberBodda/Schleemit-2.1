import { useEffect, useRef, useState } from 'react'
import { useDimension } from '../dimension/dimension-context.ts'
import { mountDaySky } from '../sky/day.ts'
import { mountNightSky } from '../sky/night.ts'
import type { Dimension } from '../dimension/dimension-context.ts'

// One animated sky behind the whole app. Each dimension has its own scene; a switch
// fades the new one in on top of the old one, which is dropped once it is hidden.

function SkyLayer({ dimension }: { dimension: Dimension }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { calmSky, setCalmSky } = useDimension()
  useEffect(() => {
    const canvas = ref.current
    // No canvas drawing here (like in the test environment): the page just has no sky
    if (!canvas || typeof matchMedia !== 'function' || !canvas.getContext?.('2d')) return
    // If this computer can't keep up, the sky freezes on a still frame and stays calm next time
    return (dimension === 'night' ? mountNightSky : mountDaySky)(canvas, {
      calm: calmSky,
      onSlow: () => setCalmSky(true),
    })
  }, [dimension, calmSky, setCalmSky])
  return <canvas ref={ref} className="sky-canvas" aria-hidden="true" />
}

export function Sky() {
  const { dimension } = useDimension()
  // Every layer on screen, oldest first. The newest one fades in over the others.
  const [layers, setLayers] = useState<{ id: number; dimension: Dimension }[]>([{ id: 0, dimension }])
  const newest = layers[layers.length - 1]!

  // A new dimension adds a layer on top (adjusting state while rendering is the React way
  // to derive state from a prop)
  if (newest.dimension !== dimension) {
    setLayers((all) => [...all, { id: newest.id + 1, dimension }])
  }

  // After the 1.2s fade the layers underneath are hidden: stop drawing them
  const stacked = layers.length > 1
  useEffect(() => {
    if (!stacked) return
    const timer = window.setTimeout(() => setLayers((all) => all.slice(-1)), 1400)
    return () => window.clearTimeout(timer)
  }, [stacked, newest.id])

  return (
    <div className="sky" aria-hidden="true">
      {layers.map((layer) => (
        <SkyLayer key={layer.id} dimension={layer.dimension} />
      ))}
    </div>
  )
}
