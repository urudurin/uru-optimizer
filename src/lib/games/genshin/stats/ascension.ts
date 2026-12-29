// The ascension a character or weapon at this level most likely has, when the source doesn't say: the lowest one that
// allows the level (a level-80 character counts as not yet ascended to 6)
const ASCENSION_CAPS = [20, 40, 50, 60, 70, 80, 90]
export function inferAscension(level: number): number {
  const index = ASCENSION_CAPS.findIndex((cap) => level <= cap)
  return index === -1 ? 6 : index
}
