import {
  type CombatSetup,
  resolveCombat,
  setCountsOf,
} from 'lib/games/genshin/damage/combatEffects'
import {
  DEFAULT_ENEMY,
  type EnemySettings,
  hexereiCount,
  joinHitFlats,
  partyElement,
  type Rotation,
  rotationTalents,
  type SpecialKind,
  stellarContribution,
  teamReactions,
} from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import {
  energyRechargeNeed,
  partyWeapons,
} from 'lib/games/genshin/damage/energy'
import {
  genshinMetadata,
  type GenshinRole,
  usuallyOnField,
} from 'lib/games/genshin/data/metadata'
import type { BuffSetting } from 'lib/games/genshin/team/buffs'
import {
  withGenshinExtraBuffs,
  withGenshinExtraDebuffs,
} from 'lib/games/genshin/team/extraBuffs'
import {
  type StandardTeamSettings,
  withStandardTeam,
} from 'lib/games/genshin/team/standardTeammates'
import {
  type TeamBuffResult,
  teamBuffsFor,
  teamFourPieces,
} from 'lib/games/genshin/team/teamBuffs'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import type { ExtraBuffs } from 'lib/games/shared/extraBuffs'
import { scoringDefaults } from 'lib/games/shared/scoringOverrides'
import {
  keepOverridesFor,
  type TeammateOverrides,
} from 'lib/games/shared/teammateOverrides'

// The part of a character's optimizer settings that sets up rotation damage: the team, the enemy, the rotation and the
// effect toggles. Shared by the optimizer page and the Characters page's DPS score, so both score the same way.
export type GenshinDamageSettings = {
  // The team (team/teamBuffs.ts): teammate ids, whether this character is on the field, buff toggles
  teammates: string[],
  onField: boolean,
  // Rank, weapon and 4-piece changes per teammate, for the team buffs only (shared/teammateOverrides.ts)
  teammateOverrides: TeammateOverrides,
  // The teammates have a standard build instead of the saved one (team/standardTeammates.ts): on for the DPS score's
  // Default only, so it's the same for everyone
  standardTeam: boolean,
  // Buffs typed in by hand, added to every build (shared/extraBuffs.ts)
  extraBuffs: ExtraBuffs,
  teamSettings: Record<string, BuffSetting>,
  // The rotation damage target (damage/damage.ts): the enemy and the rotation
  enemy: EnemySettings,
  rotation: Rotation,
  // Toggles of the character's own combat effects (damage/combatEffects.ts)
  combatSettings: Record<string, BuffSetting>,
}

// A character's damage settings before any are changed: no team, the default enemy and rotation
export function genshinDamageDefaults(characterId: string, constellation = 0): GenshinDamageSettings {
  return {
    teammates: [],
    onField: usuallyOnField(characterId),
    teamSettings: {},
    teammateOverrides: {},
    standardTeam: false,
    extraBuffs: {},
    enemy: DEFAULT_ENEMY,
    rotation: genshinMetadata(characterId, constellation).rotation,
    combatSettings: {},
  }
}

// The characters page's DPS score Default: the character's metadata simulation (team and rotation), the kit alone
// without one (shared/scoringOverrides.ts scoringDefaults)
export function genshinScoringDefaults(characterId: string, constellation = 0): GenshinDamageSettings {
  return scoringDefaults({ ...genshinDamageDefaults(characterId, constellation), standardTeam: true }, genshinMetadata(characterId, constellation).simulation)
}

// The character's role in this setup, which some recommended sets depend on (data/metadata.ts)
export function genshinRole(
  settings: StandardTeamSettings & { rotation?: Rotation },
  data: { characters: GenshinCharacter[], artifacts: Artifact[] },
  characterId: string,
): GenshinRole {
  const { teammates, teammateOverrides, onField, rotation } = settings
  // A build for a reaction (Raiden's Hyperbloom) needs a rotation that has it too: her Burst against an Elemental Mastery
  // build would score far too high
  const reacts = !rotation || (rotation.counts['reaction:hyperbloom'] ?? 0) > 0
  return {
    onField,
    teamSets: teamFourPieces({ teammates, overrides: teammateOverrides }, withStandardTeam(settings, data, characterId)),
    teamElements: reacts ? teammates.flatMap((id) => elementOfCharacter(id) ?? []) : [],
  }
}

function addByKey<K extends string>(own: Partial<Record<K, number>>, team: Partial<Record<K, number>>): Partial<Record<K, number>> {
  const total = { ...own }
  for (const [key, value] of Object.entries(team) as [K, number][]) total[key] = (total[key] ?? 0) + value
  return total
}

// The character's own and the team's amounts per Lunar or Stellar kind, added up
function addByKind<T>(
  own: Partial<Record<SpecialKind, T>>,
  team: Partial<Record<SpecialKind, T>>,
  add: (own: T | undefined, team: T | undefined) => T,
): Partial<Record<SpecialKind, T>> {
  const kinds = [...new Set([...Object.keys(own), ...Object.keys(team)])] as SpecialKind[]
  return Object.fromEntries(kinds.map((kind) => [kind, add(own[kind], team[kind])]))
}

// The team buffs, combat effects and damage setup for a character with these settings. fourPieceSet: the 4-piece set
// every build has (the optimizer's filter, or the worn set on the Characters page), whose effects count in combat.
export function genshinDamageSetup(
  character: GenshinCharacter,
  settings: GenshinDamageSettings,
  fourPieceSet: string | undefined,
  data: { characters: GenshinCharacter[], artifacts: Artifact[] },
) {
  const { teammates, onField, teamSettings, teammateOverrides, extraBuffs, enemy, rotation, combatSettings } = settings
  // What the team gives this character, the same for every build
  const team = { teammates, onField, settings: teamSettings, overrides: keepOverridesFor(teammateOverrides, teammates) }
  const teamResult = teamBuffsFor(character, team, withStandardTeam(settings, data, character.id))
  const teamBuffs = withGenshinExtraBuffs({ premod: teamResult.premod, total: teamResult.total }, extraBuffs)
  const teamElements = teamResult.members.flatMap((member) => member.element ?? [])
  // The Lunar and Stellar kinds this team can trigger; the page only offers those
  const reactionsInTeam = teamReactions([character.id, ...teammates])
  // The character's own combat effects: their kit, and the 4-piece filter's set (every build has it)
  const combat: CombatSetup = {
    sets: fourPieceSet ? [fourPieceSet] : [],
    settings: combatSettings,
    hexerei: hexereiCount([character.id, ...teammates]),
    onField,
    // A set buff both the character and a teammate give counts once
    fromTeam: Object.fromEntries(
      teamResult.applied.flatMap(({ buff, counted, value }) => (counted && buff.nonStacking ? [[buff.nonStacking, value]] : [])),
    ),
    party: teamResult.party,
  }
  const resolvedCombat = resolveCombat(character, combat, setCountsOf(fourPieceSet ? Array(4).fill(fourPieceSet) : []))
  const levels = rotationTalents(character, rotation)
  const boost = rotation.talents ? { auto: 0, skill: 0, burst: 0 } : addByKey(resolvedCombat.talentBoost, teamResult.talentBoost)
  const talents = {
    auto: Math.min(15, levels.auto + (boost.auto ?? 0)),
    skill: Math.min(15, levels.skill + (boost.skill ?? 0)),
    burst: Math.min(15, levels.burst + (boost.burst ?? 0)),
  }
  // The damage setup for the team's buffs
  const damageSetupFor = (teamResult: TeamBuffResult) => {
    // Teammates of the elements that make a Lunar reaction, ranked against for its contribution
    const contributorsOf = (elements: string[]) =>
      teamResult.members.filter((member) => member.element && elements.includes(member.element)).map((member) =>
        stellarContribution(member.level, member.stats)
      )
    const kitDebuffs = {
      defShred: teamResult.debuffs.defShred + resolvedCombat.debuffs.defShred,
      defIgnore: (teamResult.debuffs.defIgnore ?? 0) + resolvedCombat.debuffs.defIgnore,
      resShred: { ...teamResult.debuffs.resShred },
    }
    for (const [element, value] of Object.entries(resolvedCombat.debuffs.resShred) as [keyof typeof kitDebuffs.resShred, number][]) {
      kitDebuffs.resShred[element] = (kitDebuffs.resShred[element] ?? 0) + value
    }
    const debuffs = withGenshinExtraDebuffs(kitDebuffs, extraBuffs)
    return {
      characterId: character.id,
      characterLevel: character.level,
      element: character.element,
      rotation,
      energyNeed: energyRechargeNeed(character.id, rotation, teammates, onField, partyWeapons(character, teamResult.members)),
      talents,
      enemy,
      debuffs,
      // Lunar Reaction DMG from the team (Moonsign: Ascendant Gleam) adds to every Lunar kind
      reactionBonus: addByKey(teamResult.reactionBonus, {
        ...resolvedCombat.reactions,
        // Bloom DMG from teammates (Nilou's Bountiful Cores)
        ...(teamResult.bloomBonus ? { bloom: (resolvedCombat.reactions.bloom ?? 0) + teamResult.bloomBonus } : {}),
        ...(teamResult.vaporizeBonus ? { vaporize: (resolvedCombat.reactions.vaporize ?? 0) + teamResult.vaporizeBonus } : {}),
        ...Object.fromEntries((['lunarcharged', 'lunarbloom', 'lunarcrystallize'] as const).map((kind) => [
          kind,
          (resolvedCombat.reactions[kind] ?? 0) + teamResult.lunarBonus,
        ])),
        // One kind's DMG Bonus from teammates (Baizhu, Mona, Ifa...)
        ...Object.fromEntries(
          Object.entries(teamResult.specialBonus).map(([kind, value]) => [
            kind,
            (resolvedCombat.reactions[kind as keyof typeof resolvedCombat.reactions] ?? 0)
            + (kind.startsWith('lunar') ? teamResult.lunarBonus : 0) + value,
          ]),
        ),
      }),
      hitBuffs: [...resolvedCombat.hitBuffs, ...teamResult.hitBuffs],
      reactionCrit: addByKey(resolvedCombat.reactionCrit, teamResult.reactionCrit),
      reactionFlat: teamResult.reactionFlat,
      reactionBonusFromStat: resolvedCombat.reactionsFromStat,
      // Jahoda's robots only take an element in Ascendant Gleam; her lines aren't counted without it
      partyElement: partyElement(teamElements),
      teamHits: teamResult.teamHits,
      teamReactions: reactionsInTeam,
      baseBonus: teamResult.baseBonus,
      elevation: addByKind(resolvedCombat.elevation, teamResult.specialElevation, (a = 0, b = 0) => a + b),
      reactionExtra: addByKind(resolvedCombat.reactionExtra, teamResult.specialExtra, (a = 0, b = 0) => a + b),
      hitFlats: joinHitFlats(resolvedCombat.hitFlats, teamResult.hitFlats),
      fixedHits: resolvedCombat.fixedHits,
      reactionBonusPerEm: resolvedCombat.reactionsPerEm,
      reactionFlatPerEm: resolvedCombat.reactionFlats,
      specialFlat: teamResult.specialFlat,
      specialFlatHits: teamResult.specialFlatHits,
      specialCrit: addByKind(resolvedCombat.specialCrit, teamResult.specialCrit, (a, b) => ({
        rate: (a?.rate ?? 0) + (b?.rate ?? 0),
        dmg: (a?.dmg ?? 0) + (b?.dmg ?? 0),
      })),
      specialFlatPerAtk: resolvedCombat.specialFlatPerAtk,
      stellarSwirlBase: resolvedCombat.stellarSwirlBase + teamResult.stellarSwirlBase,
      // Teammates who can trigger Stellar Swirl, ranked against for its contribution
      stellarContributors: teamResult.members
        .filter((member) => member.element === 'Anemo' || member.element === 'Cryo')
        .map((member) => stellarContribution(member.level, member.stats)),
      lunarContributors: {
        lunarcharged: contributorsOf(['Hydro', 'Electro']),
        lunarcrystallize: contributorsOf(['Hydro', 'Geo']),
      },
    }
  }
  const damageSetup = damageSetupFor(teamResult)
  return { team, teamResult, teamBuffs, talents, reactionsInTeam, combat, resolvedCombat, damageSetup }
}
