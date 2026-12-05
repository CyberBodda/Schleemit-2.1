// The "ball morph" played when the dimension shifts.
//
// 1. Every block on screen (each .card or [data-morph]) is copied into a "ghost" on a layer
//    above the page, and the real page is hidden.
// 2. The ghosts shrink into balls.
// 3. The dimension really changes (swap), so React draws the other layout, still hidden.
// 4. We measure where the blocks of the new layout are, and the balls fly there.
// 5. Each ball grows into its new block, then the real page shows again and the ghosts go.
//
// This is the FLIP idea (First, Last, Invert, Play): measure before, change, measure after,
// and animate between the two. The ghosts move with `transform`, which the browser can animate
// on the GPU, so the flight stays smooth even if React is busy drawing the new layout.

const BLOCKS = '.card, [data-morph]'
const BALL = 34 // ball size in px
const MAX_BALLS = 24 // more than this on screen at once looks like noise, and costs frames

export const MORPH_TIMING = { shrink: 260, fly: 320, stagger: 14, grow: 200, reveal: 160 }

interface Box {
  x: number
  y: number
  w: number
  h: number
  radius: string
  color: string | null // null: the block has no background of its own
}

const isVisible = (r: DOMRect) =>
  r.width >= 8 && r.height >= 8 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth

// The outermost blocks on screen, top to bottom
function measure(stage: Element | null): Box[] {
  if (!stage) return []
  const boxes: Box[] = []
  for (const el of stage.querySelectorAll<HTMLElement>(BLOCKS)) {
    if (el.parentElement?.closest(BLOCKS)) continue // a block inside a block moves with its parent
    const r = el.getBoundingClientRect()
    if (!isVisible(r)) continue
    const style = getComputedStyle(el)
    const transparent = style.backgroundColor === 'transparent' || /rgba\(.*,\s*0\)$/.test(style.backgroundColor)
    boxes.push({
      x: r.left,
      y: r.top,
      w: r.width,
      h: r.height,
      radius: style.borderRadius || '16px',
      color: transparent ? null : style.backgroundColor,
    })
    if (boxes.length === MAX_BALLS) break
  }
  return boxes
}

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
const nextFrame = () =>
  new Promise<void>((done) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => done()) : setTimeout(done, 16)))

// Element.animate (the Web Animations API), which resolves when the animation ends.
// Places without it (the test environment) just wait the same time.
function play(el: HTMLElement, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  const time = Number(options.duration ?? 0) + Number(options.delay ?? 0)
  if (typeof el.animate !== 'function') return wait(time)
  const animation = el.animate(keyframes, { fill: 'forwards', ...options })
  return animation.finished.then(() => {
    // Keep the end state as plain styles, so the next animation starts from it
    animation.commitStyles?.()
    animation.cancel()
  })
}

const at = (x: number, y: number) => `translate(${x}px, ${y}px)`
const centre = (b: Box) => ({ x: b.x + b.w / 2 - BALL / 2, y: b.y + b.h / 2 - BALL / 2 })

interface MorphOptions {
  // Changes the dimension; the new layout must be in the page a couple of frames later
  swap: () => void
  // Ball colours before and after the shift
  from: string[]
  to: string[]
}

export async function morphLayout({ swap, from: fromColours, to: toColours }: MorphOptions) {
  const root = document.documentElement
  const stage = () => document.querySelector('.morph-stage')
  const before = measure(stage())

  // The layer the ghosts live on
  const layer = document.createElement('div')
  layer.className = 'morph-layer'
  layer.setAttribute('aria-hidden', 'true')
  document.body.append(layer)

  const makeGhost = (box: Box, i: number) => {
    const ghost = document.createElement('div')
    ghost.className = 'morph-ghost'
    Object.assign(ghost.style, {
      width: `${box.w}px`,
      height: `${box.h}px`,
      borderRadius: box.radius,
      background: box.color ?? fromColours[i % fromColours.length],
      transform: at(box.x, box.y),
    })
    layer.append(ghost)
    return ghost
  }
  const ghosts = before.map(makeGhost)
  root.classList.add('morphing') // hides the real page (see index.css)

  // Shrink: every block becomes a ball at its own centre. This always takes its full time,
  // even with no blocks on screen, so the switch's knob has time to slide across.
  await Promise.all([
    wait(MORPH_TIMING.shrink),
    ...ghosts.map((ghost, i) => {
      const box = before[i]!
      const c = centre(box)
      return play(
        ghost,
        [
          { width: `${box.w}px`, height: `${box.h}px`, borderRadius: box.radius, transform: at(box.x, box.y) },
          {
            width: `${BALL}px`,
            height: `${BALL}px`,
            borderRadius: '50%',
            transform: at(c.x, c.y),
            background: fromColours[i % fromColours.length],
          },
        ],
        { duration: MORPH_TIMING.shrink, easing: 'cubic-bezier(.5,0,.75,0)' },
      )
    }),
  ])

  // The real change. Give React two frames to draw the new layout before measuring it.
  swap()
  await nextFrame()
  await nextFrame()
  const after = measure(stage())

  if (ghosts.length > 0 && after.length > 0) {
    // One ball per block, whichever layout has more. Extra balls split off an old ball;
    // when the new layout has fewer blocks, several balls merge into one.
    const count = Math.max(before.length, after.length)
    for (let i = ghosts.length; i < count; i++) {
      const c = centre(before[i % before.length]!)
      const ghost = makeGhost({ x: c.x, y: c.y, w: BALL, h: BALL, radius: '50%', color: null }, i)
      ghost.style.background = fromColours[i % fromColours.length]!
      ghosts.push(ghost)
    }

    // Fly, on a little arc, changing colour on the way
    await Promise.all(
      ghosts.map((ghost, i) => {
        const a = centre(before[i % before.length]!)
        const b = centre(after[i % after.length]!)
        const lift = Math.min(120, Math.hypot(b.x - a.x, b.y - a.y) / 4)
        const options = { duration: MORPH_TIMING.fly, delay: i * MORPH_TIMING.stagger, easing: 'cubic-bezier(.7,0,.25,1)' }
        return Promise.all([
          play(ghost, [{ transform: at(a.x, a.y) }, { transform: at((a.x + b.x) / 2, (a.y + b.y) / 2 - lift) }, { transform: at(b.x, b.y) }], options),
          play(ghost, [{ background: toColours[i % toColours.length] }], options),
        ])
      }),
    )

    // Grow: each ball opens out into its block in the new layout
    await Promise.all(
      ghosts.map((ghost, i) => {
        const box = after[i % after.length]!
        return play(
          ghost,
          [{ width: `${box.w}px`, height: `${box.h}px`, borderRadius: box.radius, transform: at(box.x, box.y), background: box.color ?? toColours[i % toColours.length] }],
          { duration: MORPH_TIMING.grow, easing: 'cubic-bezier(.2,.9,.3,1.15)' },
        )
      }),
    )
  }

  // Show the real page again, and fade the ghosts off it
  root.classList.remove('morphing')
  await play(layer, [{ opacity: 1 }, { opacity: 0 }], { duration: MORPH_TIMING.reveal })
  layer.remove()
}
