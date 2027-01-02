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
import {
  defaultEnergyRegen,
  energyRegenNeed,
} from 'lib/games/wuwa/damage/energy'
import { modeInUse } from 'lib/games/wuwa/damage/rotationModes'
import { setEffectStarts } from 'lib/games/wuwa/damage/setTriggers'
import { resolveWuwaWeaponEffects } from 'lib/games/wuwa/damage/weaponEffects'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import { ECHO_DEFINITIONS } from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import {
  type EchoTarget,
  type MainEcho,
  scoreStats,
  withFullSets,
} from 'lib/games/wuwa/optimizer/echoOptimizer'
import {
  computeWuwaStats,
  prepareWuwaCharacter,
} from 'lib/games/wuwa/stats/computeStats'
import type { WuwaBuffSetting } from 'lib/games/wuwa/team/buffs'
import {
  ownEchoBuff,
  ownEchoShare,
} from 'lib/games/wuwa/team/echoBuffs'
import {
  withWuwaExtraBuffs,
  wuwaExtraEnemy,
} from 'lib/games/wuwa/team/extraBuffs'
import { withStandardTeam } from 'lib/games/wuwa/team/standardTeammates'
import {
  wuwaTeamBuffsFor,
  type WuwaTeamResult,
} from 'lib/games/wuwa/team/teamBuffs'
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

// What the main echo gives its wearer: its main-slot stats, its buffs after the Echo Skill, and their share of what it gives the team (team/echoBuffs.ts)
function ownMainEcho(echoId: string | undefined, charId: string, { applied }: WuwaTeamResult, setStarts: ReturnType<typeof setEffectStarts>) {
  const own = mainEchoBonus(echoId, charId)
  const stats = { ...own.stats }
  const given = applied.filter((entry) => entry.counted).map((entry) => entry.buff.id)
  const buffs = [
    ownEchoBuff(echoId, { charId, triggers: (setEffect) => setStarts[setEffect] !== false }),
    ownEchoShare(echoId, CHARACTER_INFO[charId]?.element ?? undefined, given),
  ]
  for (const [stat, value] of buffs.flatMap((buff) => Object.entries(buff))) stats[stat] = (stats[stat] ?? 0) + value
  return { ...own, stats }
}

export function wuwaDamageSetup(
  character: CharacterState,
  settings: WuwaDamageSettings,
  shownSets: string[],
  mainEchoId: string | undefined,
  byDamage: boolean,
  roster: { characters: CharacterState[], echoes: Echo[] },
) {
  const { characters, echoes } = withStandardTeam(settings, roster, character.charId)
  const { teammates, teamSettings, teammateOverrides, extraBuffs, enemy, rotation, combatSettings } = settings
  const teamOverrides = keepOverridesFor(teammateOverrides, teammates)
  const teamResult = wuwaTeamBuffsFor(character, { teammates, settings: teamSettings, overrides: teamOverrides }, { characters, echoes })
  // The Resonator's own kit effects, counted only when ranking by rotation damage
  const kit = resolveWuwaCombat(character.charId, character.sequence, combatSettings, teammates)
  // What their own weapon does in combat, without what a teammate's gives already
  const weapon = resolveWuwaWeaponEffects(character, combatSettings, teammates, teamResult.applied)
  // The main echo's main-slot buff counts like the kit's
  // Which set effects they can set off, the same for the main echoes with such a condition
  const setStarts = setEffectStarts(character.charId, teammates, modeInUse(character.charId, settings))
  const mainEcho = ownMainEcho(mainEchoId, character.charId, teamResult, setStarts)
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
  const setEffects = resolveWuwaSetEffects(
    shownSets,
    character.sequence,
    combatSettings,
    teamResult.sharedSets,
    setStarts,
  )
  const fullSetBonus = byDamage ? setEffects.bonusBySet : undefined
  const damageSetup = {
    charId: character.charId,
    characterLevel: character.level,
    rotation,
    energyNeed: energyRegenNeed(character.charId, rotation, teammates, shownSets),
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
  // The need without a typed target, for the Rotation card
  const energyDefault = defaultEnergyRegen(character.charId, rotation, teammates, shownSets)
  return { energyDefault, teamResult, kit, weapon, mainEcho, setStarts, teamBonus, combatBonus, setEffects, fullSetBonus, damageSetup }
}

export type WuwaSetup = ReturnType<typeof wuwaDamageSetup>

// The same setup (by damage) with another echo in the main slot, or none
function withMainEcho(setup: WuwaSetup, charId: string, echoId: string | undefined): WuwaSetup {
  const next = ownMainEcho(echoId, charId, setup.teamResult, setup.setStarts)
  const combatBonus = { ...setup.combatBonus }
  const swap = (stats: Partial<Record<string, number>>, sign: number) => {
    for (const [stat, value] of Object.entries(stats) as [keyof typeof combatBonus, number][]) combatBonus[stat] = (combatBonus[stat] ?? 0) + sign * value
  }
  swap(setup.mainEcho.stats, -1)
  swap(next.stats, 1)
  return {
    ...setup,
    mainEcho: next,
    combatBonus,
    damageSetup: {
      ...setup.damageSetup,
      typeBonus: { echo: next.echoDmg + setup.teamResult.echoDmg },
      coordinatedDmg: next.coordinatedDmg,
    },
  }
}

// Its DMG ends once the wearer is hit 3 times, so neither the benchmark nor the search picks it for anyone
const ONLY_WHEN_WORN = /bell-borne-geochelone$/

// The setup for a loadout the search found or one being simulated: its first echo in the main slot
export function wuwaSetupWithMain(setup: WuwaSetup, charId: string, echoes: Echo[], wornMain: string | undefined): WuwaSetup {
  const main = echoes[0]?.defId
  return withMainEcho(setup, charId, main && ONLY_WHEN_WORN.test(main) && main !== wornMain ? undefined : main)
}

// For the search to choose the main echo itself (echoOptimizer.ts mainEchoes): the setup without one, and what each of these
// echoes gives in the main slot
export function wuwaMainEchoes(charId: string, setup: WuwaSetup, echoes: Echo[], wornMain: string | undefined) {
  const mainEchoes: Record<string, MainEcho> = {}
  for (const id of new Set(echoes.map((echo) => echo.defId))) {
    if (ONLY_WHEN_WORN.test(id) && id !== wornMain) continue
    const { stats, echoDmg, coordinatedDmg } = ownMainEcho(id, charId, setup.teamResult, setup.setStarts)
    if (Object.keys(stats).length > 0 || echoDmg > 0 || coordinatedDmg > 0) mainEchoes[id] = { stats, echoDmg, coordinatedDmg }
  }
  const { combatBonus, damageSetup } = withMainEcho(setup, charId, undefined)
  return { mainEchoes, teamBonus: combatBonus, target: { kind: 'damage' as const, setup: damageSetup } }
}

// What the benchmark's builds are scored with (analysis.ts WuwaBenchmarkFor): the worn setup, with whichever 4-cost echo of
// the build's own sets does the most in the main slot, or the worn one when that is better. A weak main echo on the wearer
// lowers the score and not the bar. A rotation that names its own echo keeps it
export function wuwaBenchmarkFor(character: CharacterState, setup: WuwaSetup, rotationEcho: string | undefined, wornMain: string | undefined) {
  const picked = new Map<string, { id: string | undefined, target: EchoTarget & { kind: 'damage' }, combatBonus: WuwaSetup['combatBonus'] }>()
  return (pieces: Echo[]) => {
    const sets = [...new Set(pieces.map((echo) => echo.setId))].sort()
    const key = sets.join()
    let best = picked.get(key)
    if (!best) {
      best = { id: rotationEcho ?? wornMain, target: { kind: 'damage', setup: setup.damageSetup }, combatBonus: setup.combatBonus }
      const damageOf = (option: NonNullable<typeof best>) =>
        scoreStats(computeWuwaStats(character, pieces, withFullSets(option.combatBonus, pieces, setup.fullSetBonus)).stats, option.target)
      let most = damageOf(best)
      const seen = new Set<string>()
      for (const [id, echo] of rotationEcho ? [] : Object.entries(ECHO_DEFINITIONS)) {
        if (echo.cost !== 4 || !echo.setIds.some((setId) => sets.includes(setId)) || ONLY_WHEN_WORN.test(id)) continue
        const bonus = JSON.stringify(ownMainEcho(id, character.charId, setup.teamResult, setup.setStarts))
        if (seen.has(bonus)) continue
        seen.add(bonus)
        const next = withMainEcho(setup, character.charId, id)
        const option = { id, target: { kind: 'damage' as const, setup: next.damageSetup }, combatBonus: next.combatBonus }
        const damage = damageOf(option)
        if (damage > most * (1 + 1e-9)) [best, most] = [option, damage]
      }
      picked.set(key, best)
    }
    return { mainEcho: best.id, target: best.target, bonus: withFullSets(best.combatBonus, pieces, setup.fullSetBonus) }
  }
}
