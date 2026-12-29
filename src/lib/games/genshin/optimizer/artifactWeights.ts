import { hasTalentData } from 'lib/games/genshin/damage/damage'
import {
  statPriority,
  weightsFromPriority,
} from 'lib/games/genshin/data/statPriorities'
import {
  averageRoll,
  maxRoll,
} from 'lib/games/genshin/goodKeys'
import { genshinScoreInputs } from 'lib/games/genshin/optimizer/analysis'
import type { OptimizerTarget } from 'lib/games/genshin/optimizer/artifactOptimizer'
import {
  type GenshinDamageSettings,
  genshinDamageSetup,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import { defaultArtifactWeights } from 'lib/games/genshin/stats/artifactScore'
import type {
  Artifact,
  GenshinCharacter,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import type { DamageScoreInput } from 'lib/games/shared/damageScore'
import { mergeSettings } from 'lib/games/shared/optimizerSettings'
import { presetImportStore } from 'lib/games/shared/presetImports'
import {
  useScoreWeightsVersion,
  withWeightOverrides,
} from 'lib/games/shared/scoreWeights'
import { scoringStore } from 'lib/games/shared/scoringOverrides'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'

// Artifact score weights from what each substat adds to the character's rotation damage in the build they wear, so the
// artifact scores agree with the DPS score: CRIT Rate a set already covers is worth nothing, and Elemental Mastery
// counts for reaction damage. The fixed table (data/statPriorities.ts) stays for everyone this can't answer for:
// supports it lists without crits (their damage isn't why they're played), characters without talent data, fewer than
// five artifacts, and weights from an imported presets file. The user's own weights always win.

// Rolls added on top of the worn ones when measuring a stat, so stats the build has none of get a value too
const EXTRA_ROLLS = 2
// Below this share of the best stat a substat counts as unwanted, like shared/gearScore.ts weightsFromUpgrades
const MIN_WEIGHT = 0.05

// Damage per max roll of each substat, averaged from none of it to the worn amount plus two rolls, against the best one.
// The average, not just the next roll: CRIT Rate that ends up over 100% still counts for the part below it.
// Energy Recharge keeps at least the table's weight, since rotation damage doesn't see most of what it does. So does any
// other stat the table wants that adds nothing here (Elemental Mastery in a rotation set up without Vaporize): the damage
// setup may just not count it. CRIT is the exception, since it really can be worth nothing: covered already
export function weightsFromDamage(input: DamageScoreInput, table: Record<string, number>): Record<string, number> {
  const perRoll = Object.fromEntries(input.stats.map((stat) => {
    const worn = input.actual[stat] ?? 0
    const added = EXTRA_ROLLS * averageRoll(stat as GenshinStatKey)
    const gain = input.score({ [stat]: added }) - input.score({ [stat]: -worn })
    return [stat, Math.max(0, gain) / ((worn + added) / maxRoll(stat as GenshinStatKey))]
  }))
  const best = Math.max(0, ...Object.values(perRoll))
  if (!(best > 0)) return table
  const weights: Record<string, number> = {}
  for (const [stat, value] of Object.entries(perRoll)) {
    const weight = Math.round((value / best) * 100) / 100
    if (weight >= MIN_WEIGHT) weights[stat] = weight
  }
  weights.energyRecharge = Math.max(weights.energyRecharge ?? 0, table.energyRecharge ?? 0)
  for (const [stat, weight] of Object.entries(table)) {
    if (weights[stat] === undefined && stat !== 'critRate' && stat !== 'critDmg') weights[stat] = weight
  }
  return weights
}

function usesDamage(character: GenshinCharacter, worn: Artifact[], table: Record<string, number>): boolean {
  if (worn.length < 5 || !hasTalentData(character.id) || !statPriority(character.id).crit) return false
  const own = weightsFromPriority(statPriority(character.id))
  // An imported presets file can bring weights of its own
  return Object.keys({ ...own, ...table }).every((stat) => own[stat] === table[stat])
}

type Roster = { characters: GenshinCharacter[], artifacts: Artifact[] }

// The Characters page's DPS score setup: Default or the character's Custom one (shared/scoringOverrides.ts)
function scoringSettings(character: GenshinCharacter): GenshinDamageSettings {
  const { modes, overrides } = scoringStore('genshin').getState()
  const defaults = genshinScoringDefaults(character.id, character.constellation)
  return modes[character.id] === 'custom' ? mergeSettings(defaults, overrides.byCharacter[character.id]) : defaults
}

// Before the user's own weights (the Scoring weights modal shows these as the defaults)
export function defaultBuildWeights(character: GenshinCharacter, worn: Artifact[], roster: Roster): Record<string, number> {
  const table = defaultArtifactWeights(character)
  if (!usesDamage(character, worn, table)) return table
  const setup = genshinDamageSetup(character, scoringSettings(character), fourPieceSetsOf(worn.map((a) => a.setId))[0], roster)
  const inputs = genshinScoreInputs(character, worn, { kind: 'damage', setup: setup.damageSetup }, setup.teamBuffs, setup.combat)
  return inputs ? weightsFromDamage(inputs.input, table) : table
}

export function genshinBuildWeights(character: GenshinCharacter, worn: Artifact[], roster: Roster): Record<string, number> {
  return withWeightOverrides('genshin', character.id, defaultBuildWeights(character, worn, roster))
}

// The same for a build in the optimizer, with the team, enemy and rotation set there
export function genshinTargetWeights(
  character: GenshinCharacter,
  artifacts: Artifact[],
  target: Extract<OptimizerTarget, { kind: 'damage' }>,
  teamBuffs: Parameters<typeof genshinScoreInputs>[3],
  combat: Parameters<typeof genshinScoreInputs>[4],
): Record<string, number> {
  const table = defaultArtifactWeights(character)
  const inputs = usesDamage(character, artifacts, table) ? genshinScoreInputs(character, artifacts, target, teamBuffs, combat) : undefined
  return withWeightOverrides('genshin', character.id, inputs ? weightsFromDamage(inputs.input, table) : table)
}

// Re-renders when anything outside the save changes the weights: the user's own weights, a DPS score setup or an imported
// presets file. The returned value changes with them, for useMemo
export function useBuildWeightsVersion(): string {
  const weights = useScoreWeightsVersion()
  const modes = scoringStore('genshin')((s) => s.modes)
  const overrides = scoringStore('genshin')((s) => s.overrides)
  const imported = presetImportStore('genshin')((s) => s.stored)
  const enabled = presetImportStore('genshin')((s) => s.enabled)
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
