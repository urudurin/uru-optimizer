import {
  type AnomalyBonus,
  anomalyLevelMultiplier,
  damageFactors,
  defMultiplier,
  type Luminize,
  luminizeMultiplier,
  REMIELLE_ID,
  type Rotation,
} from 'lib/games/zzz/damage/damage'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { buildSkillLevels } from 'lib/games/zzz/data/skillLevels'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  type ZzzDamageSettings,
  zzzDamageSetup,
  type ZzzSetupGear,
} from 'lib/games/zzz/optimizer/damageSetup'
import { wornSets } from 'lib/games/zzz/optimizer/discWeights'
import { computeStats } from 'lib/games/zzz/stats/computeStats'
import { resolveBuild } from 'lib/games/zzz/stats/resolveBuild'
import { withOverride } from 'lib/games/zzz/team/teamBuffs'
import type { Disc } from 'lib/games/zzz/types'

// Remielle's Luminize (damage/damage.ts Luminize): how strong her squadmates' anomalies are, from their own builds in the same
// squad and fight, with her buffs on them. The Voidflares count as coming from each Anomaly squadmate equally often.

const SQUAD_ATK = 'remielle-squad-atk'
// Her Additional Ability's ATK by Anomaly agents in the squad, and its most
const ATK_SHARES = [0, 0.06, 0.12, 0.4]
const ATK_SHARE_MAX = 1600
// Core Skill: on Luminize's multiplier per point of Anomaly Proficiency
const BONUS_PER_AP = [0.001, 0.0012, 0.0014, 0.0015, 0.0016, 0.0018, 0.002]

// Without a squad, or while its data hasn't loaded: our own round numbers for an Anomaly squadmate with squad buffs, unverified
const TYPICAL_MATE = { atk: 3200, dmgBonus: 1.8, def: 0.55, anomalyProficiency: 400 }

type Mate = Luminize['squad'][number]

export function remielleLuminize(
  settings: ZzzDamageSettings,
  gear: ZzzSetupGear,
  // With the squadmates' standard builds already on them (team/standardSquad.ts)
  roster: { builds: ImportedBuild[], discs: Disc[] },
  // Bonuses to attribute anomalies in general, hers and the squad's (her W-Engine's)
  bonus: AnomalyBonus = {},
): (rotation: Rotation) => Luminize {
  const own = roster.builds.find((build) => build.agentId === REMIELLE_ID)
  const mindscape = own?.mindscapeLevel ?? 0
  const core = gear.coreSkill ?? buildSkillLevels(own).core
  const dmg = (bonus.dmg ?? 0) / 100
  const buff = 1 + (bonus.buff ?? 0) / 100
  // Mindscape 2: anomalies ignore 15% DEF; Mindscape 1: Luminize ignores 50% RES
  const defIgnore = (bonus.defIgnore ?? 0) + (mindscape >= 2 ? 15 : 0)
  const resIgnore = ((bonus.resIgnore ?? 0) + (mindscape >= 1 ? 50 : 0)) / 100

  const mateOf = (id: string): Mate | undefined => {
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
        teammates: [REMIELLE_ID, ...settings.teammates.filter((mate) => mate !== id)],
        // Her ATK share is added for each of her builds instead
        teamSettings: { ...settings.teamSettings, [`${REMIELLE_ID}:${SQUAD_ATK}`]: false },
        teammateOverrides: {
          ...settings.teammateOverrides,
          [REMIELLE_ID]: { weaponId: gear.wEngineId || undefined, refinement: gear.refinement, fourPiece: gear.fourPieceSet },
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
    const { stats } = computeStats({ ...resolved.build, conditions: settings.conditions, teamEffects: combatEffects })
    const f = damageFactors(stats, damageSetup)
    return {
      atk: stats.atk,
      factor: (f.dmgBonus + dmg) * buff * defMultiplier(stats, damageSetup, defIgnore) * (f.res + resIgnore) * f.dmgTaken * f.stun
        * stats.anomalyProficiency / 100 * anomalyLevelMultiplier(damageSetup.agentLevel),
      weight: 1,
    }
  }

  const anomaly = settings.teammates.filter((id) => AGENTS[id]?.specialty === 'Anomaly')
  const mates = (anomaly.length > 0 ? anomaly : settings.teammates).flatMap((id) => mateOf(id) ?? [])
  const { atk, dmgBonus, def, anomalyProficiency } = TYPICAL_MATE
  const squad: Mate[] = mates.length > 0
    ? mates.map((mate) => ({ ...mate, weight: 1 / mates.length }))
    : [{
      atk,
      factor: (dmgBonus + dmg) * buff * def * (1 - settings.enemy.res / 100 + resIgnore) * anomalyProficiency / 100 * anomalyLevelMultiplier(60),
      weight: 1,
    }]
  // Three Anomaly agents, as her kit's own switch says
  const count = Math.min(3, Math.max(0, Number(settings.combatSettings[SQUAD_ATK] ?? 3)))
  return (rotation) => ({
    multiplier: luminizeMultiplier(rotation, mindscape),
    squad,
    atkShare: ATK_SHARES[count] ?? 0,
    atkShareMax: ATK_SHARE_MAX,
    refringe: (count >= 3 ? 0.1 : 0) + (mindscape >= 2 ? 0.2 : 0),
    refringePerAp: 0.0002,
    bonus: mindscape >= 4 ? 0.12 : 0,
    bonusPerAp: BONUS_PER_AP[core] ?? 0.002,
  })
}
