import type { EnergyNeed } from 'lib/games/shared/energyNeed'
import {
  benchmarkRating,
  type GearScore,
} from 'lib/games/shared/gearScore'
import { putOff } from 'lib/games/shared/scoreQueue'
import {
  readStorage,
  writeStorage,
} from 'lib/games/shared/storage'
import { calculateScorePercent } from 'lib/scoring/scoreScales'

// A build's rating by its rotation damage, after HSR's DPS score (lib/scoring/simScoringUtils.ts): the build's damage
// is placed between three simulated builds with the best sets and main stats (shared/benchmarkVariants.ts) and made-up
// substats.
//   baseline:  no substats at all (0%), like HSR's setBaselineBuild
//   benchmark: the free rolls plus the rest of a standard number of average rolls, each placed where it adds the most
//              damage (100%, SS)
//   perfect:   every roll a max roll, all placed where they add the most (200%)
// Rolls only go where real gear could have them: every piece has a fixed number of different substats, never its main
// stat (HSR's substatDistributionValidator), so a build can't be nothing but CRIT.
// Each game says how many rolls its builds get (SimParams) and how to score a build with its substats changed by
// extra stats (DamageScoreInput.score), usually its substat-upgrade scorer from optimizer/analysis.ts.

export type SimParams = {
  // Rolls in the whole build, free ones included
  goal: number,
  // Rolls every substat gets before the rest are placed
  free: number,
  // Most rolls one substat can have, less deductionPerMain for every piece whose main stat it is
  maxPerSub: number,
  deductionPerMain: number,
  // Different substats on every piece
  pieceSubstats: number,
  // Also tries several rolls of a stat at once, for what only starts past a threshold (support scores)
  lookahead?: boolean,
  // Rolls of one stat past this many, less perMain for every piece whose main stat it is, count for less (excess ^ 0.75): HSR's
  // diminishing returns (lib/scoring/simScoringUtils.ts substatRollsModifier), since nobody's gear rolls that much of one stat
  diminish?: { limit: number, perMain: number },
}

export type DamageScoreParams = {
  benchmark: SimParams,
  perfect: SimParams,
  // The benchmark keeps the first set option (the variants come in the recommended order) unless another one's does more
  // than this much better, as a share of its score. Without it the best one wins, however close
  setMargin?: number,
}

// How far ahead a set has to be to count as better. Our damage model is off by a few percent (rotations, stacks and
// uptimes are estimates), so anything closer is no reason to overrule the recommended order (the user, on Sandrone's
// Epochal Advent 1% ahead of Disenchantment in Deep Shadow)
export const SET_MARGIN = 0.05

export type DamageScoreInput = {
  // Every stat a substat can be
  stats: string[],
  // One roll of a stat: an average roll for the baseline and benchmark, a max roll for the perfect build
  roll: (stat: string, kind: 'average' | 'max') => number,
  // The build's own substat totals, which the simulated substats replace
  actual: Record<string, number>,
  // Each piece's main stat
  mains: string[],
  // The build's sets, for a variant: variants with the same ones share what the sets change in the damage setup
  sets?: string,
  // The build's score with these extra stats added (negative ones take stats away): its damage, less what it loses
  // without the energy it needs (shared/energyNeed.ts)
  score: (extra: Record<string, number>) => number,
  // The plain damage, when that isn't the score
  damage?: (extra: Record<string, number>) => number,
  // The energy the build has and needs, when it needs more than everyone starts with
  energy?: EnergyNeed,
}

export type DamageScore = GearScore & {
  damage: number,
  baseline: number,
  benchmark: number,
  perfect: number,
  // The benchmark build: which variant (none: the build's own sets and mains) and the extra stats its rolls make
  build: { variant?: number, extra: Record<string, number> },
  // The benchmark's main stats (variants); the build's own without any
  benchmarkMains?: string[],
  // The three simulated builds behind the numbers above, for the score analysis (shared/scoreAnalysis.ts)
  builds: BenchmarkBuilds,
}

// The extra stats that turn the build's substats into these rolls
function extraFor(input: DamageScoreInput, rolls: Record<string, number>, kind: 'average' | 'max', params: SimParams): Record<string, number> {
  const extra: Record<string, number> = {}
  const counted = (stat: string) => {
    const count = rolls[stat] ?? 0
    if (!params.diminish) return count
    const limit = params.diminish.limit - params.diminish.perMain * input.mains.filter((main) => main === stat).length
    return count > limit ? limit + (count - limit) ** 0.75 : count
  }
  for (const stat of new Set([...input.stats, ...Object.keys(input.actual)])) {
    const value = counted(stat) * (input.stats.includes(stat) ? input.roll(stat, kind) : 0) - (input.actual[stat] ?? 0)
    if (value !== 0) extra[stat] = value
  }
  return extra
}

// The free rolls on every substat, then the rest one at a time on whichever substat adds the most
export function simulateBuild(input: DamageScoreInput, params: SimParams, kind: 'average' | 'max'): number {
  return simulateRolls(input, params, kind).score
}

type Rolled = { score: number, rolls: Record<string, number> }

// A generator's result, worked out at once. The generators below stop after every roll, so they can also run in slices
// between frames (shared/scoreQueue.ts)
function finish<T>(steps: Generator<void, T>): T {
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

// The same, with where the rolls went (the Benchmarks pages show them)
export function simulateRolls(input: DamageScoreInput, params: SimParams, kind: 'average' | 'max'): Rolled {
  return finish(rollSteps(input, params, kind))
}

function* rollSteps(input: DamageScoreInput, params: SimParams, kind: 'average' | 'max'): Generator<void, Rolled> {
  const rolls: Record<string, number> = Object.fromEntries(input.stats.map((stat) => [stat, params.free]))
  const cap = (stat: string) => params.maxPerSub - params.deductionPerMain * input.mains.filter((main) => main === stat).length
  // Substat slots a stat's rolls can fill, one per piece that can have it, and how many the whole build has to fill
  const pieces = (stat: string) => input.mains.length - (params.deductionPerMain > 0 ? input.mains.filter((main) => main === stat).length : 0)
  const unfilled = (of: Record<string, number>) =>
    params.pieceSubstats * input.mains.length - input.stats.reduce((sum, stat) => sum + Math.min(of[stat], pieces(stat)), 0)
  let current = input.score(extraFor(input, rolls, kind, params))
  let left = params.goal - params.free * input.stats.length
  while (left > 0) {
    // One roll at a time, or as many as it takes to reach what a stat only gives past a threshold (params.lookahead)
    const steps = params.lookahead ? Array.from({ length: Math.ceil(left) }, (_, i) => Math.min(i + 1, left)) : [Math.min(1, left)]
    let best: { stat: string, step: number, score: number, gain: number } | undefined
    for (const stat of input.stats) {
      for (const step of steps) {
        if (rolls[stat] + step > cap(stat)) break
        const next = { ...rolls, [stat]: rolls[stat] + step }
        // The rolls left after this one must still be able to fill every piece's substats
        if (unfilled(next) > Math.max(left - step, unfilled(rolls) - step)) continue
        const score = input.score(extraFor(input, next, kind, params))
        const gain = params.lookahead ? (score - current) / step : score
        if (!best || gain > best.gain) best = { stat, step, score, gain }
      }
    }
    // Nothing left to raise: the remaining rolls can't add damage
    if (!best || best.score <= current) break
    rolls[best.stat] += best.step
    current = best.score
    left -= best.step
    yield
  }
  return { score: current, rolls }
}

// score: what it is compared by; damage: what it does, energy or not
export type SimulatedBuild = { score: number, damage: number, rolls: Record<string, number>, extra: Record<string, number> }

const damageOf = (input: DamageScoreInput) => input.damage ?? input.score
export const rotationDamageOf = (input: DamageScoreInput) => damageOf(input)({})

export type BenchmarkBuilds = {
  // The variant the benchmark used (index into variants), undefined for the build's own sets and mains
  variant?: number,
  mains: string[],
  baseline: SimulatedBuild,
  benchmark: SimulatedBuild,
  perfect: SimulatedBuild,
}

const NO_ROLLS: SimParams = { goal: 0, free: 0, maxPerSub: 0, deductionPerMain: 0, pieceSubstats: 0 }

// Placing a benchmark's rolls takes a few hundred damage calculations, so only the most promising variants get it: the
// ones that do the most damage with the benchmark's rolls spread evenly over every substat (one calculation each)
export const MAX_BENCHMARKED = 12

// With a set margin every set needs a fair try: the best few of each are in too, or one that does more damage could fill
// the whole list
const PER_SET = 3

function shortlist(candidates: DamageScoreInput[], params: SimParams, limit: number, perSet: number): number[] {
  if (candidates.length <= limit) return candidates.map((_, index) => index)
  const taken = new Map<string | undefined, number>()
  return candidates
    .map((candidate, index) => {
      const even = Object.fromEntries(candidate.stats.map((stat) => [stat, params.goal / candidate.stats.length]))
      return { index, score: candidate.score(extraFor(candidate, even, 'average', params)) }
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .filter(({ index }, place) => {
      const { sets } = candidates[index]
      const before = taken.get(sets) ?? 0
      taken.set(sets, before + 1)
      return place < limit || before < perSet
    })
    .map(({ index }) => index)
}

// The candidate whose benchmark scores best, with that benchmark's rolls and the extra stats that make them
// setMargin: see DamageScoreParams
export function bestBenchmark(candidates: DamageScoreInput[], params: SimParams, limit = MAX_BENCHMARKED, setMargin?: number) {
  return finish(bestBenchmarkSteps(candidates, params, limit, setMargin))
}

type BestBenchmark = Rolled & { index: number, extra: Record<string, number> }

function* bestBenchmarkSteps(
  candidates: DamageScoreInput[],
  params: SimParams,
  limit: number,
  setMargin?: number,
): Generator<void, BestBenchmark | undefined> {
  // Each set option's best, in the order the options come
  const bySet = new Map<string | undefined, (Rolled & { index: number }) | undefined>()
  const keyOf = (index: number) => (setMargin === undefined ? undefined : candidates[index].sets)
  candidates.forEach((_, index) => bySet.set(keyOf(index), undefined))
  for (const index of shortlist(candidates, params, limit, setMargin === undefined ? 0 : PER_SET)) {
    const benchmark = yield* rollSteps(candidates[index], params, 'average')
    const best = bySet.get(keyOf(index))
    if (!best || benchmark.score > best.score) bySet.set(keyOf(index), { index, ...benchmark })
  }
  const options = [...bySet.values()].filter((option) => option !== undefined)
  const enough = Math.max(...options.map((option) => option.score)) / (1 + (setMargin ?? 0))
  const best = options.find((option) => option.score >= enough)
  return best && { ...best, extra: extraFor(candidates[best.index], best.rolls, 'average', params) }
}

// The three simulated builds behind a DPS score, after HSR's Benchmarks tab: the baseline (0%), the benchmark (100%)
// and the perfect build (200%), each with its rolls per substat and the extra stats that make them
export function benchmarkBuilds(input: DamageScoreInput, params: DamageScoreParams, variants: DamageScoreInput[] = []): BenchmarkBuilds {
  return finish(benchmarkSteps(input, params, variants))
}

function* benchmarkSteps(input: DamageScoreInput, params: DamageScoreParams, variants: DamageScoreInput[]): Generator<void, BenchmarkBuilds> {
  const candidates = variants.length > 0 ? variants : [input]
  const { index, score, rolls } = (yield* bestBenchmarkSteps(candidates, params.benchmark, MAX_BENCHMARKED, params.setMargin))!
  const candidate = candidates[index]
  const perfect = yield* rollSteps(candidate, params.perfect, 'max')
  const withExtra = (simulated: Rolled, kind: 'average' | 'max', sim: SimParams): SimulatedBuild => {
    const extra = extraFor(candidate, simulated.rolls, kind, sim)
    return { ...simulated, damage: damageOf(candidate)(extra), extra }
  }
  return {
    ...(variants.length > 0 ? { variant: index } : {}),
    mains: candidate.mains,
    baseline: withExtra(simulateRolls(candidate, NO_ROLLS, 'average'), 'average', NO_ROLLS),
    benchmark: withExtra({ score, rolls }, 'average', params.benchmark),
    perfect: withExtra(perfect, 'max', params.perfect),
  }
}

// The pages work a score out on every render, and a full one is thousands of damage calculations (up to ~0.3 s). The
// build's damage with one more roll of each substat is a cheap fingerprint of everything the score depends on (gear,
// character, team, rotation, enemy), with one variant per set option for what the sets' own switches change, so a result
// is reused while that fingerprint, the substats and the mains match. Pages put a new one off until after they've drawn
// (shared/scoreQueue.ts), so there has to be room for every score on screen at once
const MEMO_SIZE = 128
type Scored = { builds: BenchmarkBuilds, score: DamageScore | undefined }
const memo = new Map<string, Scored>()

// variants: the builds the benchmark may be (shared/benchmarkVariants.ts); the best one's benchmark is what the build is
// compared with. Without variants the build's own sets and mains are kept
export function damageScore(input: DamageScoreInput, params: DamageScoreParams, variants: DamageScoreInput[] = []): DamageScore | undefined {
  return scored(input, params, variants)?.score
}

// The score with the builds behind it, which are there even when a build without damage has no score. Undefined only while
// it is put off
export function scored(input: DamageScoreInput, params: DamageScoreParams, variants: DamageScoreInput[] = []): Scored | undefined {
  const score = input.score({})
  const damage = input.damage ? input.damage({}) : score
  const probes = input.stats.map((stat) => input.score({ [stat]: input.roll(stat, 'average') }))
  const firstPerSets = [...new Map([...variants].reverse().map((v) => [v.sets, v])).values()]
  const key = JSON.stringify([
    params,
    input.mains,
    input.actual,
    score,
    damage,
    input.energy,
    probes,
    variants.length,
    firstPerSets.map((v) => [v.sets, v.mains, v.score({})]),
  ])
  function* steps(): Generator<void, void> {
    const builds = yield* benchmarkSteps(input, params, variants)
    memo.set(key, { builds, score: scoreFrom(input, score, damage, builds, variants.length > 0) })
    if (memo.size > MEMO_SIZE) memo.delete(memo.keys().next().value!)
  }
  if (!memo.has(key)) {
    if (putOff(key, steps)) return undefined
    finish(steps())
  }
  return memo.get(key)
}

function scoreFrom(input: DamageScoreInput, score: number, damage: number, builds: BenchmarkBuilds, varied: boolean): DamageScore | undefined {
  const { baseline, benchmark, perfect } = builds
  if (!(damage > 0 && benchmark.score > baseline.score)) return undefined
  // Wrong main stats can do less than the baseline without substats: 0%
  const percent = Math.max(0, Math.floor(calculateScorePercent(score, baseline.score, benchmark.score, perfect.score) * 1000) / 10)
  // The grade stretches small damage gaps (an EM character's substats move her Swirls a few percent), so the plain
  // damage share is shown next to it
  const ofBenchmark = Math.round((damage / benchmark.damage) * 1000) / 10
  return {
    percent,
    rating: benchmarkRating(percent),
    ofBenchmark,
    ...(input.energy ? { energy: input.energy } : {}),
    damage,
    baseline: baseline.damage,
    benchmark: benchmark.damage,
    perfect: perfect.damage,
    build: { variant: builds.variant, extra: benchmark.extra },
    builds,
    ...(varied ? { benchmarkMains: builds.mains } : {}),
  }
}

// The last damage score each character's current build got in the optimizer, for the characters pages, which have no
// rotation setup of their own. Kept in localStorage `<game>-dps-scores` with the worn piece ids it was worked out for:
// once the gear changes it no longer shows. A cache only, so it isn't in backups.

// Scores worked out with other rules than today's (no version: before Dec 29 2026) don't show either
export const SCORE_VERSION = 86

type RememberedScores = Record<string, { version?: number, gear: string, percent: number, rating: string, ofBenchmark?: number }>

const scoresKey = (game: string) => `${game}-dps-scores`
const gearKey = (pieceIds: string[]) => [...pieceIds].sort().join(',')

function readScores(game: string): RememberedScores {
  try {
    const parsed: unknown = JSON.parse(readStorage(scoresKey(game)) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as RememberedScores : {}
  } catch {
    return {}
  }
}

export function rememberDamageScore(game: string, characterId: string, pieceIds: string[], score: GearScore | undefined) {
  const scores = readScores(game)
  const gear = gearKey(pieceIds)
  const old = scores[characterId]
  if (score && old?.version === SCORE_VERSION && old.gear === gear && old.percent === score.percent && old.ofBenchmark === score.ofBenchmark) return
  if (score) scores[characterId] = { version: SCORE_VERSION, gear, percent: score.percent, rating: score.rating, ofBenchmark: score.ofBenchmark }
  else if (old) delete scores[characterId]
  else return
  writeStorage(scoresKey(game), JSON.stringify(scores))
}

export function rememberedDamageScore(game: string, characterId: string, pieceIds: string[]): GearScore | undefined {
  const entry = readScores(game)[characterId]
  if (!entry || entry.version !== SCORE_VERSION || entry.gear !== gearKey(pieceIds) || typeof entry.percent !== 'number') return undefined
  return { percent: entry.percent, rating: entry.rating, ...(typeof entry.ofBenchmark === 'number' ? { ofBenchmark: entry.ofBenchmark } : {}) }
}
