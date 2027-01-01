import type { DamageSetup } from 'lib/games/zzz/damage/damage'
import { abilityMet } from 'lib/games/zzz/data/additionalAbilities'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  squadAgents,
  type ZzzDamageSettings,
  zzzDamageSetup,
  type ZzzSetupGear,
} from 'lib/games/zzz/optimizer/damageSetup'
import { wornSets } from 'lib/games/zzz/optimizer/discWeights'
import {
  computeStats,
  type FinalStats,
} from 'lib/games/zzz/stats/computeStats'
import { resolveBuild } from 'lib/games/zzz/stats/resolveBuild'
import { withOverride } from 'lib/games/zzz/team/teamBuffs'
import type { Disc } from 'lib/games/zzz/types'

// A squadmate's stats in combat, for damage that goes by them (Remielle's Luminize, Dialyn's additional DMG): their own build in the
// same squad and fight, with the squad's buffs on them

// An Attack or Anomaly squadmate with squad buffs, without a squad or while its data hasn't loaded: our own round numbers, unverified
export const TYPICAL_ATK = 3200
const TYPICAL_SHEER_FORCE = 3000

type Roster = { builds: ImportedBuild[], discs: Disc[] }

export function zzzSquadMate(
  id: string,
  // The agent the damage is worked out for, with the gear it's worked out with
  receiverId: string,
  settings: ZzzDamageSettings,
  gear: ZzzSetupGear,
  // With the squadmates' standard builds already on them (team/standardSquad.ts)
  roster: Roster,
  teamSettings: ZzzDamageSettings['teamSettings'] = {},
): { stats: FinalStats, damageSetup: DamageSetup } | undefined {
  const saved = roster.builds.find((build) => build.agentId === id)
  const agent = AGENTS[id]
  if (!saved || !agent) return undefined
  const build = withOverride(saved, settings.teammateOverrides[id])
  const resolved = resolveBuild(build, roster.discs)
  if (!resolved.ok || !build.wEngineId) return undefined
  const { combatEffects, damageSetup } = zzzDamageSetup(
    agent,
    {
      ...settings,
      teammates: [receiverId, ...settings.teammates.filter((mate) => mate !== id)],
      teamSettings: { ...settings.teamSettings, ...teamSettings },
      teammateOverrides: {
        ...settings.teammateOverrides,
        [receiverId]: { weaponId: gear.wEngineId || undefined, refinement: gear.refinement, fourPiece: gear.fourPieceSet },
      },
      extraBuffs: {},
      typicalSquad: false,
      standardTeam: false,
      rotation: { counts: {}, skillLevel: settings.rotation.skillLevel },
      combatSettings: {},
    },
    { wEngineId: build.wEngineId, refinement: build.wEngineRefinement ?? 1, ...wornSets(resolved.build.discs) },
    true,
    { builds: roster.builds.map((other) => (other.agentId === id ? build : other)), discs: roster.discs },
  )
  // Their own Additional Ability, not the receiver's
  const mates = [receiverId, ...settings.teammates.filter((mate) => mate !== id)]
  const conditions = { ...settings.conditions, squadAbility: settings.conditions.onField && abilityMet(id, squadAgents(mates)) }
  const { stats } = computeStats({ ...resolved.build, conditions, teamEffects: combatEffects })
  return { stats, damageSetup }
}

// What additional DMG from the previous squad member's stats deals per hit (Dialyn): percent of an Attack agent's ATK or a Rupture
// agent's Sheer Force. The page doesn't know the squad's order: the first squadmate who qualifies counts as the one before
export function mateHitDamage(
  percent: { attack: number, rupture: number },
  receiverId: string,
  settings: ZzzDamageSettings,
  gear: ZzzSetupGear,
  roster: Roster,
): number {
  const { teammates } = settings
  const id = teammates.find((mate) => ['Attack', 'Rupture'].includes(AGENTS[mate]?.specialty))
  if (!id) return teammates.some((mate) => AGENTS[mate]) ? 0 : TYPICAL_ATK * percent.attack / 100
  const stats = zzzSquadMate(id, receiverId, settings, gear, roster)?.stats
  return AGENTS[id].specialty === 'Rupture'
    ? (stats?.sheerForce ?? TYPICAL_SHEER_FORCE) * percent.rupture / 100
    : (stats?.atk ?? TYPICAL_ATK) * percent.attack / 100
}
