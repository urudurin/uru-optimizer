import type { ExtraBuffs } from 'lib/games/shared/extraBuffs'
import { scoringDefaults } from 'lib/games/shared/scoringOverrides'
import {
  keepOverridesFor,
  type TeammateOverrides,
} from 'lib/games/shared/teammateOverrides'
import {
  resolveWuwaCombat,
  resolveWuwaSetEffects,
} from 'lib/games/wuwa/damage/combatEffects'
import {
  DEFAULT_ENEMY,
  type EnemySettings,
  mainEchoBonus,
  type Rotation,
} from 'lib/games/wuwa/damage/damage'
import { energyRegenNeed } from 'lib/games/wuwa/damage/energy'
import { setEffectStarts } from 'lib/games/wuwa/damage/setTriggers'
import { resolveWuwaWeaponEffects } from 'lib/games/wuwa/damage/weaponEffects'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { prepareWuwaCharacter } from 'lib/games/wuwa/stats/computeStats'
import type { WuwaBuffSetting } from 'lib/games/wuwa/team/buffs'
import {
  withWuwaExtraBuffs,
  wuwaExtraEnemy,
} from 'lib/games/wuwa/team/extraBuffs'
import { withStandardTeam } from 'lib/games/wuwa/team/standardTeammates'
import { wuwaTeamBuffsFor } from 'lib/games/wuwa/team/teamBuffs'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'

// The part of a Resonator's optimizer settings that sets up rotation damage: the team, the enemy, the rotation and the
// effect toggles. Shared by the optimizer page and the Resonators page's DPS score.
export type WuwaDamageSettings = {
  // Character ids, and the team buffs' toggles and stack counts (team/teamBuffs.ts)
  teammates: string[],
  // Rank, weapon and 4-piece changes per teammate, for the team buffs only (shared/teammateOverrides.ts)
  teammateOverrides: TeammateOverrides,
  // Buffs typed in by hand, added to every build (shared/extraBuffs.ts)
  extraBuffs: ExtraBuffs,
  // Teammates on a standard build instead of the saved one (team/standardTeammates.ts): on for the DPS score's Default only
  standardTeam: boolean,
  teamSettings: Record<string, WuwaBuffSetting>,
  // The rotation damage target (damage/damage.ts): the enemy and the rotation
  enemy: EnemySettings,
  rotation: Rotation,
  // Toggles of the Resonator's own kit effects (damage/combatEffects.ts), weapon and full sets
  combatSettings: Record<string, boolean | number>,
}

// A Resonator's damage settings before any are changed: no team, the default enemy and rotation
export function wuwaDamageDefaults(charId: string): WuwaDamageSettings {
  return {
    teammates: [],
    teamSettings: {},
    teammateOverrides: {},
    extraBuffs: {},
    standardTeam: false,
    enemy: DEFAULT_ENEMY,
    rotation: wuwaMetadata(charId).rotation,
    combatSettings: {},
  }
}

// The team buffs, kit and main-echo effects, full-set effects and damage setup for a Resonator with these settings.
// shownSets: the full sets whose effects are worked out (setEffects.bonusBySet); mainEchoId: the main echo's id;
// byDamage: the kit, main-echo and set bonuses count (ranking by rotation damage)
// The Resonators page's DPS score Default: the Resonator's metadata simulation (team, on standard builds, and
// rotation), the kit alone without one (shared/scoringOverrides.ts scoringDefaults)
export function wuwaScoringDefaults(charId: string): WuwaDamageSettings {
  return scoringDefaults({ ...wuwaDamageDefaults(charId), standardTeam: true }, wuwaMetadata(charId).simulation)
}

export function wuwaDamageSetup(
  character: CharacterState,
  settings: WuwaDamageSettings,
  shownSets: string[],
  mainEchoId: string | undefined,
  byDamage: boolean,
  roster: { characters: CharacterState[], echoes: Echo[] },
) {
  const { characters, echoes } = withStandardTeam(settings, roster)
  const { teammates, teamSettings, teammateOverrides, extraBuffs, enemy, rotation, combatSettings } = settings
  const teamOverrides = keepOverridesFor(teammateOverrides, teammates)
  const teamResult = wuwaTeamBuffsFor(character, { teammates, settings: teamSettings, overrides: teamOverrides }, { characters, echoes })
  // The Resonator's own kit effects, counted only when ranking by rotation damage
  const kit = resolveWuwaCombat(character.charId, character.sequence, combatSettings, teammates)
  // What their own weapon does in combat, without what a teammate's gives already
  const weapon = resolveWuwaWeaponEffects(character, combatSettings, teammates, teamResult.applied)
  // The main echo's main-slot buff counts like the kit's
  const mainEcho = mainEchoBonus(mainEchoId, character.charId)
  // The team's bonus with the extra buffs, for every target; kit, weapon and main-echo buffs join it when ranking by damage
  const teamBonus = withWuwaExtraBuffs(teamResult.bonus, extraBuffs, CHARACTER_INFO[character.charId]?.element ?? undefined)
  const extraEnemy = wuwaExtraEnemy(extraBuffs)
  const combatBonus = { ...teamBonus }
  if (byDamage) {
    const ownBonuses = [kit.bonus, weapon.bonus, mainEcho.stats].flatMap((bonus) => Object.entries(bonus))
    for (const [stat, value] of ownBonuses as [keyof typeof combatBonus, number][]) {
      combatBonus[stat] = (combatBonus[stat] ?? 0) + value
    }
  }
  const setEffects = resolveWuwaSetEffects(shownSets, character.sequence, combatSettings, teamResult.sharedSets, setEffectStarts(character.charId, teammates))
  const fullSetBonus = byDamage ? setEffects.bonusBySet : undefined
  const damageSetup = {
    charId: character.charId,
    characterLevel: character.level,
    rotation,
    energyNeed: energyRegenNeed(character.charId, rotation, teammates),
    enemy: {
      ...enemy,
      defIgnore: enemy.defIgnore + kit.defIgnore + weapon.defIgnore + teamResult.defIgnore + extraEnemy.defIgnore,
      resShred: enemy.resShred + kit.resShred + weapon.resShred + teamResult.resShred + extraEnemy.resShred,
    },
    element: CHARACTER_INFO[character.charId]?.element ?? undefined,
    // The kit's, the weapon's and the team's DMG Amplified add up per kind
    amplify: Object.fromEntries(
      [...new Set([...Object.keys(kit.amplify), ...Object.keys(weapon.amplify), ...Object.keys(teamResult.amplify), ...(extraEnemy.amplify ? ['all'] : [])])]
        .map((kind) => [
          kind,
          (kit.amplify[kind as keyof typeof kit.amplify] ?? 0) + (weapon.amplify[kind as keyof typeof weapon.amplify] ?? 0)
          + (teamResult.amplify[kind as keyof typeof teamResult.amplify] ?? 0)
          + (kind === 'all' ? extraEnemy.amplify : 0),
        ]),
    ),
    typeBonus: { echo: mainEcho.echoDmg + teamResult.echoDmg },
    coordinatedDmg: mainEcho.coordinatedDmg,
    lineScale: kit.lineScale,
    retype: kit.retype,
    lineBuffs: [
      ...kit.lineBuffs,
      ...weapon.lineBuffs,
      ...(teamResult.echoCritDmg > 0 ? [{ types: ['echo' as const], critDmg: teamResult.echoCritDmg }] : []),
    ],
    statsFromStats: kit.statsFromStats,
    extraHits: kit.extraHits,
    extraCasts: kit.extraCasts,
    tuneBreakBoost: kit.tuneBreakBoost + teamResult.tuneBreakBoost + extraEnemy.tuneBreakBoost,
    tuneStrain: kit.tuneStrain,
    amplifyPerBoost: kit.amplifyPerBoost,
    baseAtk: prepareWuwaCharacter(character).baseAtk,
  }
  return { teamResult, kit, weapon, mainEcho, teamBonus, combatBonus, setEffects, fullSetBonus, damageSetup }
}
