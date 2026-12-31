import { hasTalentData } from 'lib/games/genshin/damage/damage'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import {
  isSupport,
  statPriority,
  weightsFromPriority,
} from 'lib/games/genshin/data/statPriorities'
import {
  GENSHIN_SCORE_PARAMS,
  genshinBenchmarkVariants,
  genshinScoreInputs,
} from 'lib/games/genshin/optimizer/analysis'
import {
  genshinDamageSetup,
  genshinRole,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import { defaultArtifactWeights } from 'lib/games/genshin/stats/artifactScore'
import {
  type Artifact,
  ARTIFACT_SLOTS,
  type GenshinCharacter,
} from 'lib/games/genshin/types'
import {
  setupPerSets,
  withoutWornSets,
} from 'lib/games/shared/benchmarkVariants'
import {
  currentScoringSettings,
  sameWeights,
  weightsFromBenchmark,
} from 'lib/games/shared/damageWeights'
import { withWeightOverrides } from 'lib/games/shared/scoreWeights'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'

// Artifact score weights from what each substat adds to the character's rotation damage in the DPS score's benchmark build
// (shared/damageWeights.ts), so a grade doesn't change with the other pieces worn. The fixed table
// (data/statPriorities.ts) stays for everyone this can't answer for: supports it lists without crits (their damage isn't
// why they're played), characters without talent data, no weapon (without its base ATK flat stats look too good), and
// weights from an imported presets file. The user's own weights always win.

const RULES = { crit: ['critRate', 'critDmg'], floors: ['energyRecharge'] }

function usesDamage(character: GenshinCharacter, table: Record<string, number>): boolean {
  if (!character.weapon || !hasTalentData(character.id) || isSupport(character.id)) return false
  return sameWeights(weightsFromPriority(statPriority(character.id)), table)
}

const BLANK: Artifact[] = ARTIFACT_SLOTS.map((slot) => ({
  id: `blank-${slot}`,
  slot,
  setId: '',
  setName: '',
  rarity: 5,
  level: 20,
  main: { stat: 'hp', value: 0 },
  substats: [],
}))

type Roster = { characters: GenshinCharacter[], artifacts: Artifact[] }

// Before the user's own weights (the Scoring weights modal shows these as the defaults)
export function defaultBuildWeights(character: GenshinCharacter, roster: Roster): Record<string, number> {
  const table = defaultArtifactWeights(character)
  if (!usesDamage(character, table)) return table
  const settings = currentScoringSettings('genshin', character.id, genshinScoringDefaults(character.id, character.constellation))
  const setupFor = setupPerSets((pieces: Artifact[]) =>
    genshinDamageSetup(character, settings, fourPieceSetsOf(pieces.map((a) => a.setId).filter(Boolean))[0], roster)
  )
  const variants = withoutWornSets(genshinBenchmarkVariants(BLANK, genshinMetadata(character.id, 0, genshinRole(settings, roster))))
  const setup = setupFor(variants[0])
  const inputs = genshinScoreInputs(character, variants[0], { kind: 'damage', setup: setup.damageSetup }, setup.teamBuffs, setup.combat, variants, setupFor)
  return inputs ? weightsFromBenchmark(inputs.variants, GENSHIN_SCORE_PARAMS.benchmark, table, RULES) : table
}

export function genshinBuildWeights(character: GenshinCharacter, roster: Roster): Record<string, number> {
  return withWeightOverrides('genshin', character.id, defaultBuildWeights(character, roster))
}
