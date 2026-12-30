import { hasTalentData } from 'lib/games/genshin/damage/damage'
import {
  isSupport,
  statPriority,
  weightsFromPriority,
} from 'lib/games/genshin/data/statPriorities'
import { genshinScoreInputs } from 'lib/games/genshin/optimizer/analysis'
import type { OptimizerTarget } from 'lib/games/genshin/optimizer/artifactOptimizer'
import {
  genshinDamageSetup,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import { defaultArtifactWeights } from 'lib/games/genshin/stats/artifactScore'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import {
  currentScoringSettings,
  sameWeights,
  weightsFromDamage,
} from 'lib/games/shared/damageWeights'
import { withWeightOverrides } from 'lib/games/shared/scoreWeights'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'

// Artifact score weights from what each substat adds to the character's rotation damage in the build they wear, so the
// artifact scores agree with the DPS score: CRIT Rate a set already covers is worth nothing, and Elemental Mastery
// counts for reaction damage. The fixed table (data/statPriorities.ts) stays for everyone this can't answer for:
// supports it lists without crits (their damage isn't why they're played), characters without talent data, fewer than
// five artifacts, no weapon (without its base ATK flat stats look too good), and weights from an imported presets file. The user's own weights always win.

const RULES = { crit: ['critRate', 'critDmg'], floors: ['energyRecharge'] }

function usesDamage(character: GenshinCharacter, worn: Artifact[], table: Record<string, number>): boolean {
  if (worn.length < 5 || !character.weapon || !hasTalentData(character.id) || isSupport(character.id)) return false
  return sameWeights(weightsFromPriority(statPriority(character.id)), table)
}

type Roster = { characters: GenshinCharacter[], artifacts: Artifact[] }

// Before the user's own weights (the Scoring weights modal shows these as the defaults)
export function defaultBuildWeights(character: GenshinCharacter, worn: Artifact[], roster: Roster): Record<string, number> {
  const table = defaultArtifactWeights(character)
  if (!usesDamage(character, worn, table)) return table
  const settings = currentScoringSettings('genshin', character.id, genshinScoringDefaults(character.id, character.constellation))
  const setup = genshinDamageSetup(character, settings, fourPieceSetsOf(worn.map((a) => a.setId))[0], roster)
  const inputs = genshinScoreInputs(character, worn, { kind: 'damage', setup: setup.damageSetup }, setup.teamBuffs, setup.combat)
  return inputs ? weightsFromDamage(inputs.input, table, RULES) : table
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
  return withWeightOverrides('genshin', character.id, inputs ? weightsFromDamage(inputs.input, table, RULES) : table)
}
