// The odds of a better piece for games whose pieces start with 3 or 4 substats and get 5 upgrades (Genshin artifacts, ZZZ
// discs), after HSR's Estimated TBP (lib/relics/estTbp), worked out exactly. WuWa's echoes roll differently
// (wuwa/stats/echoFarming.ts)

export type PieceOdds = {
  // How likely each substat is, against the others
  substats: Partial<Record<string, number>>,
  // What a roll can be, in tenths of the highest one, each as likely
  rollTenths: number[],
  // The share of pieces that start with 4 substats, so all 5 upgrades are extra rolls; the others get their 4th first
  fourLines: number,
}

const LINES = 4
// Weighted rolls are counted in whole thousandths: tenths of a roll times hundredths of weight
const hundredths = (weight: number | undefined) => Math.max(0, Math.round((weight ?? 0) * 100))

export function weightedRolls(substats: { stat: string, tenths: number }[], weights: Record<string, number>): number {
  return substats.reduce((sum, { stat, tenths }) => sum + Math.round(tenths) * hundredths(weights[stat]), 0)
}

const chanceCache = new Map<string, number>()

// The chance a fully levelled piece with this main stat has more than this many weighted rolls (in thousandths);
// undefined when no substat counts for anything
export function chanceOfMore(main: string, weights: Record<string, number>, toBeat: number, odds: PieceOdds): number | undefined {
  const pool = Object.keys(odds.substats).filter((stat) => stat !== main)
  if (!pool.some((stat) => hundredths(weights[stat]) > 0)) return undefined
  const oddsOf = (stat: string) => odds.substats[stat] ?? 0
  const key = [toBeat, odds.fourLines, odds.rollTenths.join('/'), ...pool.map((stat) => `${stat}${oddsOf(stat)}:${hundredths(weights[stat])}`)].join()
  const cached = chanceCache.get(key)
  if (cached !== undefined) return cached

  // Stats worth the same give the same rolls, so sets of four are grouped by their weights
  const groups = new Map<string, { weights: number[], chance: number }>()
  const total = pool.reduce((sum, stat) => sum + oddsOf(stat), 0)
  for (const lines of picks(pool, LINES)) {
    const worth = lines.map((stat) => hundredths(weights[stat])).sort((a, b) => a - b)
    const group = groups.get(worth.join())
    const chance = chanceOfLines(lines.map(oddsOf), total)
    if (group) group.chance += chance
    else groups.set(worth.join(), { weights: worth, chance })
  }

  let result = 0
  for (const group of groups.values()) result += group.chance * chanceWithLines(group.weights, toBeat, odds)
  if (chanceCache.size > 500) chanceCache.clear()
  chanceCache.set(key, result)
  return result
}

// Drawing these four one after another in any order, each by its odds among what's left
function chanceOfLines(lines: number[], left: number): number {
  if (lines.length === 0) return 1
  return lines.reduce((sum, chance, i) => sum + chance / left * chanceOfLines(lines.filter((_, j) => j !== i), left - chance), 0)
}

// Chance per total, index = thousandths
type Spread = Float64Array

function chanceWithLines(weights: number[], toBeat: number, { rollTenths, fourLines }: PieceOdds): number {
  const first = weights.map((weight) => spreadOf([weight], rollTenths)).reduce(add)
  const upgrade = spreadOf(weights, rollTenths)
  const two = add(upgrade, upgrade)
  const four = add(two, two)
  return (1 - fourLines) * chanceAbove(first, four, toBeat) + fourLines * chanceAbove(add(first, upgrade), four, toBeat)
}

// One roll on one of these lines, each as likely
function spreadOf(weights: number[], rollTenths: number[]): Spread {
  const spread = new Float64Array(Math.max(...weights) * 10 + 1)
  for (const weight of weights) {
    for (const tenths of rollTenths) spread[weight * tenths] += 1 / (weights.length * rollTenths.length)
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
