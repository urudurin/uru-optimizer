import {
  ANBY0_AFTERSHOCK_CRIT,
  ARIA_CORRUPTION_TICKS,
  BURNICE_BURN_TICKS,
  JANE_FLINCH_SECONDS,
  JANE_FLINCH_TICKS,
  lucyCheerOn,
  PROMEIA_FROSTBITE_TICKS,
  RINA_SHOCK_TICKS,
} from 'lib/games/zzz/damage/combatEffects'
import {
  AFTERSHOCK_HITS,
  type AnomalyBonuses,
  MIYABI_ID,
} from 'lib/games/zzz/damage/damage'
import {
  ANBY0_AFTERSHOCK_DMG,
  JUFUFU_CHAIN_DMG,
  JUFUFU_STUN,
  JUFUFU_ULT_DMG,
  KOLEDA_CRIT_DMG,
  KOLEDA_FURNACE_DMG,
  KOLEDA_LACERATION_DMG,
  RINA_ATK,
  RINA_DEF,
  RINA_PEN_RATIO,
  VIVIAN_DISORDER_DMG,
  VIVIAN_TEAM_DMG,
} from 'lib/games/zzz/damage/potentialEffects'
import { abilityMet } from 'lib/games/zzz/data/additionalAbilities'
import type { Faction } from 'lib/games/zzz/data/factions'
import type { SkillLevels } from 'lib/games/zzz/data/skillLevels'
import {
  AFTERSHOCKS,
  REFRINGE,
  SHIELDS,
  type Trigger,
  VEIL_OPENERS,
} from 'lib/games/zzz/data/triggers'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'
import {
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'

// Buffs a ZZZ agent's kit or 4-piece disc set gives the squad, like genshin/team/buffs.ts. Formulas and numbers follow
// genshin-optimizer's ZZZ character and disc sheets and its generated stat data (libs/zzz/formula/src/data/char/sheets,
// libs/zzz/formula/src/data/disc/sheets, libs/zzz/stats/src/allStat_gen.json; https://github.com/frzyc/genshin-optimizer,
// MIT, Copyright (c) 2020 frzyc). Personal, non-commercial use.
//
// Covered: ATK, CRIT, PEN Ratio, Anomaly Proficiency and DMG Bonus on the agent, and DEF shred, RES shred and DMG taken
// on the enemy (they count in rotation damage, damage/damage.ts). All-type DMG Bonus is counted as Element DMG, the same
// multiplier in ZZZ. Teammates' W-Engines (W_ENGINE_TEAM_BUFFS) count at the refinement in their saved build, and
// Aftershock DMG goes to rotation damage only, Daze and squad Impact to the stun buildup (damage/daze.ts). Not yet: Anomaly buildup,
// buffs a character gives only themselves, and agents whose genshin-optimizer sheets are still templates
// (Velina). Mindscape, skill levels and Core Skill come from the giver's saved build (data/skillLevels.ts); Core Skill values
// are lists by its level, not enhanced to F, and labels say what F gives.

export type ZzzBuffToggle =
  | { kind: 'switch', label: string }
  | { kind: 'stacks', label: string, max: (giver: SquadMember) => number, start?: (giver: SquadMember) => number }

export type ZzzBuffSetting = boolean | number

export type SquadMember = {
  agentId: string,
  name: string,
  element: string,
  specialty: string,
  faction?: Faction,
  mindscape: number,
  levels: SkillLevels,
  // Awakened Potential level (0-6), 0 when missing
  potential?: number,
}

export type ZzzBuffContext = {
  giver: SquadMember,
  // The giver's stat screen (their saved build, out of combat): what "initial ATK" means in the game
  giverStats: FinalStats,
  receiver: SquadMember,
  // The giver, the receiver and the other teammate
  squad: SquadMember[],
  // The giver's W-Engine refinement (1-5), for W_ENGINE_TEAM_BUFFS
  refinement: number,
  setting: ZzzBuffSetting,
}

// Effects on the enemy rather than the agent, in percent (damage/damage.ts EnemyDebuffs)
export type EnemyDebuffKey = 'defShred' | 'resShred' | 'dmgTaken' | 'stunBonus' | 'directDmg' | 'stunAlways'

export const DEBUFF_LABELS: Record<EnemyDebuffKey, string> = {
  defShred: 'enemy DEF shred',
  resShred: 'enemy RES shred',
  dmgTaken: 'enemy DMG taken',
  stunBonus: 'enemy stun multiplier',
  directDmg: 'direct DMG',
  stunAlways: 'stun multiplier, stunned or not',
}

// DMG Bonus for some hits only, counted in rotation damage (damage/damage.ts KindBonus)
// Sheer DMG Bonus (its own multiplier on Rupture agents' hits) too
// anomalyBuff: a multiplier of its own on the receiver's attribute anomalies (Remielle's Refringe), in percent
// chainDmg / ultDmg: Chain Attack and Ultimate DMG Bonus (Ju Fufu's Tiger's Roar)
// lacerationDmg: Laceration DMG for Armorer agents' Sharp hits (Roxy's Contamination)
// sharpDmg: Sharp DMG Bonus, its own multiplier on Armorer agents' hits (Robin's Mindscape 6)
// disorderBuff / abloomBuff: multipliers of their own on Disorder (Kafka) and Abloom (Promeia); disorderStun: Disorder's special
// stun multiplier (damage.ts AnomalyBonus.stun); abloomDefIgnore: DEF ignore for Abloom only. catsGaze: Sunna's Cat's Gaze hits the
// receiver triggers, percent of ATK over the whole rotation (damage.ts TeamHit). aftershockDefIgnore: DEF ignore for Aftershock hits
// (Orphie & Magus). aftershockCritDmg: CRIT DMG for Aftershock hits (Soldier 0 - Anby). chainFinal / ultFinal: Chain Attack and Ultimate final
// DMG, a multiplier of its own (Ju Fufu's Awakened Potential). daze / dazeImpact: Daze (of ZzzTeamBuff.dazeHits) and Impact for the stun buildup only. anomalies: any other bonus to the receiver's anomalies, given by ZzzTeamBuff.anomalies
export type HitBonusKey =
  | 'aftershockDmg'
  | 'sheerDmg'
  | 'anomalyBuff'
  | 'chainDmg'
  | 'ultDmg'
  | 'lacerationDmg'
  | 'sharpDmg'
  | 'disorderBuff'
  | 'disorderStun'
  | 'abloomBuff'
  | 'abloomDefIgnore'
  | 'catsGaze'
  | 'aftershockDefIgnore'
  | 'aftershockCritDmg'
  | 'chainFinal'
  | 'ultFinal'
  | 'anomalies'
  | 'daze'
  | 'dazeImpact'

export const HIT_BONUS_LABELS: Record<HitBonusKey, string> = {
  aftershockDmg: 'Aftershock DMG',
  sheerDmg: 'Sheer DMG',
  anomalyBuff: 'attribute anomaly multiplier',
  chainDmg: 'Chain Attack DMG',
  ultDmg: 'Ultimate DMG',
  lacerationDmg: 'Laceration DMG',
  sharpDmg: 'Sharp DMG',
  disorderBuff: 'Disorder DMG',
  disorderStun: 'Disorder stun multiplier',
  abloomBuff: 'Abloom DMG',
  abloomDefIgnore: 'Abloom DEF ignore',
  catsGaze: 'of ATK as Cat\'s Gaze DMG',
  aftershockDefIgnore: 'Aftershock DEF ignore',
  aftershockCritDmg: 'Aftershock CRIT DMG',
  chainFinal: 'Chain Attack final DMG',
  ultFinal: 'Ultimate final DMG',
  anomalies: 'anomaly DMG',
  daze: 'Daze',
  dazeImpact: 'Impact, for Daze',
}

export type ZzzTeamBuff = {
  id: string,
  label: string,
  stat: ZzzStatsValues | EnemyDebuffKey | HitBonusKey,
  // Only for agents of this element (Ice DMG), all of them when left out
  element?: string,
  // In display units (25 = 25%); 0 when it doesn't apply
  value: (context: ZzzBuffContext) => number,
  blockedBy?: (context: ZzzBuffContext) => string | undefined,
  // With stat 'anomalies': what the value does to the receiver's anomalies (damage.ts AnomalyBonus), and what the card calls it
  anomalies?: (value: number, giver: SquadMember, squad: SquadMember[]) => AnomalyBonuses,
  valueLabel?: string,
  // With stat 'daze': the hits it counts for, all of them when left out (daze.ts DazeEffect)
  dazeHits?: string[],
  toggle?: ZzzBuffToggle,
  // Buffs in one group don't stack, only the biggest counts (two Swing Jazz wearers)
  nonStacking?: string,
  confidence: 'confirmed' | 'sourced' | 'unverified',
}

// Additional Abilities count squad members of an element plus those of a faction (an agent who is both counts twice)
function abilityCount(squad: SquadMember[], element: string, faction?: Faction, specialties: string[] = []): number {
  return squad.filter((m) => m.element === element).length
    + (faction ? squad.filter((m) => m.faction === faction).length : 0)
    + squad.filter((m) => specialties.includes(m.specialty)).length
}

const needsSquad = (element: string, faction: Faction | undefined, label: string) => (context: ZzzBuffContext) =>
  abilityCount(context.squad, element, faction) < 3 ? `Needs a squad with another ${label}` : undefined

const needsMindscape = (level: number) => (context: ZzzBuffContext) =>
  context.giver.mindscape < level ? `Needs ${context.giver.name} at Mindscape ${level}` : undefined

const potentialOf = (context: ZzzBuffContext) => context.giver.potential ?? 0
const needsPotential = (level: number) => (context: ZzzBuffContext) =>
  potentialOf(context) < level ? `Needs ${context.giver.name} at Awakened Potential ${level}` : undefined

const switchOn = (context: ZzzBuffContext) => context.setting !== false

const fireOrIce = (c: ZzzBuffContext) => c.receiver.element === 'Fire' || c.receiver.element === 'Ice'

// Roxy's Additional Ability: an Attack, Rupture or Armorer agent in the squad
const sunbringerQualifies = (c: ZzzBuffContext) => c.squad.some((m) => m.agentId !== c.giver.agentId && ['Stun', 'Defense', 'Armorer'].includes(m.specialty))
const dialynQualifies = (c: ZzzBuffContext) => others(c).some((m) => ['Attack', 'Rupture'].includes(m.specialty))
const needsDialyn = (c: ZzzBuffContext) => (dialynQualifies(c) ? undefined : 'Needs an Attack or Rupture agent')
const roxyQualifies = (c: ZzzBuffContext) => c.squad.some((m) => ['Attack', 'Rupture', 'Armorer'].includes(m.specialty))

// Remielle's Additional Ability: another Anomaly agent, or someone of her faction, in the squad
const remielleQualifies = (c: ZzzBuffContext) =>
  c.squad.some((m) => m !== c.giver && (m.specialty === 'Anomaly' || (c.giver.faction !== undefined && m.faction === c.giver.faction)))

const others = (c: ZzzBuffContext) => c.squad.filter((m) => m.agentId !== c.giver.agentId)
const onlyAnomaly = (c: ZzzBuffContext) => (c.receiver.specialty === 'Anomaly' ? undefined : 'Only for Anomaly agents')
const orphieQualifies = (c: ZzzBuffContext) => others(c).some((m) => m.specialty === 'Stun' || m.specialty === 'Support')
const sunnaQualifies = (c: ZzzBuffContext) => others(c).some((m) => m.specialty === 'Attack' || m.faction === 'AngelsOfDelusion')
// Cat's Gaze's percent of ATK per trigger, by who triggers it
const catsGaze = (c: ZzzBuffContext) => {
  const m2 = c.giver.mindscape >= 2
  return c.receiver.specialty === 'Attack'
    ? [150, 175, 200, 225, 250, 275, 300][c.giver.levels.core] + (m2 ? 200 : 0)
    : c.receiver.specialty === 'Anomaly'
    ? [240, 280, 320, 360, 400, 440, 480][c.giver.levels.core] + (m2 ? 300 : 0)
    : 0
}
// Seed's Vanguard is the Attack agent with the highest initial ATK
const isVanguard = (c: ZzzBuffContext) => c.receiver.specialty === 'Attack'
const needsVanguard = (c: ZzzBuffContext) => (isVanguard(c) ? undefined : 'Only for an Attack agent, her Vanguard')
const yuzuhaQualifies = (c: ZzzBuffContext) =>
  others(c).some((m) => m.specialty === 'Anomaly' || (c.giver.faction !== undefined && m.faction === c.giver.faction))
const needsYuzuha = (c: ZzzBuffContext) => (yuzuhaQualifies(c) ? undefined : 'Needs an Anomaly agent or Spook Shack member')
const yuzuhaAnomaly = (c: ZzzBuffContext) =>
  switchOn(c) && yuzuhaQualifies(c)
    ? Math.min(20, 0.2 * Math.max(0, c.giverStats.anomalyMastery - 100)) * (c.giver.mindscape >= 1 ? 1.3 : 1)
    : 0
const cissiaQualifies = (c: ZzzBuffContext) => others(c).some((m) => m.specialty === 'Stun' || m.element === 'Electric')
const promeiaQualifies = (c: ZzzBuffContext) => others(c).some((m) => m.specialty === 'Anomaly' || m.specialty === 'Support')

// Lucia's, Zhao's and Yidhari's Ether Veil: the same one, so it counts once
const WELLSPRING: ZzzTeamBuff = {
  id: 'wellspring-hp',
  label: 'Ether Veil: Wellspring, Max HP +5%',
  stat: ZzzStats.HP_P,
  toggle: { kind: 'switch', label: 'Ether Veil: Wellspring' },
  value: (c) => (switchOn(c) ? 5 : 0),
  nonStacking: 'wellspring',
  confidence: 'sourced',
}

// Sunna's, Nangong Yu's and Aria's Ether Veil: the same one, so it counts once, and not for those who open it themselves
// (it's in their own kits, damage/combatEffects.ts)
const DELUSION_REPRISE_AGENTS = ['1491', '1501', '1511']
const delusionReprise = (id: string, move: string): ZzzTeamBuff => ({
  id,
  label: `${move}: ATK +50 in Ether Veil: Delusion Reprise`,
  stat: ZzzStats.ATK,
  toggle: { kind: 'switch', label: 'Delusion Reprise' },
  value: (c) => (switchOn(c) && !DELUSION_REPRISE_AGENTS.includes(c.receiver.agentId) ? 50 : 0),
  blockedBy: () => 'Their own Ether Veil gives the same',
  nonStacking: 'delusion-reprise',
  confidence: 'sourced',
})

// Additional Abilities that need a squadmate of these specialties or of the giver's faction
const needsMate = (specialties: string[], who: string, orFaction = true) => (c: ZzzBuffContext) =>
  others(c).some((m) => specialties.includes(m.specialty) || (orFaction && c.giver.faction !== undefined && m.faction === c.giver.faction))
    ? undefined
    : `Needs another ${who}`
const needsNangongMate = needsMate(['Anomaly'], 'Anomaly agent or Angels of Delusion member')
const needsCaesarMate = (c: ZzzBuffContext) =>
  abilityMet(c.giver.agentId, others(c).map(({ agentId: id, element, specialty }) => ({ id, element, specialty })))
    ? undefined
    : 'Needs another agent with a Defensive Assist or Sons of Calydon member'
const needsPulchraMate = needsMate(['Attack', 'Rupture'], 'Attack or Rupture agent or Sons of Calydon member')
// Contamination has the attribute of an anomaly that isn't Wind, which Roxy can't bring herself
const needsContamination = (c: ZzzBuffContext) => c.squad.some((m) => m.element !== 'Wind') ? undefined : 'Needs an agent of another attribute than Wind'
const needsNormaMate = needsMate(['Attack', 'Rupture'], 'Attack or Rupture agent or member of her faction')
const needsZhaoMate = needsMate(['Attack', 'Anomaly', 'Support'], 'Attack, Anomaly or Support agent', false)
const needsAnby0Mate = needsMate(['Stun', 'Support'], 'Stun or Support agent', false)
const needsAriaMate = needsMate(['Stun', 'Support', 'Anomaly'], 'Stun, Support or Anomaly agent or Angels of Delusion member')
const needsPromeiaMate = needsMate(['Anomaly', 'Support'], 'Anomaly or Support agent', false)
const needsJufufuMate = needsMate(['Attack', 'Rupture'], 'Attack or Rupture agent', false)

// By agent id
// Robin's Guardian Aria: (44 + 3 x Special Attack level) DEF per 1,000 initial HP above 16,000, up to 440 + 30 x level
const guardianAriaDef = ({ giver, giverStats }: ZzzBuffContext) =>
  Math.min(440 + 30 * giver.levels.special, (44 + 3 * giver.levels.special) * Math.max(0, giverStats.hp - 16000) / 1000)

const CORE_AGENT_BUFFS: Record<string, ZzzTeamBuff[]> = {
  // Yidhari, when she spends Decibels on her Ether Veil
  '1051': [WELLSPRING],
  // Astra Yao: Idyllic Cadenza after her EX Special or Chain Attack
  '1311': [
    {
      id: 'idyllic-atk',
      label: 'Core Skill: ATK from her initial ATK (Idyllic Cadenza)',
      stat: ZzzStats.ATK,
      toggle: { kind: 'switch', label: 'Idyllic Cadenza' },
      value: (c) => {
        if (!switchOn(c)) return 0
        const m2 = c.giver.mindscape >= 2
        const cap = 1200 + (m2 ? 400 : 0)
        const atkShare = [0.22, 0.24, 0.26, 0.28, 0.3, 0.32, 0.35][c.giver.levels.core] * (1 + (m2 ? 0.19 : 0))
        return Math.min(cap, c.giverStats.atk * atkShare)
      },
      confidence: 'sourced',
    },
    {
      id: 'idyllic-crit-dmg',
      label: 'EX Special: CRIT DMG (Idyllic Cadenza)',
      stat: ZzzStats.CRIT_DMG,
      toggle: { kind: 'switch', label: 'Idyllic Cadenza' },
      value: (c) => (switchOn(c) ? 7 + 1.5 * c.giver.levels.special : 0),
      confidence: 'sourced',
    },
    {
      id: 'idyllic-dmg',
      label: 'EX Special: DMG Bonus (Idyllic Cadenza)',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'Idyllic Cadenza' },
      value: (c) => (switchOn(c) ? 8 + c.giver.levels.special : 0),
      confidence: 'sourced',
    },
    {
      id: 'm1-res-shred',
      label: 'Mindscape 1: enemy RES shred per hit (up to 3)',
      stat: 'resShred',
      toggle: { kind: 'stacks', label: 'Hits (max 3)', max: () => 3 },
      value: (c) => (c.giver.mindscape >= 1 && typeof c.setting === 'number' ? 6 * c.setting : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
  ],
  // Lucy: Cheer On! from her EX Special
  '1151': [
    {
      id: 'cheer-on-atk',
      label: 'EX Special: ATK from her initial ATK (Cheer On!)',
      stat: ZzzStats.ATK,
      toggle: { kind: 'switch', label: 'Cheer On!' },
      value: (c) => {
        const { share, flat, max } = lucyCheerOn(c.giver.levels.special)
        return switchOn(c) ? Math.min(max, share * c.giverStats.atk + flat) : 0
      },
      confidence: 'sourced',
    },
    {
      id: 'm4-crit-dmg',
      label: 'Mindscape 4: CRIT DMG with Cheer On!',
      stat: ZzzStats.CRIT_DMG,
      toggle: { kind: 'switch', label: 'Cheer On!' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 4 ? 10 : 0),
      blockedBy: needsMindscape(4),
      confidence: 'sourced',
    },
  ],
  // Soukaku: Fly the Flag
  '1131': [
    {
      id: 'fly-the-flag-atk',
      label: 'Core Skill: ATK from her initial ATK (Fly the Flag; doubled after consuming Vortex)',
      stat: ZzzStats.ATK,
      toggle: { kind: 'stacks', label: 'Vortex consumed (0 or 1)', max: () => 1 },
      value: (c) => {
        const doubled = c.setting === 1
        const share = [0.1, 0.125, 0.15, 0.17, 0.18, 0.19, 0.2][c.giver.levels.core] * (doubled ? 2 : 1)
        return Math.min(doubled ? 1000 : 500, c.giverStats.atk * share)
      },
      confidence: 'sourced',
    },
    {
      id: 'ability-ice-dmg',
      label: 'Additional Ability: Ice DMG after consuming Vortex',
      stat: ZzzStats.ELEMENT_DMG,
      element: 'Ice',
      toggle: { kind: 'switch', label: 'Vortex consumed' },
      value: (c) => (switchOn(c) && abilityCount(c.squad, 'Ice', 'HollowSpecialOoperationsSection6') >= 3 ? 20 : 0),
      blockedBy: needsSquad('Ice', 'HollowSpecialOoperationsSection6', 'Ice agent or Section 6 member'),
      confidence: 'sourced',
    },
  ],
  // Caesar: Radiant Aegis on her shield
  '1071': [
    {
      id: 'radiant-aegis-atk',
      label: 'Core Skill: ATK while shielded (Radiant Aegis)',
      stat: ZzzStats.ATK,
      toggle: { kind: 'switch', label: 'Shielded by Caesar' },
      value: (c) => (switchOn(c) ? [40, 135, 240, 400, 650, 900, 1000][c.giver.levels.core] * (c.giver.mindscape >= 2 ? 1.5 : 1) : 0),
      confidence: 'sourced',
    },
    {
      id: 'ability-dmg-taken',
      label: 'Additional Ability: the enemy takes 25% more DMG (Debuff), with another agent who has a Defensive Assist or Sons of Calydon member',
      stat: 'dmgTaken',
      toggle: { kind: 'switch', label: 'Debuff on the enemy' },
      value: (c) => (switchOn(c) && !needsCaesarMate(c) ? 25 : 0),
      blockedBy: needsCaesarMate,
      confidence: 'sourced',
    },
  ],
  // Rina: PEN Ratio while Drusilla or Anastella are on the field
  '1211': [
    {
      id: 'core-pen-ratio',
      label: 'Core Skill: PEN Ratio from her own (bangboo on the field)',
      stat: ZzzStats.PEN_RATIO,
      toggle: { kind: 'switch', label: 'Bangboo on the field' },
      value: (c) => {
        if (!switchOn(c)) return 0
        // Mindscape 1: 30% more within 10m
        const boost = c.giver.mindscape >= 1 ? 1.3 : 1
        const core = [0.06, 0.075, 0.09, 0.102, 0.108, 0.114, 0.12][c.giver.levels.core] * 100
        return Math.min(30 * boost, ((c.giverStats.penRatio + (potentialOf(c) >= 2 ? RINA_PEN_RATIO : 0)) * 0.25 + core) * boost)
      },
      confidence: 'sourced',
    },
    {
      id: 'ability-electric-dmg',
      label: 'Additional Ability: Electric DMG against Shocked enemies',
      stat: ZzzStats.ELEMENT_DMG,
      element: 'Electric',
      toggle: { kind: 'switch', label: 'Enemy Shocked' },
      value: (c) => (switchOn(c) && abilityCount(c.squad, 'Electric', 'VictoriaHousekeepingCo') >= 3 ? 10 : 0),
      blockedBy: needsSquad('Electric', 'VictoriaHousekeepingCo', 'Electric agent or Victoria Housekeeping member'),
      confidence: 'sourced',
    },
    {
      id: 'ability-shock-longer',
      label: 'Additional Ability: Shock lasts 3s longer (3 more ticks of 125%, also in Disorder)',
      stat: 'anomalies',
      element: 'Electric',
      valueLabel: 'of ATK per Shock',
      value: (c) => (abilityCount(c.squad, 'Electric', 'VictoriaHousekeepingCo') >= 3 ? RINA_SHOCK_TICKS : 0),
      blockedBy: needsSquad('Electric', 'VictoriaHousekeepingCo', 'Electric agent or Victoria Housekeeping member'),
      anomalies: (add) => ({ shock: { add }, disorder: { add } }),
      confidence: 'sourced',
    },
  ],
  // Nicole
  '1031': [
    {
      id: 'core-def-shred',
      label: 'Core Skill: enemy DEF shred after her EX Special or field hits',
      stat: 'defShred',
      toggle: { kind: 'switch', label: 'Enemy hit by her field' },
      value: (c) => (switchOn(c) ? [20, 25, 30, 34, 36, 38, 40][c.giver.levels.core] : 0),
      confidence: 'sourced',
    },
    {
      id: 'ability-ether-dmg',
      label: 'Additional Ability: Ether DMG when her EX Special or field hits',
      stat: ZzzStats.ELEMENT_DMG,
      element: 'Ether',
      toggle: { kind: 'switch', label: 'Hit by her field' },
      value: (c) => (switchOn(c) && abilityCount(c.squad, 'Ether', 'CunningHares') >= 3 ? 25 : 0),
      blockedBy: needsSquad('Ether', 'CunningHares', 'Ether agent or Cunning Hares member'),
      confidence: 'sourced',
    },
    {
      id: 'm6-crit-rate',
      label: 'Mindscape 6: CRIT Rate per field hit',
      stat: ZzzStats.CRIT_RATE,
      toggle: { kind: 'stacks', label: 'Field hits (max 10)', max: () => 10 },
      value: (c) => (c.giver.mindscape >= 6 && typeof c.setting === 'number' ? 1.5 * c.setting : 0),
      blockedBy: needsMindscape(6),
      confidence: 'sourced',
    },
  ],
  // Trigger
  '1361': [
    {
      id: 'trigger-stun',
      label: 'Core Skill: the enemy\'s stun multiplier +35% after her Aftershocks hit, stunned or not (+20% more at Mindscape 1)',
      stat: 'stunAlways',
      toggle: { kind: 'switch', label: 'Aftershock hit' },
      value: (c) => (switchOn(c) ? [20, 22.5, 25, 27.5, 30, 32.5, 35][c.giver.levels.core] + (c.giver.mindscape >= 1 ? 20 : 0) : 0),
      confidence: 'sourced',
    },
    {
      id: 'm2-crit-dmg',
      label: 'Mindscape 2: CRIT DMG per Hunter\'s Gaze stack',
      stat: ZzzStats.CRIT_DMG,
      toggle: { kind: 'stacks', label: 'Hunter\'s Gaze (max 4)', max: () => 4 },
      value: (c) => (c.giver.mindscape >= 2 && typeof c.setting === 'number' ? 6 * c.setting : 0),
      blockedBy: needsMindscape(2),
      confidence: 'sourced',
    },
  ],
  // Pulchra: her Additional Ability (genshin-optimizer's Pulchra sheet; at Mindscape 6 it becomes all-type DMG)
  '1351': [
    {
      id: 'ability-aftershock-dmg',
      label: 'Additional Ability: Aftershock DMG while the enemy is in her Binding Trap',
      stat: 'aftershockDmg',
      toggle: { kind: 'switch', label: 'Binding Trap' },
      // Mindscape 6 makes it count for every hit instead (MINDSCAPE_BUFFS)
      value: (c) => (switchOn(c) && c.giver.mindscape < 6 && !needsPulchraMate(c) ? 30 : 0),
      blockedBy: needsPulchraMate,
      confidence: 'sourced',
    },
  ],
  // Soldier 0 - Anby: enemies marked with Silver Star (in-game text). Her CRIT DMG is her stat screen's, so what the fight adds to it
  // isn't counted
  '1381': [
    {
      id: 'anby0-aftershock-crit',
      label: 'Core Skill: Aftershock CRIT DMG +35% of her CRIT DMG against enemies marked with Silver Star',
      stat: 'aftershockCritDmg',
      toggle: { kind: 'switch', label: 'Marked with Silver Star' },
      value: (c) => (switchOn(c) && AFTERSHOCK_HITS[c.receiver.agentId] ? ANBY0_AFTERSHOCK_CRIT[c.giver.levels.core] * c.giverStats.critDmg : 0),
      blockedBy: () => 'Only for agents with Aftershocks',
      confidence: 'sourced',
    },
    {
      id: 'anby0-aftershock-dmg',
      label: 'Additional Ability: Aftershock DMG +25% (up to 50% with Awakened Potential) against marked enemies while she is on the field, '
        + 'with another Stun or Support agent',
      stat: 'aftershockDmg',
      toggle: { kind: 'switch', label: 'Marked, she is on the field' },
      value: (c) => (switchOn(c) && AFTERSHOCK_HITS[c.receiver.agentId] && !needsAnby0Mate(c) ? ANBY0_AFTERSHOCK_DMG[potentialOf(c)] : 0),
      blockedBy: (c) => (AFTERSHOCK_HITS[c.receiver.agentId] ? needsAnby0Mate(c) : 'Only for agents with Aftershocks'),
      confidence: 'sourced',
    },
  ],
  // Grace: the next Shock on an enemy her EX Special hit, whoever sets it off. An addition to DMG Bonus like in her own kit
  // (genshin-optimizer's sheet; zzz_calculator has it as a multiplier of its own)
  '1181': [{
    id: 'grace-shock',
    label: 'Additional Ability: the next Shock deals 18% more per EX Special hit (up to 2), with another Electric, Belobog or Anomaly agent',
    stat: 'anomalies',
    element: 'Electric',
    valueLabel: 'Shock DMG',
    toggle: { kind: 'stacks', label: 'EX Special hits (max 2)', max: () => 2 },
    value: (c) => (abilityCount(c.squad, 'Electric', 'BelebogHeavyIndustries', ['Anomaly']) >= 4 ? 18 * Number(c.setting) : 0),
    blockedBy: () => 'Needs another Electric or Anomaly agent or Belobog member',
    anomalies: (dmg) => ({ shock: { dmg } }),
    confidence: 'sourced',
  }],
  // Aria
  '1501': [
    delusionReprise('aria-veil-atk', 'Ultimate'),
    {
      id: 'aria-corruption',
      label: 'Additional Ability: Corruption lasts 3s longer (6 more ticks of 62.5%, also in Disorder), with a Stun, Support or Anomaly agent or her faction',
      stat: 'anomalies',
      element: 'Ether',
      valueLabel: 'of ATK per Corruption',
      value: (c) => (needsAriaMate(c) ? 0 : ARIA_CORRUPTION_TICKS),
      blockedBy: needsAriaMate,
      anomalies: (add) => ({ corruption: { add }, disorder: { add } }),
      confidence: 'sourced',
    },
  ],
  // Nangong Yu: in-game text at Core Skill level 7 (the user's screenshots); GO's sheet is a placeholder
  '1511': [
    delusionReprise('nangong-veil-atk', 'Ultimate'),
    {
      id: 'nangong-squad-dmg',
      label: 'Core Skill: squad DMG +25% for 30s after her Basic Attack: Adorable Explosive Impact or EX Special hits',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'After her Basic or EX Special' },
      value: (c) => (switchOn(c) ? [13, 15, 17, 19, 21, 23, 25][c.giver.levels.core] : 0),
      confidence: 'confirmed',
    },
    {
      id: 'nangong-misstep',
      label: 'Additional Ability: Misstep, the enemy\'s stun multiplier +30%, +60% at Mindscape 2 (after her Basic Attack\'s third hit or Ultimate), '
        + 'with another Anomaly agent or member of her faction',
      stat: 'stunBonus',
      toggle: { kind: 'switch', label: 'Misstep' },
      value: (c) => (switchOn(c) && !needsNangongMate(c) ? (c.giver.mindscape >= 2 ? 60 : 30) : 0),
      blockedBy: needsNangongMate,
      confidence: 'confirmed',
    },
  ],
  // Norma: in-game text at Core Skill level 7 (the user's screenshots); GO's sheet is a placeholder. Her Additional
  // Ability needs an Attack or Rupture agent or her faction in the squad
  '1571': [
    {
      id: 'norma-tech-divide',
      label: 'Additional Ability: Tech Divide, the enemy\'s stun multiplier +3% per stack (up to 10; +6% at Mindscape 2)',
      stat: 'stunBonus',
      toggle: { kind: 'stacks', label: 'Tech Divide stacks (max 10)', max: () => 10 },
      value: (c) => (typeof c.setting === 'number' && !needsNormaMate(c) ? (c.giver.mindscape >= 2 ? 6 : 3) * c.setting : 0),
      blockedBy: needsNormaMate,
      confidence: 'confirmed',
    },
    {
      id: 'norma-barrage-dmg',
      label: 'Additional Ability: squad DMG +20% during her En-Nah Barrage',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'En-Nah Barrage' },
      value: (c) => (switchOn(c) && !needsNormaMate(c) ? 20 : 0),
      blockedBy: needsNormaMate,
      confidence: 'confirmed',
    },
  ],
  // Remielle: in-game text at Core Skill level 7 (the user's screenshots); GO's sheet is a placeholder. Her Additional
  // Ability needs another Anomaly agent or a Covenant of Dayat member in the squad
  '1581': [
    {
      id: 'remielle-squad-atk',
      label: 'Additional Ability: ATK from her initial ATK, 6% / 12% / 40% with 1 / 2 / 3 Anomaly agents in the squad (up to 1,600)',
      stat: ZzzStats.ATK,
      toggle: { kind: 'switch', label: 'Entered the battlefield' },
      value: (c) => {
        if (!switchOn(c) || !remielleQualifies(c)) return 0
        const anomaly = c.squad.filter((m) => m.specialty === 'Anomaly').length
        return Math.min(1600, c.giverStats.atk * ([0, 0.06, 0.12, 0.4][Math.min(3, anomaly)] ?? 0))
      },
      blockedBy: (c) => (remielleQualifies(c) ? undefined : 'Needs another Anomaly agent or Covenant of Dayat member in the squad'),
      confidence: 'confirmed',
    },
    {
      id: 'remielle-phase-flow',
      label: 'Special Attack: squad DMG +18% for 60s after entering Phase Flow (1.5% per level)',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'After Phase Flow' },
      value: (c) => (switchOn(c) ? 1.5 * c.giver.levels.special : 0),
      confidence: 'sourced',
    },
    {
      id: 'remielle-refringe',
      label:
        'Core Skill: Refringe, attribute anomalies on an enemy with her Lumiflux Buildup get stronger by her Refringe Coefficient (0.02% of her Anomaly Proficiency, +10% with 3 Anomaly agents)',
      stat: 'anomalyBuff',
      toggle: { kind: 'switch', label: 'Enemy has Lumiflux Buildup' },
      value: (c) => {
        if (!switchOn(c)) return 0
        const three = c.squad.filter((m) => m.specialty === 'Anomaly').length >= 3
        return 0.02 * c.giverStats.anomalyProficiency + (three ? 10 : 0)
      },
      confidence: 'sourced',
    },
  ],
  // From here to Seth: genshin-optimizer's sheets (Oct 26 2026), Core Skill F. Conditions the squad can't know (a
  // state being up, the enemy stunned) are switches
  // Anton
  '1111': [{
    id: 'anton-m4-crit',
    label: 'Mindscape 4: CRIT Rate +10% after his Chain Attack or Ultimate',
    stat: ZzzStats.CRIT_RATE,
    toggle: { kind: 'switch', label: 'After his Chain Attack or Ultimate' },
    value: (c) => (switchOn(c) && c.giver.mindscape >= 4 ? 10 : 0),
    blockedBy: needsMindscape(4),
    confidence: 'sourced',
  }],
  // Ben
  '1121': [{
    id: 'ben-ability-crit',
    label: 'Additional Ability: CRIT Rate +16% while he shields, with another Fire or Belobog agent in the squad',
    stat: ZzzStats.CRIT_RATE,
    toggle: { kind: 'switch', label: 'Shield up' },
    value: (c) => (switchOn(c) && abilityCount(c.squad, 'Fire', 'BelebogHeavyIndustries') >= 3 ? 16 : 0),
    blockedBy: needsSquad('Fire', 'BelebogHeavyIndustries', 'Fire agent or Belobog member'),
    confidence: 'sourced',
  }],
  // Banyue
  '1471': [{
    id: 'banyue-m1-res',
    label: 'Mindscape 1: the enemy\'s Fire RES -10% (Tremor)',
    stat: 'resShred',
    element: 'Fire',
    toggle: { kind: 'switch', label: 'Tremor' },
    value: (c) => (switchOn(c) && c.giver.mindscape >= 1 ? 10 : 0),
    blockedBy: needsMindscape(1),
    confidence: 'sourced',
  }],
  // Dialyn
  '1481': [
    {
      id: 'dialyn-stun',
      label: 'Core Skill: Malicious Complaint, the enemy\'s stun multiplier +30% (+50% at Mindscape 2)',
      stat: 'stunBonus',
      toggle: { kind: 'switch', label: 'Malicious Complaint' },
      value: (c) => (switchOn(c) ? [15, 17.5, 20, 22.5, 25, 27.5, 30][c.giver.levels.core] + (c.giver.mindscape >= 2 ? 20 : 0) : 0),
      confidence: 'sourced',
    },
    {
      id: 'dialyn-dmg',
      label: 'Additional Ability: squad DMG +40% with Overwhelmingly Positive, with an Attack or Rupture agent',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'Overwhelmingly Positive' },
      value: (c) => (switchOn(c) && dialynQualifies(c) ? 40 : 0),
      blockedBy: needsDialyn,
      confidence: 'sourced',
    },
    {
      id: 'dialyn-m1-res',
      label: 'Mindscape 1: RES ignore 15% with Overwhelmingly Positive',
      stat: 'resShred',
      toggle: { kind: 'switch', label: 'Overwhelmingly Positive' },
      value: (c) => (switchOn(c) && dialynQualifies(c) && c.giver.mindscape >= 1 ? 15 : 0),
      blockedBy: (c) => needsDialyn(c) ?? needsMindscape(1)(c),
      confidence: 'sourced',
    },
  ],
  // Ju Fufu: Tiger's Roar after her Chain Attack
  '1391': [
    {
      id: 'jufufu-crit-dmg',
      label: 'Core Skill: Tiger\'s Roar, CRIT DMG +20%, +0.05% per point of her ATK above 2,800 (up to 30% more; +22% at Mindscape 2)',
      stat: ZzzStats.CRIT_DMG,
      toggle: { kind: 'switch', label: 'Tiger\'s Roar' },
      value: (c) =>
        switchOn(c)
          ? [10, 11.7, 13.3, 15, 16.7, 18.3, 20][c.giver.levels.core] + Math.min(30, Math.max(0, c.giverStats.atk - 2800) * 0.05)
            + (c.giver.mindscape >= 2 ? 22 : 0)
          : 0,
      confidence: 'sourced',
    },
    {
      id: 'jufufu-chain-dmg',
      label: 'Core Skill: Tiger\'s Roar, Chain Attack DMG +20%',
      stat: 'chainDmg',
      toggle: { kind: 'switch', label: 'Tiger\'s Roar' },
      value: (c) => (switchOn(c) ? [10, 11.7, 13.3, 15, 16.7, 18.3, 20][c.giver.levels.core] : 0),
      confidence: 'sourced',
    },
    {
      id: 'jufufu-ult-dmg',
      label: 'Core Skill: Tiger\'s Roar, Ultimate DMG +40%',
      stat: 'ultDmg',
      toggle: { kind: 'switch', label: 'Tiger\'s Roar' },
      value: (c) => (switchOn(c) ? [20, 23.3, 26.7, 30, 33.3, 36.7, 40][c.giver.levels.core] : 0),
      confidence: 'sourced',
    },
    {
      id: 'jufufu-m1-stun',
      label: 'Mindscape 1: the enemy\'s stun multiplier +35% after her Chain Attack hits',
      stat: 'stunBonus',
      toggle: { kind: 'switch', label: 'After her Chain Attack' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 1 ? 35 : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
  ],
  // Koleda
  '1101': [{
    id: 'koleda-chain-dmg',
    label: 'Additional Ability: Chain Attack DMG +35% per EX Special debuff (up to 2) on a stunned enemy, with another Fire, Belobog, Rupture or Armorer agent',
    stat: 'chainDmg',
    toggle: { kind: 'stacks', label: 'EX Special debuffs on a stunned enemy (max 2)', max: () => 2 },
    value: (c) => typeof c.setting === 'number' && abilityCount(c.squad, 'Fire', 'BelebogHeavyIndustries', ['Rupture', 'Armorer']) >= 3 ? 35 * c.setting : 0,
    blockedBy: (c) =>
      abilityCount(c.squad, 'Fire', 'BelebogHeavyIndustries', ['Rupture', 'Armorer']) < 3 ? 'Needs 3 Fire, Belobog, Rupture or Armorer agents' : undefined,
    confidence: 'sourced',
  }],
  // Lighter
  '1161': [
    {
      id: 'lighter-res',
      label: 'Core Skill: the enemy\'s Fire and Ice RES -15% after Morale Burst hits (-25% with Collapse at Mindscape 1)',
      stat: 'resShred',
      toggle: { kind: 'switch', label: 'Morale Burst hit' },
      value: (c) => (switchOn(c) && fireOrIce(c) ? 15 + (c.giver.mindscape >= 1 ? 10 : 0) : 0),
      blockedBy: (c) => (fireOrIce(c) ? undefined : 'Only for Fire and Ice agents'),
      confidence: 'sourced',
    },
    {
      id: 'lighter-elation',
      label:
        'Additional Ability: Fire and Ice DMG +1.25% per Elation stack (20), +0.25% per stack per 10 of his Impact above 170 (up to 75%; 20% more of it at Mindscape 2), with another Attack or Sons of Calydon agent',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: '20 Elation stacks' },
      value: (c) => {
        if (!switchOn(c) || !fireOrIce(c) || abilityCount(c.squad, '', 'SonsOfCalydon', ['Attack']) < 2) return 0
        const m2 = c.giver.mindscape >= 2 ? 1.2 : 1
        return Math.min(75 * m2, 20 * (1.25 + Math.max(0, c.giverStats.impact - 170) / 10 * 0.25) * m2)
      },
      blockedBy: (c) =>
        !fireOrIce(c)
          ? 'Only for Fire and Ice agents'
          : abilityCount(c.squad, '', 'SonsOfCalydon', ['Attack']) < 2
          ? 'Needs 2 Attack agents or Sons of Calydon members'
          : undefined,
      confidence: 'sourced',
    },
    {
      id: 'lighter-m2-stun',
      label: 'Mindscape 2: the enemy\'s stun multiplier +25% (Collapse)',
      stat: 'stunBonus',
      toggle: { kind: 'switch', label: 'Collapse' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 2 ? 25 : 0),
      blockedBy: needsMindscape(2),
      confidence: 'sourced',
    },
  ],
  // Lucia
  '1451': [
    {
      id: 'lucia-sheer-force',
      label: 'EX Special: Darkbreaker, Sheer Force +12 + 3.7% of her HP (skill level 12, up to 900)',
      stat: ZzzStats.SHEER_FORCE_FLAT,
      toggle: { kind: 'switch', label: 'Darkbreaker' },
      value: (c) => switchOn(c) ? Math.min(612 + 24 * c.giver.levels.special, 12 + c.giverStats.hp * 0.005 * (5 + 0.2 * c.giver.levels.special)) : 0,
      confidence: 'sourced',
    },
    WELLSPRING,
    {
      id: 'lucia-dmg',
      label: 'Core Skill: Dreamer\'s Nursery Rhyme, DMG +20%',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'Dreamer\'s Nursery Rhyme' },
      value: (c) => (switchOn(c) ? [10, 11.7, 13.3, 15, 16.7, 18.3, 20][c.giver.levels.core] : 0),
      confidence: 'sourced',
    },
    {
      id: 'lucia-crit-dmg',
      label: 'Additional Ability: CRIT DMG +30% with Darkbreaker, with a Rupture or Stun agent in the squad',
      stat: ZzzStats.CRIT_DMG,
      toggle: { kind: 'switch', label: 'Darkbreaker' },
      value: (c) => (switchOn(c) && c.squad.some((m) => m.specialty === 'Rupture' || m.specialty === 'Stun') ? 30 : 0),
      blockedBy: (c) => (c.squad.some((m) => m.specialty === 'Rupture' || m.specialty === 'Stun') ? undefined : 'Needs a Rupture or Stun agent'),
      confidence: 'sourced',
    },
    {
      id: 'lucia-m1-res',
      label: 'Mindscape 1: RES ignore 18% with Dreamer\'s Nursery Rhyme',
      stat: 'resShred',
      toggle: { kind: 'switch', label: 'Dreamer\'s Nursery Rhyme' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 1 ? 18 : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
    {
      id: 'lucia-m2-sheer',
      label: 'Mindscape 2: Sheer DMG +15% with Darkbreaker in an Ether Veil',
      stat: 'sheerDmg',
      toggle: { kind: 'switch', label: 'Darkbreaker in an Ether Veil' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 2 ? 15 : 0),
      blockedBy: needsMindscape(2),
      confidence: 'sourced',
    },
  ],
  // Lycaon
  '1141': [
    {
      id: 'lycaon-ice-res',
      label: 'Core Skill: the enemy\'s Ice RES -25% after his EX Special or Assist Follow-Up hits',
      stat: 'resShred',
      element: 'Ice',
      toggle: { kind: 'switch', label: 'After his EX Special or Follow-Up' },
      value: (c) => (switchOn(c) ? 25 : 0),
      confidence: 'sourced',
    },
    // genshin-optimizer counts it as RES too
    {
      id: 'lycaon-other-dmg',
      label: 'Core Skill: the enemy takes 30% more DMG of the other attributes after his EX Special or Assist Follow-Up hits',
      stat: 'resShred',
      toggle: { kind: 'switch', label: 'After his EX Special or Follow-Up' },
      value: (c) => (switchOn(c) && c.receiver.element !== 'Ice' ? 30 : 0),
      blockedBy: (c) => (c.receiver.element === 'Ice' ? 'Ice agents get the Ice RES cut instead' : undefined),
      confidence: 'sourced',
    },
    {
      id: 'lycaon-stun',
      label: 'Additional Ability: the stunned enemy\'s stun multiplier +35%, with another Ice, Victoria Housekeeping or Anomaly agent',
      stat: 'stunBonus',
      value: (c) => (abilityCount(c.squad, 'Ice', 'VictoriaHousekeepingCo', ['Anomaly']) >= 3 ? 35 : 0),
      blockedBy: (c) =>
        abilityCount(c.squad, 'Ice', 'VictoriaHousekeepingCo', ['Anomaly']) < 3 ? 'Needs 3 Ice, Victoria Housekeeping or Anomaly agents' : undefined,
      confidence: 'sourced',
    },
  ],
  // Pan Yinhu
  '1421': [{
    id: 'panyinhu-sheer-force',
    label: 'Core Skill: Meridian Flow, Sheer Force +18% of his ATK (up to 540; 24% and 720 at Mindscape 6)',
    stat: ZzzStats.SHEER_FORCE_FLAT,
    toggle: { kind: 'switch', label: 'Meridian Flow' },
    value: (c) => {
      if (!switchOn(c)) return 0
      const m6 = c.giver.mindscape >= 6
      return Math.min(m6 ? 720 : 540, c.giverStats.atk * ([0.09, 0.105, 0.12, 0.135, 0.15, 0.165, 0.18][c.giver.levels.core] + (m6 ? 0.06 : 0)))
    },
    confidence: 'sourced',
  }, {
    id: 'panyinhu-dmg-taken',
    label: 'Additional Ability: the enemy takes 20% more DMG with Depleted Qi (+10% at Mindscape 1), with another Rupture or Yunkui Summit agent',
    stat: 'dmgTaken',
    toggle: { kind: 'switch', label: 'Depleted Qi' },
    value: (c) => switchOn(c) && abilityCount(c.squad, '', 'YunkuiSummit', ['Rupture']) >= 2 ? 20 + (c.giver.mindscape >= 1 ? 10 : 0) : 0,
    blockedBy: (c) => (abilityCount(c.squad, '', 'YunkuiSummit', ['Rupture']) < 2 ? 'Needs 2 Rupture agents or Yunkui Summit members' : undefined),
    confidence: 'sourced',
  }],
  // Piper
  '1281': [{
    id: 'piper-dmg',
    label: 'Additional Ability: squad DMG +18% at 20 Power, with another Anomaly, Physical or Sons of Calydon member',
    stat: ZzzStats.ELEMENT_DMG,
    toggle: { kind: 'switch', label: '20 Power' },
    value: (c) => (switchOn(c) && abilityCount(c.squad, 'Physical', 'SonsOfCalydon', ['Anomaly']) >= 4 ? 18 : 0),
    blockedBy: (c) => abilityCount(c.squad, 'Physical', 'SonsOfCalydon', ['Anomaly']) < 4 ? 'Needs 4 Anomaly, Physical or Sons of Calydon counts' : undefined,
    confidence: 'sourced',
  }],
  // Qingyi
  '1251': [
    {
      id: 'qingyi-stun',
      label: 'Core Skill: Subjugation, the enemy\'s stun multiplier +4% per stack (up to 20; x1.35 at Mindscape 2)',
      stat: 'stunBonus',
      toggle: { kind: 'stacks', label: 'Subjugation (max 20)', max: () => 20 },
      value: (c) => (typeof c.setting === 'number' ? [2, 2.4, 2.7, 3, 3.4, 3.7, 4][c.giver.levels.core] * c.setting * (c.giver.mindscape >= 2 ? 1.35 : 1) : 0),
      confidence: 'sourced',
    },
    {
      id: 'qingyi-m1-def',
      label: 'Mindscape 1: the enemy\'s DEF -15% after she spends 25 Voltage',
      stat: 'defShred',
      toggle: { kind: 'switch', label: 'Spent 25 Voltage' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 1 ? 15 : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
    {
      id: 'qingyi-m6-res',
      label: 'Mindscape 6: the enemy\'s RES -20% after Moonlit Blossoms hit',
      stat: 'resShred',
      toggle: { kind: 'switch', label: 'Moonlit Blossoms hit' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 6 ? 20 : 0),
      blockedBy: needsMindscape(6),
      confidence: 'sourced',
    },
  ],
  // Sunbringer (her Additional Ability, the user's screenshot)
  '1601': [
    {
      id: 'sunbringer-all-wishes-united',
      label: 'Additional Ability: All Wishes United, Armorer agents\' Laceration DMG +25%, with another Stun, Defense or Armorer agent in the squad',
      stat: 'lacerationDmg',
      toggle: { kind: 'switch', label: 'All Wishes United' },
      value: (c) => (switchOn(c) && c.receiver.specialty === 'Armorer' && sunbringerQualifies(c) ? 25 : 0),
      blockedBy: (c) =>
        c.receiver.specialty !== 'Armorer' ? 'Only for Armorer agents' : sunbringerQualifies(c) ? undefined : 'Needs another Stun, Defense or Armorer agent',
      confidence: 'sourced',
    },
  ],
  // Roxy
  '1621': [
    {
      id: 'roxy-contamination',
      label: 'Core Skill: Contamination, CRIT DMG +0.4% per 1% of her CRIT Rate (up to 40%; Armorer agents get Laceration DMG instead, not counted)',
      stat: ZzzStats.CRIT_DMG,
      toggle: { kind: 'switch', label: 'Contamination' },
      value: (
        c,
      ) => (switchOn(c) && c.receiver.specialty !== 'Armorer' && !needsContamination(c)
        ? Math.min([22, 25, 28, 31, 34, 37, 40][c.giver.levels.core], 0.4 * c.giverStats.critRate)
        : 0),
      blockedBy: (c) => (c.receiver.specialty === 'Armorer' ? 'Armorer agents get Laceration DMG instead' : needsContamination(c)),
      confidence: 'sourced',
    },
    {
      id: 'roxy-contamination-laceration',
      label: 'Core Skill: Contamination, Armorer agents\' Laceration DMG +0.2% per 1% of her CRIT Rate (up to 20%)',
      stat: 'lacerationDmg',
      toggle: { kind: 'switch', label: 'Contamination' },
      value: (
        c,
      ) => (switchOn(c) && c.receiver.specialty === 'Armorer'
        ? Math.min([10, 11.5, 13, 14.5, 16, 17.5, 20][c.giver.levels.core], 0.2 * c.giverStats.critRate)
        : 0),
      blockedBy: (c) => (c.receiver.specialty === 'Armorer' ? undefined : 'Only for Armorer agents'),
      confidence: 'sourced',
    },
    {
      id: 'roxy-stun',
      label: 'Additional Ability: the enemy\'s stun multiplier +30% (+30% more at Mindscape 2), with an Attack, Rupture or Armorer agent',
      stat: 'stunBonus',
      toggle: { kind: 'switch', label: 'Her hits landed' },
      value: (c) => (switchOn(c) && roxyQualifies(c) ? 30 + (c.giver.mindscape >= 2 ? 30 : 0) : 0),
      blockedBy: (c) => (roxyQualifies(c) ? undefined : 'Needs an Attack, Rupture or Armorer agent'),
      confidence: 'sourced',
    },
    {
      id: 'roxy-windswept',
      label: 'Additional Ability: direct Wind and Contamination attribute DMG +8% on a Windswept enemy, with an Attack, Rupture or Armorer agent',
      stat: 'directDmg',
      toggle: { kind: 'switch', label: 'Windswept' },
      value: (c) => (switchOn(c) && roxyQualifies(c) ? 8 : 0),
      blockedBy: (c) => (roxyQualifies(c) ? undefined : 'Needs an Attack, Rupture or Armorer agent'),
      confidence: 'sourced',
    },
    {
      id: 'roxy-m1-res',
      label: 'Mindscape 1: the enemy\'s RES -15%',
      stat: 'resShred',
      toggle: { kind: 'switch', label: 'Her hits landed' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 1 ? 15 : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
  ],
  // Kafka, Sunna, Cissia and Promeia: the same text as their kits (damage/combatEffects.ts), not checked in game
  // Kafka
  '1651': [
    {
      id: 'kafka-disorder-stun',
      label: 'Core Skill: Disorder DMG gets a +35% stun multiplier on an enemy that isn\'t stunned, and at least 135% on one that is',
      stat: 'disorderStun',
      value: (c) => [18, 20, 23, 26, 29, 32, 35][c.giver.levels.core],
      confidence: 'sourced',
    },
    {
      id: 'kafka-m1-disorder',
      label: 'Mindscape 1: Disorder DMG +25% (a multiplier of its own)',
      stat: 'disorderBuff',
      value: (c) => (c.giver.mindscape >= 1 ? 25 : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
  ],
  // Sunna. How often Cat's Gaze triggers depends on the squad's hits; the start is our estimate, once per skill of hers that applies
  // it (both EX Specials, Chain Attack, Ultimate), and twice more at Mindscape 2 (a Claw Sharpener every 10s)
  '1491': [
    {
      id: 'sunna-atk',
      label: 'Core Skill: Angelic Chord-ination, ATK +30% of her initial ATK (up to 1,050)',
      stat: ZzzStats.ATK,
      toggle: { kind: 'switch', label: 'Angelic Chord-ination' },
      value: (c) => (switchOn(c) ? Math.min([525, 615, 705, 795, 885, 975, 1050][c.giver.levels.core], 0.3 * c.giverStats.atk) : 0),
      confidence: 'sourced',
    },
    delusionReprise('sunna-veil-atk', 'EX Special'),
    {
      id: 'sunna-stun',
      label: 'Additional Ability: the enemy\'s stun multiplier +30%, with another Attack agent or member of her faction',
      stat: 'stunBonus',
      toggle: { kind: 'switch', label: 'Delusion Reprise' },
      value: (c) => (switchOn(c) && sunnaQualifies(c) ? 30 : 0),
      blockedBy: (c) => (sunnaQualifies(c) ? undefined : 'Needs another Attack agent or Angels of Delusion member'),
      confidence: 'sourced',
    },
    {
      id: 'sunna-gaze',
      label:
        'Core Skill: Cat\'s Gaze, an Attack agent deals 300% of ATK, an Anomaly agent 480% as a sure CRIT with CRIT DMG +150% (+200 / +300 points at Mindscape 2)',
      stat: 'catsGaze',
      toggle: { kind: 'stacks', label: 'Times triggered in the rotation', max: () => 15, start: (giver) => (giver.mindscape >= 2 ? 6 : 4) },
      value: (c) => Number(c.setting) * catsGaze(c),
      blockedBy: (c) => (catsGaze(c) ? undefined : 'Only for Attack and Anomaly agents'),
      confidence: 'sourced',
    },
    {
      id: 'sunna-m6-gaze',
      label: 'Mindscape 6: Cat\'s Gaze DMG +50% in Focused Creation! (8s after her EX Special)',
      stat: 'catsGaze',
      toggle: { kind: 'stacks', label: 'Of those, in Focused Creation!', max: () => 15, start: () => 2 },
      value: (c) => (c.giver.mindscape >= 6 ? 0.5 * Number(c.setting) * catsGaze(c) : 0),
      blockedBy: (c) => (catsGaze(c) ? needsMindscape(6)(c) : 'Only for Attack and Anomaly agents'),
      confidence: 'sourced',
    },
    {
      id: 'sunna-m1-def',
      label: 'Mindscape 1: the enemy\'s DEF -7% per Cat\'s Gaze (up to 3 stacks)',
      stat: 'defShred',
      toggle: { kind: 'stacks', label: 'Cat\'s Gaze stacks', max: () => 3 },
      value: (c) => (c.giver.mindscape >= 1 ? 7 * Number(c.setting) : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
    {
      id: 'sunna-m2-atk',
      label: 'Mindscape 2: ATK +10% while she is in an Ether Veil',
      stat: ZzzStats.ATK_P,
      toggle: { kind: 'switch', label: 'Ether Veil' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 2 ? 10 : 0),
      blockedBy: needsMindscape(2),
      confidence: 'sourced',
    },
    {
      id: 'sunna-m4-dmg',
      label: 'Mindscape 4: DMG +18% after her Ultimate',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'After her Ultimate' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 4 ? 18 : 0),
      blockedBy: needsMindscape(4),
      confidence: 'sourced',
    },
  ],
  // Cissia
  '1521': [
    {
      id: 'cissia-def',
      label: 'Core Skill: with Venom, Electric DMG ignores 6% DEF, +1% per 0.12 of her Energy Regen above 1.4 (up to 25%; x1.4 at Mindscape 1)',
      stat: 'defShred',
      element: 'Electric',
      toggle: { kind: 'switch', label: 'Venom' },
      value: (c) => (switchOn(c)
        ? Math.min(
          [12.88, 14.9, 16.92, 18.94, 20.96, 22.98, 25][c.giver.levels.core],
          [3, 3.5, 4, 4.5, 5, 5.5, 6][c.giver.levels.core]
            + Math.max(0, c.giverStats.energyRegen - 1.4) * [0.52, 0.6, 0.68, 0.76, 0.84, 0.92, 1][c.giver.levels.core] / 0.12,
        ) * (c.giver.mindscape >= 1 ? 1.4 : 1)
        : 0),
      confidence: 'sourced',
    },
    {
      id: 'cissia-crit-dmg',
      label: 'Additional Ability: with Venom, CRIT DMG +40%, with another Stun or Electric agent',
      stat: ZzzStats.CRIT_DMG,
      toggle: { kind: 'switch', label: 'Venom' },
      value: (c) => (switchOn(c) && cissiaQualifies(c) ? 40 : 0),
      blockedBy: (c) => (cissiaQualifies(c) ? undefined : 'Needs another Stun or Electric agent'),
      confidence: 'sourced',
    },
    {
      id: 'cissia-veil-crit-dmg',
      label: 'Ultimate: CRIT DMG +5% in Ether Veil: Cold-Blooded',
      stat: ZzzStats.CRIT_DMG,
      toggle: { kind: 'switch', label: 'Cold-Blooded' },
      value: (c) => (switchOn(c) ? 5 : 0),
      confidence: 'sourced',
    },
    {
      id: 'cissia-m1-res',
      label: 'Mindscape 1: ignores 5% Electric RES',
      stat: 'resShred',
      element: 'Electric',
      value: (c) => (c.giver.mindscape >= 1 ? 5 : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
  ],
  // Promeia
  '1541': [
    {
      id: 'promeia-frostbite',
      label: 'Additional Ability: Frostbite lasts 3s longer (3 more ticks of 7.5% in Ice Disorder), with another Anomaly or Support agent',
      stat: 'anomalies',
      element: 'Ice',
      valueLabel: 'of ATK per Disorder',
      // Miyabi's Disorder ends her own Frostburn instead
      value: (c) => (needsPromeiaMate(c) || c.receiver.agentId === MIYABI_ID ? 0 : PROMEIA_FROSTBITE_TICKS),
      blockedBy: (c) => (c.receiver.agentId === MIYABI_ID ? 'Miyabi inflicts Frostburn, not Frostbite' : needsPromeiaMate(c)),
      anomalies: (add) => ({ disorder: { add } }),
      confidence: 'sourced',
    },
    {
      id: 'promeia-abloom',
      label: 'Core Skill: Abloom DMG +0.35% per point of her Anomaly Mastery above 150 (a multiplier of its own)',
      stat: 'abloomBuff',
      value: (c) => 0.35 * Math.max(0, c.giverStats.anomalyMastery - 150),
      confidence: 'sourced',
    },
    {
      id: 'promeia-guilt',
      label: 'Additional Ability: Presumption of Guilt, Abloom ignores 40% DEF (60% at Mindscape 1), with another Anomaly or Support agent',
      stat: 'abloomDefIgnore',
      toggle: { kind: 'switch', label: 'Presumption of Guilt' },
      value: (c) => (switchOn(c) && promeiaQualifies(c) ? (c.giver.mindscape >= 1 ? 60 : 40) : 0),
      blockedBy: (c) => (promeiaQualifies(c) ? undefined : 'Needs another Anomaly or Support agent'),
      confidence: 'sourced',
    },
  ],
  // Robin: her Core Skill and Additional Ability at Core Skill level 7 from the user's screenshots; Guardian Aria's amount
  // (skill level 12) and the Mindscapes from genshin-optimizer's 3.4 update
  '1661': [
    {
      id: 'robin-rousing-aria',
      label: 'Core Skill: Rousing Aria, DMG +20% for 20s after gaining Harmonic Shield',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'Harmonic Shield gained' },
      value: (c) => (switchOn(c) ? [10, 11.7, 13.3, 15, 16.7, 18.3, 20][c.giver.levels.core] : 0),
      confidence: 'confirmed',
    },
    {
      id: 'robin-rhythmic-resonance',
      label: 'Additional Ability: Stun agents\' ATK +80, and +12 per level of hers (800 at level 60)',
      stat: ZzzStats.ATK,
      value: (c) => (c.receiver.specialty === 'Stun' ? 800 : 0),
      // A Stun agent meets the ability too
      blockedBy: (c) => (c.receiver.specialty === 'Stun' ? undefined : 'Only for Stun agents'),
      confidence: 'confirmed',
    },
    {
      id: 'robin-guardian-aria',
      label: 'Special: Guardian Aria, DEF +80 per 1,000 of her HP above 16,000 (800 at 26,000)',
      stat: ZzzStats.DEF,
      toggle: { kind: 'switch', label: 'Backstage Concerto' },
      value: (c) => (switchOn(c) ? guardianAriaDef(c) : 0),
      blockedBy: (c) => (c.giverStats.hp <= 16000 ? 'She needs more than 16,000 HP' : undefined),
      confidence: 'sourced',
    },
    {
      id: 'robin-accent-beat',
      label: 'Core Skill: Accent Beat, 25% more DEF from Guardian Aria',
      stat: ZzzStats.DEF,
      toggle: { kind: 'switch', label: 'Accent Beat spent' },
      value: (c) => (switchOn(c) ? 0.25 * guardianAriaDef(c) : 0),
      blockedBy: (c) => (c.giverStats.hp <= 16000 ? 'She needs more than 16,000 HP' : undefined),
      confidence: 'sourced',
    },
    {
      id: 'robin-m1',
      label: 'Mindscape 1: the squad ignores 20% of the enemy\'s DEF after she spends Accent Beat',
      stat: 'defShred',
      toggle: { kind: 'switch', label: 'Accent Beat spent' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 1 ? 20 : 0),
      blockedBy: (c) => (c.giver.mindscape < 1 ? 'Needs Mindscape 1' : undefined),
      confidence: 'sourced',
    },
    {
      id: 'robin-m2',
      label: 'Mindscape 2: the squad ignores 15% of the enemy\'s RES after her Aftershock',
      stat: 'resShred',
      toggle: { kind: 'switch', label: 'After her Aftershock' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 2 ? 15 : 0),
      blockedBy: (c) => (c.giver.mindscape < 2 ? 'Needs Mindscape 2' : undefined),
      confidence: 'sourced',
    },
    {
      id: 'robin-m6',
      label: 'Mindscape 6: Sharp DMG +15% with Guardian Aria',
      stat: 'sharpDmg',
      toggle: { kind: 'switch', label: 'Backstage Concerto' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 6 && c.receiver.specialty === 'Armorer' ? 15 : 0),
      blockedBy: (c) => (c.receiver.specialty !== 'Armorer' ? 'Only for Armorer agents' : c.giver.mindscape < 6 ? 'Needs Mindscape 6' : undefined),
      confidence: 'sourced',
    },
  ],
  // Orphie & Magus: the same Zeroed In as their own (damage/combatEffects.ts), from their stat screen's Energy Regen
  '1301': [
    {
      id: 'orphie-zeroed-in-atk',
      label: 'Core Skill: Zeroed In, ATK +280, +20 per 0.1 of their Energy Regen above 1.6 (up to 700)',
      stat: ZzzStats.ATK,
      toggle: { kind: 'switch', label: 'Zeroed In' },
      value: (
        c,
      ) => (switchOn(c)
        ? Math.min(
          [340, 400, 460, 520, 580, 640, 700][c.giver.levels.core],
          [130, 155, 180, 205, 230, 255, 280][c.giver.levels.core] + 200 * Math.max(0, c.giverStats.energyRegen - 1.6),
        )
        : 0),
      confidence: 'sourced',
    },
    {
      id: 'orphie-aftershock-def',
      label: 'Additional Ability: Aftershock ignores 25% DEF while Zeroed In, with another Stun or Support agent',
      stat: 'aftershockDefIgnore',
      toggle: { kind: 'switch', label: 'Zeroed In' },
      value: (c) => (switchOn(c) && orphieQualifies(c) && AFTERSHOCK_HITS[c.receiver.agentId] ? 25 : 0),
      blockedBy: (c) => !AFTERSHOCK_HITS[c.receiver.agentId] ? 'Only for agents with Aftershock hits' : 'Needs a Stun or Support agent',
      confidence: 'sourced',
    },
    {
      id: 'orphie-m1-dmg',
      label: 'Mindscape 1: DMG +20% while Zeroed In',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'Zeroed In' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 1 ? 20 : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
  ],
  // Anomaly agents' effects on the whole squad's anomalies, the same as their own kits'
  // Yanagi
  '1221': [{
    id: 'yanagi-disorder',
    label: 'Core Skill: the squad\'s Disorder multiplier +250% after her EX Special',
    stat: 'anomalies',
    valueLabel: 'Disorder multiplier',
    toggle: { kind: 'switch', label: 'After her EX Special' },
    value: (c) => (switchOn(c) && c.receiver.specialty === 'Anomaly' ? [125, 145, 166, 188, 208, 230, 250][c.giver.levels.core] : 0),
    blockedBy: onlyAnomaly,
    anomalies: (add) => ({ disorder: { add } }),
    confidence: 'sourced',
  }],
  // Burnice
  '1171': [{
    id: 'burnice-burn',
    label: 'Additional Ability: Burn lasts 3s longer (6 more ticks of 50%, also in Disorder), with another Anomaly agent or Sons of Calydon member',
    stat: 'anomalies',
    element: 'Fire',
    valueLabel: 'of ATK per Burn',
    value: (c) => (others(c).some((m) => m.specialty === 'Anomaly' || m.faction === 'SonsOfCalydon') ? BURNICE_BURN_TICKS : 0),
    blockedBy: () => 'Needs another Anomaly agent or Sons of Calydon member',
    anomalies: (add) => ({ burn: { add }, disorder: { add } }),
    confidence: 'sourced',
  }],
  // Jane
  '1261': [{
    id: 'jane-flinch',
    label: 'Core Skill: Flinch lasts 5s longer on enemies Jane has Gnawed (5 more ticks of 7.5% in Physical Disorder)',
    stat: 'anomalies',
    element: 'Physical',
    valueLabel: 'of ATK per Disorder',
    value: (c) => (c.receiver.specialty === 'Anomaly' ? JANE_FLINCH_TICKS : 0),
    blockedBy: onlyAnomaly,
    anomalies: (add) => ({ disorder: { add, secondsLonger: JANE_FLINCH_SECONDS } }),
    confidence: 'sourced',
  }],
  // Alice
  '1401': [{
    id: 'alice-disorder',
    label: 'Core Skill: Physical Disorder multiplier +18% per second the Physical anomaly had left',
    stat: 'anomalies',
    element: 'Physical',
    valueLabel: 'Disorder multiplier per second',
    value: (c) => (c.receiver.specialty === 'Anomaly' ? 18 : 0),
    blockedBy: onlyAnomaly,
    anomalies: (addPerSecondLeft) => ({ disorder: { addPerSecondLeft } }),
    confidence: 'sourced',
  }],
  // Vivian
  '1331': [
    {
      id: 'vivian-corruption',
      label: 'Additional Ability: Corruption and its Disorder DMG +12% (a multiplier of its own), with another Anomaly or Ether agent',
      stat: 'anomalies',
      element: 'Ether',
      valueLabel: 'Corruption and Disorder DMG',
      value: (c) => (others(c).some((m) => m.specialty === 'Anomaly' || m.element === 'Ether') ? 12 : 0),
      anomalies: (buff) => ({ corruption: { buff }, disorder: { buff } }),
      confidence: 'sourced',
    },
    {
      id: 'vivian-m1-anomaly',
      label: 'Mindscape 1: Anomaly and Disorder DMG +16% with her Prophecy (a multiplier of its own)',
      stat: 'anomalies',
      valueLabel: 'Anomaly and Disorder DMG',
      toggle: { kind: 'switch', label: 'Prophecy' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 1 && c.receiver.specialty === 'Anomaly' ? 16 : 0),
      blockedBy: (c) => onlyAnomaly(c) ?? needsMindscape(1)(c),
      anomalies: (buff) => ({ anomaly: { buff }, disorder: { buff } }),
      confidence: 'sourced',
    },
  ],
  // Phoenix: Sear
  '1641': [{
    id: 'phoenix-sear',
    label: 'Core Skill: Sear, anomalies can CRIT: CRIT Rate 30% + 0.7% per point of her Anomaly Mastery above 155, CRIT DMG 25% (+15% with 3 Anomaly '
      + 'or Krampus Compliance Authority agents, +25% at Mindscape 1)',
    stat: 'anomalies',
    valueLabel: 'anomaly CRIT Rate',
    toggle: { kind: 'switch', label: 'Sear' },
    value: (c) => (switchOn(c) && c.receiver.specialty === 'Anomaly' ? Math.min(100, 30 + 0.7 * Math.max(0, c.giverStats.anomalyMastery - 155)) : 0),
    blockedBy: onlyAnomaly,
    anomalies: (critRate, giver, squad) => {
      const qualifies = abilityCount(squad, '', 'KrampusComplianceAuthority', ['Anomaly']) >= 3
      const crit = { critRate, critDmg: [12.5, 14.6, 16.7, 18.8, 20.8, 22.9, 25][giver.levels.core] + (qualifies ? 15 : 0) + (giver.mindscape >= 1 ? 25 : 0) }
      return { anomaly: crit, disorder: { ...crit } }
    },
    confidence: 'sourced',
  }],
  // Seed: her Direct Strike partner
  '1461': [
    {
      id: 'seed-vanguard',
      label: 'Core Skill: Direct Strike, her partner\'s ATK +1,000',
      stat: ZzzStats.ATK,
      toggle: { kind: 'switch', label: 'Direct Strike partner' },
      value: (c) => (switchOn(c) && isVanguard(c) ? [100, 225, 350, 475, 600, 725, 1000][c.giver.levels.core] : 0),
      blockedBy: needsVanguard,
      confidence: 'sourced',
    },
    {
      id: 'seed-vanguard-crit-dmg',
      label: 'Core Skill: Direct Strike, her partner\'s CRIT DMG +30%',
      stat: ZzzStats.CRIT_DMG,
      toggle: { kind: 'switch', label: 'Direct Strike partner' },
      value: (c) => (switchOn(c) && isVanguard(c) ? [15, 17.5, 20, 22.5, 25, 27.5, 30][c.giver.levels.core] : 0),
      blockedBy: needsVanguard,
      confidence: 'sourced',
    },
    {
      id: 'seed-vanguard-besiege',
      label: 'Core Skill: Besiege, her partner\'s DMG +25%',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'Besiege' },
      value: (c) => (switchOn(c) && isVanguard(c) ? [12.5, 14.5, 16.5, 18.5, 20.5, 22.5, 25][c.giver.levels.core] : 0),
      blockedBy: needsVanguard,
      confidence: 'sourced',
    },
    {
      id: 'seed-m2-def',
      label: 'Mindscape 2: her partner ignores 20% of the enemy\'s DEF with Besiege',
      stat: 'defShred',
      toggle: { kind: 'switch', label: 'Besiege' },
      value: (c) => (switchOn(c) && isVanguard(c) && c.giver.mindscape >= 2 ? 20 : 0),
      blockedBy: (c) => needsVanguard(c) ?? needsMindscape(2)(c),
      confidence: 'sourced',
    },
  ],
  // Yuzuha: Tanuki Wish
  '1411': [
    {
      id: 'yuzuha-atk',
      label: 'Core Skill: Tanuki Wish, ATK +40% of her initial ATK (up to 1,200)',
      stat: ZzzStats.ATK,
      toggle: { kind: 'switch', label: 'Tanuki Wish' },
      value: (c) => (switchOn(c) ? Math.min([600, 700, 800, 900, 1000, 1100, 1200][c.giver.levels.core], 0.4 * c.giverStats.atk) : 0),
      confidence: 'sourced',
    },
    {
      id: 'yuzuha-dmg',
      label: 'Core Skill: Tanuki Wish, DMG +15% (+15% more after her EX Special or Ultimate hits at Mindscape 2)',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'Tanuki Wish' },
      value: (c) => (switchOn(c) ? 15 + (c.giver.mindscape >= 2 ? 15 : 0) : 0),
      confidence: 'sourced',
    },
    {
      id: 'yuzuha-anomaly',
      label:
        'Additional Ability: attribute anomalies +0.2% per point of her Anomaly Mastery above 100 (up to 20%, x1.3 at Mindscape 1), a multiplier of their own',
      stat: 'anomalyBuff',
      toggle: { kind: 'switch', label: 'Tanuki Wish' },
      value: yuzuhaAnomaly,
      blockedBy: needsYuzuha,
      confidence: 'sourced',
    },
    {
      id: 'yuzuha-disorder',
      label: 'Additional Ability: the same for Disorder DMG',
      stat: 'disorderBuff',
      toggle: { kind: 'switch', label: 'Tanuki Wish' },
      value: yuzuhaAnomaly,
      blockedBy: needsYuzuha,
      confidence: 'sourced',
    },
    {
      id: 'yuzuha-m1-res',
      label: 'Mindscape 1: the enemy\'s RES -10% (Sweet Scare)',
      stat: 'resShred',
      toggle: { kind: 'switch', label: 'Sweet Scare' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 1 ? 10 : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
  ],
  // Zhao
  '1341': [
    {
      id: 'zhao-atk',
      label: 'Core Skill: Ether Veil Wellspring, ATK +1,000',
      stat: ZzzStats.ATK,
      toggle: { kind: 'switch', label: 'Ether Veil Wellspring' },
      value: (c) => (switchOn(c) ? [100, 250, 400, 550, 700, 850, 1000][c.giver.levels.core] : 0),
      confidence: 'sourced',
    },
    WELLSPRING,
    {
      id: 'zhao-dmg',
      label: 'Additional Ability: DMG +10% in an Ether Veil, +1% per 400 of her HP above 15,000 (up to 40%), with another Attack, Anomaly '
        + 'or Support agent',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'In an Ether Veil' },
      blockedBy: needsZhaoMate,
      value: (c) => (switchOn(c) && !needsZhaoMate(c) ? Math.min(40, 10 + Math.max(0, c.giverStats.hp - 15000) / 400) : 0),
      confidence: 'sourced',
    },
    {
      id: 'zhao-m1-res',
      label: 'Mindscape 1: RES ignore 15% while she is off the field',
      stat: 'resShred',
      toggle: { kind: 'switch', label: 'She is off the field' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 1 ? 15 : 0),
      blockedBy: needsMindscape(1),
      confidence: 'sourced',
    },
    {
      id: 'zhao-m2-atk',
      label: 'Mindscape 2: ATK +15% after she restores HP',
      stat: ZzzStats.ATK_P,
      toggle: { kind: 'switch', label: 'After she restores HP' },
      value: (c) => (switchOn(c) && c.giver.mindscape >= 2 ? 15 : 0),
      blockedBy: needsMindscape(2),
      confidence: 'sourced',
    },
  ],
  // Seth
  '1271': [
    {
      id: 'core-anomaly-proficiency',
      label: 'Core Skill: Anomaly Proficiency while shielded (Shield of Resolve)',
      stat: ZzzStats.ANOMALY_PROFICIENCY,
      toggle: { kind: 'switch', label: 'Shielded by Seth' },
      value: (c) => (switchOn(c) ? [50, 62, 75, 85, 90, 95, 100][c.giver.levels.core] : 0),
      confidence: 'sourced',
    },
  ],
}

// By disc set id (the slugified name, data/sets.ts), checked against the in-game text (Dec 30 2026, genshin-optimizer's
// disc_<Set>_gen.json). Yunkui Tales isn't one: its Sheer DMG is the wearer's only, though genshin-optimizer's sheet gives
// it to the squad
// What the squad gets from Mindscapes that the kits above lacked (Dec 30 2026, in-game text; damage/mindscapes.ts has the agent's own)
type MindscapeBuff = Omit<ZzzTeamBuff, 'id' | 'label' | 'value' | 'toggle' | 'confidence'> & { onlyFor?: (c: ZzzBuffContext) => string | undefined }
const mindscapeBuff = (id: string, level: number, label: string, toggle: string | [string, number], amount: number, rest: MindscapeBuff): ZzzTeamBuff => {
  const { onlyFor, ...buff } = rest
  return {
    ...buff,
    id: `${id}-squad-m${level}`,
    label: `Mindscape ${level}: ${label}`,
    toggle: typeof toggle === 'string' ? { kind: 'switch', label: toggle } : { kind: 'stacks', label: toggle[0], max: () => toggle[1] },
    // amount is per stack for stacks
    value: (c) => (switchOn(c) && c.giver.mindscape >= level && !onlyFor?.(c) ? amount * (typeof toggle === 'string' ? 1 : Number(c.setting)) : 0),
    blockedBy: (c) => needsMindscape(level)(c) ?? onlyFor?.(c),
    confidence: 'sourced',
  }
}

const MINDSCAPE_BUFFS: Record<string, ZzzTeamBuff[]> = {
  '1481': [mindscapeBuff('dialyn', 2, 'DMG +15% against an enemy with Malicious Complaint', 'Malicious Complaint', 15, { stat: ZzzStats.ELEMENT_DMG })],
  '1311': [mindscapeBuff('astra-daze', 4, 'a Stun agent\'s Quick Assist Daze +50% in Idyllic Cadenza', 'Idyllic Cadenza', 50, {
    stat: 'daze',
    dazeHits: ['quickAssist'],
    onlyFor: (c) => (c.receiver.specialty === 'Stun' ? undefined : 'Only for Stun agents'),
  })],
  '1071': [mindscapeBuff('caesar', 1, 'the enemy\'s RES -15% around whoever has her shield', 'Shielded by Caesar', 15, { stat: 'resShred' })],
  '1211': [mindscapeBuff('rina', 6, 'Electric DMG +15% after her EX Special, Chain Attack or Ultimate', 'After her EX Special', 15, {
    stat: ZzzStats.ELEMENT_DMG,
    element: 'Electric',
  })],
  '1131': [mindscapeBuff('soukaku', 4, 'the enemy\'s Ice RES -10% after Fly the Flag', 'Hit by Fly the Flag', 10, { stat: 'resShred', element: 'Ice' })],
  '1181': [mindscapeBuff('grace', 2, 'the enemy\'s Electric RES -8.5% after a grenade', 'Grenade hit', 8.5, { stat: 'resShred', element: 'Electric' })],
  '1061': [
    mindscapeBuff('corin', 2, 'the enemy\'s Physical RES -0.5% per hit (up to 20)', ['Hits (max 20)', 20], 0.5, { stat: 'resShred', element: 'Physical' }),
  ],
  '1171': [mindscapeBuff('burnice', 2, 'PEN Ratio +4% per Thermal Penetration (up to 5)', ['Thermal Penetration (max 5)', 5], 4, { stat: ZzzStats.PEN_RATIO })],
  '1221': [mindscapeBuff('yanagi', 4, 'PEN Ratio +16% against Exposed enemies', 'Exposed', 16, { stat: ZzzStats.PEN_RATIO })],
  '1261': [
    {
      id: 'jane-squad-assault-crit',
      label: 'Core Skill: Assault can CRIT against Gnawed enemies, its CRIT Rate from her Anomaly Proficiency, CRIT DMG 50% (100% at Mindscape 2)',
      stat: 'anomalies',
      element: 'Physical',
      valueLabel: 'Assault CRIT Rate',
      toggle: { kind: 'switch', label: 'Gnawed' },
      value: (c) => {
        if (!switchOn(c) || c.receiver.specialty !== 'Anomaly') return 0
        const core = c.giver.levels.core
        const perAp = [0.1, 0.11, 0.12, 0.13, 0.14, 0.15, 0.16][core]
        return Math.min(100, [20, 25, 28, 31, 34, 37, 40][core] + perAp * c.giverStats.anomalyProficiency)
      },
      blockedBy: onlyAnomaly,
      anomalies: (critRate, giver) => ({ assault: { critRate, critDmg: giver.mindscape >= 2 ? 100 : 50 } }),
      confidence: 'sourced',
    },
    mindscapeBuff('jane', 2, 'Assault on Gnawed enemies ignores 15% DEF', 'Gnawed', 15, {
      stat: 'anomalies',
      element: 'Physical',
      valueLabel: 'Assault DEF ignore',
      onlyFor: onlyAnomaly,
      anomalies: (defIgnore) => ({ assault: { defIgnore } }),
    }),
    mindscapeBuff('jane', 4, 'attribute anomaly DMG +18% after an Assault or Disorder (a multiplier of its own)', 'After Assault or Disorder', 18, {
      stat: 'anomalies',
      onlyFor: onlyAnomaly,
      anomalies: (buff) => ({ anomaly: { buff } }),
    }),
  ],
  '1351': [mindscapeBuff('pulchra', 6, 'her Binding Trap\'s 30% counts for every hit', 'Binding Trap', 30, {
    stat: ZzzStats.ELEMENT_DMG,
    onlyFor: needsPulchraMate,
  })],
  '1401': [
    mindscapeBuff('alice', 1, 'the enemy\'s DEF -20% after her Assault', 'After an Assault', 20, { stat: 'defShred' }),
    mindscapeBuff('alice', 2, 'Assault and Physical Disorder DMG +15% (a multiplier of its own)', 'Counted', 15, {
      stat: 'anomalies',
      element: 'Physical',
      onlyFor: onlyAnomaly,
      anomalies: (buff) => ({ assault: { buff }, disorder: { buff } }),
    }),
  ],
  '1561': [mindscapeBuff('velina', 1, 'Windswept ignores 20% Wind RES', 'Counted', 20, {
    stat: 'anomalies',
    element: 'Wind',
    onlyFor: onlyAnomaly,
    anomalies: (resIgnore) => ({ wind: { resIgnore } }),
  })],
  // One Sugar Point per 0.4s charged, so usually 2 shells
  '1411': [{
    ...mindscapeBuff('yuzuha', 6, 'Disorder multiplier +105% per shell that hit (up to 3)', ['Shells (max 3)', 3], 105, {
      stat: 'anomalies',
      valueLabel: 'Disorder multiplier',
      onlyFor: onlyAnomaly,
      anomalies: (add) => ({ disorder: { add } }),
    }),
    toggle: { kind: 'stacks', label: 'Shells (max 3)', max: () => 3, start: () => 2 },
  }],
  '1571': [mindscapeBuff('norma', 1, 'the enemy\'s RES -15% after a warhead hits', 'Warhead hit', 15, { stat: 'resShred' })],
  '1511': [
    mindscapeBuff('nangong', 1, 'the enemy\'s RES -18% after her Basic Attack or EX Special', 'After her Basic or EX Special', 18, { stat: 'resShred' }),
  ],
  '1581': [
    mindscapeBuff('remielle', 1, 'attribute anomaly DMG +10% in Phase Flow', 'Phase Flow', 10, {
      stat: 'anomalies',
      onlyFor: onlyAnomaly,
      anomalies: (dmg) => ({ anomaly: { dmg } }),
    }),
    mindscapeBuff('remielle', 2, 'Refringe Coefficient +20%, and anomalies ignore 15% DEF', 'Prismatic', 20, {
      stat: 'anomalies',
      onlyFor: onlyAnomaly,
      anomalies: (buff) => ({ anomaly: { buff, defIgnore: 15 } }),
    }),
  ],
  // Claret's Remnant Edge: every Armorer in the squad
  '1611': [{
    id: 'claret-remnant-edge',
    label: 'Additional Ability: Armorers\' Laceration DMG +25% after a Maim, with another Stun, Armorer or Electric agent',
    stat: 'lacerationDmg',
    toggle: { kind: 'switch', label: 'Remnant Edge' },
    value: (c) => (switchOn(c) && c.receiver.specialty === 'Armorer' ? 25 : 0),
    blockedBy: () => 'Only for Armorer agents',
    confidence: 'sourced',
  }],
}

// Rina's flat ATK or DEF from her PEN Ratio
const rinaFlat = (id: string, stat: 'ATK' | 'DEF', { perPen, max }: { perPen: number[], max: number }): ZzzTeamBuff => ({
  id,
  label: `Awakened Potential: ${stat} per 1% of her PEN Ratio (up to ${max})`,
  stat: ZzzStats[stat],
  toggle: { kind: 'switch', label: 'Bangboo on the field' },
  value: (c) => (switchOn(c) ? Math.min(max, perPen[potentialOf(c)] * (c.giverStats.penRatio + RINA_PEN_RATIO)) : 0),
  blockedBy: needsPotential(2),
  confidence: 'sourced',
})

// What Awakened Potential gives the squad (damage/potentialEffects.ts has the sources, and the agents' own part)
const POTENTIAL_BUFFS: Record<string, ZzzTeamBuff[]> = {
  '1391': [
    {
      id: 'jufufu-potential-stun',
      label: `Awakened Potential: the enemy's stun multiplier +${JUFUFU_STUN}% in Tiger's Roar, with another Attack or Rupture agent`,
      stat: 'stunBonus',
      toggle: { kind: 'switch', label: 'Tiger\'s Roar' },
      value: (c) => (switchOn(c) && potentialOf(c) >= 1 && !needsJufufuMate(c) ? JUFUFU_STUN : 0),
      blockedBy: (c) => needsPotential(1)(c) ?? needsJufufuMate(c),
      confidence: 'sourced',
    },
    {
      id: 'jufufu-potential-chain',
      label: 'Awakened Potential: Chain Attack final DMG +3-10% in Tiger\'s Roar (a multiplier of its own)',
      stat: 'chainFinal',
      toggle: { kind: 'switch', label: 'Tiger\'s Roar' },
      value: (c) => (switchOn(c) ? JUFUFU_CHAIN_DMG[potentialOf(c)] : 0),
      blockedBy: needsPotential(2),
      confidence: 'sourced',
    },
    {
      id: 'jufufu-potential-ult',
      label: 'Awakened Potential: Ultimate final DMG +8-25% in Tiger\'s Roar (a multiplier of its own)',
      stat: 'ultFinal',
      toggle: { kind: 'switch', label: 'Tiger\'s Roar' },
      value: (c) => (switchOn(c) ? JUFUFU_ULT_DMG[potentialOf(c)] : 0),
      blockedBy: needsPotential(2),
      confidence: 'sourced',
    },
  ],
  '1101': [
    {
      id: 'koleda-potential-dmg',
      label: `Awakened Potential: DMG +${KOLEDA_FURNACE_DMG}% after she spends Furnace Fire`,
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'switch', label: 'Furnace Fire spent' },
      value: (c) => (switchOn(c) && potentialOf(c) >= 1 ? KOLEDA_FURNACE_DMG : 0),
      blockedBy: needsPotential(1),
      confidence: 'sourced',
    },
    {
      id: 'koleda-potential-crit-dmg',
      label: 'Awakened Potential: CRIT DMG for everyone but Armorers',
      stat: ZzzStats.CRIT_DMG,
      toggle: { kind: 'switch', label: 'Counted' },
      value: (c) => (switchOn(c) && c.receiver.specialty !== 'Armorer' ? KOLEDA_CRIT_DMG[potentialOf(c)] : 0),
      blockedBy: (c) => (c.receiver.specialty === 'Armorer' ? 'Armorer agents get Laceration DMG instead' : needsPotential(2)(c)),
      confidence: 'sourced',
    },
    {
      id: 'koleda-potential-laceration',
      label: 'Awakened Potential: Laceration DMG for Armorers',
      stat: 'lacerationDmg',
      toggle: { kind: 'switch', label: 'Counted' },
      value: (c) => (switchOn(c) && c.receiver.specialty === 'Armorer' ? KOLEDA_LACERATION_DMG[potentialOf(c)] : 0),
      blockedBy: (c) => (c.receiver.specialty === 'Armorer' ? needsPotential(2)(c) : 'Only for Armorer agents'),
      confidence: 'sourced',
    },
  ],
  '1211': [rinaFlat('rina-potential-atk', 'ATK', RINA_ATK), rinaFlat('rina-potential-def', 'DEF', RINA_DEF)],
  '1331': [
    {
      id: 'vivian-potential-dmg',
      label: `Awakened Potential: DMG +${VIVIAN_TEAM_DMG}% per Featherbloom (up to 3)`,
      stat: ZzzStats.ELEMENT_DMG,
      toggle: { kind: 'stacks', label: 'Featherblooms (max 3)', max: () => 3 },
      value: (c) => (potentialOf(c) >= 2 ? VIVIAN_TEAM_DMG * Number(c.setting) : 0),
      blockedBy: needsPotential(2),
      confidence: 'sourced',
    },
    {
      id: 'vivian-potential-disorder',
      label: `Awakened Potential: Disorder DMG +${VIVIAN_DISORDER_DMG}% (a multiplier of its own)`,
      stat: 'anomalies',
      valueLabel: 'Disorder DMG',
      toggle: { kind: 'switch', label: 'Counted' },
      value: (c) => (switchOn(c) && potentialOf(c) >= 2 && c.receiver.specialty === 'Anomaly' ? VIVIAN_DISORDER_DMG : 0),
      blockedBy: (c) => onlyAnomaly(c) ?? needsPotential(2)(c),
      anomalies: (buff) => ({ disorder: { buff } }),
      confidence: 'sourced',
    },
  ],
}

export const AGENT_BUFFS: Record<string, ZzzTeamBuff[]> = Object.fromEntries(
  [...new Set([CORE_AGENT_BUFFS, MINDSCAPE_BUFFS, POTENTIAL_BUFFS].flatMap(Object.keys))].map((
    id,
  ) => [id, [...(CORE_AGENT_BUFFS[id] ?? []), ...(MINDSCAPE_BUFFS[id] ?? []), ...(POTENTIAL_BUFFS[id] ?? [])]]),
)

export const SET_4PC_BUFFS: Record<string, ZzzTeamBuff[]> = {
  'swing-jazz': [{
    id: 'swing-jazz',
    label: 'Swing Jazz 4-piece: DMG Bonus after a Chain Attack or Ultimate',
    stat: ZzzStats.ELEMENT_DMG,
    toggle: { kind: 'switch', label: 'After a Chain Attack or Ultimate' },
    value: (c) => (switchOn(c) ? 15 : 0),
    nonStacking: 'swing-jazz',
    confidence: 'sourced',
  }],
  'astral-voice': [{
    id: 'astral-voice',
    label: 'Astral Voice 4-piece: DMG +8% per Astral stack, only for the agent who enters by Quick Assist',
    stat: ZzzStats.ELEMENT_DMG,
    // One stack per Quick Assist, for 15s. Astra Yao keeps setting them off; the others do about once a turn (our estimate)
    toggle: { kind: 'stacks', label: 'Astral stacks on entering (max 3)', max: () => 3, start: (giver) => (giver.agentId === '1311' ? 3 : 1) },
    value: (c) => (typeof c.setting === 'number' ? 8 * c.setting : 0),
    nonStacking: 'astral-voice',
    confidence: 'sourced',
  }],
  'moonlight-lullaby': [{
    id: 'moonlight-lullaby',
    label: 'Moonlight Lullaby 4-piece: DMG Bonus after a Support\'s EX Special or Ultimate',
    stat: ZzzStats.ELEMENT_DMG,
    toggle: { kind: 'switch', label: 'After their EX Special or Ultimate' },
    value: (c) => (switchOn(c) && c.giver.specialty === 'Support' ? 18 : 0),
    blockedBy: (c) => (c.giver.specialty !== 'Support' ? 'Only when a Support wears it' : undefined),
    nonStacking: 'moonlight-lullaby',
    confidence: 'sourced',
  }],
  'king-of-the-summit': [{
    id: 'king-of-the-summit',
    label: 'King of the Summit 4-piece: CRIT DMG after a Stun agent\'s EX Special or Chain Attack (doubled at 50%+ CRIT Rate)',
    stat: ZzzStats.CRIT_DMG,
    toggle: { kind: 'switch', label: 'After their EX Special or Chain Attack' },
    value: (c) => (switchOn(c) && c.giver.specialty === 'Stun' ? (c.giverStats.critRate >= 50 ? 30 : 15) : 0),
    blockedBy: (c) => (c.giver.specialty !== 'Stun' ? 'Only when a Stun agent wears it' : undefined),
    nonStacking: 'king-of-the-summit',
    confidence: 'sourced',
  }],
  'proto-punk': [{
    id: 'proto-punk',
    label: 'Proto Punk 4-piece: DMG +15% after a Defensive or Evasive Assist',
    stat: ZzzStats.ELEMENT_DMG,
    toggle: { kind: 'switch', label: 'After a Defensive or Evasive Assist' },
    value: (c) => (switchOn(c) ? 15 : 0),
    nonStacking: 'proto-punk',
    confidence: 'sourced',
  }],
  'bloodwing-nocturne': [{
    id: 'bloodwing-nocturne',
    label: 'Bloodwing Nocturne 4-piece: Sharp DMG after a Stun agent\'s EX Special or Chain Attack (50%+ CRIT Rate)',
    stat: 'sharpDmg',
    toggle: { kind: 'switch', label: 'After their EX Special or Chain Attack' },
    value: (c) => (switchOn(c) && c.giver.specialty === 'Stun' && c.giverStats.critRate >= 50 && c.receiver.specialty === 'Armorer' ? 8 : 0),
    blockedBy: (c) =>
      c.receiver.specialty !== 'Armorer'
        ? 'Only for Armorer agents'
        : c.giver.specialty !== 'Stun'
        ? 'Only when a Stun agent wears it'
        : c.giverStats.critRate < 50
        ? 'They need 50% CRIT Rate'
        : undefined,
    nonStacking: 'bloodwing-nocturne',
    confidence: 'sourced',
  }],
  'bunny-in-wonderland': [{
    id: 'bunny-in-wonderland',
    label: 'Bunny in Wonderland 4-piece: DMG Bonus per Defense agent\'s EX Special or Assist (3 stacks)',
    stat: ZzzStats.ELEMENT_DMG,
    toggle: { kind: 'stacks', label: 'Stacks (max 3)', max: () => 3 },
    value: (c) => (c.giver.specialty === 'Defense' && typeof c.setting === 'number' ? 6 * c.setting : 0),
    blockedBy: (c) => (c.giver.specialty !== 'Defense' ? 'Only when a Defense agent wears it' : undefined),
    nonStacking: 'bunny-in-wonderland',
    confidence: 'sourced',
  }],
}

// What a teammate's W-Engine gives the squad, by W-Engine id, from genshin-optimizer's W-Engine sheets with the R1-R5
// values from its generated stats (libs/zzz/formula/src/data/wengine/sheets, libs/zzz/stats/src/allStat_gen.json).
// Only when the wearer is of the engine's specialty, like the game (GO's cmpSpecialtyAndEquipped); the refinement comes
// from their saved build. Two of the same engine don't stack
type EngineBuff = Omit<ZzzTeamBuff, 'value' | 'nonStacking' | 'confidence'> & {
  // R1-R5, times the stack count for stacks
  values: number[],
  // The wearer must be of this attribute (Chief Sidekick, Joyau Dore), or one of the agents who can set it off
  giverElement?: string,
  needs?: Trigger,
}

function engineBuffs(name: string, specialty: string, buffs: EngineBuff[]): ZzzTeamBuff[] {
  return buffs.map(({ values, giverElement, needs, ...buff }) => ({
    ...buff,
    label: `${name}: ${buff.label}`,
    value: (c) => {
      if (c.giver.specialty !== specialty || (giverElement && c.giver.element !== giverElement) || c.setting === false) return 0
      if (needs && !needs.agents.includes(c.giver.agentId)) return 0
      const value = values[Math.min(5, Math.max(1, c.refinement)) - 1] ?? 0
      return buff.toggle?.kind === 'stacks' ? value * Number(c.setting) : value
    },
    blockedBy: (c) =>
      c.giver.specialty !== specialty
        ? `Only when a ${specialty} agent wears it`
        : giverElement && c.giver.element !== giverElement
        ? `Only when a ${giverElement} agent wears it`
        : needs && !needs.agents.includes(c.giver.agentId)
        ? `Only worn by ${needs.label}`
        : undefined,
    nonStacking: `${name}:${buff.id}`,
    confidence: 'sourced',
  }))
}

const stacks = (label: string, max: number): ZzzBuffToggle => ({ kind: 'stacks', label: `${label} (max ${max})`, max: () => max })
const after = (label: string): ZzzBuffToggle => ({ kind: 'switch', label })

export const W_ENGINE_TEAM_BUFFS: Record<string, ZzzTeamBuff[]> = {
  '12004': engineBuffs('Reverb Mark I', 'Support', [
    { id: 'impact', label: 'Impact after an EX Special', stat: 'dazeImpact', toggle: after('After EX Special'), values: [8, 9, 10, 11, 12] },
  ]),
  '12005': engineBuffs('Reverb Mark II', 'Support', [
    {
      id: 'ap',
      label: 'Anomaly Proficiency after an EX Special or Chain Attack',
      stat: ZzzStats.ANOMALY_PROFICIENCY,
      toggle: after('After EX Special or Chain'),
      values: [10, 12, 13, 15, 16],
    },
    {
      id: 'am',
      label: 'Anomaly Mastery after an EX Special or Chain Attack',
      stat: ZzzStats.ANOMALY_MASTERY_FLAT,
      toggle: after('After EX Special or Chain'),
      values: [10, 12, 13, 15, 16],
    },
  ]),
  // Against the enemy whose weakness the wearer hit, for 12s
  '14002': engineBuffs('Unfettered Game Ball', 'Support', [
    {
      id: 'crit-rate',
      label: 'CRIT Rate after hitting an elemental weakness',
      stat: ZzzStats.CRIT_RATE,
      toggle: after('Weakness hit'),
      values: [12, 13.5, 15.5, 17.5, 20],
    },
  ]),
  '14121': engineBuffs('Weeping Cradle', 'Support', [
    {
      id: 'dmg',
      label: 'DMG Bonus while the wearer keeps hitting (at full strength)',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: after('Wearer keeps hitting'),
      values: [20.2, 24.5, 30, 35.5, 39.8],
    },
  ]),
  '12006': engineBuffs('Reverb Mark III', 'Support', [
    { id: 'atk', label: 'ATK after a Chain Attack or Ultimate', stat: ZzzStats.ATK_P, toggle: after('After Chain or Ultimate'), values: [8, 9, 10, 11, 12] },
  ]),
  '13103': engineBuffs('The Vault', 'Support', [
    {
      id: 'dmg',
      label: 'DMG Bonus after an Ether hit',
      stat: ZzzStats.ELEMENT_DMG,
      giverElement: 'Ether',
      toggle: after('After an Ether hit'),
      values: [15, 17.5, 20, 22, 24],
    },
  ]),
  '13113': engineBuffs('Bashful Demon', 'Support', [
    { id: 'atk', label: 'ATK per EX Special', stat: ZzzStats.ATK_P, toggle: stacks('EX Specials', 4), values: [2, 2.3, 2.6, 2.9, 3.2] },
  ]),
  '13115': engineBuffs('Kaboom the Cannon', 'Support', [
    { id: 'atk', label: 'ATK per squad hit', stat: ZzzStats.ATK_P, toggle: stacks('Stacks', 4), values: [2.5, 2.8, 3.2, 3.6, 4] },
  ]),
  '14107': engineBuffs('Tusks of Fury', 'Defense', [
    {
      id: 'dmg',
      label: 'DMG Bonus after an Interrupt or Perfect Dodge',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: after('After Interrupt or Perfect Dodge'),
      values: [18, 22.5, 27, 31.5, 36],
    },
    {
      id: 'daze',
      label: 'Daze after an Interrupt or Perfect Dodge',
      stat: 'daze',
      toggle: after('After Interrupt or Perfect Dodge'),
      values: [12, 15, 18, 21, 24],
    },
  ]),
  '14116': engineBuffs('Blazing Laurel', 'Stun', [
    {
      id: 'crit-dmg-ice',
      label: 'Ice CRIT DMG per Wilt stack',
      stat: ZzzStats.CRIT_DMG,
      element: 'Ice',
      toggle: stacks('Wilt', 20),
      values: [1.5, 1.72, 1.95, 2.17, 2.4],
    },
    {
      id: 'crit-dmg-fire',
      label: 'Fire CRIT DMG per Wilt stack',
      stat: ZzzStats.CRIT_DMG,
      element: 'Fire',
      toggle: stacks('Wilt', 20),
      values: [1.5, 1.72, 1.95, 2.17, 2.4],
    },
  ]),
  '14125': engineBuffs('Ice-Jade Teapot', 'Stun', [
    { id: 'dmg', label: 'DMG Bonus at 15+ Tea-riffic stacks', stat: ZzzStats.ELEMENT_DMG, toggle: after('15+ stacks'), values: [20, 23, 26, 29, 32] },
  ]),
  '14131': engineBuffs('Elegant Vanity', 'Support', [
    { id: 'dmg', label: 'DMG Bonus per 25 Energy spent', stat: ZzzStats.ELEMENT_DMG, toggle: stacks('Stacks', 2), values: [10, 11.5, 13, 14.5, 16] },
  ]),
  '14134': engineBuffs('Half-Sugar Bunny', 'Defense', [
    { id: 'atk', label: 'ATK', stat: ZzzStats.ATK_P, values: [10, 11.5, 13, 14.5, 16] },
    { id: 'hp', label: 'HP', stat: ZzzStats.HP_P, values: [10, 11.5, 13, 14.5, 16] },
    {
      id: 'crit-dmg',
      label: 'CRIT DMG after activating or extending the Ether Veil',
      stat: ZzzStats.CRIT_DMG,
      needs: VEIL_OPENERS,
      toggle: after('Ether Veil'),
      values: [30, 34.5, 39, 43.5, 48],
    },
  ]),
  '14139': engineBuffs('Roaring Furnace', 'Stun', [
    {
      id: 'fire-dmg',
      label: 'DMG Bonus per Fire Chain Attack or Ultimate',
      stat: ZzzStats.ELEMENT_DMG,
      giverElement: 'Fire',
      toggle: stacks('Stacks', 2),
      values: [10, 11.5, 13, 14.5, 16],
    },
  ]),
  '14141': engineBuffs('Metanukimorphosis', 'Support', [
    {
      id: 'ap',
      label: 'Anomaly Proficiency after an Aftershock',
      stat: ZzzStats.ANOMALY_PROFICIENCY,
      needs: AFTERSHOCKS,
      toggle: after('After an Aftershock'),
      values: [60, 69, 78, 87, 96],
    },
  ]),
  '14145': engineBuffs('Dreamlit Hearth', 'Support', [
    {
      id: 'dmg',
      label: 'DMG Bonus in the Ether Veil',
      stat: ZzzStats.ELEMENT_DMG,
      needs: VEIL_OPENERS,
      toggle: after('Ether Veil'),
      values: [25, 28.8, 32.5, 36.3, 40],
    },
    { id: 'hp', label: 'HP in the Ether Veil', stat: ZzzStats.HP_P, needs: VEIL_OPENERS, toggle: after('Ether Veil'), values: [15, 17.3, 19.5, 21.8, 24] },
  ]),
  '14148': engineBuffs('Yesterday Calls', 'Stun', [
    {
      id: 'crit-dmg',
      label: 'CRIT DMG at 3 Physical EX Special stacks',
      stat: ZzzStats.CRIT_DMG,
      giverElement: 'Physical',
      toggle: after('3 stacks'),
      values: [30, 34.5, 39, 43.5, 48],
    },
  ]),
  '14149': engineBuffs('Thoughtbop', 'Support', [
    {
      id: 'dmg',
      label: 'DMG Bonus per Physical EX Special',
      stat: ZzzStats.ELEMENT_DMG,
      giverElement: 'Physical',
      toggle: stacks('Stacks', 2),
      values: [12.5, 14.3, 16.1, 17.9, 20],
    },
    { id: 'atk', label: 'ATK at 2 stacks', stat: ZzzStats.ATK_P, giverElement: 'Physical', toggle: after('2 stacks'), values: [10, 11.5, 13, 14.5, 16] },
  ]),
  '14151': engineBuffs('Neon Fantasies', 'Stun', [
    {
      id: 'dmg',
      label: 'DMG Bonus per Ether EX Special or Basic Attack',
      stat: ZzzStats.ELEMENT_DMG,
      giverElement: 'Ether',
      toggle: stacks('Stacks', 2),
      values: [15, 17, 19.5, 21, 24],
    },
  ]),
  '14156': engineBuffs('Joyau Dore', 'Anomaly', [
    {
      id: 'ap',
      label: 'Anomaly Proficiency at 2 Wind EX Special stacks',
      stat: ZzzStats.ANOMALY_PROFICIENCY,
      toggle: after('2 stacks'),
      values: [60, 69, 78, 87, 96],
      giverElement: 'Wind',
    },
  ]),
  '14157': engineBuffs('Chief Sidekick', 'Stun', [
    {
      id: 'dmg',
      label: 'DMG Bonus per Fire EX Special',
      stat: ZzzStats.ELEMENT_DMG,
      toggle: stacks('Stacks', 2),
      values: [12.5, 14.4, 16.3, 18.1, 20],
      giverElement: 'Fire',
    },
  ]),
  '14158': engineBuffs('Ode of Resurrected Wings', 'Anomaly', [
    {
      id: 'dmg',
      label: 'DMG Bonus after Refringe',
      stat: ZzzStats.ELEMENT_DMG,
      needs: REFRINGE,
      toggle: after('After Refringe'),
      values: [30, 34.5, 39, 43.5, 48],
    },
  ]),
  '14136': engineBuffs('Spectral Gaze', 'Stun', [
    {
      id: 'def-shred',
      label: 'enemy DEF shred after an Electric Aftershock',
      stat: 'defShred',
      giverElement: 'Electric',
      needs: AFTERSHOCKS,
      toggle: after('After an Electric Aftershock'),
      values: [25, 28.75, 32.5, 36.25, 40],
    },
  ]),
  '14162': engineBuffs('Crimson Moon Casket', 'Stun', [
    {
      id: 'dmg',
      label: 'DMG Bonus after a Wind EX Special',
      stat: ZzzStats.ELEMENT_DMG,
      giverElement: 'Wind',
      toggle: after('After a Wind EX Special'),
      values: [20, 23, 26, 29, 32],
    },
  ]),
  // Robin's
  '14166': engineBuffs('Iridescent Starsong', 'Defense', [
    {
      id: 'laceration',
      label: 'Laceration DMG after giving a Shield',
      stat: 'lacerationDmg',
      needs: SHIELDS,
      toggle: after('Shield given'),
      values: [15, 17.3, 19.5, 21.8, 24],
    },
    {
      id: 'dmg',
      label: 'DMG Bonus per Aftershock',
      stat: ZzzStats.ELEMENT_DMG,
      needs: AFTERSHOCKS,
      toggle: stacks('Aftershocks', 2),
      values: [8.5, 9.8, 11, 12.3, 13.6],
    },
  ]),
}
