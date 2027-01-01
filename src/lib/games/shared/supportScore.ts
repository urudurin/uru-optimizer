import {
  type DamageScore,
  damageScore,
  type DamageScoreInput,
  type DamageScoreParams,
} from 'lib/games/shared/damageScore'
import {
  energyFactor,
  type EnergyNeed,
} from 'lib/games/shared/energyNeed'
import { waitingCount } from 'lib/games/shared/scoreQueue'

// A support's score, after HSR's buff, heal and shield scores (lib/scoring/scoringConfig.ts BUFFER, HEAL, SHIELD): how
// much their gear is worth to the team, on the DPS score's scale (shared/damageScore.ts: 0% has no substats, 100% is
// the benchmark, 200% perfect). HSR scores each one apart; ours is one score, since one build has to do all of it:
//   buffs:   the kit's and weapon's team buffs that grow with the giver's stats, each on the receiver it helps
//   healing: the kit's main heal
//   shields: the kit's main shield
// Every buff, heal and shield is measured against about the most a benchmark-sized build can give of it, and buffs,
// healing and shields count the same. Buffs that are the same whatever the gear, and team effects of sets, aren't in it: gear stats don't
// change them. Supports with nothing that grows with stats keep the gear score.

export type SupportKind = 'buff' | 'heal' | 'shield'

export type SupportPart<Stats> = { kind: SupportKind, label: string, value: (stats: Stats) => number }

export const SUPPORT_SCORE_LABEL = 'Support score'

export const KIND_NAMES: Record<SupportKind, string> = { buff: 'buffs', heal: 'healing', shield: 'shields' }

// parts: the buffs, heal and shield as a percent of the benchmark build's, with what they are. measures: 'buffs and healing'
export type SupportScore = DamageScore & { measures: string, parts: { kind: SupportKind, names: string[], ofBenchmark: number }[] }

// A kit's main heal or shield: percent of a stat plus a flat amount
export type SupportAmount<Stat extends string> = { kind: 'heal' | 'shield', stat: Stat, percent: number, flat: number }

export const amountOf = (amount: SupportAmount<string>, stat: number, healingBonus: number) =>
  (stat * amount.percent / 100 + amount.flat) * (amount.kind === 'heal' ? 1 + healingBonus / 100 : 1)

// Without the energy for the Burst or Liberation every rotation half of what's missing is lost, HSR's breakpoint penalty
const ENERGY_SHARE = 0.5

// All of a build's stats times this
function scaled<Stats extends object>(stats: Stats, by: number): Stats {
  return Object.fromEntries(Object.entries(stats).map(([stat, value]) => [stat, typeof value === 'number' ? value * by : value])) as Stats
}

export type SupportScoreInput<Piece, Stats> = {
  parts: SupportPart<Stats>[],
  pieces: Piece[],
  // The builds the benchmark may be (shared/benchmarkVariants.ts)
  variants: Piece[][],
  params: DamageScoreParams,
  stats: string[],
  roll: DamageScoreInput['roll'],
  // The worn substats' totals
  actual: Record<string, number>,
  mainOf: (piece: Piece) => string,
  setsOf: (pieces: Piece[]) => string,
  // The giver's own stats (the stat screen, as the team buffs read them) with extra ones on top
  statsWith: (pieces: Piece[], extra: Record<string, number>) => Stats,
  energy?: Omit<EnergyNeed, 'have'> & { of: (stats: Stats) => number },
}

// The pages work a score out on every render, and one takes tens of milliseconds: it is reused while the build, what it
// gives and the benchmark's options stay the same
const MEMO_SIZE = 64
const memo = new Map<string, SupportScore | undefined>()

export function supportScore<Piece, Stats extends object>(input: SupportScoreInput<Piece, Stats>): SupportScore | undefined {
  const worn = input.statsWith(input.pieces, {})
  const describe = (pieces: Piece[]) => [input.setsOf(pieces), pieces.map(input.mainOf)]
  const key = JSON.stringify([
    input.params,
    worn,
    input.actual,
    input.parts.map((part) => [part.kind, part.label, ...[0.5, 1, 2].map((by) => part.value(scaled(worn, by)))]),
    input.energy?.need,
    describe(input.pieces),
    input.variants.map(describe),
  ])
  if (!memo.has(key)) {
    const waiting = waitingCount()
    const result = workOut(input)
    // Put off (shared/scoreQueue.ts): nothing to keep yet
    if (waitingCount() > waiting) return undefined
    memo.set(key, result)
    if (memo.size > MEMO_SIZE) memo.delete(memo.keys().next().value!)
  }
  return memo.get(key)
}

// What the score measures and its inputs (shared/damageScore.ts) for any pieces; undefined when gear changes nothing they give
function measure<Piece, Stats extends object>(input: SupportScoreInput<Piece, Stats>) {
  const { params, stats, roll, actual, statsWith, energy } = input
  // About the most a benchmark-sized build can give of each: its rolls on one substat, as many as fit
  const { free, goal, maxPerSub } = params.benchmark
  const most = Math.min(maxPerSub, goal - free * (stats.length - 1))
  const simulated: Stats[] = []
  for (const pieces of input.variants.length > 0 ? input.variants : [input.pieces]) {
    for (const favoured of stats) {
      const extra = Object.fromEntries(
        stats.map((stat) => [stat, (stat === favoured ? most : free) * roll(stat, 'average') - (actual[stat] ?? 0)]),
      )
      simulated.push(statsWith(pieces, extra))
    }
  }
  const worn = statsWith(input.pieces, {})
  const probes = [...[0, 0.5, 1, 2].map((by) => scaled(worn, by)), ...simulated]
  const measured = input.parts.map((part) => ({ part, size: Math.max(...simulated.map(part.value)) })).filter(({ part, size }) => {
    if (size <= 0) return false
    // The same whatever the stats: gear doesn't change it
    const values = probes.map(part.value)
    return values.some((value) => Math.abs(value - values[0]) > 1e-9)
  })
  if (measured.length === 0) return undefined

  const kinds = [...new Set(measured.map(({ part }) => part.kind))]
  const worthOf = (kind: SupportKind, given: Stats) => {
    const ofKind = measured.filter(({ part }) => part.kind === kind)
    return ofKind.reduce((total, { part, size }) => total + part.value(given) / size, 0) / ofKind.length
  }
  const worth = (given: Stats) => kinds.reduce((sum, kind) => sum + worthOf(kind, given), 0) / kinds.length

  const inputFor = (pieces: Piece[]): DamageScoreInput => ({
    stats,
    roll,
    actual,
    mains: pieces.map(input.mainOf),
    sets: input.setsOf(pieces),
    score: (extra) => {
      const given = statsWith(pieces, extra)
      return worth(given) * (energy ? energyFactor(energy.of(given), energy.need, ENERGY_SHARE) : 1)
    },
    damage: (extra) => worth(statsWith(pieces, extra)),
    ...(energy ? { energy: { stat: energy.stat, label: energy.label, need: energy.need, have: energy.of(statsWith(pieces, {})) } } : {}),
  })
  return { inputFor, worthOf, measured, kinds, worn }
}

// Whether substats can raise the score; main stats alone aren't enough (Rina's PEN Ratio). Without this their gear is rated by
// the stats their role wants (shared/statScore.ts)
export function growsWithSubstats<Piece, Stats extends object>(input: SupportScoreInput<Piece, Stats>): boolean {
  const measured = measure(input)
  if (!measured) return false
  const { stats, roll, actual, params } = input
  const none = Object.fromEntries(stats.map((stat) => [stat, -(actual[stat] ?? 0)]))
  return [input.pieces, ...input.variants].some((pieces) => {
    const { score } = measured.inputFor(pieces)
    const without = score(none)
    return stats.some((stat) => score({ ...none, [stat]: none[stat] + params.benchmark.maxPerSub * roll(stat, 'average') }) > without + 1e-9)
  })
}

// The score's inputs for these pieces (the score analysis' main stat and set swaps, shared/scoreAnalysis.ts)
export function supportScoreInputs<Piece, Stats extends object>(input: SupportScoreInput<Piece, Stats>, lists: Piece[][]): DamageScoreInput[] {
  const measuredParts = measure(input)
  return measuredParts ? lists.map(measuredParts.inputFor) : []
}

function workOut<Piece, Stats extends object>(input: SupportScoreInput<Piece, Stats>): SupportScore | undefined {
  const { params, statsWith } = input
  const parts = measure(input)
  if (!parts) return undefined
  const { inputFor, worthOf, measured, kinds, worn } = parts
  const score = damageScore(
    inputFor(input.pieces),
    { benchmark: { ...params.benchmark, lookahead: true }, perfect: { ...params.perfect, lookahead: true } },
    input.variants.map(inputFor),
  )
  if (!score) return undefined

  const benchmark = statsWith(score.build.variant === undefined ? input.pieces : input.variants[score.build.variant], score.build.extra)
  const names = kinds.map((kind) => KIND_NAMES[kind])
  return {
    ...score,
    measures: names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0],
    parts: kinds.flatMap((kind) => {
      const full = worthOf(kind, benchmark)
      const names = measured.filter(({ part }) => part.kind === kind).map(({ part }) => part.label)
      return full > 0 ? [{ kind, names, ofBenchmark: Math.round(worthOf(kind, worn) / full * 1000) / 10 }] : []
    }),
  }
}
