// One arm of the spiral, as a polyline from the outside in
export function spiralArm(rot: number, r0: number, r1: number, turns: number) {
  let d = ''
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const a = rot + t * turns * Math.PI * 2
    const r = r1 - (r1 - r0) * t
    d += `${i ? 'L' : 'M'}${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`
  }
  return d
}

