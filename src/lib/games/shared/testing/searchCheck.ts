// For tests only: made-up gear that is the same on every run, and a search's builds against those of trying every combination

export function seeded(seed: number) {
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return {
    next,
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)],
    shuffle: <T>(list: readonly T[]): T[] => list.map((item) => [next(), item] as const).sort((a, b) => a[0] - b[0]).map(([, item]) => item),
  }
}

// What is wrong with a search's best scores, if anything
export function searchProblem(found: number[] | undefined, everyScore: number[]): string | undefined {
  if (!found) return 'the search gave no builds'
  if (everyScore.length === 0 || !everyScore.every(Number.isFinite)) return 'a score isn\'t a number'
  const best = [...everyScore].sort((a, b) => b - a)
  if (!(best[0] > 0)) return 'no damage'
  const wrong = found.findIndex((score, i) => Math.abs(score / best[i] - 1) > 1e-6)
  return wrong < 0 && found.length > 0 ? undefined : `build ${wrong + 1}: the search found ${found[wrong]}, trying everything ${best[wrong]}`
}

// The levels (constellation, Sequence, Mindscape) that lower the damage of the one before
export function loweredBy(damage: number[]): number[] {
  return damage.flatMap((value, level) => (level > 0 && !(value >= damage[level - 1] * (1 - 1e-9)) ? [level] : []))
}
