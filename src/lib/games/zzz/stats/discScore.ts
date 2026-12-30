import {
  gearPotential,
  type GearScore,
  gradeMainStat,
  type PieceRules,
  scoreGear,
} from 'lib/games/shared/gearScore'
import { withWeightOverrides } from 'lib/games/shared/scoreWeights'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { curatedMainStats } from 'lib/games/zzz/data/presets'
import { SUBSTAT_STATS } from 'lib/games/zzz/discStats'
import type { Disc } from 'lib/games/zzz/types'

// The pages score discs for the build an agent wears, with weights from their rotation damage
// (optimizer/discWeights.ts); the fixed weights here are what that falls back to.
//
// Disc scores (shared/gearScore.ts) for one agent, weighted by their build preset's substat priority (best first:
// 1, 0.8, 0.6, 0.4, 0.2), like HSR's character weights. Only S-rank discs are scored, like HSR's 5-star relics.

// 4 substats, then 5 upgrades by +15; a substat is never the main stat
export const DISC_RULES: PieceRules = { substats: 4, upgrades: 5, substatCanMatchMain: false }

// The preset's weights, before the user's own (the Scoring weights modal resets to these)
export function defaultDiscWeights(agent: AgentData): Record<string, number> {
  return { ...zzzMetadata(agent).stats }
}

export function zzzDiscWeights(agent: AgentData): Record<string, number> {
  // The user's own weights for this agent win (shared/scoreWeights.ts)
  return withWeightOverrides('zzz', agent.id, defaultDiscWeights(agent))
}

// agent: who it's scored for; a main stat they have no use for gets '?' instead of a grade
export function scoreDisc(disc: Disc, weights: Record<string, number>, agent: AgentData): GearScore | undefined {
  if (disc.rarity !== 'S') return undefined
  const score = scoreGear(disc.substats.map((sub) => ({ stat: sub.stat, units: sub.rolls })), disc.main.stat, weights, DISC_RULES)
  return gradeMainStat(score, disc.main.stat, curatedMainStats(zzzMetadata(agent))[disc.slot], weights)
}

// The disc's score once at +15, average and best case (shared/gearScore.ts gearPotential), S-rank only: a roll every 3
// levels, the first one adding a 4th substat if it has 3. Disc substats count in rolls, so an average roll is 1
export function discPotential(disc: Disc, weights: Record<string, number>): { avg: number, max: number } | undefined {
  if (disc.rarity !== 'S') return undefined
  const rolls = Math.max(0, 5 - Math.floor(disc.level / 3))
  const newSubstats = Math.min(rolls, Math.max(0, 4 - disc.substats.length))
  return gearPotential(disc.substats.map((sub) => ({ stat: sub.stat, units: sub.rolls })), disc.main.stat, weights, DISC_RULES, {
    newSubstats,
    upgrades: rolls - newSubstats,
    pool: SUBSTAT_STATS,
    averageRoll: () => 1,
  })
}
