import {
  currentScoringSettings,
  sameWeights,
  weightsFromDamage,
} from 'lib/games/shared/damageWeights'
import { withWeightOverrides } from 'lib/games/shared/scoreWeights'
import { hasSkillData } from 'lib/games/wuwa/damage/damage'
import { SONATA_SETS } from 'lib/games/wuwa/data/gameData'
import {
  statPriority,
  weightsFromPriority,
} from 'lib/games/wuwa/data/statPriorities'
import { wuwaScoreInputs } from 'lib/games/wuwa/optimizer/analysis'
import {
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import {
  type EchoTarget,
  withFullSets,
} from 'lib/games/wuwa/optimizer/echoOptimizer'
import {
  type Bonus,
  setPieceCounts,
} from 'lib/games/wuwa/stats/computeStats'
import { defaultEchoWeights } from 'lib/games/wuwa/stats/echoScore'
import {
  type CharacterState,
  type Echo,
  MAX_LOADOUT_COST,
  MAX_LOADOUT_ECHOES,
} from 'lib/games/wuwa/types'

// Echo score weights from rotation damage in the worn loadout (shared/damageWeights.ts). The fixed table
// (data/statPriorities.ts) stays for supports it lists without crits, Resonators without skill data, unfinished loadouts,
// no weapon (a scan doesn't list them; without its base ATK, flat ATK looks better than ATK%) and weights from an imported presets file

const RULES = { crit: ['critRate', 'critDmg'], floors: ['energyRegen'] }

type Roster = { characters: CharacterState[], echoes: Echo[] }

// The Sonata sets these echoes complete
export function completeSonataSets(echoes: Echo[]): string[] {
  return [...setPieceCounts(echoes)].filter(([id, count]) => count >= (SONATA_SETS[id]?.fullPieces ?? 5)).map(([id]) => id)
}

function usesDamage(character: CharacterState, worn: Echo[], table: Record<string, number>): boolean {
  const full = worn.length >= MAX_LOADOUT_ECHOES || worn.reduce((sum, echo) => sum + echo.cost, 0) >= MAX_LOADOUT_COST
  const priority = statPriority(character.charId)
  return full && character.weaponId !== undefined && hasSkillData(character.charId) && priority.crit && sameWeights(weightsFromPriority(priority), table)
}

// Before the user's own weights (the Scoring weights modal shows these as the defaults)
export function defaultBuildEchoWeights(character: CharacterState, worn: Echo[], roster: Roster): Record<string, number> {
  const table = defaultEchoWeights(character)
  if (!usesDamage(character, worn, table)) return table
  const settings = currentScoringSettings('wuwa', character.charId, wuwaScoringDefaults(character.charId))
  const setup = wuwaDamageSetup(character, settings, completeSonataSets(worn), settings.rotation.echo?.id ?? worn[0]?.defId, true, roster)
  const inputs = wuwaScoreInputs(character, worn, { kind: 'damage', setup: setup.damageSetup }, withFullSets(setup.combatBonus, worn, setup.fullSetBonus))
  return inputs ? weightsFromDamage(inputs.input, table, RULES) : table
}

export function wuwaBuildWeights(character: CharacterState, worn: Echo[], roster: Roster): Record<string, number> {
  return withWeightOverrides('wuwa', character.charId, defaultBuildEchoWeights(character, worn, roster))
}

// The same for a loadout in the optimizer, with the team, enemy and rotation set there; the table for other ranks
export function wuwaTargetWeights(character: CharacterState, echoes: Echo[], target: EchoTarget, bonus: Bonus): Record<string, number> {
  const table = defaultEchoWeights(character)
  const inputs = usesDamage(character, echoes, table) ? wuwaScoreInputs(character, echoes, target, bonus) : undefined
  return withWeightOverrides('wuwa', character.charId, inputs ? weightsFromDamage(inputs.input, table, RULES) : table)
}
