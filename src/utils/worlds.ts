// A world (community) has no picture, so each gets a planet whose colours come from its name.
// The same name always gives the same planet.
const PLANETS: [string, string][] = [
  ['#F5E663', '#F97316'], // gold
  ['#E0FFFF', '#2EC4D6'], // ice
  ['#F3E8FF', '#A78BFA'], // violet
  ['#EFFFE0', '#A6E22E'], // lime
  ['#FAE8FF', '#FF8AD8'], // pink
  ['#FFF4D6', '#FF8F7A'], // coral
]

export function planetColors(name: string): [string, string] {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return PLANETS[hash % PLANETS.length]!
}

// CSS for a little shaded planet, the same look as the design's world dots
export const planetBackground = (name: string) => {
  const [light, dark] = planetColors(name)
  return `radial-gradient(circle at 35% 30%, ${light}, ${dark} 60%)`
}
