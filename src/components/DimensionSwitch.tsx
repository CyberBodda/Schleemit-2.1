import { useDimension } from '../dimension/dimension-context.ts'
import { spiralArm } from './spiral.ts'

// The knob is a little spinning portal: three spiral arms around a dark centre
const ARMS = [0, 2.09, 4.19]
const KNOB = {
  day: { fill: '#2A1650', stroke: '#FFFFFF', strokeWidth: 1.5, arms: ['#FF8AD8', '#7CF5FF', '#FFE27A'], core: '#FFF4D6' },
  night: { fill: '#06402C', stroke: '#05070F', strokeWidth: 2.5, arms: ['#C6FF5E', '#3DDC84', '#7CF5FF'], core: '#F2FFE0' },
}

// The "dimension shift" switch that replaces the sun/moon button. A real switch for
// keyboards and screen readers: role="switch", aria-checked (on = night).
export function DimensionSwitch() {
  const { dimension, isShifting, shift } = useDimension()
  const night = dimension === 'night'
  const knob = KNOB[dimension]
  // Where the knob is heading: it starts for the other side the moment you click, and that
  // stays true when the dimension really changes, so it makes one unbroken trip
  const knobOnNight = isShifting ? !night : night

  return (
    <button
      type="button"
      role="switch"
      aria-checked={night}
      aria-label={night ? 'Switch to day dimension' : 'Switch to night dimension'}
      title="Shift dimension"
      className={`shift${isShifting ? ' go' : ''}${knobOnNight ? ' on' : ''}`}
      onClick={shift}
    >
      <span className="knob">
        <svg width="32" height="32" viewBox="-16 -16 32 32" aria-hidden="true">
          {/* Colours as styles, not attributes: a style change can fade, an attribute change snaps */}
          <circle r="15" style={{ fill: knob.fill, stroke: knob.stroke, strokeWidth: knob.strokeWidth }} />
          {ARMS.map((rot, i) => (
            <path key={rot} d={spiralArm(rot, 1.4, 12.5, 1.05)} fill="none" style={{ stroke: knob.arms[i] }} strokeWidth="2.4" strokeLinecap="round" />
          ))}
          <circle r="2.6" style={{ fill: knob.core }} />
        </svg>
      </span>
    </button>
  )
}
