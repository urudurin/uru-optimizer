import type { ExtraBuffs } from 'lib/games/shared/extraBuffs'
import { scoringDefaults } from 'lib/games/shared/scoringOverrides'
import {
  keepOverridesFor,
  type TeammateOverrides,
} from 'lib/games/shared/teammateOverrides'
import {
  resolveZzzCombat,
  withExtraHits,
  withStunnedExtraHits,
  type ZzzResolvedCombat,
} from 'lib/games/zzz/damage/combatEffects'
import {
  addAnomalyBonuses,
  AFTERSHOCK_HITS,
  atkShareGroup,
  type DamageSetup,
  DEFAULT_ENEMY,
  defaultRotation,
  type EnemySettings,
  type HitKind,
  REMIELLE_ID,
  type Rotation,
  rotationAnomaly,
  rotationAtLevels,
  rotationFlatHp,
  rotationSkills,
  splitStunned,
  stunnedCount,
  type TeamHit,
  teamHitGroups,
  withFinalDmg,
} from 'lib/games/zzz/damage/damage'
import {
  type DazeEffect,
  type DazeSetup,
  dazeSetup,
} from 'lib/games/zzz/damage/daze'
import type { SquadAgent } from 'lib/games/zzz/data/additionalAbilities'
import { AGENTS } from 'lib/games/zzz/data/agents'
import {
  countedPotential,
  POTENTIAL_SETTING,
} from 'lib/games/zzz/data/awakenedPotential'
import type {
  ActiveConditions,
  AgentData,
  Condition,
} from 'lib/games/zzz/data/dataTypes'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { buildSkillLevels } from 'lib/games/zzz/data/skillLevels'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import { remielleLuminize } from 'lib/games/zzz/optimizer/luminize'
import { mateHitDamage } from 'lib/games/zzz/optimizer/squadMate'
import {
  type ComputeInput,
  computeStats,
  fightingConditions,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import type { ZzzBuffSetting } from 'lib/games/zzz/team/buffs'
import {
  withZzzExtraDebuffs,
  zzzExtraEffects,
} from 'lib/games/zzz/team/extraBuffs'
import { withStandardSquad } from 'lib/games/zzz/team/standardSquad'
import {
  zzzTeamBuffsFor,
  type ZzzTeamResult,
} from 'lib/games/zzz/team/teamBuffs'
import { typicalSquadEffects } from 'lib/games/zzz/team/typicalSquad'
import {
  type Disc,
  ZzzStats,
} from 'lib/games/zzz/types'

// The part of an agent's optimizer settings that sets up rotation damage: the squad, the enemy, the rotation, the kit
// toggles and the combat conditions. Shared by the optimizer page and the Agents page's DPS score.
export type ZzzDamageSettings = {
  conditions: ActiveConditions,
  // Agent ids, and the team buffs' toggles and stack counts (team/teamBuffs.ts)
  teammates: string[],
  // Rank, weapon and 4-piece changes per teammate, for the team buffs only (shared/teammateOverrides.ts)
  teammateOverrides: TeammateOverrides,
  // Buffs typed in by hand, added to every build (shared/extraBuffs.ts)
  extraBuffs: ExtraBuffs,
  // Count a damage dealer's typical squad buffs (team/typicalSquad.ts) while no teammate is picked: on for DPS scores, off in
  // the optimizer. A picked squad replaces them
  typicalSquad: boolean,
  // Teammates on a standard build instead of the saved one (team/standardSquad.ts): on for the DPS score's Default only
  standardTeam: boolean,
  teamSettings: Record<string, ZzzBuffSetting>,
  // The enemy and the rotation, for ranking by damage (damage/damage.ts)
  enemy: EnemySettings,
  rotation: Rotation,
  // Toggles of the agent's own kit effects (damage/combatEffects.ts)
  combatSettings: Record<string, boolean | number>,
}

// The DMG Bonus a kit and gear give in combat
const elementDmgOf = ({ statEffects }: ZzzResolvedCombat) => statEffects.reduce((sum, { stat, value }) => sum + (stat === ZzzStats.ELEMENT_DMG ? value : 0), 0)

// Hits that stack Shadow Harmony: Aftershocks, or Dash Attacks in the agent's rotation
const aftershockOrDash = (id: string) =>
  (AFTERSHOCK_HITS[id]?.length ?? 0) > 0 || Object.entries(defaultRotation(id).counts).some(([key, count]) => key.startsWith('DashAttack') && count > 0)

// The squadmates whose data is loaded, for effects that go by the squad
export const squadAgents = (ids: string[]): SquadAgent[] =>
  ids.flatMap((id) => AGENTS[id] ? [{ id, element: AGENTS[id].element, specialty: AGENTS[id].specialty }] : [])

// What counts as met in combat for the first agent, with the rest as their squad
export const conditionsFor = (ids: string[]): ActiveConditions => ({
  ...fightingConditions(ids.map((id) => ({ id, element: AGENTS[id]?.element, specialty: AGENTS[id]?.specialty }))),
  aftershockOrDash: aftershockOrDash(ids[0]),
})

// The settings with the conditions a changed squad meets; the ones set by hand stay. Also fills in conditions a save from an
// older version doesn't have. All off (the stat screen) stays off
export function withSquadConditions<T extends Pick<ZzzDamageSettings, 'conditions' | 'teammates'>>(
  agentId: string,
  settings: T,
  teammates: string[] = settings.teammates,
): T {
  const before = conditionsFor([agentId, ...settings.teammates])
  const after = settings.conditions.onField ? conditionsFor([agentId, ...teammates]) : statScreenConditions()
  const conditions = { ...after }
  for (const key of Object.keys(after) as Condition[]) {
    const own: boolean | undefined = settings.conditions[key]
    if (own !== undefined && own !== before[key]) conditions[key] = own
    else if (own !== undefined && !settings.conditions.onField) conditions[key] = own
  }
  return { ...settings, teammates, conditions }
}

// An agent's damage settings before any are changed: in combat (fightingConditions), no squad, default enemy and rotation
export function zzzDamageDefaults(agentId: string): ZzzDamageSettings {
  return {
    conditions: conditionsFor([agentId]),
    teammates: [],
    teamSettings: {},
    teammateOverrides: {},
    extraBuffs: {},
    typicalSquad: false,
    standardTeam: false,
    enemy: DEFAULT_ENEMY,
    // The agent's metadata rotation once their data is loaded (data/metadata.ts); the same default rotation
    rotation: AGENTS[agentId] ? zzzMetadata(AGENTS[agentId]).rotation : defaultRotation(agentId),
    combatSettings: {},
  }
}

// The gear the setup counts: the W-Engine and the 4-piece / 2-piece sets every build has (the optimizer's loadout and
// set filters, or the worn ones on the Agents page)
// The Agents page's DPS score Default: the agent's metadata simulation (squad, on standard builds, and rotation), typical squad buffs
// without a squad (shared/scoringOverrides.ts scoringDefaults)
export function zzzScoringDefaults(agentId: string): ZzzDamageSettings {
  const defaults = scoringDefaults(
    { ...zzzDamageDefaults(agentId), typicalSquad: true, standardTeam: true },
    AGENTS[agentId] ? zzzMetadata(AGENTS[agentId]).simulation : undefined,
  )
  return { ...defaults, conditions: conditionsFor([agentId, ...defaults.teammates]) }
}

// coreSkill: another Core Skill level than the build's (the optimizer's setting)
export type ZzzSetupGear = { wEngineId: string, refinement: number, fourPieceSet?: string, twoPieceSet?: string, coreSkill?: number }

// The stun buildup of a build (damage/daze.ts): input in combat, its stat screen for what goes by initial stats
export function zzzDazeOf(input: ComputeInput, effects: DazeEffect[], typedIn?: number): DazeSetup {
  const screen = computeStats({ ...input, conditions: statScreenConditions(), teamEffects: [] }).stats
  return dazeSetup(effects, computeStats(input).stats, screen, input.agent.base.impact, typedIn)
}

// The squad buffs, kit effects and damage setup for an agent with these settings. byDamage: the kit's stat effects
// count (ranking by rotation damage)
export function zzzDamageSetup(
  agent: AgentData,
  settings: ZzzDamageSettings,
  gear: ZzzSetupGear,
  byDamage: boolean,
  roster: { builds: ImportedBuild[], discs: Disc[] },
) {
  const { builds, discs } = withStandardSquad(settings, roster)
  const { teammates, teamSettings, teammateOverrides, extraBuffs, typicalSquad, enemy, rotation, combatSettings } = settings
  const loadout = { wEngineId: gear.wEngineId, refinement: String(gear.refinement) }
  const fourPieceSet = gear.fourPieceSet ?? null
  const twoPieceSet = gear.twoPieceSet ?? null
  // What the squad gives this agent, the same for every build
  const team = { teammates, settings: teamSettings, overrides: keepOverridesFor(teammateOverrides, teammates) }
  const teamResult = zzzTeamBuffsFor(agent.id, team, { builds, discs }, fourPieceSet ?? undefined)
  // No squad, or the Default one while its agents' data hasn't loaded. Buffs typed in by hand replace the typical ones too:
  // they usually stand for a squad
  const noSquad = teammates.length === 0 || (settings.standardTeam && teamResult.missing.length >= teammates.length)
  const assumesSquad = byDamage && typicalSquad && noSquad && !Object.values(extraBuffs).some(Boolean)
  const assumedSquad = assumesSquad ? typicalSquadEffects(agent) : []
  // Gear effects on some hits only: the W-Engine picked for the search and the sets the set filters pick
  const combatGear = {
    wEngineId: loadout.wEngineId,
    refinement: Number(loadout.refinement),
    sets: [
      ...(fourPieceSet ? [{ setId: fourPieceSet, pieces: 4 as const }] : []),
      ...(twoPieceSet && twoPieceSet !== fourPieceSet ? [{ setId: twoPieceSet, pieces: 2 as const }] : []),
    ],
    specialty: agent.specialty,
    element: agent.element,
  }
  const build = builds.find((b) => b.agentId === agent.id)
  const levels = { ...buildSkillLevels(build), ...(gear.coreSkill !== undefined ? { core: gear.coreSkill } : {}) }
  const kitAgainst = (stunned: boolean) =>
    resolveZzzCombat(
      agent.id,
      build?.mindscapeLevel ?? 0,
      combatSettings,
      combatGear,
      stunned,
      squadAgents(teammates),
      levels,
      countedPotential(agent.id, build?.potential, combatSettings[POTENTIAL_SETTING]),
    )
  const kit = kitAgainst(enemy.stunned)
  // Some hits on a stunned enemy (Rotation.stunned): they count what the kit and gear only do against one
  const stunnedKit = !enemy.stunned && splitStunned(rotation).any ? kitAgainst(true) : undefined
  // At the agent's skill levels, with the hits the kit's Mindscapes add; what the breakdown and other squads' setups go by
  const usualRotation = withExtraHits(rotationAtLevels(rotation, levels), kit.extraHits)
  const fullRotation = stunnedKit ? withStunnedExtraHits(usualRotation, kit.extraHits, stunnedKit.extraHits) : usualRotation
  // Additional DMG from the kit and gear that goes by other stats (Dialyn, Big Cylinder), ranking by damage only
  const ownHits = byDamage
    ? kit.ownHits.flatMap(({ key, label, group, count, percent, kind, critRate = 0 }): (TeamHit & { kind?: HitKind })[] => {
      const times = typeof count === 'number' ? count : count.reduce((sum, hit) => sum + (fullRotation.counts[hit] ?? 0), 0)
      if (times === 0) return []
      // As often on a stunned enemy as the hits that set it off, or as the whole rotation's hits when no one skill does
      const from = typeof count === 'number' ? Object.keys(fullRotation.counts) : count
      const total = from.reduce((sum, hit) => sum + (fullRotation.counts[hit] ?? 0), 0)
      const onStunned = stunnedKit && total > 0 ? times * from.reduce((sum, hit) => sum + stunnedCount(fullRotation, hit), 0) / total : 0
      const line = { key, label, group, count: times, kind, critRate, critDmg: 0, ...(onStunned > 0 ? { stunnedShare: onStunned / times } : {}) }
      if ('def' in percent) return [{ ...line, multiplier: times * percent.def, base: 'def' }]
      if ('anomalyProficiency' in percent) return [{ ...line, multiplier: times * percent.anomalyProficiency, base: 'anomalyProficiency' }]
      if ('byImpact' in percent) return [{ ...line, multiplier: times * 100, base: percent.byImpact }]
      const damage = mateHitDamage(percent, agent.id, settings, gear, { builds, discs })
      return damage > 0 ? [{ ...line, multiplier: times * 100, base: damage }] : []
    })
    : []
  // The squad's attributes: Vortex lines, Windswept and Frostbite need a Wind or Ice agent
  const teamElements = [agent.element, ...teammates.map((id) => AGENTS[id]?.element ?? '')]
  // The combat effects and damage setup for a squad's buffs; Teammate set upgrades try them with other teammate sets
  const teamPartsFor = (teamResult: ZzzTeamResult) => {
    // The agent's kit and gear plus what teammates give some hits only (Pulchra's Aftershock DMG)
    // The kit's anomaly bonuses plus the squad's (Remielle's Refringe)
    const partsAgainst = (kit: ZzzResolvedCombat, enemy: EnemySettings) => {
      const anomalyBonus = addAnomalyBonuses(addAnomalyBonuses({}, kit.anomalyBonus), teamResult.anomalyBonus)
      const luminizeFor = agent.id === REMIELLE_ID && byDamage
        ? remielleLuminize({ ...settings, enemy }, gear, { builds, discs }, anomalyBonus.anomaly)
        : undefined
      const kindBonus = { ...kit.kindBonus }
      for (const [kind, value] of Object.entries(teamResult.kindBonus) as [keyof typeof kindBonus, number][]) {
        kindBonus[kind] = (kindBonus[kind] ?? 0) + value
      }
      const extraLines: TeamHit[] = [
        ...teamResult.teamHits,
        ...ownHits.map(({ kind, ...hit }) => ({
          ...hit,
          critRate: hit.critRate + (kind ? kit.kindCritRate[kind] ?? 0 : 0),
          critDmg: kind ? kit.kindCritDmg[kind] ?? 0 : 0,
          dmgBonus: kind ? kindBonus[kind] ?? 0 : 0,
        })),
      ]
      // The rotation and enemy, for ranking by damage; the team's shred counts here
      const setupFor = (lines: Rotation, part: 'all' | 'stunned' | 'rest'): DamageSetup => {
        const skills = rotationSkills(
          agent.id,
          lines,
          kindBonus,
          kit.skillBonus,
          {
            critDmgFromCritDmg: kit.aftershockCritDmg,
            defIgnore: kit.aftershockDefIgnore + teamResult.aftershockDefIgnore,
            critDmg: teamResult.aftershockCritDmg,
          },
          {
            defIgnore: kit.kindDefIgnore,
            critDmg: kit.kindCritDmg,
            critRate: kit.kindCritRate,
            resIgnore: kit.kindResIgnore,
            penRatio: kit.kindPenRatio,
            sheerDmg: kit.kindSheerDmg,
            scale: withFinalDmg(agent.id, kit.hitScale, teamResult.finalDmg),
            add: kit.hitAdd,
            bonusFromStat: kit.skillsFromStat,
            critScale: kit.critScale,
          },
        )
        const hitGroups = [
          ...(skills.hitGroups ?? []),
          ...teamHitGroups(extraLines, lines, part),
          ...(kit.atkShareTwice ? [atkShareGroup(agent.id, lines, kindBonus, kit.skillBonus, kit.atkShareTwice)] : []),
        ]
        return {
          ...skills,
          ...(hitGroups.length > 0 ? { hitGroups } : {}),
          ...(kit.critScaleAt ? { critScaleAt: kit.critScaleAt } : {}),
          ...(kit.veilVulnerabilityCap > 0 ? { veilVulnerabilityCap: kit.veilVulnerabilityCap } : {}),
          scaling: agent.specialty === 'Rupture' ? 'sheer' : agent.specialty === 'Armorer' ? 'sharp' : 'atk',
          lacerationDmg: (agent.lacerationDmg ?? 150) + kit.lacerationBonus + teamResult.lacerationDmg,
          ...(kit.defIgnoreFromStat ? { defIgnoreFromStat: kit.defIgnoreFromStat } : {}),
          flatHp: rotationFlatHp(agent.id, lines, kit.flatHp),
          sheerDmg: kit.sheerDmg + teamResult.sheerDmg,
          sharpDmg: kit.sharpDmg + teamResult.sharpDmg,
          ...rotationAnomaly(agent.id, agent.element, lines, teamElements, anomalyBonus),
          ...(luminizeFor ? { luminize: luminizeFor(lines) } : {}),
          agentLevel: agent.level,
          enemy: {
            ...enemy,
            windswept: !!enemy.windswept && teamElements.includes('Wind'),
            frostbite: !!enemy.frostbite && teamElements.includes('Ice'),
          },
          // The kit and gear's own RES and DEF ignore add to the team's shred
          debuffs: withZzzExtraDebuffs({
            ...teamResult.debuffs,
            defShred: teamResult.debuffs.defShred + kit.defIgnore,
            resShred: teamResult.debuffs.resShred + kit.resIgnore,
            dmgTaken: teamResult.debuffs.dmgTaken + kit.dmgTaken,
            // Stun multiplier bonuses from different agents add up (Nangong Yu's Misstep, Norma's Tech Divide)
            stunBonus: teamResult.debuffs.stunBonus + kit.stunBonus,
            stunAlways: (teamResult.debuffs.stunAlways ?? 0) + kit.stunAlways,
            directDmg: (teamResult.debuffs.directDmg ?? 0) + kit.directDmg,
          }, extraBuffs),
        }
      }
      return { setupFor, extraLines }
    }
    const combatEffects = [...teamResult.effects, ...assumedSquad, ...zzzExtraEffects(extraBuffs), ...(byDamage ? kit.statEffects : [])]
    const usual = partsAgainst(kit, enemy)
    const { extraLines } = usual
    if (!stunnedKit) return { combatEffects, setupFor: (lines: Rotation) => usual.setupFor(lines, 'all'), extraLines }
    // The hits on a stunned enemy get a setup of their own. Of the stats only DMG Bonus differs against one (tested)
    const onStunned = partsAgainst(stunnedKit, { ...enemy, stunned: true })
    const elementDmg = elementDmgOf(stunnedKit) - elementDmgOf(kit)
    const setupFor = (lines: Rotation): DamageSetup => {
      const { rest, stunned, any } = splitStunned(lines)
      if (!any && !extraLines.some((line) => line.stunnedShare && (!lines.only || lines.only === line.key))) return usual.setupFor(lines, 'all')
      return { ...usual.setupFor(rest, 'rest'), stunnedHits: { setup: onStunned.setupFor(stunned, 'stunned'), elementDmg } }
    }
    return { combatEffects, setupFor, extraLines }
  }
  const { combatEffects, setupFor, extraLines } = teamPartsFor(teamResult)
  const damageSetup = setupFor(fullRotation)
  // For the stun buildup (damage/daze.ts): what adds Daze or Impact, and the rotation without the added hits that build none
  const daze = {
    effects: [...kit.daze, ...teamResult.daze],
    rotation: withExtraHits(rotationAtLevels(rotation, levels), kit.extraHits.filter((extra) => !extra.noDaze)),
  }
  return { levels, fullRotation, extraLines, team, teamResult, kit, teamElements, teamPartsFor, combatEffects, setupFor, damageSetup, daze }
}
