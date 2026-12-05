import { useEffect, useId, useRef, useState } from 'react'
import { useDimension, type Dimension } from '../dimension/dimension-context.ts'
import { spiralArm } from './spiral.ts'

// The schleemit logo: the Schleem peeking out of its portal. By day it is an orange
// slime creature; at night it becomes the Glimmer over a green spiral portal.
// The wiggling, blinking and the startled "slurp" on hover are CSS (see navbar.css).

// The dimension shift, told by the logo: the creature hops into its portal and the portal
// closes ("leaving"), then the other dimension's portal opens and its creature jumps out
// ("arriving"). The moves themselves are CSS keyframes in navbar.css.
const LOGO_TIMING = { leaving: 600, arriving: 700 }
type Phase = 'idle' | 'leaving' | 'arriving'

const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function Logo({ dimension }: { dimension: Dimension }) {
  const { isShifting } = useDimension()
  // The logo on show. It changes only when the old creature has gone, which is a little
  // after the page itself has changed dimension.
  const [shown, setShown] = useState(dimension)
  const [phase, setPhase] = useState<Phase>('idle')
  const latest = useRef(dimension)
  useEffect(() => {
    latest.current = dimension
  }, [dimension])

  // Start leaving the moment the switch is clicked (or if the dimension changed without
  // the switch animating). Adjusting state while rendering, guarded so it happens once.
  if (phase === 'idle' && (isShifting || shown !== dimension)) {
    if (prefersReducedMotion()) {
      if (shown !== dimension) setShown(dimension)
    } else {
      setPhase('leaving')
    }
  }

  useEffect(() => {
    if (phase === 'idle') return
    const timer = window.setTimeout(() => {
      if (phase === 'leaving') {
        setShown(latest.current) // the old creature is gone: show the new dimension's logo
        setPhase('arriving')
      } else {
        setPhase('idle')
      }
    }, LOGO_TIMING[phase])
    return () => window.clearTimeout(timer)
  }, [phase])

  const className = phase === 'idle' ? undefined : phase
  return shown === 'night' ? <NightLogo className={className} /> : <DayLogo className={className} />
}

const DAY = {
  bodyTop: '#FFB45C', bodyBot: '#FF6FB5', outline: '#7A2A3A', drop: '#FFE36B',
  holeIn: '#2A1650', holeOut: '#7A58E0', rimA: '#FF4FD8', rimB: '#22D3EE',
  swirlA: '#8FE7FF', swirlB: '#FFB8E6', halo: 'rgba(255,79,216,.28)', rim: '#FFFFFF', spark: '#FF4FD8',
}

function DayLogo({ className }: { className?: string }) {
  const k = useId()
  const p = DAY
  return (
    <svg viewBox="-2 -6 68 70" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${k}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.bodyTop} />
          <stop offset="1" stopColor={p.bodyBot} />
        </linearGradient>
        <radialGradient id={`${k}h`} cx=".5" cy=".55" r=".6">
          <stop offset="0" stopColor={p.holeIn} />
          <stop offset=".7" stopColor={p.holeIn} />
          <stop offset="1" stopColor={p.holeOut} />
        </radialGradient>
        <linearGradient id={`${k}r`} x1="0" x2="1">
          <stop offset="0" stopColor={p.rimA} />
          <stop offset="1" stopColor={p.rimB} />
        </linearGradient>
        <clipPath id={`${k}c`}>
          <rect x="-10" y="-20" width="84" height="72" />
          <ellipse cx="32" cy="52" rx="23" ry="6.4" />
        </clipPath>
      </defs>

      {/* the portal: a hole in the ground, seen in perspective (it opens and closes as one) */}
      <g className="portal">
      <ellipse cx="32" cy="52" rx="31" ry="10" fill={p.halo} />
      <ellipse cx="32" cy="52" rx="26" ry="7.6" fill={`url(#${k}h)`} />
      <ellipse className="swirl" cx="32" cy="52.4" rx="19" ry="5" fill="none" stroke={p.swirlA} strokeWidth="1.6" strokeDasharray="9 6" strokeLinecap="round" opacity=".9" />
      <ellipse className="swirl rev" cx="32" cy="52.8" rx="11" ry="2.8" fill="none" stroke={p.swirlB} strokeWidth="1.4" strokeDasharray="5 4" strokeLinecap="round" opacity=".85" />
      <path d="M6 52a26 7.6 0 0 1 52 0" fill="none" stroke={`url(#${k}r)`} strokeWidth="2.6" strokeLinecap="round" opacity=".75" />
      </g>

      {/* the Schleem */}
      <g clipPath={`url(#${k}c)`}>
        <g className="schleem">
          <g className="antenna l">
            <path d="M25 22Q19 14 21 6" fill="none" stroke={p.outline} strokeWidth="2" strokeLinecap="round" />
            <circle cx="21" cy="5" r="3.3" fill={p.drop} stroke={p.outline} strokeWidth="1.6" />
          </g>
          <g className="antenna r">
            <path d="M39 22Q46 15 44 7" fill="none" stroke={p.outline} strokeWidth="2" strokeLinecap="round" />
            <circle cx="44" cy="6" r="2.8" fill={p.drop} stroke={p.outline} strokeWidth="1.6" />
          </g>
          <path d="M11 54C9 44 10 33 15 26C19 20 25 17.5 32 17.5C40 17.5 46 21 49.5 27C53.5 34 54 44 53 54Z" fill={`url(#${k}b)`} stroke={p.outline} strokeWidth="2" strokeLinejoin="round" />
          <path d="M13 41C10.5 44 11 48 13.6 48.6C15.8 49 16 45.5 14.8 41.6" fill={p.bodyBot} stroke={p.outline} strokeWidth="1.5" />
          <ellipse cx="20.5" cy="29" rx="2.6" ry="5" fill="#fff" opacity=".55" transform="rotate(28 20.5 29)" />
          <circle cx="19.5" cy="36" r="1.5" fill={p.outline} opacity=".22" />
          <circle cx="45" cy="41" r="1.9" fill={p.outline} opacity=".2" />
          <path d="M47 24C51 29 52.5 36 52.6 42" fill="none" stroke={p.rim} strokeWidth="1.4" strokeLinecap="round" opacity=".55" />
          <g className="calm">
            <circle cx="32" cy="32" r="8.6" fill="#fff" stroke={p.outline} strokeWidth="1.6" />
            <circle cx="33.4" cy="33" r="4" fill="#1A0A30" />
            <circle cx="35" cy="31.2" r="1.5" fill="#fff" />
            <path className="lid" d="M23.4 32a8.6 8.6 0 0 1 17.2 0Z" fill={p.bodyTop} stroke={p.outline} strokeWidth="1.6" />
            <path d="M27.5 44.5Q32 48 36.5 44.5" fill="none" stroke={p.outline} strokeWidth="2" strokeLinecap="round" />
            <ellipse cx="24" cy="43" rx="2.2" ry="1.3" fill="#FF4FA0" opacity=".45" />
            <ellipse cx="40" cy="43" rx="2.2" ry="1.3" fill="#FF4FA0" opacity=".45" />
          </g>
          <g className="shock">
            <circle cx="32" cy="31.5" r="10.4" fill="#fff" stroke={p.outline} strokeWidth="1.6" />
            <circle cx="32" cy="31.5" r="1.8" fill="#1A0A30" />
            <ellipse cx="32" cy="46" rx="3.6" ry="4" fill="#5A1A0A" stroke={p.outline} strokeWidth="1.4" />
            <path d="M50 14l3.5-3.5M51.5 19.5h5M14 14l-3.5-3.5" stroke={p.spark} strokeWidth="2" strokeLinecap="round" />
          </g>
        </g>
      </g>

      {/* front lip of the portal, drawn over the creature's base */}
      <path className="portal" d="M6 52a26 7.6 0 0 0 52 0" fill="none" stroke={`url(#${k}r)`} strokeWidth="3" strokeLinecap="round" />
      <ellipse className="rim-flash" cx="32" cy="52" rx="27" ry="8.4" fill="none" stroke="#fff" strokeWidth="2.4" />
      <circle className="spark" cx="2" cy="40" r="1.6" fill={p.spark} />
      <circle className="spark" cx="60" cy="34" r="1.3" fill={p.rimB} />
      <circle className="spark" cx="56" cy="8" r="1.7" fill={p.spark} />
    </svg>
  )
}

const BRIGHT_ARMS = [
  { rot: 0, color: '#7CFFB2' },
  { rot: 2.09, color: '#2BE5A0' },
  { rot: 4.19, color: '#C6FF5E' },
]
const DEEP_ARMS = [1.05, 3.14, 5.24]

// A wobbling tentacle: its path swings between two shapes forever
function Tentacle({ x, d, delay, gradient }: { x: number; d: number; delay: number; gradient: string }) {
  const shape = (s: number) => `M${x} 37Q${x + s} 44 ${x} 50T${x} 62`
  return (
    <path d={shape(d)} fill="none" stroke={`url(#${gradient})`} strokeWidth="2" strokeLinecap="round">
      <animate attributeName="d" dur="2.4s" begin={`${delay}s`} repeatCount="indefinite" values={`${shape(d)};${shape(-d)};${shape(d)}`} />
    </path>
  )
}

function NightLogo({ className }: { className?: string }) {
  const k = useId()
  return (
    <svg viewBox="-2 -6 68 70" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id={`${k}p`} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#EFFFE0" />
          <stop offset=".12" stopColor="#9DFF6B" />
          <stop offset=".45" stopColor="#18C57A" />
          <stop offset=".8" stopColor="#06402C" />
          <stop offset="1" stopColor="#021A12" />
        </radialGradient>
        <radialGradient id={`${k}j`} cx=".42" cy=".35" r=".7">
          <stop offset="0" stopColor="#F3E8FF" stopOpacity=".95" />
          <stop offset=".45" stopColor="#B794FF" stopOpacity=".88" />
          <stop offset="1" stopColor="#5B21B6" stopOpacity=".82" />
        </radialGradient>
        <linearGradient id={`${k}t`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C4B5FD" />
          <stop offset=".6" stopColor="#67FFB5" />
          <stop offset="1" stopColor="#67FFB5" stopOpacity="0" />
        </linearGradient>
        <clipPath id={`${k}c`}>
          <rect x="-10" y="-20" width="84" height="72" />
          <ellipse cx="32" cy="52" rx="22" ry="6" />
        </clipPath>
        <filter id={`${k}g`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* green portal: spiral arms over a deep vortex, spinning, seen in perspective */}
      <g className="portal">
      <ellipse cx="32" cy="52" rx="32" ry="11" fill="rgba(57,255,136,.22)" filter={`url(#${k}g)`} />
      <g transform="translate(32 52) scale(1 .3)">
        <circle r="27" fill={`url(#${k}p)`} />
        <g filter={`url(#${k}g)`}>
          {BRIGHT_ARMS.map((a) => (
            <path key={a.rot} d={spiralArm(a.rot, 1.5, 25, 1.1)} fill="none" stroke={a.color} strokeWidth="3.2" strokeLinecap="round" opacity=".9" />
          ))}
          {DEEP_ARMS.map((rot) => (
            <path key={rot} d={spiralArm(rot, 3, 22, 0.9)} fill="none" stroke="#0E6B4A" strokeWidth="2.4" strokeLinecap="round" opacity=".9" />
          ))}
          <animateTransform attributeName="transform" type="rotate" from="0" to="-360" dur="3.2s" repeatCount="indefinite" />
        </g>
        <circle r="4" fill="#F4FFE8" opacity=".9">
          <animate attributeName="r" values="3;5;3" dur="1.6s" repeatCount="indefinite" />
        </circle>
      </g>
      <path d="M5 52a27 8.1 0 0 1 54 0" fill="none" stroke="#3DFFA0" strokeWidth="2" strokeLinecap="round" opacity=".6" />
      </g>

      {/* the Glimmer */}
      <g clipPath={`url(#${k}c)`}>
        <g className="schleem glimmer" filter={`url(#${k}g)`}>
          <Tentacle x={20} d={3} delay={0} gradient={`${k}t`} />
          <Tentacle x={27} d={-3} delay={-0.6} gradient={`${k}t`} />
          <Tentacle x={37} d={3} delay={-1.2} gradient={`${k}t`} />
          <Tentacle x={44} d={-3} delay={-1.8} gradient={`${k}t`} />
          <path d="M13 37C12 22 21 12 32 12C43 12 52 22 51 37C48 40 45 36.5 42 39.5C39 42 36 37.5 32 40C28 37.5 25 42 22 39.5C19 36.5 16 40 13 37Z" fill={`url(#${k}j)`} stroke="#E9D5FF" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M18 23C20 17 25 14.5 30 14" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".75" />
          <circle cx="21" cy="31" r="1.4" fill="#67FFB5">
            <animate attributeName="opacity" values="1;.3;1" dur="2s" repeatCount="indefinite" />
          </circle>
          <circle cx="44" cy="30" r="1.2" fill="#67FFB5">
            <animate attributeName="opacity" values=".3;1;.3" dur="2.4s" repeatCount="indefinite" />
          </circle>
          <circle cx="32" cy="17.5" r="1.1" fill="#C6FF5E">
            <animate attributeName="opacity" values=".5;1;.5" dur="1.7s" repeatCount="indefinite" />
          </circle>
          <circle cx="47" cy="24" r=".9" fill="#7CF5FF" />
          <g className="calm">
            <circle cx="26.5" cy="28" r="4.6" fill="#0B0626" />
            <circle cx="37.5" cy="28" r="4.6" fill="#0B0626" />
            <circle cx="27.3" cy="28.8" r="2.4" fill="#67FFB5" />
            <circle cx="38.3" cy="28.8" r="2.4" fill="#67FFB5" />
            <circle cx="28" cy="27.6" r=".9" fill="#fff" />
            <circle cx="39" cy="27.6" r=".9" fill="#fff" />
            <path d="M21.6 27.4a4.9 4.9 0 0 1 9.8 0Z M32.6 27.4a4.9 4.9 0 0 1 9.8 0Z" fill="#A78BFA" stroke="#E9D5FF" strokeWidth=".8" />
            <path className="lid" d="M21.6 28a4.9 4.9 0 0 0 9.8 0Z M32.6 28a4.9 4.9 0 0 0 9.8 0Z" fill="#A78BFA" />
            <path d="M29.5 34.2Q32 35.8 34.5 34.2" fill="none" stroke="#2E1065" strokeWidth="1.4" strokeLinecap="round" />
          </g>
          <g className="shock">
            <circle cx="26" cy="27.5" r="5.6" fill="#fff" />
            <circle cx="38" cy="27.5" r="5.6" fill="#fff" />
            <circle cx="26" cy="27.5" r="1.4" fill="#0B0626" />
            <circle cx="38" cy="27.5" r="1.4" fill="#0B0626" />
            <ellipse cx="32" cy="35" rx="2.2" ry="2.6" fill="#2E1065" />
            <path d="M50 12l3.5-3.5M51.5 18h5M14 12l-3.5-3.5" stroke="#C6FF5E" strokeWidth="2" strokeLinecap="round" />
          </g>
        </g>
      </g>

      <path className="portal" d="M5 52a27 8.1 0 0 0 54 0" fill="none" stroke="#3DFFA0" strokeWidth="2.8" strokeLinecap="round" filter={`url(#${k}g)`} />
      <ellipse className="rim-flash" cx="32" cy="52" rx="28" ry="8.6" fill="none" stroke="#EFFFE0" strokeWidth="2.4" />
      <circle className="spark" cx="2" cy="40" r="1.5" fill="#67FFB5" />
      <circle className="spark" cx="60" cy="33" r="1.3" fill="#C6FF5E" />
      <circle className="spark" cx="57" cy="7" r="1.6" fill="#B794FF" />
    </svg>
  )
}
