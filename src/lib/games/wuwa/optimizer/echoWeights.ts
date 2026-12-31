import { withoutWornSets } from 'lib/games/shared/benchmarkVariants'
import {
  currentScoringSettings,
  sameWeights,
  weightsFromBenchmark,
} from 'lib/games/shared/damageWeights'
import { withWeightOverrides } from 'lib/games/shared/scoreWeights'
import { hasSkillData } from 'lib/games/wuwa/damage/damage'
import { SONATA_SETS } from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import {
  isSupport,
  statPriority,
  weightsFromPriority,
} from 'lib/games/wuwa/data/statPriorities'
import {
  WUWA_SCORE_PARAMS,
  wuwaBenchmarkVariants,
  wuwaScoreInputs,
} from 'lib/games/wuwa/optimizer/analysis'
import {
  wuwaBenchmarkFor,
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { setPieceCounts } from 'lib/games/wuwa/stats/computeStats'
import { defaultEchoWeights } from 'lib/games/wuwa/stats/echoScore'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'

// Echo score weights from rotation damage in the DPS score's benchmark loadout (shared/damageWeights.ts), so a grade doesn't
// change with the other echoes worn. The fixed table (data/statPriorities.ts) stays for supports it lists without crits,
// Resonators without skill data, no weapon (a scan doesn't list them; without its base ATK, flat ATK looks better than ATK%) and weights from an imported presets file

const RULES = { crit: ['critRate', 'critDmg'], floors: ['energyRegen'] }

type Roster = { characters: CharacterState[], echoes: Echo[] }

// The Sonata sets these echoes complete
export function completeSonataSets(echoes: Echo[]): string[] {
  return [...setPieceCounts(echoes)].filter(([id, count]) => count >= (SONATA_SETS[id]?.fullPieces ?? 5)).map(([id]) => id)
}

function usesDamage(character: CharacterState, table: Record<string, number>): boolean {
  return character.weaponId !== undefined && hasSkillData(character.charId) && !isSupport(character.charId)
    && sameWeights(weightsFromPriority(statPriority(character.charId)), table)
}

// Before the user's own weights (the Scoring weights modal shows these as the defaults)
export function defaultBuildEchoWeights(character: CharacterState, roster: Roster): Record<string, number> {
  const table = defaultEchoWeights(character)
  if (!usesDamage(character, table)) return table
  const settings = currentScoringSettings('wuwa', character.charId, wuwaScoringDefaults(character.charId))
  const rotationEcho = settings.rotation.echo?.id
  const setup = wuwaDamageSetup(character, settings, [], rotationEcho, true, roster)
  const variants = withoutWornSets(wuwaBenchmarkVariants([], wuwaMetadata(character.charId)))
  const inputs = wuwaScoreInputs(
    character,
    variants[0],
    { kind: 'damage', setup: setup.damageSetup },
    {},
    variants,
    undefined,
    wuwaBenchmarkFor(character, setup, rotationEcho, undefined),
  )
  return inputs ? weightsFromBenchmark(inputs.variants, WUWA_SCORE_PARAMS.benchmark, table, RULES) : table
}

export function wuwaBuildWeights(character: CharacterState, roster: Roster): Record<string, number> {
  return withWeightOverrides('wuwa', character.charId, defaultBuildEchoWeights(character, roster))
}
