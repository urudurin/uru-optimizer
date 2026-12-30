import type { DamageScoreInput } from 'lib/games/shared/damageScore'
import type { GearScore } from 'lib/games/shared/gearScore'
import { mergeSettings } from 'lib/games/shared/optimizerSettings'
import { presetImportStore } from 'lib/games/shared/presetImports'
import { useScoreWeightsVersion } from 'lib/games/shared/scoreWeights'
import {
  customDefaults,
  scoringStore,
} from 'lib/games/shared/scoringOverrides'

// Gear score weights from what each substat adds to the character's rotation damage in the build they wear, so the piece
// scores agree with the DPS score: CRIT Rate a set already covers is worth nothing, and stats behind reactions or
// anomalies count. Each game's <game>BuildWeights (optimizer/) says when the answer can be trusted and keeps its fixed
// table otherwise; the user's own weights always win.

// Rolls added on top of the worn ones when measuring a stat, so stats the build has none of get a value too
const EXTRA_ROLLS = 2
// Below this share of the best stat a substat counts as unwanted, like gearScore.ts weightsFromUpgrades
const MIN_WEIGHT = 0.05

export type DamageWeightRules = {
  // CRIT can really be worth nothing (covered already), unlike the other stats a table wants
  crit: string[],
  // Stats rotation damage doesn't see most of (Energy Recharge): never under the table's weight
  floors?: string[],
}

// Damage per max roll of each substat, averaged from none of it to the worn amount plus two rolls, against the best one.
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

// For the clean-up lists: a piece at the better of its scores for the current build and for the character in general, so
// it isn't called fodder just because today's build has enough of a stat
export function betterScore(build: GearScore | undefined, general: GearScore | undefined): GearScore | undefined {
  return (general?.percent ?? 0) > (build?.percent ?? 0) ? general : build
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
