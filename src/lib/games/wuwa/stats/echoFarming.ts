import {
  maxRoll,
  SUBSTAT_KEYS,
  SUBSTAT_TIER_ODDS,
  SUBSTAT_TIERS,
} from 'lib/games/wuwa/echoStats'
import {
  type Echo,
  MAX_ECHO_LEVEL,
  type SubstatKey,
} from 'lib/games/wuwa/types'

// How many echoes it takes on average to beat one, each levelled to +25 with every substat tuned: more weighted rolls on
// an echo with the same cost, set and main stat. Echoes rather than days like Genshin (genshin/stats/artifactFarming.ts),
// since Kuro publishes the substat odds (echoStats.ts SUBSTAT_TIER_ODDS) but not how often echoes or main stats drop

const LINES = 5
// Weighted rolls are counted in whole thousandths
const SCALE = 1000

export type EchoEstimate = { kind: 'echoes', echoes: number, chance: number } | { kind: 'best' }

// Undefined for echoes below 5 stars' full +25 with 5 substats, and Resonators who want no substat
export function echoEstimate(echo: Echo, weights: Record<string, number>): EchoEstimate | undefined {
  if (echo.level < MAX_ECHO_LEVEL || echo.substats.length < LINES) return undefined
  if (!SUBSTAT_KEYS.some((stat) => worth(stat, maxRoll(stat), weights) > 0)) return undefined
  const toBeat = echo.substats.reduce((sum, sub) => sum + worth(sub.stat, sub.value, weights), 0)
  const chance = chanceOfMore(weights, toBeat)
  return chance > 0 ? { kind: 'echoes', echoes: 1 / chance, chance } : { kind: 'best' }
}

const worth = (stat: SubstatKey, value: number, weights: Record<string, number>) => Math.round(Math.max(0, weights[stat] ?? 0) * value / maxRoll(stat) * SCALE)

const spreadCache = new Map<string, Float64Array>()

// The chance a fully tuned echo has more than this many weighted rolls (in thousandths)
export function chanceOfMore(weights: Record<string, number>, toBeat: number): number {
  const key = SUBSTAT_KEYS.map((stat) => weights[stat] ?? 0).join()
  let spread = spreadCache.get(key)
  if (!spread) {
    spread = tunedSpread(weights)
    if (spreadCache.size > 200) spreadCache.clear()
    spreadCache.set(key, spread)
  }
  let chance = 0
  for (let i = spread.length - 1; i > toBeat; i--) chance += spread[i]
  return chance
}

// The chance of each total. Five different substats, every five as likely (13 even odds, no repeats), each with a value
// by its tier odds: goes through the 13 stats, taking or leaving each. byLines[n][total] sums over the picks of n so far
function tunedSpread(weights: Record<string, number>): Float64Array {
  const highest = Math.max(...SUBSTAT_KEYS.map((stat) => worth(stat, maxRoll(stat), weights)))
  const byLines = Array.from({ length: LINES + 1 }, () => new Float64Array(highest * LINES + 1))
  byLines[0][0] = 1
  for (const stat of SUBSTAT_KEYS) {
    const odds = SUBSTAT_TIER_ODDS[stat]
    const all = odds.reduce((sum, chance) => sum + chance, 0)
    const rolls = SUBSTAT_TIERS[stat].map((tier, i) => ({ adds: worth(stat, tier, weights), chance: odds[i] / all }))
    // Most lines first, so a stat is never taken twice
    for (let lines = LINES - 1; lines >= 0; lines--) {
      const from = byLines[lines]
      const to = byLines[lines + 1]
      for (let total = 0; total <= highest * lines; total++) {
        if (from[total] === 0) continue
        for (const { adds, chance } of rolls) to[total + adds] += from[total] * chance
      }
    }
  }
  const tuned = byLines[LINES]
  const picks = tuned.reduce((sum, chance) => sum + chance, 0)
  return tuned.map((chance) => chance / picks)
}
