import {
  keepOverridesFor,
  type TeammateOverrides,
} from 'lib/games/shared/teammateOverrides'
import { setsAfterSwap } from 'lib/games/shared/teammateUpgrades'
import { rotationDamage } from 'lib/games/zzz/damage/damage'
import type { ActiveConditions } from 'lib/games/zzz/data/dataTypes'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  type ZzzDamageSettings,
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import { wornSets } from 'lib/games/zzz/optimizer/discWeights'
import { computeStats } from 'lib/games/zzz/stats/computeStats'
import { resolveBuild } from 'lib/games/zzz/stats/resolveBuild'
import { withStandardSquad } from 'lib/games/zzz/team/standardSquad'
import { withOverride } from 'lib/games/zzz/team/teamBuffs'
import type { Disc } from 'lib/games/zzz/types'

const FIGHTING: ActiveConditions = { onField: true, inEtherVeil: true, veilTriggered: true, freezeOrShatter: true, quickAssist: false }

// What a teammate's own damage gains or loses in another 4-piece (Teammate set upgrades): their worn discs as if they were of
// that set, with their default rotation in this squad. Their gear's conditions count as
// met (on the field, in an Ether Veil, after Freeze), like the set lists assume, except that they swap in without a Quick Assist: those
// are for the agent they buff (Astral Voice). Not known without their W-Engine and six discs. The third agent's damage isn't counted
export function zzzTeammateChange(
  agentId: string,
  settings: Pick<ZzzDamageSettings, 'teammates' | 'enemy' | 'standardTeam'> & { teammateOverrides: TeammateOverrides },
  saved: { builds: ImportedBuild[], discs: Disc[] },
): (id: string, setId: string) => number | undefined {
  const { builds, discs } = withStandardSquad(settings, saved)
  return (id, setId) => {
    const saved = builds.find((b) => b.agentId === id)
    if (!saved) return undefined
    const override = settings.teammateOverrides[id]
    const mate = withOverride(saved, override)
    const resolved = resolveBuild(mate, discs)
    if (!resolved.ok || !resolved.build.wEngine || resolved.build.discs.length < 6) return undefined
    const { agent, wEngine, wEngineRefinement, coreSkillLevel, discs: worn } = resolved.build
    const teammates = [agentId, ...settings.teammates.filter((other) => other !== id)]
    const setup: ZzzDamageSettings = {
      ...zzzScoringDefaults(id),
      // Already on the squadmates above; the scored agent keeps their own build
      standardTeam: false,
      conditions: FIGHTING,
      teammates,
      teammateOverrides: keepOverridesFor(settings.teammateOverrides, teammates),
      enemy: settings.enemy,
    }
    const roster = { builds: builds.map((b) => (b === saved ? mate : b)), discs }
    const damage = (pieces: Disc[]) => {
      const gear = { wEngineId: mate.wEngineId ?? '', refinement: wEngineRefinement, ...wornSets(pieces) }
      const own = zzzDamageSetup(agent, setup, gear, true, roster)
      const stats =
        computeStats({ agent, wEngine, wEngineRefinement, coreSkillLevel, conditions: FIGHTING, teamEffects: own.combatEffects, discs: pieces }).stats
      return rotationDamage(stats, own.damageSetup)
    }
    const wearing = (set: string) => {
      const sets = setsAfterSwap(worn.map((disc) => disc.setId), set)
      return worn.map((disc, i) => ({ ...disc, setId: sets[i] }))
    }
    return damage(wearing(setId)) - damage(override?.fourPiece ? wearing(override.fourPiece) : worn)
  }
}
