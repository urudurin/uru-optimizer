import {
  inPartition,
  PROGRESS_CHECK_MASK,
  type ProgressCallback,
  type SearchPartition,
  throttleProgress,
} from 'lib/games/shared/progress'
import {
  compareValues,
  insertRanked,
  type Ranked,
  wouldRank,
} from 'lib/games/shared/ranking'
import {
  type DamageSetup,
  rotationDamage,
} from 'lib/games/zzz/damage/damage'
import type {
  ActiveConditions,
  AgentData,
  StatEffect,
  WEngineData,
} from 'lib/games/zzz/data/dataTypes'
import { SETS } from 'lib/games/zzz/data/sets'
import {
  getSubstatValue,
  mainStatCounts,
} from 'lib/games/zzz/discStats'
import {
  ALL_STATS,
  computeStats,
  effectApplies,
  finalizeStats,
  type FinalStats,
  isThreshold,
  metThresholds,
  STAT_INDEX,
  toDisplayStats,
} from 'lib/games/zzz/stats/computeStats'
import type {
  Disc,
  DiscRarity,
  DiscSlot,
  MainStatSlot,
  ZzzStatsValues,
} from 'lib/games/zzz/types'

// Finds the six-disc combinations with the most of one final stat or of a rotation's damage, with minimum and maximum
// stats, set and main stat filters. Every result is recomputed with computeStats, so the numbers shown are exactly what
// the stats panel would show for the same discs. A whole inventory has trillions of combinations, so most are ruled out
// without being looked at; the results are still the best there are (the tests compare with checking every one), unless
// the search stops at VISIT_BUDGET and says so.

export type { MainStatSlot }

export type OptimizerFilters = {
  // Allowed main stats per slot, missing or empty means any
  mainStats: Partial<Record<MainStatSlot, ZzzStatsValues[]>>,
  // Set id that must have at least 4 pieces
  fourPieceSet?: string,
  // Set id that must have at least 2 pieces, ignored when it is the same as the 4-piece set
  twoPieceSet?: string,
  // Leave out discs the source says another agent is wearing
  excludeEquippedByOthers: boolean,
  // Agents whose discs are left out (the priority filter: those ranked above, shared/characterPriority.ts)
  excludeOwners?: string[],
  // HSR's Keep current: these slots only use the disc in the agent's build
  keep?: Partial<Record<DiscSlot, string>>,
  // HSR's Min enhance and Min rarity: leave out discs below this level (0-15) or rank
  minLevel?: number,
  minRarity?: DiscRarity,
}

const RARITY_ORDER: Record<DiscRarity, number> = { B: 1, A: 2, S: 3 }

// What builds are ranked by: a stat, or the rotation's damage
export type RankKey = keyof FinalStats | 'damage'

export type OptimizerRequest = {
  agent: AgentData,
  wEngine?: WEngineData,
  wEngineRefinement: number,
  coreSkillLevel: number,
  conditions: ActiveConditions,
  discs: Disc[],
  filters: OptimizerFilters,
  // Compared against the unrounded stat
  minStats: Partial<Record<keyof FinalStats, number>>,
  // What teammates give the agent (team/teamBuffs.ts): plain stat effects, so they can go to the worker
  teamEffects?: StatEffect[],
  // Builds above any of these are left out, compared against the unrounded stat too
  maxStats?: Partial<Record<keyof FinalStats, number>>,
  sortBy: RankKey,
  // Breaks ties in sortBy, compared in order
  thenBy?: RankKey[],
  // Needed to rank by 'damage': the rotation and the enemy (damage/damage.ts)
  damage?: DamageSetup,
  // Ranking by damage without a 4-piece filter: the setup with each set's own effects on some hits (optimizeAnySet)
  setVariants?: Record<string, SetSetup>,
  // Builds that score less than this aren't worth finding, and how many groups to look at (optimizeAnySet)
  floor?: number,
  budget?: number,
  limit: number,
  // Called now and then while searching (added by the worker, never sent to it)
  onProgress?: ProgressCallback,
  // Search only part of the combinations (shared/progress.ts), for a search split across workers
  partition?: SearchPartition,
}

// What a build with one 4-piece set is worked out with
export type SetSetup = { damage: DamageSetup, teamEffects?: StatEffect[] }

export type OptimizerBuild = {
  // In slot order 1-6
  discs: Disc[],
  display: FinalStats,
  // The rotation's average damage, when the request had a damage setup
  damage?: number,
  // What it was ranked by, unrounded: sortBy, then thenBy
  values: number[],
  warnings: string[],
}

export type OptimizerOutcome =
  | {
    ok: true,
    builds: OptimizerBuild[],
    // Every combination the filters allow
    combinations: number,
    // Partial and full builds the search looked at
    visited: number,
    // The search hit its budget, the results are the best found so far
    truncated: boolean,
  }
  | { ok: false, reason: string }

// Partial and full builds the search may look at before giving up and returning what it has
export const VISIT_BUDGET = 30_000_000

const SLOTS: DiscSlot[] = [1, 2, 3, 4, 5, 6]

export function filterPools(request: Pick<OptimizerRequest, 'agent' | 'discs' | 'filters'>): Disc[][] {
  const { agent, discs, filters } = request
  return SLOTS.map((slot) =>
    discs.filter((disc) => {
      if (disc.slot !== slot) return false
      const kept = filters.keep?.[slot]
      if (kept) return disc.id === kept
      if (disc.level < (filters.minLevel ?? 0)) return false
      if (filters.minRarity && RARITY_ORDER[disc.rarity] < RARITY_ORDER[filters.minRarity]) return false
      if (filters.excludeEquippedByOthers && disc.equippedBy && disc.equippedBy !== agent.id) return false
      if (disc.equippedBy && disc.equippedBy !== agent.id && filters.excludeOwners?.includes(disc.equippedBy)) return false
      // Another element's DMG disc
      if (!mainStatCounts(disc, agent)) return false
      const allowed = slot >= 4 ? filters.mainStats[slot as MainStatSlot] : undefined
      if (allowed && allowed.length > 0 && !allowed.includes(disc.main.stat)) return false
      return true
    })
  )
}

export function countCombinations(pools: Disc[][]): number {
  return pools.reduce((product, pool) => product * pool.length, 1)
}

const STAT_COUNT = ALL_STATS.length

function addToVector(vector: Float64Array, stat: ZzzStatsValues, value: number) {
  const index = STAT_INDEX.get(stat)
  if (index !== undefined) vector[index] += value
}

// Effects that always add their stat. Threshold effects (minStat) are checked per build, see thresholdEffects
function effectsVector(effects: StatEffect[], agent: AgentData, conditions: ActiveConditions): Float64Array {
  const vector = new Float64Array(STAT_COUNT)
  for (const effect of effects) {
    if (!isThreshold(effect) && effectApplies(effect, agent, conditions)) addToVector(vector, effect.stat, effect.value)
  }
  return vector
}

function thresholdEffects(effects: StatEffect[], agent: AgentData, conditions: ActiveConditions): StatEffect[] {
  return effects.filter((effect) => isThreshold(effect) && effectApplies(effect, agent, conditions))
}

function discVector(disc: Disc, agent: AgentData): Float64Array {
  const vector = new Float64Array(STAT_COUNT)
  if (mainStatCounts(disc, agent)) addToVector(vector, disc.main.stat, disc.main.value)
  for (const substat of disc.substats) {
    // Unknown roll values are left out here, computeStats reports them on the final results
    const value = getSubstatValue(disc.rarity, substat.stat, substat.rolls)
    if (value !== undefined) addToVector(vector, substat.stat, value)
  }
  return vector
}

// Which set bonuses a group of builds has: at most one 4-piece, and the 2-pieces of other sets. Sets by their number;
// only sets that can change the ranking are numbered
type SetPlan = { four: number, twos: number[] }

const NO_SET = -1
// A pattern's slot that any disc can take
const FREE = -2

// Every way to place a plan's sets on the six slots: the first 4 (or 2) discs of each, the rest free
function planPatterns({ four, twos }: SetPlan): number[][] {
  const need = new Map<number, number>([...(four >= 0 ? [[four, 4] as const] : []), ...twos.map((set) => [set, 2] as const)])
  let free = 6 - [...need.values()].reduce((sum, n) => sum + n, 0)
  const patterns: number[][] = []
  const pattern: number[] = []
  const place = () => {
    if (pattern.length === 6) {
      patterns.push([...pattern])
      return
    }
    for (const [set, n] of need) {
      if (n === 0) continue
      need.set(set, n - 1)
      pattern.push(set)
      place()
      pattern.pop()
      need.set(set, n)
    }
    if (free > 0) {
      free--
      pattern.push(FREE)
      place()
      pattern.pop()
      free++
    }
  }
  place()
  return patterns
}

// Discs a slot can take, split again and again into smaller groups of similar discs. max holds the most of every stat
// any of them has, min the least, so a group of builds can be ruled out together
type DiscGroup = {
  max: Float64Array,
  min: Float64Array,
  // How far apart the discs are, weighted by what the stats add to the ranking. The widest group is split first
  spread: number,
  // Empty for a single disc
  children: DiscGroup[],
  disc: number,
}

export function optimizeDiscs(request: OptimizerRequest): OptimizerOutcome {
  const { agent, wEngine, conditions, filters, sortBy, limit, damage } = request
  const pools = filterPools(request)

  const emptySlot = pools.findIndex((pool) => pool.length === 0)
  if (emptySlot >= 0) return { ok: false, reason: `No discs left for slot ${emptySlot + 1} with these filters` }
  const combinations = countCombinations(pools)

  // Everything that doesn't depend on the discs
  const base = new Float64Array(STAT_COUNT)
  if (wEngine) addToVector(base, wEngine.subStat.stat, wEngine.subStat.value)
  const baseThresholds: StatEffect[] = []
  for (const effects of [wEngine?.passive(request.wEngineRefinement), agent.coreEffects[request.coreSkillLevel], request.teamEffects]) {
    const vector = effectsVector(effects ?? [], agent, conditions)
    for (let i = 0; i < STAT_COUNT; i++) base[i] += vector[i]
    baseThresholds.push(...thresholdEffects(effects ?? [], agent, conditions))
  }

  const minEntries = Object.entries(request.minStats).filter(([, v]) => v !== undefined) as [keyof FinalStats, number][]
  const maxEntries = Object.entries(request.maxStats ?? {}).filter(([, v]) => v !== undefined) as [keyof FinalStats, number][]
  const rankKeys = [sortBy, ...(request.thenBy ?? []).filter((key) => key !== sortBy)]
  // Rounded far below what's shown: adding the same bonuses in another order gives a slightly different sum, which would
  // decide ties before thenBy gets to
  const rankValue = (key: RankKey, stats: FinalStats) => Math.round((key === 'damage' ? (damage ? rotationDamage(stats, damage) : 0) : stats[key]) * 1e6) / 1e6

  // Final stats of summed bonuses. Same as computeStats: threshold effects are checked against the stats without them
  const reachedTotals = new Float64Array(STAT_COUNT)
  const finalize = (totals: Float64Array, thresholds: StatEffect[]): FinalStats => {
    const stats = finalizeStats(agent, wEngine, totals)
    if (thresholds.length === 0) return stats
    const reached = metThresholds(stats, thresholds)
    if (reached.length === 0) return stats
    reachedTotals.set(totals)
    for (const effect of reached) addToVector(reachedTotals, effect.stat, effect.value)
    return finalizeStats(agent, wEngine, reachedTotals)
  }
  const meetsMins = (stats: FinalStats) => {
    for (const [key, min] of minEntries) if (stats[key] < min) return false
    return true
  }
  const meetsMaxes = (stats: FinalStats) => {
    for (const [key, max] of maxEntries) if (stats[key] > max) return false
    return true
  }

  // Set effects by set
  const poolSetIds = [...new Set(pools.flat().map((disc) => disc.setId))]
  const effectsOf = (id: string, pieces: 'twoPiece' | 'fourPiece') => {
    const effects = SETS[id]?.[pieces] ?? []
    return { vector: effectsVector(effects, agent, conditions), thresholds: thresholdEffects(effects, agent, conditions) }
  }
  const setEffects = new Map(poolSetIds.map((id) => [id, { two: effectsOf(id, 'twoPiece'), four: effectsOf(id, 'fourPiece') }]))

  // 1. Stats that change the ranking, a limit or a threshold effect. More of a stat is better for the ranking, minimums
  // and thresholds, less for maximums: direction 1 means more is better, -1 less is better, 0 that it has to match (both)
  const thresholdKeys = [...baseThresholds, ...[...setEffects.values()].flatMap(({ two, four }) => [...two.thresholds, ...four.thresholds])]
    .flatMap((effect) => [effect.minStat?.stat, effect.fromStat?.stat])
    .filter((key) => key !== undefined)
  const wantedKeys = [...minEntries.map(([key]) => key), ...thresholdKeys]
  const relevant: number[] = []
  const direction = new Int8Array(STAT_COUNT)
  // Tried on two sets of totals, since a stat can do nothing until another one is there
  const probes = [base, base.map((value) => value + 20)].map((totals) => ({ totals, stats: finalizeStats(agent, wEngine, totals) }))
  for (let i = 0; i < STAT_COUNT; i++) {
    let up = false
    let capped = false
    for (const { totals, stats } of probes) {
      const bumped = new Float64Array(totals)
      bumped[i] += 1000
      const after = finalizeStats(agent, wEngine, bumped)
      up ||= rankKeys.some((key) => rankValue(key, after) !== rankValue(key, stats)) || wantedKeys.some((key) => after[key] !== stats[key])
      capped ||= maxEntries.some(([key]) => after[key] !== stats[key])
    }
    if (up || capped) relevant.push(i)
    direction[i] = up && capped ? 0 : capped ? -1 : 1
  }

  // Sets that matter: required ones, and ones whose bonuses touch a relevant stat. The rest are NO_SET
  const requiredFour = filters.fourPieceSet
  const requiredTwo = filters.twoPieceSet !== filters.fourPieceSet ? filters.twoPieceSet : undefined
  if ([requiredFour, requiredTwo].some((id) => id !== undefined && !setEffects.has(id))) {
    return { ok: true, builds: [], combinations, visited: 0, truncated: false }
  }
  const matters = ({ vector, thresholds }: { vector: Float64Array, thresholds: StatEffect[] }) => thresholds.length > 0 || relevant.some((i) => vector[i] !== 0)
  const setIds: string[] = []
  const hasTwo: boolean[] = []
  const hasFour: boolean[] = []
  for (const [id, { two, four }] of setEffects) {
    const twoMatters = id === requiredTwo || matters(two)
    const fourMatters = id === requiredFour || matters(four)
    if (!twoMatters && !fourMatters) continue
    setIds.push(id)
    hasTwo.push(twoMatters)
    hasFour.push(fourMatters)
  }
  const setIndex = new Map(setIds.map((id, i) => [id, i]))

  // 2. Drop discs that `limit` others of the same slot and set match or beat on every relevant stat
  const vectors = pools.map((pool) => pool.map((disc) => discVector(disc, agent)))
  const setOf = pools.map((pool) => pool.map((disc) => setIndex.get(disc.setId) ?? NO_SET))
  const candidates = pools.map((pool, slot) => {
    const keep: number[] = []
    for (let a = 0; a < pool.length; a++) {
      let beatenBy = 0
      for (let b = 0; b < pool.length && beatenBy < limit; b++) {
        if (a === b || setOf[slot][b] !== setOf[slot][a]) continue
        let atLeast = true
        let better = false
        for (const i of relevant) {
          // How much better b is than a in this stat, in the direction that helps
          const diff = (vectors[slot][b][i] - vectors[slot][a][i]) * (direction[i] || 1)
          if (diff < 0 || (direction[i] === 0 && diff !== 0)) {
            atLeast = false
            break
          }
          if (diff > 0) better = true
        }
        // Exact ties: the earlier disc counts as the better one, so one of a tied pair always stays
        if (atLeast && (better || b < a)) beatenBy++
      }
      if (beatenBy < limit) keep.push(a)
    }
    // Most promising first, so good builds are found early and rule out the rest
    const promise = new Map(keep.map((a) => {
      const totals = new Float64Array(base)
      for (let i = 0; i < STAT_COUNT; i++) totals[i] += vectors[slot][a][i]
      const stats = finalize(totals, baseThresholds)
      return [a, rankKeys.map((key) => rankValue(key, stats))]
    }))
    return keep.sort((x, y) => compareValues(promise.get(y)!, promise.get(x)!))
  })

  // What one point of each stat adds to the ranking around an average build, for splitting groups where it counts. Stats that
  // only matter for a limit or a threshold get a little
  const weights = new Float64Array(STAT_COUNT)
  {
    const average = new Float64Array(base)
    pools.forEach((pool, slot) => vectors[slot].forEach((vector) => vector.forEach((value, i) => average[i] += value / pool.length)))
    const value = rankValue(sortBy, finalize(average, baseThresholds))
    for (const i of relevant) {
      const roll = getSubstatValue('S', ALL_STATS[i], 1) ?? 1
      const more = new Float64Array(average)
      more[i] += roll
      weights[i] = Math.max(rankValue(sortBy, finalize(more, baseThresholds)) - value, Math.abs(value) * 0.002) / roll
    }
  }

  const groupDiscs = (slot: number, list: number[]): DiscGroup => {
    const max = new Float64Array(vectors[slot][list[0]])
    const min = new Float64Array(max)
    for (const a of list) {
      const vector = vectors[slot][a]
      for (let i = 0; i < STAT_COUNT; i++) {
        if (vector[i] > max[i]) max[i] = vector[i]
        if (vector[i] < min[i]) min[i] = vector[i]
      }
    }
    if (list.length === 1) return { max, min, spread: 0, children: [], disc: list[0] }
    let spread = 0
    let widest = relevant[0] ?? 0
    const width = (i: number) => (max[i] - min[i]) * weights[i]
    for (const i of relevant) {
      spread += width(i)
      if (width(i) > width(widest)) widest = i
    }
    // Main stats first: a CRIT Rate disc and a CRIT DMG disc should never count as one disc with both
    const byMain = new Map<ZzzStatsValues, number[]>()
    for (const a of list) byMain.set(pools[slot][a].main.stat, [...(byMain.get(pools[slot][a].main.stat) ?? []), a])
    const sorted = [...list].sort((a, b) => vectors[slot][b][widest] - vectors[slot][a][widest])
    const half = sorted.length >> 1
    const parts = byMain.size > 1 ? [...byMain.values()] : [sorted.slice(0, half), sorted.slice(half)]
    return { max, min, spread, children: parts.map((part) => groupDiscs(slot, part)), disc: -1 }
  }

  // The discs a slot can take: one set's, or any but some sets'. Kept, since many patterns share them
  const optionsCache = new Map<string, DiscGroup | null>()
  const optionsFor = (slot: number, set: number, without: number[], partition?: SearchPartition): DiscGroup | null => {
    const key = `${slot}|${set}|${without.join()}|${partition?.index}`
    const cached = optionsCache.get(key)
    if (cached !== undefined) return cached
    const list = candidates[slot]
      .filter((a) => (set === FREE ? !without.includes(setOf[slot][a]) : setOf[slot][a] === set))
      .filter((_, position) => inPartition(position, partition))
    const options = list.length > 0 ? groupDiscs(slot, list) : null
    optionsCache.set(key, options)
    return options
  }

  // Best builds so far: values holds the sortBy stat followed by the thenBy stats, item the disc picked in each slot
  const top: Ranked<number[]>[] = []
  const floor = request.floor ?? -Infinity
  const budget = request.budget ?? VISIT_BUDGET
  // The highest ranking value builds with at most these totals can have, -Infinity when none can make the results. More of
  // any bonus never lowers a stat or the damage
  const boundOf = (totals: Float64Array, thresholds: StatEffect[]): number => {
    const stats = finalize(totals, thresholds)
    if (!meetsMins(stats)) return -Infinity
    const value = rankValue(sortBy, stats)
    if (value < floor) return -Infinity
    if (top.length < limit) return value
    const bar = top[top.length - 1].values[0]
    if (value > bar) return value
    if (value === bar && rankKeys.length > 1 && wouldRank(top, rankKeys.map((key) => rankValue(key, stats)), limit)) return value
    return -Infinity
  }

  // 3. Every mix of set bonuses, the ones with the highest possible value first
  const sets = setIds.map((_, s) => s)
  const twoSets = sets.filter((s) => hasTwo[s])
  const plans: SetPlan[] = []
  const addPlans = (four: number, room: number, twos: number[], from: number) => {
    plans.push({ four, twos })
    if (room === 0) return
    for (let i = from; i < twoSets.length; i++) if (twoSets[i] !== four) addPlans(four, room - 1, [...twos, twoSets[i]], i + 1)
  }
  for (const four of sets) if (hasFour[four]) addPlans(four, 1, [], 0)
  if (requiredFour === undefined) addPlans(NO_SET, 3, [], 0)
  const fourIndex = requiredFour === undefined ? NO_SET : setIndex.get(requiredFour)!
  const twoIndex = requiredTwo === undefined ? NO_SET : setIndex.get(requiredTwo)!

  const planned = plans
    .filter(({ four, twos }) => (fourIndex < 0 || four === fourIndex) && (twoIndex < 0 || four === twoIndex || twos.includes(twoIndex)))
    .flatMap((plan) => {
      const totals = new Float64Array(base)
      const thresholds = [...baseThresholds]
      const add = ({ vector, thresholds: more }: { vector: Float64Array, thresholds: StatEffect[] }) => {
        for (let i = 0; i < STAT_COUNT; i++) totals[i] += vector[i]
        thresholds.push(...more)
      }
      for (const set of plan.four >= 0 ? [plan.four, ...plan.twos] : plan.twos) add(setEffects.get(setIds[set])!.two)
      if (plan.four >= 0) add(setEffects.get(setIds[plan.four])!.four)
      // The best of the plan's sets in every slot, or of every disc when a slot is free
      const used = [plan.four, ...plan.twos].filter((s) => s >= 0)
      const hasFree = (plan.four >= 0 ? 4 : 0) + plan.twos.length * 2 < 6
      const best = new Float64Array(totals)
      for (let slot = 0; slot < 6; slot++) {
        const groups = (hasFree ? [optionsFor(slot, FREE, [])] : used.map((s) => optionsFor(slot, s, []))).filter((group) => group !== null)
        if (groups.length === 0) return []
        for (let i = 0; i < STAT_COUNT; i++) best[i] += Math.max(...groups.map((group) => group.max[i]))
      }
      return [{ plan, totals, thresholds, best, value: rankValue(sortBy, finalize(best, thresholds)) }]
    })
    .sort((a, b) => b.value - a.value)

  // 4. Branch and bound through each plan's patterns: rule out groups of builds, split the rest
  const report = throttleProgress(request.onProgress)
  let visited = 0
  let truncated = false
  let fraction = 0
  const counts = new Int32Array(setIds.length)
  const leaf = new Float64Array(STAT_COUNT)

  const searchPattern = (plan: SetPlan, pattern: number[], start: Float64Array, thresholds: StatEffect[], partition?: SearchPartition) => {
    // A set's later discs can also sit in free slots, but only after its pattern slots, so every build has one pattern
    const groups: DiscGroup[] = []
    for (let slot = 0; slot < 6; slot++) {
      const set = pattern[slot]
      const without = set === FREE ? [...new Set(pattern.slice(slot + 1))].filter((s) => s >= 0).sort((a, b) => a - b) : []
      const options = optionsFor(slot, set, without, slot === 4 ? partition : undefined)
      if (!options) return
      groups.push(options)
    }

    // One disc in every slot: a real build
    const evaluate = () => {
      // Free discs that complete another bonus make it another plan's build
      counts.fill(0)
      for (let slot = 0; slot < 6; slot++) {
        const s = setOf[slot][groups[slot].disc]
        if (s >= 0) counts[s]++
      }
      for (let s = 0; s < counts.length; s++) {
        if (counts[s] < 2 || s === plan.four) continue
        if ((counts[s] >= 4 && hasFour[s]) || (hasTwo[s] && !plan.twos.includes(s))) return
      }
      leaf.set(start)
      for (const { max } of groups) for (let i = 0; i < STAT_COUNT; i++) leaf[i] += max[i]
      const stats = finalize(leaf, thresholds)
      if (!meetsMins(stats) || !meetsMaxes(stats)) return
      const values = rankKeys.map((key) => rankValue(key, stats))
      if (values[0] >= floor && wouldRank(top, values, limit)) insertRanked(top, { values, item: groups.map((group) => group.disc) }, limit)
    }

    // totals: the most of every stat any build from these groups has
    const visit = (totals: Float64Array) => {
      if (truncated) return
      if (++visited > budget) {
        truncated = true
        return
      }
      if (report && (visited & PROGRESS_CHECK_MASK) === 0) report({ visited, fraction })

      // Every build from these groups has at least this much, too much for a maximum already
      if (maxEntries.length > 0) {
        leaf.set(start)
        for (const { min } of groups) for (let i = 0; i < STAT_COUNT; i++) leaf[i] += min[i]
        if (!meetsMaxes(finalizeStats(agent, wEngine, leaf))) return
      }

      let slot = -1
      for (let i = 0; i < 6; i++) if (groups[i].children.length > 0 && (slot < 0 || groups[i].spread > groups[slot].spread)) slot = i
      if (slot < 0) {
        evaluate()
        return
      }

      const group = groups[slot]
      const next: { child: DiscGroup, totals: Float64Array, bound: number }[] = []
      for (const child of group.children) {
        const childTotals = new Float64Array(STAT_COUNT)
        for (let i = 0; i < STAT_COUNT; i++) childTotals[i] = totals[i] - group.max[i] + child.max[i]
        const bound = boundOf(childTotals, thresholds)
        if (bound > -Infinity) next.push({ child, totals: childTotals, bound })
      }
      if (next.length > 1) next.sort((a, b) => b.bound - a.bound)
      for (const option of next) {
        // The results can have improved since
        if (top.length === limit && option.bound < top[top.length - 1].values[0]) break
        groups[slot] = option.child
        visit(option.totals)
      }
      groups[slot] = group
    }

    const totals = new Float64Array(start)
    for (const { max } of groups) for (let i = 0; i < STAT_COUNT; i++) totals[i] += max[i]
    if (boundOf(totals, thresholds) > -Infinity) visit(totals)
  }

  // A split search deals the patterns out to the parts; a plan with a single pattern is split by slot 5's discs instead
  let dealt = 0
  planned.forEach(({ plan, totals, thresholds, best }, i) => {
    const patterns = planPatterns(plan)
    const from = dealt
    if (patterns.length > 1) dealt += patterns.length
    if (truncated || boundOf(best, thresholds) === -Infinity) return
    patterns.forEach((pattern, j) => {
      if (patterns.length > 1 && !inPartition(from + j, request.partition)) return
      fraction = (i + j / patterns.length) / planned.length
      searchPattern(plan, pattern, totals, thresholds, patterns.length === 1 ? request.partition : undefined)
    })
  })

  const builds = top.map((candidate): OptimizerBuild => {
    const discs = candidate.item.map((p, slot) => pools[slot][p])
    const result = computeStats({
      agent,
      wEngine,
      wEngineRefinement: request.wEngineRefinement,
      coreSkillLevel: request.coreSkillLevel,
      discs,
      conditions,
      teamEffects: request.teamEffects,
    })
    return {
      discs,
      display: toDisplayStats(result.stats),
      ...(damage ? { damage: rotationDamage(result.stats, damage) } : {}),
      values: candidate.values,
      warnings: result.warnings,
    }
  })

  return { ok: true, builds, combinations, visited, truncated }
}

// The search when no 4-piece set is picked but builds are ranked by damage. 4-piece effects on some hits only are part of
// the damage setup, which the search above needs to be the same for every build, so it runs once per such set and once
// without any. A complete set never lowers the damage, so the best of all together is exact. Each run only looks for
// builds better than the ones already found
export function optimizeAnySet(request: OptimizerRequest): OptimizerOutcome {
  const { setVariants, onProgress, ...base } = request
  const { filters, limit } = request
  if (!setVariants || filters.fourPieceSet || request.sortBy !== 'damage') return optimizeDiscs({ ...base, onProgress })
  const pools = filterPools(request)
  const sets = Object.keys(setVariants).filter((id) => pools.filter((pool) => pool.some((disc) => disc.setId === id)).length >= 4)
  const runs = [...sets.map((id): OptimizerRequest => ({ ...base, ...setVariants[id], filters: { ...filters, fourPieceSet: id } })), base]
  let visited = 0
  const outcomes: OptimizerOutcome[] = []
  let best: OptimizerOutcome | undefined
  runs.forEach((run, i) => {
    const before = visited
    // Half of the visits at most for the sets, so the last run keeps the other half
    const budget = i < sets.length ? Math.max(1, Math.floor(VISIT_BUDGET / 2) - visited) : VISIT_BUDGET - visited
    const floor = best?.ok && best.builds.length === limit ? best.builds[limit - 1].values[0] : undefined
    const outcome = optimizeDiscs({
      ...run,
      floor,
      budget,
      onProgress: onProgress && ((p) => onProgress({ visited: before + p.visited, fraction: (i + p.fraction) / runs.length })),
    })
    if (outcome.ok) visited += outcome.visited
    outcomes.push(outcome)
    best = mergeDiscOutcomes(outcomes, request)
  })
  // The last run counts every combination the filters allow
  const last = outcomes[outcomes.length - 1]
  return best?.ok && last.ok ? { ...best, combinations: last.combinations } : best!
}

// The whole search's outcome from its parts (request.partition, or optimizeAnySet's runs, which can find the same build
// twice: the better one counts)
export function mergeDiscOutcomes(parts: OptimizerOutcome[], request: Pick<OptimizerRequest, 'limit'>): OptimizerOutcome {
  const failed = parts.find((part) => !part.ok)
  if (failed || parts.length === 0) return failed ?? { ok: false, reason: 'The search returned nothing' }
  const ok = parts as Extract<OptimizerOutcome, { ok: true }>[]
  const seen = new Set<string>()
  return {
    ...ok[0],
    builds: ok.flatMap((part) => part.builds)
      .sort((a, b) => compareValues(b.values, a.values))
      .filter((build) => {
        const key = build.discs.map((disc) => disc.id).join('|')
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .slice(0, request.limit),
    visited: ok.reduce((sum, part) => sum + part.visited, 0),
    truncated: ok.some((part) => part.truncated),
  }
}
