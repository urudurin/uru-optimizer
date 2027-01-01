import type { PieceOps } from 'lib/games/shared/benchmarkVariants'
import {
  damageScore,
  type DamageScoreInput,
} from 'lib/games/shared/damageScore'
import type { SupportScoreInput } from 'lib/games/shared/supportScore'

// The score analysis of supports whose team effects don't grow with their substats (shared/supportScore.ts has no score for them):
// how many rolls of the stats their role wants they have, by the weights their gear is rated with. Only its upgrades are shown:
// the card's gear score is their rating.
// Their own damage isn't why they're played, so its upgrades would be the wrong ones (Venti: ATK% over Elemental Mastery).
//   main stats: as many average rolls as they're worth. A recommended one the weights don't know (a DMG goblet, Healing
//               Bonus) counts as much as the slot's best recommended one
//   energy:     a roll below what the rotation needs counts MISSING_ENERGY times the most wanted stat, one above it nothing
//   sets:       not counted

const MISSING_ENERGY = 3

export type StatScoreInput<Piece, Stats> = Omit<SupportScoreInput<Piece, Stats>, 'parts'> & {
  weights: Record<string, number>,
  ops: PieceOps<Piece>,
  // The recommended main stats per slot
  mains: Record<string, string[]>,
  mainValue: (piece: Piece) => number,
  subsOf: (pieces: Piece[]) => Record<string, number>,
}

export function statScore<Piece, Stats extends object>(input: StatScoreInput<Piece, Stats>) {
  const { stats, roll, actual, statsWith, energy, weights, ops, mains, params } = input
  const weightOf = (stat: string) => (stat === energy?.stat ? 0 : weights[stat] ?? 0)
  const most = Math.max(1, ...stats.map(weightOf))

  const worthOfMain = (piece: Piece): number => {
    const stat = input.mainOf(piece)
    const weight = weightOf(stat)
    return weight > 0 ? weight * input.mainValue(piece) / roll(stat, 'average') : 0
  }
  const mainWorth = (piece: Piece): number => {
    const slot = ops.slotOf(piece)
    const stat = input.mainOf(piece)
    // The same whatever they wear
    if (ops.legalMains(slot).length < 2) return 0
    const own = worthOfMain(piece)
    const listed = mains[slot] ?? []
    if (own > 0 || stat === energy?.stat || !listed.includes(stat)) return own
    const others = listed.flatMap((other) => ops.withMain(piece, other) ?? []).map(worthOfMain)
    return Math.max(0, ...others)
  }
  const inputFor = (pieces: Piece[]): DamageScoreInput => {
    const subs = input.subsOf(pieces)
    const fixed = pieces.reduce((sum, piece) => sum + mainWorth(piece), 0)
    const worth = (extra: Record<string, number>) => {
      const wanted = stats.reduce((sum, stat) => sum + weightOf(stat) * ((subs[stat] ?? 0) + (extra[stat] ?? 0)) / roll(stat, 'average'), fixed)
      if (!energy) return wanted
      const have = Math.min(energy.of(statsWith(pieces, extra)), energy.need)
      return wanted + MISSING_ENERGY * most * Math.max(0, have - 100) / roll(energy.stat, 'average')
    }
    return {
      stats,
      roll,
      actual,
      mains: pieces.map(input.mainOf),
      sets: input.setsOf(pieces),
      score: worth,
      ...(energy ? { energy: { stat: energy.stat, label: energy.label, need: energy.need, have: energy.of(statsWith(pieces, {})) } } : {}),
    }
  }
  const score = damageScore(inputFor(input.pieces), params, input.variants.map(inputFor))
  return score && { score, inputsFor: (lists: Piece[][]) => lists.map(inputFor) }
}
