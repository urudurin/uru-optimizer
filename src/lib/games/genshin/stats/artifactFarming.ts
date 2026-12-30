import {
  maxRoll,
  SUBSTAT_STATS,
} from 'lib/games/genshin/goodKeys'
import type {
  Artifact,
  ArtifactSlot,
  GenshinStatKey,
} from 'lib/games/genshin/types'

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
// 5-stars from domains that start with 4 substats, so all 5 upgrades are extra rolls; the others get their 4th first
const FOUR_LINES = 0.2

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

const LINES = 4
const TOP_LEVEL = 20
// A roll is 70, 80, 90 or 100% of the highest, equally often
const ROLL_TENTHS = [7, 8, 9, 10]
// Weighted rolls are counted in whole thousandths: tenths of a roll times hundredths of weight
const hundredths = (weight: number) => Math.max(0, Math.round(weight * 100))

export type FarmingEstimate =
  | { kind: 'days', days: number, resin: number, chance: number }
  // No artifact can beat it
  | { kind: 'best' }
  | { kind: 'boss' }

// Undefined for artifacts below 5 stars or +20 (their rolls aren't all in yet) and characters who want no substat
export function farmingEstimate(artifact: Artifact, weights: Record<string, number>): FarmingEstimate | undefined {
  const mainChance = MAIN_STAT_CHANCES[artifact.slot][artifact.main.stat]
  if (artifact.rarity !== 5 || artifact.level < TOP_LEVEL || !mainChance) return undefined
  const pool = SUBSTAT_STATS.filter((stat) => stat !== artifact.main.stat)
  if (!pool.some((stat) => hundredths(weights[stat] ?? 0) > 0)) return undefined
  if (NOT_FROM_DOMAINS.has(artifact.setId)) return { kind: 'boss' }

  // The game shows rounded values, so back to whole tenths of a roll
  const toBeat = artifact.substats.reduce((sum, sub) => {
    const highest = maxRoll(sub.stat)
    return highest > 0 ? sum + Math.round(sub.value / highest * 10) * hundredths(weights[sub.stat] ?? 0) : sum
  }, 0)
  const better = chanceOfMore(artifact.main.stat, weights, toBeat)
  if (better <= 0) return { kind: 'best' }

  const chance = RIGHT_SET * RIGHT_SLOT * mainChance / 100 * better
  const resin = RESIN_PER_RUN / FIVE_STARS_PER_RUN / chance
  return { kind: 'days', days: resin / RESIN_PER_DAY, resin, chance }
}

const chanceCache = new Map<string, number>()

// The chance a +20 artifact with this main stat has more than this many weighted rolls (in thousandths)
export function chanceOfMore(main: GenshinStatKey, weights: Record<string, number>, toBeat: number): number {
  const pool = SUBSTAT_STATS.filter((stat) => stat !== main)
  const key = [toBeat, ...pool.map((stat) => `${stat}${hundredths(weights[stat] ?? 0)}`)].join()
  const cached = chanceCache.get(key)
  if (cached !== undefined) return cached

  // Stats worth the same give the same rolls, so sets of four are grouped by their weights
  const groups = new Map<string, { weights: number[], chance: number }>()
  const total = pool.reduce((sum, stat) => sum + odds(stat), 0)
  for (const lines of picks(pool, LINES)) {
    const worth = lines.map((stat) => hundredths(weights[stat] ?? 0)).sort((a, b) => a - b)
    const group = groups.get(worth.join())
    const chance = chanceOfLines(lines.map(odds), total)
    if (group) group.chance += chance
    else groups.set(worth.join(), { weights: worth, chance })
  }

  let result = 0
  for (const group of groups.values()) result += group.chance * chanceWithLines(group.weights, toBeat)
  if (chanceCache.size > 500) chanceCache.clear()
  chanceCache.set(key, result)
  return result
}

const odds = (stat: GenshinStatKey) => SUBSTAT_ODDS[stat] ?? 0

// Drawing these four one after another in any order, each by its odds among what's left
function chanceOfLines(lines: number[], left: number): number {
  if (lines.length === 0) return 1
  return lines.reduce((sum, chance, i) => sum + chance / left * chanceOfLines(lines.filter((_, j) => j !== i), left - chance), 0)
}

// Chance per total, index = thousandths
type Spread = Float64Array

function chanceWithLines(weights: number[], toBeat: number): number {
  const first = weights.map((weight) => spreadOf([weight])).reduce(add)
  const upgrade = spreadOf(weights)
  const two = add(upgrade, upgrade)
  const four = add(two, two)
  return (1 - FOUR_LINES) * chanceAbove(first, four, toBeat) + FOUR_LINES * chanceAbove(add(first, upgrade), four, toBeat)
}

// One roll on one of these lines, each as likely
function spreadOf(weights: number[]): Spread {
  const spread = new Float64Array(Math.max(...weights) * 10 + 1)
  for (const weight of weights) {
    for (const tenths of ROLL_TENTHS) spread[weight * tenths] += 1 / (weights.length * ROLL_TENTHS.length)
  }
  return spread
}

function add(a: Spread, b: Spread): Spread {
  const sum = new Float64Array(a.length + b.length - 1)
  const inB = [...b.keys()].filter((i) => b[i] > 0)
  for (let i = 0; i < a.length; i++) {
    if (a[i] > 0) { for (const j of inB) sum[i + j] += a[i] * b[j] }
  }
  return sum
}

function chanceAbove(a: Spread, b: Spread, toBeat: number): number {
  // above[i]: the chance b is i or more
  const above = new Float64Array(b.length + 1)
  for (let i = b.length - 1; i >= 0; i--) above[i] = above[i + 1] + b[i]
  let chance = 0
  for (let i = 0; i < a.length; i++) {
    if (a[i] > 0) chance += a[i] * above[Math.min(b.length, Math.max(0, toBeat - i + 1))]
  }
  return chance
}

function* picks<T>(from: T[], count: number): Generator<T[]> {
  if (count === 0) return yield []
  for (const [i, item] of from.entries()) {
    for (const rest of picks(from.slice(i + 1), count - 1)) yield [item, ...rest]
  }
}
