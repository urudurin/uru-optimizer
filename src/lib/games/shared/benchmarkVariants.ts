import type { SimulationMetadata } from 'lib/games/shared/characterMetadata'

// The builds the DPS score's benchmark may be, after HSR (lib/scoring/simScoringUtils.ts), whose benchmark never copies
// what's wrong with the wearer's gear: each variant is the build's pieces at max level with one set option and one choice
// of main stats per slot. shared/damageScore.ts benchmarks them and compares the build with the best.
//   main stats: the character's curated ones; a slot without any tries every main stat that could help (legalMains)
//   sets:       the curated options and, like HSR, the wearer's own sets; without curated ones, each game's plain sets
//               that anyone of the element can use (fallbackSets) and the wearer's own
// Substats are the build's own (the score replaces them anyway).

export type PieceOps<Piece> = {
  // The main stat slot a piece is in, as the metadata's parts name it (Genshin slots, ZZZ 1-6, WuWa cost)
  slotOf: (piece: Piece) => string,
  // The main stats worth trying in a slot without curated ones; a fixed slot's only one
  legalMains: (slot: string) => string[],
  // The piece at max level with this main stat, or undefined when the slot can't have it
  withMain: (piece: Piece, stat: string) => Piece | undefined,
  // The same for a piece compared as it is, substats included, in games where a substat can't be the main stat: a substat
  // the new main stat rules out trades places with the old main stat, roll for roll (gone when that can't be a substat)
  swapMain?: (piece: Piece, stat: string) => Piece | undefined,
  withSet: (piece: Piece, setId: string) => Piece,
  // How many pieces each set of an option takes (Genshin 4 or 2 + 2, ZZZ 4 + 2, WuWa the whole loadout)
  setPattern: (option: string[], pieces: number) => number[],
  fallbackSets: string[][],
}

// A build's sets as one key, whatever the order of its pieces
export const setsKey = (pieces: { setId: string }[]) => pieces.map((piece) => piece.setId).sort().join('+')

// The builds the benchmark may be, whatever the character wears (gear score weights, shared/damageWeights.ts): made from
// blank pieces without a set, so the ones in "the wearer's own sets" are left out unless there are no others
export function withoutWornSets<Piece extends { setId: string }>(variants: Piece[][]): Piece[][] {
  const inSets = variants.filter((pieces) => pieces.some((piece) => piece.setId !== ''))
  return inSets.length > 0 ? inSets : variants
}

// One damage setup per combination of sets: a set's own combat effects belong to the build that wears it, so a benchmark
// in other sets mustn't keep the wearer's
export function setupPerSets<Piece extends { setId: string }, Setup>(setupFor: (pieces: Piece[]) => Setup): (pieces: Piece[]) => Setup {
  const known = new Map<string, Setup>()
  return (pieces) => {
    const key = setsKey(pieces)
    let setup = known.get(key)
    if (setup === undefined) known.set(key, setup = setupFor(pieces))
    return setup
  }
}

// Every way to give `count` pieces of the same slot a main stat, whatever the order (two WuWa 3-costs)
function mainChoices(options: string[], count: number): string[][] {
  if (count === 0) return [[]]
  return options.flatMap((stat, i) => mainChoices(options.slice(i), count - 1).map((rest) => [stat, ...rest]))
}

export function benchmarkVariants<Piece>(
  pieces: Piece[],
  metadata: { parts: Record<string, string[]>, simulation?: SimulationMetadata<unknown> },
  ops: PieceOps<Piece>,
): Piece[][] {
  const bySlot = new Map<string, number[]>()
  pieces.forEach((piece, index) => bySlot.set(ops.slotOf(piece), [...(bySlot.get(ops.slotOf(piece)) ?? []), index]))

  // Every combination of main stats, slot by slot
  let builds: Piece[][] = [pieces]
  for (const [slot, indices] of bySlot) {
    const usable = (stats: string[] | undefined) => (stats ?? []).filter((stat) => ops.withMain(pieces[indices[0]], stat) !== undefined)
    const curated = usable(metadata.simulation?.parts[slot] ?? metadata.parts[slot])
    const options = curated.length > 0 ? curated : usable(ops.legalMains(slot))
    if (options.length === 0) continue
    const choices = mainChoices(options, indices.length)
    builds = builds.flatMap((build) =>
      choices.map((choice) => {
        const next = [...build]
        indices.forEach((index, k) => next[index] = ops.withMain(build[index], choice[k]) ?? build[index])
        return next
      })
    )
  }

  const curatedSets = metadata.simulation?.sets ?? []
  // undefined: the wearer's own sets
  const setOptions: (string[] | undefined)[] = [...(curatedSets.length > 0 ? curatedSets : ops.fallbackSets), undefined]
  return setOptions.flatMap((option) =>
    builds.map((build) => {
      if (!option) return build
      const next = [...build]
      const counts = ops.setPattern(option, next.length)
      let index = 0
      option.forEach((setId, k) => {
        for (let n = 0; n < (counts[k] ?? 0) && index < next.length; n++, index++) next[index] = ops.withSet(next[index], setId)
      })
      return next
    })
  )
}
