import {
  bestBenchmark,
  type DamageScoreInput,
  type SimParams,
} from 'lib/games/shared/damageScore'
import type { GearScore } from 'lib/games/shared/gearScore'
import { mergeSettings } from 'lib/games/shared/optimizerSettings'
import { presetImportStore } from 'lib/games/shared/presetImports'
import { useScoreWeightsVersion } from 'lib/games/shared/scoreWeights'
import {
  customDefaults,
  scoringStore,
} from 'lib/games/shared/scoringOverrides'

// Gear score weights from what each substat adds to the character's rotation damage in the DPS score's benchmark build:
// CRIT Rate that build's set covers is worth less, and stats behind reactions or anomalies count. Like HSR's weights they
// don't depend on the gear worn, so a piece keeps its grade when another one changes; its weapon, level and scoring
// setup can change it. Each game's <game>BuildWeights (optimizer/) says when the answer can be trusted and keeps its fixed
// table otherwise; the user's own weights always win.

// Rolls added on top of the build's when measuring a stat, so stats the build has none of get a value too
const EXTRA_ROLLS = 2
// Below this share of the best stat a substat counts as unwanted, like gearScore.ts weightsFromUpgrades
const MIN_WEIGHT = 0.05
// Benchmark builds worked out in full, the most promising first: weights need a good one, not the very best (three of them
// took twice as long and predicted a piece's damage no better, on real saves)
const BENCHMARKS_TRIED = 1

export type DamageWeightRules = {
  // CRIT can really be worth nothing (covered already), unlike the other stats a table wants
  crit: string[],
  // Stats rotation damage doesn't see most of (Energy Recharge): never under the table's weight
  floors?: string[],
}

// Damage per max roll of each substat, averaged from none of it to the build's amount plus two rolls, against the best one.
// The average, not just the next roll: CRIT Rate that ends up over 100% still counts for the part below it.
// Any other stat the table wants that adds nothing here keeps the table's weight: the damage setup may just not count it
// (Elemental Mastery in a rotation set up without Vaporize). If that is the table's best stat (an Anomaly agent's
// Proficiency in a rotation without anomalies), the setup misses what the character is for and the whole table stays
export function weightsFromDamage(input: DamageScoreInput, table: Record<string, number>, rules: DamageWeightRules): Record<string, number> {
  const perRoll = Object.fromEntries(input.stats.map((stat) => {
    const worn = input.actual[stat] ?? 0
    const added = EXTRA_ROLLS * input.roll(stat, 'average')
    const gain = input.score({ [stat]: added }) - input.score({ [stat]: -worn })
    return [stat, Math.max(0, gain) / ((worn + added) / input.roll(stat, 'max'))]
  }))
  const best = Math.max(0, ...Object.values(perRoll))
  if (!(best > 0)) return table
  const weights: Record<string, number> = {}
  for (const [stat, value] of Object.entries(perRoll)) {
    const weight = Math.round((value / best) * 100) / 100
    if (weight >= MIN_WEIGHT) weights[stat] = weight
  }
  const floors = rules.floors ?? []
  const unseen = Object.keys(table).filter((stat) => table[stat] > 0 && weights[stat] === undefined && !rules.crit.includes(stat))
  const top = Math.max(0, ...Object.entries(table).flatMap(([stat, weight]) => (floors.includes(stat) ? [] : [weight])))
  if (unseen.some((stat) => !floors.includes(stat) && table[stat] === top)) return table
  for (const stat of unseen) weights[stat] = table[stat]
  for (const stat of floors) weights[stat] = Math.max(weights[stat] ?? 0, table[stat] ?? 0)
  return weights
}

// The same for the best of the DPS score's benchmark builds. Placing its rolls takes a few hundred damage calculations and
// the gear pages want every character's, so a result is kept while the candidates score the same (as damageScore's memo)
const kept = new Map<string, Record<string, number>>()
const MAX_KEPT = 300

export function weightsFromBenchmark(
  candidates: DamageScoreInput[],
  params: SimParams,
  table: Record<string, number>,
  rules: DamageWeightRules,
): Record<string, number> {
  if (candidates.length === 0) return table
  const evenly = (input: DamageScoreInput) =>
    Object.fromEntries(input.stats.map((stat) => [stat, (params.goal / input.stats.length) * input.roll(stat, 'average')]))
  const firstPerSets = [...new Map([...candidates].reverse().map((input) => [input.sets, input])).values()]
  const key = JSON.stringify([
    params,
    table,
    candidates.map((input) => [input.sets, input.mains, input.score(evenly(input))]),
    firstPerSets.map((input) => {
      const even = evenly(input)
      return input.stats.map((stat) => input.score({ ...even, [stat]: 0 }))
    }),
  ])
  const known = kept.get(key)
  if (known) return known

  const { index, extra } = bestBenchmark(candidates, params, BENCHMARKS_TRIED)!
  const best = candidates[index]
  // The benchmark's substats as if the build wore them
  const worn: DamageScoreInput = {
    ...best,
    actual: Object.fromEntries(best.stats.map((stat) => [stat, (best.actual[stat] ?? 0) + (extra[stat] ?? 0)])),
    score: (more) => {
      const total = { ...extra }
      for (const [stat, value] of Object.entries(more)) total[stat] = (total[stat] ?? 0) + value
      return best.score(total)
    },
  }
  const weights = weightsFromDamage(worn, table, rules)
  kept.set(key, weights)
  if (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value!)
  return weights
}

// Whether two weight tables say the same: an imported presets file can bring weights of its own, which are kept
export function sameWeights(a: Record<string, number>, b: Record<string, number>): boolean {
  return Object.keys({ ...a, ...b }).every((stat) => a[stat] === b[stat])
}

// The characters page's DPS score setup outside a component: Default, or the character's Custom one
// (shared/scoringOverrides.ts)
export function currentScoringSettings<T extends object>(game: string, characterId: string, defaults: T): T {
  const { modes, overrides } = scoringStore(game).getState()
  return modes[characterId] === 'custom' ? mergeSettings(customDefaults(defaults), overrides.byCharacter[characterId]) : defaults
}

// For the clean-up lists: a piece at the better of its scores by damage and by the character's stat table, so it isn't
// called fodder just because the benchmark build has enough of a stat
export function betterScore(byDamage: GearScore | undefined, general: GearScore | undefined): GearScore | undefined {
  return (general?.percent ?? 0) > (byDamage?.percent ?? 0) ? general : byDamage
}

// Re-renders when anything outside the save changes the weights: the user's own weights, a DPS score setup or an imported
// presets file. The returned value changes with them, for useMemo
export function useBuildWeightsVersion(game: 'genshin' | 'wuwa' | 'zzz'): string {
  const weights = useScoreWeightsVersion()
  const modes = scoringStore(game)((s) => s.modes)
  const overrides = scoringStore(game)((s) => s.overrides)
  const imported = presetImportStore(game)((s) => s.stored)
  const enabled = presetImportStore(game)((s) => s.enabled)
  return [weights, versionOf(modes), versionOf(overrides), imported ? versionOf(imported) : 0, enabled].join('|')
}

// A number per object, the same one for the same object
const versions = new WeakMap<object, number>()
let nextVersion = 1
function versionOf(value: object): number {
  let version = versions.get(value)
  if (version === undefined) versions.set(value, version = nextVersion++)
  return version
}
