import {
  chanceOfMore,
  type PieceOdds,
  weightedRolls,
} from 'lib/games/shared/pieceOdds'
import {
  FIXED_MAIN_STAT_BY_SLOT,
  MAIN_STATS_BY_SLOT,
  SUBSTAT_STATS,
} from 'lib/games/zzz/discStats'
import {
  type Disc,
  type MainStatSlot,
  ZzzStats,
} from 'lib/games/zzz/types'

// How long farming a better disc takes on average, like Genshin's artifacts (genshin/stats/artifactFarming.ts): the same
// set, slot and main stat with more weighted rolls, once at +15. BEST ESTIMATES, NOT RESEARCHED RATES: nobody publishes
// ZZZ's odds, so most of these are assumptions (DATA-SOURCES.md, "ZZZ farming days"). Replace them when real data turns up

// Battery Charge comes back 1 every 6 minutes
const BATTERY_PER_DAY = 240
export const BATTERY_PER_RUN = 60
// Routine Cleanup at level 60: guides agree on 2 for sure and sometimes a third, but not how often
const S_RANKS_PER_RUN = 2
// Assumed: a stage drops its two sets, and every slot, as often
const RIGHT_SET = 1 / 2
const RIGHT_SLOT = 1 / 6
// Every attribute's DMG Bonus is a slot 5 main stat of its own
const ELEMENTS = 6

export const DISC_ODDS: PieceOdds = {
  // Assumed: every substat is as likely
  substats: Object.fromEntries(SUBSTAT_STATS.map((stat) => [stat, 1])),
  // S-rank rolls are always the same size
  rollTenths: [10],
  // 273 of the 1,220 S-rank discs in the user's own inventory. A little high if discs with 3 were thrown away more often
  fourLines: 0.22,
}

const TOP_LEVEL = 15

// Assumed: every main stat of the slot is as likely
export function mainStatChance(disc: Pick<Disc, 'slot' | 'main'>): number {
  const fixed = FIXED_MAIN_STAT_BY_SLOT[disc.slot]
  if (fixed) return fixed === disc.main.stat ? 1 : 0
  const options = MAIN_STATS_BY_SLOT[disc.slot as MainStatSlot]
  if (!options.includes(disc.main.stat)) return 0
  return 1 / (options.includes(ZzzStats.ELEMENT_DMG) ? options.length - 1 + ELEMENTS : options.length)
}

export type DiscEstimate = { kind: 'days', days: number, battery: number, chance: number } | { kind: 'best' }

// Undefined for discs below S-rank or +15 (their rolls aren't all in yet) and agents who want no substat
export function discEstimate(disc: Disc, weights: Record<string, number>): DiscEstimate | undefined {
  const mainChance = mainStatChance(disc)
  if (disc.rarity !== 'S' || disc.level < TOP_LEVEL || !mainChance) return undefined
  const toBeat = weightedRolls(disc.substats.map((sub) => ({ stat: sub.stat, tenths: sub.rolls * 10 })), weights)
  const better = chanceOfMore(disc.main.stat, weights, toBeat, DISC_ODDS)
  if (better === undefined) return undefined
  if (better <= 0) return { kind: 'best' }
  const chance = RIGHT_SET * RIGHT_SLOT * mainChance * better
  const battery = BATTERY_PER_RUN / S_RANKS_PER_RUN / chance
  return { kind: 'days', days: battery / BATTERY_PER_DAY, battery, chance }
}
