import { useEffect, useRef, useState } from 'react'
import { useDimension } from '../dimension/dimension-context.ts'
import { mountDaySky } from '../sky/day.ts'
import { mountNightSky } from '../sky/night.ts'
import type { Dimension } from '../dimension/dimension-context.ts'

// One animated sky behind the whole app. Each dimension has its own scene; a switch
// fades the new one in on top of the old one, which is dropped once it is hidden.

// How long a new sky takes to fade in over the old one after a dimension shift
const SKY_FADE = 1000

function SkyLayer({ dimension, fadeIn }: { dimension: Dimension; fadeIn: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { calmSky, setCalmSky } = useDimension()
  // Read once: a layer fades in when it first arrives, not again when calm sky is toggled
  const fadeOnMount = useRef(fadeIn)
  useEffect(() => {
    const canvas = ref.current
    // No canvas drawing here (like in the test environment): the page just has no sky
    if (!canvas || typeof matchMedia !== 'function' || !canvas.getContext?.('2d')) return
    // If this computer can't keep up, the sky freezes on a still frame and stays calm next time
    const unmount = (dimension === 'night' ? mountNightSky : mountDaySky)(canvas, {
      calm: calmSky,
      onSlow: () => setCalmSky(true),
    })
    // The engine marks the canvas "ready" (opacity 1) in the same frame it appears, so a CSS
    // transition never sees it at 0 and the new sky pops in. An explicit animation always
    // starts at its first keyframe, so the new sky really fades in over the old one.
    if (fadeOnMount.current && typeof canvas.animate === 'function') {
      fadeOnMount.current = false
      canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SKY_FADE, easing: 'ease-in-out' })
    }
    return unmount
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

  // After the fade the layers underneath are hidden: stop drawing them
  const stacked = layers.length > 1
  useEffect(() => {
    if (!stacked) return
    const timer = window.setTimeout(() => setLayers((all) => all.slice(-1)), 1400)
    return () => window.clearTimeout(timer)
  }, [stacked, newest.id])

  return (
    <div className="sky" aria-hidden="true">
      {layers.map((layer) => (
        <SkyLayer key={layer.id} dimension={layer.dimension} fadeIn={layer.id > 0} />
      ))}
    </div>
  )
}
