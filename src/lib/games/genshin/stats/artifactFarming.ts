import { maxRoll } from 'lib/games/genshin/goodKeys'
import type {
  Artifact,
  ArtifactSlot,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import {
  chanceOfMore,
  type PieceOdds,
  weightedRolls,
} from 'lib/games/shared/pieceOdds'

// How long farming a better artifact takes on average, after HSR's Estimated TBP (lib/relics/estTbp): the same set, slot
// and main stat with more weighted rolls, once at +20. Every step is worked out exactly; the rates themselves are
// community data, not HoYoverse's (DATA-SOURCES.md, "Genshin farming days").

// Original Resin comes back 1 every 8 minutes
export const RESIN_PER_DAY = 180
const RESIN_PER_RUN = 20
// 5-star artifacts per run at the highest domain level: one always, sometimes a second
const FIVE_STARS_PER_RUN = 1.065
// A domain drops two sets
const RIGHT_SET = 1 / 2
const RIGHT_SLOT = 1 / 5

// Percent chance of each main stat
const EACH_ELEMENT = 5
export const MAIN_STAT_CHANCES: Record<ArtifactSlot, Partial<Record<GenshinStatKey, number>>> = {
  flower: { hp: 100 },
  plume: { atk: 100 },
  sands: { hpPct: 26.68, atkPct: 26.66, defPct: 26.66, energyRecharge: 10, elementalMastery: 10 },
  goblet: {
    hpPct: 19.25,
    atkPct: 19.25,
    defPct: 19,
    elementalMastery: 2.5,
    pyroDmg: EACH_ELEMENT,
    hydroDmg: EACH_ELEMENT,
    electroDmg: EACH_ELEMENT,
    cryoDmg: EACH_ELEMENT,
    anemoDmg: EACH_ELEMENT,
    geoDmg: EACH_ELEMENT,
    dendroDmg: EACH_ELEMENT,
    physicalDmg: EACH_ELEMENT,
  },
  circlet: { hpPct: 22, atkPct: 22, defPct: 22, critRate: 10, critDmg: 10, healingBonus: 10, elementalMastery: 4 },
}

// How likely each substat is, against the others
export const SUBSTAT_ODDS: Partial<Record<GenshinStatKey, number>> = {
  hp: 6,
  atk: 6,
  def: 6,
  hpPct: 4,
  atkPct: 4,
  defPct: 4,
  energyRecharge: 4,
  elementalMastery: 4,
  critRate: 3,
  critDmg: 3,
}

// Boss sets, which no domain drops
const NOT_FROM_DOMAINS = new Set(['GladiatorsFinale', 'WanderersTroupe'])

const TOP_LEVEL = 20
// 20% of domain 5-stars start with 4 substats; a roll is 70, 80, 90 or 100% of the highest
export const ARTIFACT_ODDS: PieceOdds = { substats: SUBSTAT_ODDS, rollTenths: [7, 8, 9, 10], fourLines: 0.2 }

export type FarmingEstimate =
  | { kind: 'days', days: number, resin: number, chance: number }
  // No artifact can beat it
  | { kind: 'best' }
  | { kind: 'boss' }

// Undefined for artifacts below 5 stars or +20 (their rolls aren't all in yet) and characters who want no substat
export function farmingEstimate(artifact: Artifact, weights: Record<string, number>): FarmingEstimate | undefined {
  const mainChance = MAIN_STAT_CHANCES[artifact.slot][artifact.main.stat]
  if (artifact.rarity !== 5 || artifact.level < TOP_LEVEL || !mainChance) return undefined

  // The game shows rounded values, so back to whole tenths of a roll
  const substats = artifact.substats.filter((sub) => maxRoll(sub.stat) > 0).map((sub) => ({ stat: sub.stat, tenths: sub.value / maxRoll(sub.stat) * 10 }))
  const better = chanceOfMore(artifact.main.stat, weights, weightedRolls(substats, weights), ARTIFACT_ODDS)
  if (better === undefined) return undefined
  if (NOT_FROM_DOMAINS.has(artifact.setId)) return { kind: 'boss' }
  if (better <= 0) return { kind: 'best' }

  const chance = RIGHT_SET * RIGHT_SLOT * mainChance / 100 * better
  const resin = RESIN_PER_RUN / FIVE_STARS_PER_RUN / chance
  return { kind: 'days', days: resin / RESIN_PER_DAY, resin, chance }
}
