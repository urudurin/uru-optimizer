import {
  ANASTASYA_NEW_WORLD,
  type CombatParty,
  DANICA_GUARD_ATK,
  DANICA_GUARD_CAP,
  NICOLE_GRACE_ATK,
  NICOLE_GRACE_CAP,
  type ReactionBonusKey,
  VALERIY_DIRECTIVE,
  VALERIY_MOMENTUM,
} from 'lib/games/genshin/damage/combatEffects'
import {
  type DamageElement,
  HEXEREI,
  type HitBuff,
  MOONSIGN,
  NICOLE_PROJECTION,
  type SpecialKind,
  type TalentLevels,
} from 'lib/games/genshin/damage/damage'
import { healing } from 'lib/games/genshin/data/healers'
import {
  ascensionOf,
  burstLevel,
  cinderCityBonus,
  needsAscension,
  needsConstellation,
  onlyFor,
  reactsWith,
  receiverElement,
  skillLevel,
  SONG_HITS,
  SONG_LABEL,
  SONG_TOGGLE,
  songFlat,
  songHealing,
} from 'lib/games/genshin/team/buffHelpers'
import { MORE_BUFFS } from 'lib/games/genshin/team/moreBuffs'
import {
  chaliceParty,
  crystallizes,
  dealsStellarConduct,
  dealsStellarSwirl,
  has,
  hasAbsorbed,
  makesConstruct,
  reacts,
  rescueEssentials,
  witchingReaction,
} from 'lib/games/genshin/team/partyConditions'
import {
  type Element,
  ELEMENT_DMG_STAT,
  type GenshinCharacter,
  type GenshinStatKey,
} from 'lib/games/genshin/types'

// Buffs one character's kit, weapon or artifact set gives the team, after Genshin Optimizer's teamBuff model: each is
// a formula over the giver (their own stats, levels, constellation) and the receiver, with an optional toggle or stack
// count. Values come from the in-game descriptions; talent scalings and passive numbers were checked against
// genshin-optimizer's generated stat data and character sheets (https://github.com/frzyc/genshin-optimizer, MIT).
// Personal, non-commercial use.
// Phase 1 covers stats the calculator has, plus enemy DEF and RES shred for the rotation damage (damage/damage.ts).

export type BuffTarget =
  // every member, the giver included
  | 'team'
  // everyone but the giver
  | 'others'
  // only the character on the field
  | 'active'
  // the character switched in after the giver (Thrilling Tales)
  | 'next'

export type BuffToggle =
  // offByDefault: starts off (it depends on something the page can't tell, like who is a Moonsign character)
  // onWith: whether it starts on, from the party (it wins over offByDefault where the party is known). receiver: who gets
  // it, left out for the giver's own share
  | { kind: 'switch', label: string, offByDefault?: boolean, onWith?: (party: CombatParty, giver: GenshinCharacter, receiver?: GenshinCharacter) => boolean }
  // A count from 0 to max (Fanfare points), beginning at max unless start says otherwise. startWith: where it begins in
  // a known party (how many Geo members there are)
  | {
    kind: 'stacks',
    label: string,
    max: (giver: GenshinCharacter) => number,
    step: number,
    start?: (giver: GenshinCharacter) => number,
    startWith?: (party: CombatParty, giver: GenshinCharacter) => number,
  }
  // Which element, for swirl and crystallize effects
  | { kind: 'element', label: string, options: Element[] }

export type BuffSetting = boolean | number | string

// What a buff changes on the enemy instead of the receiver: DEF shred, or RES shred of one element or all of them
// (defIgnore: DEF the receiver's own hits ignore)
export type EnemyDebuffKey = 'defShred' | 'defIgnore' | `resShred:${DamageElement | 'all'}`
// lunarBonus: Lunar Reaction DMG Bonus for every Lunar kind (Moonsign: Ascendant Gleam), for the rotation damage. For
// one Lunar or Stellar kind: its DMG Bonus, flat DMG added to each of its hits (genshin-optimizer's <kind>_dmgInc), and
// CRIT Rate and CRIT DMG for it only, elevation (its own multiplier), and more hits of the triggered reaction on average
export type SpecialStat =
  | `special:${SpecialKind}`
  | `specialFlat:${SpecialKind}`
  | `specialCritRate:${SpecialKind}`
  | `specialCritDmg:${SpecialKind}`
  | `specialElevation:${SpecialKind}`
  | `specialExtra:${SpecialKind}`
// bloomBonus: Bloom DMG Bonus for the receiver's Bloom reactions (Nilou's Bountiful Cores count as Bloom DMG)
// hitFlat: flat DMG added to each of the receiver's hits of flatElements, for as many hits as a stacks toggle says (no
// stacks: every hit) (Shenhe's Icy Quill, Vodyanitsa's Lead Vocal)
// vaporizeBonus: Vaporize DMG Bonus for the receiver's Vaporize reactions (Mona's Hexerei Astral Glow of Mercury)
// extraHit: hits the receiver deals because of the giver, percent of the receiver's ATK each, as many as its stacks toggle
// says (Nicole's Arcane Projections)
// reactionBonus: DMG Bonus for the reactions in reactionKeys (Mona's C1). reactionCrit: CRIT Rate for transformative ones,
// at a CRIT DMG of 100% (Nahida's C2). reactionFlat: flat DMG on them, as many times as flatTriggers (Lauma's Pale Hymn)
// hitBuff: a buff to some of the receiver's hits, from hitBuffOf (Xianyun's Plunging Attack CRIT Rate)
// stellarSwirlBase: percent on triggered Stellar Swirls' base multiplier (Anastasya's A4)
export type BuffStat =
  | GenshinStatKey
  | EnemyDebuffKey
  | 'lunarBonus'
  | 'stellarSwirlBase'
  | 'bloomBonus'
  | 'vaporizeBonus'
  | 'hitFlat'
  | 'extraHit'
  | 'reactionBonus'
  | 'reactionCrit'
  | 'reactionFlat'
  | 'hitBuff'
  | TalentLevelKey
  | SpecialStat

// Talent levels the giver's kit adds for the party (Tartaglia's Normal Attack level)
export type TalentLevelKey = `talentLevel:${keyof TalentLevels}`

export function isTalentLevel(stat: BuffStat): stat is TalentLevelKey {
  return stat.startsWith('talentLevel:')
}

export function isSpecialStat(stat: BuffStat): stat is SpecialStat {
  return stat.startsWith('special')
}

export function isDebuff(stat: BuffStat): stat is EnemyDebuffKey {
  return stat === 'defShred' || stat === 'defIgnore' || stat.startsWith('resShred:')
}

export function debuffLabel(stat: EnemyDebuffKey): string {
  if (stat === 'defShred') return 'enemy DEF shred'
  if (stat === 'defIgnore') return 'enemy DEF ignored'
  const element = stat.slice('resShred:'.length)
  return element === 'all' ? 'enemy RES shred (all)' : `enemy ${element} RES shred`
}

export type BuffContext = {
  giver: GenshinCharacter,
  // The giver's own stats (stat screen, no other buffs) and base ATK (character + weapon)
  giverStats: Partial<Record<GenshinStatKey, number>>,
  giverBaseAtk: number,
  // Their base HP and DEF, for what a weapon adds to their own stats first
  giverBaseHp?: number,
  giverBaseDef?: number,
  receiver: GenshinCharacter,
  // The toggle's value: true/false, a stack count, or an element
  setting: BuffSetting,
  // Every member's element, the receiver included
  elements: Element[],
  // Highest Elemental Mastery among the teammates
  teamMaxElementalMastery: number,
  // Hexerei characters in the party (damage/damage.ts hexereiCount), the receiver included
  hexerei: number,
  // The party's Moonsign level, and the Lunar and Stellar kinds it can trigger
  moonsign: number,
  reactions: SpecialKind[],
}

export type TeamBuff = {
  id: string,
  label: string,
  target: BuffTarget,
  // 'premod': added with the other bonuses (HP/ATK/DEF% scale the base); 'total': added to the final stat
  stage: 'premod' | 'total',
  stat: BuffStat | ((context: BuffContext) => BuffStat | undefined),
  // 0 when it doesn't apply (constellation too low, wrong element...), in display units (20 = 20%)
  value: (context: BuffContext) => number,
  // Why it doesn't apply, when value is 0 for a reason other than the toggle
  blockedBy?: (context: BuffContext) => string | undefined,
  toggle?: BuffToggle,
  // Buffs in the same group don't stack: only the biggest counts (two Noblesse Oblige wearers)
  nonStacking?: string,
  // For hitFlat: the elements of the hits it reaches, and a fixed hit count when its stacks toggle counts something else
  flatElements?: DamageElement[],
  // or kinds of attack, by their DMG Bonus stat (Yun Jin)
  flatCategories?: GenshinStatKey[],
  flatTriggers?: number,
  // For hitFlat: the giver's buff (its id) whose stacks toggle says how many hits (Illuga's A4 on his Nightingale's Song)
  flatTriggersOf?: string,
  // For hitFlat: its hit count also runs out on this kind's hits (Nightingale's Song on Geo and Lunar-Crystallize hits)
  sharesHitsWith?: SpecialKind,
  // For specialFlat: its stacks toggle is how many hits get the flat DMG (Lauma's Pale Hymn, Illuga's Nightingale's Song)
  capsHits?: boolean,
  // For extraHit: the hit's name, and flat DMG each one adds
  hitName?: string,
  hitFlatDmg?: (context: BuffContext) => number,
  // For reactionBonus, reactionCrit and reactionFlat
  reactionKeys?: ReactionBonusKey[],
  // For hitBuff: the buff for the worked-out value
  hitBuffOf?: (value: number) => HitBuff,
  // The giver gets it too and no kit entry says so: team/ownShare.ts makes one. 'final': it grows with the giver's stats
  own?: boolean | 'final',
  confidence: 'confirmed' | 'sourced' | 'unverified',
}

// A Geo or Anemo wearer only reacts with Pyro, Hydro, Electro and Cryo; the wearer's own element always counts
const cinderCityReaches = (giver: GenshinCharacter, receiver: GenshinCharacter) =>
  giver.element === receiver.element
  || !(['Geo', 'Anemo'].includes(giver.element ?? '') && ['Geo', 'Anemo', 'Dendro'].includes(receiver.element ?? ''))

export type BuffSource = { name: string, buffs: TeamBuff[] }

const SWIRL_ELEMENTS: Element[] = ['Pyro', 'Hydro', 'Electro', 'Cryo']

// Talent scalings by level 1-15 (genshin-optimizer skillParam): Shenhe's Burst Cryo and Physical RES shred, Xilonen's
// Skill RES shred, Faruzan's Burst Anemo DMG Bonus, Gorou's Skill DEF, Iansan's Burst ATK cap
const SHENHE_BURST_RES = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 15, 15, 15, 15, 15]
const XILONEN_SKILL_RES = [9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42, 45, 48, 51]
const FARUZAN_BURST_ANEMO = [18, 19.35, 20.7, 22.5, 23.85, 25.2, 27, 28.8, 30.6, 32.4, 34.2, 36, 38.25, 40.5, 42.75]
const GOROU_SKILL_DEF = [206.16, 221.622, 237.084, 257.7, 273.162, 288.624, 309.24, 329.856, 350.472, 371.088, 391.704, 412.32, 438.09, 463.86, 489.63]
// Shenhe's Icy Quill DMG Bonus, percent of her ATK by Skill level (the user's screenshot: 82.2% at level 10)
const SHENHE_QUILL_ATK = [45.66, 49.08, 52.5, 57.07, 60.49, 63.92, 68.48, 73.05, 77.62, 82.18, 86.75, 91.31, 97.02, 102.73, 108.43]
const IANSAN_BURST_ATK_CAP = [330, 370, 410, 450, 490, 530, 570, 610, 650, 690, 730, 770, 810, 850, 890]

// By level 1-15, from genshin-optimizer's skillParam data
const BENNETT_BURST_ATK = [0.56, 0.602, 0.644, 0.7, 0.742, 0.784, 0.84, 0.896, 0.952, 1.008, 1.064, 1.12, 1.19, 1.26, 1.33]
const FURINA_DMG_PER_FANFARE = [0.07, 0.09, 0.11, 0.13, 0.15, 0.17, 0.19, 0.21, 0.23, 0.25, 0.27, 0.29, 0.31, 0.33, 0.35]

// By GOOD character key
// Lunar and Stellar buffs from kits, after genshin-optimizer's character sheets (Columbina, Lauma, Aino, Baizhu, Linnea,
// Illuga, Mona, Ifa) with values from its allStat_gen skillParam: DMG Bonus for one kind (or every Lunar kind), flat DMG
// added to each hit of a kind (a share of the giver's own stat), and CRIT for one kind. Talent-scaled ones use the
// giver's burst level, raised by 3 at the constellation genshin-optimizer gives
const COLUMBINA_LUNAR_DMG = [13, 16, 19, 22, 25, 28, 31, 34, 37, 40, 43, 46, 49, 52, 55]
const LAUMA_PALE_HYMN_EM = [2.2224, 2.38908, 2.55576, 2.778, 2.94468, 3.11136, 3.3336, 3.55584, 3.77808, 4.00032, 4.22256, 4.4448, 4.7226, 5.0004, 5.2782]
// Nightingale's Song on other Geo hits: percent of his Elemental Mastery by Burst level (genshin-optimizer skillParam)
const ILLUGA_SONG_GEO_EM = [33.6, 36.12, 38.64, 42, 44.52, 47.04, 50.4, 53.76, 57.12, 60.48, 63.84, 67.2, 71.4, 75.6, 79.8]
const ILLUGA_SONG_EM = [2.2592, 2.42864, 2.59808, 2.824, 2.99344, 3.16288, 3.3888, 3.61472, 3.84064, 4.06656, 4.29248, 4.5184, 4.8008, 5.0832, 5.3656]

// Anastasya and Danica, from genshin-optimizer's Dec 2026 sheets
const STELLAR_KINDS = ['stellarconduct', 'stellarswirl'] as const
const STELLAR_LABELS = { stellarconduct: 'Stellar-Conduct', stellarswirl: 'Stellar Swirl' }
// Accolades: x1.3 at C4, and three times as much from her split one at C1
const accolade = (giver: GenshinCharacter) => ascensionOf(giver) >= 1 ? (giver.constellation >= 4 ? 1.3 : 1) : 0
const splitAccolade = ({ giver, setting }: BuffContext) =>
  typeof setting === 'number' && setting > 0 ? accolade(giver) * (giver.constellation >= 1 ? 3 : 1) / setting : 0
// C1's Accolade bonus: ATK for Cryo members, Elemental Mastery for the others
const accoladeStat = ({ receiver }: BuffContext): BuffStat => (receiver.element === 'Cryo' ? 'atkPct' : 'elementalMastery')
const accoladeC1 = ({ giver, receiver }: BuffContext) => (giver.constellation < 1 ? 0 : receiver.element === 'Cryo' ? 15 : 60)
const ACCOLADES: BuffToggle = { kind: 'switch', label: 'After her Skill' }
const SPLIT: BuffToggle = { kind: 'stacks', label: 'Members sharing it (0: not Sealed)', max: () => 3, step: 1 }

const ANASTASYA_BUFFS: TeamBuff[] = [
  {
    id: 'anastasya-accolade',
    label: 'The Radiant Reign of Night: Accolade, CRIT DMG +12% (x1.3 at C4). Turn off if she Seals this member (Blessing of Honor) below C1',
    target: 'team',
    stage: 'premod',
    stat: 'critDmg',
    value: ({ giver }) => 12 * accolade(giver),
    blockedBy: needsAscension(1),
    toggle: ACCOLADES,
    confidence: 'sourced',
  },
  {
    id: 'anastasya-split',
    label: 'Blessing of Love: her own Accolade split between the other members while she is Sealed off the field (x3 at C1)',
    target: 'others',
    stage: 'premod',
    stat: 'critDmg',
    value: (context) => 12 * splitAccolade(context),
    blockedBy: needsAscension(1),
    toggle: SPLIT,
    confidence: 'sourced',
  },
  {
    id: 'anastasya-c1',
    label: 'C1: Accolades also give Cryo members ATK +15%, the others Elemental Mastery +60 (x1.3 at C4)',
    target: 'team',
    stage: 'premod',
    stat: accoladeStat,
    value: (context) => accoladeC1(context) * accolade(context.giver),
    blockedBy: needsConstellation(1),
    toggle: ACCOLADES,
    confidence: 'sourced',
  },
  {
    id: 'anastasya-c1-split',
    label: 'C1: the ATK or Elemental Mastery of her split Accolade (Blessing of Love)',
    target: 'others',
    stage: 'premod',
    stat: accoladeStat,
    value: (context) => accoladeC1(context) * splitAccolade(context),
    blockedBy: needsConstellation(1),
    toggle: SPLIT,
    confidence: 'sourced',
  },
  ...STELLAR_KINDS.flatMap((kind): TeamBuff[] => [
    {
      id: `anastasya-new-world-${kind}`,
      label: `To the New World (Blessing of Love): ${STELLAR_LABELS[kind]} DMG by her Burst level`,
      target: 'team',
      stage: 'premod',
      stat: `special:${kind}`,
      value: ({ giver }) => ANASTASYA_NEW_WORLD[burstLevel(giver, 3) - 1],
      toggle: { kind: 'switch', label: 'Love, after her Burst' },
      confidence: 'sourced',
    },
    {
      id: `anastasya-c2-crit-${kind}`,
      label: `C2 (Blessing of Love): ${STELLAR_LABELS[kind]} CRIT DMG +50%`,
      target: 'team',
      stage: 'premod',
      stat: `specialCritDmg:${kind}`,
      value: ({ giver }) => (giver.constellation >= 2 ? 50 : 0),
      blockedBy: needsConstellation(2),
      toggle: { kind: 'switch', label: 'Love, after her Skill' },
      confidence: 'sourced',
    },
    {
      id: `anastasya-c2-elevation-${kind}`,
      label: `C2: ${STELLAR_LABELS[kind]} DMG elevated by 5%`,
      target: 'team',
      stage: 'premod',
      stat: `specialElevation:${kind}`,
      value: ({ giver }) => (giver.constellation >= 2 ? 5 : 0),
      blockedBy: needsConstellation(2),
      confidence: 'sourced',
    },
    {
      id: `anastasya-c6-elevation-${kind}`,
      label: `C6 (Blessing of Love): ${STELLAR_LABELS[kind]} DMG elevated by another 10%`,
      target: 'team',
      stage: 'premod',
      stat: `specialElevation:${kind}`,
      value: ({ giver }) => (giver.constellation >= 6 ? 10 : 0),
      blockedBy: needsConstellation(6),
      toggle: { kind: 'switch', label: 'Love, after her Skill' },
      confidence: 'sourced',
    },
  ]),
  {
    id: 'anastasya-a4',
    label: 'Lament for the Lost: Stellar Swirl\'s base reaction multiplier +10% (new Vortices are also level 2: count level 2 explosions)',
    target: 'team',
    stage: 'premod',
    stat: 'stellarSwirlBase',
    value: ({ giver }) => (ascensionOf(giver) >= 4 ? 10 : 0),
    blockedBy: needsAscension(4),
    confidence: 'sourced',
  },
]

// Danica in Royal Guard form: her ATK with A4's +20%, and the ATK her Burst gives (doubled at C1)
const danicaAtk = ({ giver, giverStats, giverBaseAtk }: BuffContext) => (giverStats.atk ?? 0) + (ascensionOf(giver) >= 4 ? 0.2 * giverBaseAtk : 0)
const danicaGuardAtk = (context: BuffContext) => {
  const level = burstLevel(context.giver, 3) - 1
  return Math.min(DANICA_GUARD_CAP[level], danicaAtk(context) * DANICA_GUARD_ATK[level] / 100) * (context.giver.constellation >= 1 ? 2 : 1)
}

const DANICA_BUFFS: TeamBuff[] = [
  {
    id: 'danica-guard-atk',
    label: 'Rite to Cleanse the World, Maid: Royal Guard: ATK from a share of Danica\'s, capped by Burst level (doubled at C1)',
    target: 'team',
    stage: 'total',
    stat: 'atk',
    value: danicaGuardAtk,
    toggle: { kind: 'switch', label: 'After her Burst, Royal Guard' },
    confidence: 'sourced',
  },
  {
    id: 'danica-a1-electro',
    label: 'Hymn of Ancient Waves: enemy Electro RES -15% near the Storm Anchor',
    target: 'team',
    stage: 'premod',
    stat: 'resShred:Electro',
    value: ({ giver }) => (ascensionOf(giver) >= 1 ? 15 : 0),
    blockedBy: needsAscension(1),
    toggle: { kind: 'switch', label: 'Storm Anchor present' },
    confidence: 'sourced',
  },
  {
    id: 'danica-a1-electro-radiance',
    label: 'Hymn of Ancient Waves in Radiance: Stellar-Conduct: Electro RES -15% more',
    target: 'team',
    stage: 'premod',
    stat: 'resShred:Electro',
    value: ({ giver }) => (ascensionOf(giver) >= 1 ? 15 : 0),
    blockedBy: needsAscension(1),
    toggle: { kind: 'switch', label: 'Storm Anchor and Radiance', onWith: dealsStellarConduct },
    confidence: 'sourced',
  },
  {
    id: 'danica-a1-cryo-radiance',
    label: 'Hymn of Ancient Waves in Radiance: Stellar-Conduct: Cryo RES -30%',
    target: 'team',
    stage: 'premod',
    stat: 'resShred:Cryo',
    value: ({ giver }) => (ascensionOf(giver) >= 1 ? 30 : 0),
    blockedBy: needsAscension(1),
    toggle: { kind: 'switch', label: 'Storm Anchor and Radiance', onWith: dealsStellarConduct },
    confidence: 'sourced',
  },
  {
    id: 'danica-c2-chorus',
    label: 'C2: Raise a Chorus, Stellar-Conduct hits add 80% of Danica\'s ATK (Royal Guard ATK included), one stack each',
    target: 'others',
    stage: 'premod',
    stat: 'specialFlat:stellarconduct',
    capsHits: true,
    value: (context) => context.giver.constellation >= 2 && context.setting !== 0 ? 0.8 * (danicaAtk(context) + danicaGuardAtk(context)) : 0,
    blockedBy: needsConstellation(2),
    toggle: { kind: 'stacks', label: 'Raise a Chorus stacks', max: () => 10, step: 1 },
    confidence: 'sourced',
  },
  {
    id: 'danica-c6-elevation',
    label: 'C6: Stellar-Conduct DMG elevated by 15% while the Storm Anchor is present',
    target: 'team',
    stage: 'premod',
    stat: 'specialElevation:stellarconduct',
    value: ({ giver }) => (giver.constellation >= 6 ? 15 : 0),
    blockedBy: needsConstellation(6),
    toggle: { kind: 'switch', label: 'Storm Anchor present' },
    confidence: 'sourced',
  },
  {
    id: 'danica-c6-guard',
    label: 'C6, Maid: Royal Guard: the active member\'s Stellar-Conduct DMG +10% per 1,000 of Danica\'s ATK, up to 40%',
    target: 'active',
    stage: 'premod',
    stat: 'special:stellarconduct',
    value: (context) => (context.giver.constellation >= 6 ? Math.min(40, (danicaAtk(context) + danicaGuardAtk(context)) / 100) : 0),
    blockedBy: needsConstellation(6),
    toggle: { kind: 'switch', label: 'Royal Guard' },
    confidence: 'sourced',
  },
]

// Varka, Lohen, Prune, Nicole, Valeriy, Mitya and Jahoda, from genshin-optimizer's Dec 2026 sheets
const pruneAtk = ({ giver, giverStats, giverBaseAtk, hexerei }: BuffContext) =>
  (giverStats.atk ?? 0) + giverBaseAtk * ((giver.constellation >= 2 ? 0.4 : 0) + (hexerei >= 2 ? 0.6 : 0))

const VARKA_BUFFS: TeamBuff[] = [
  {
    id: 'varka-c4-anemo',
    label: 'C4: Anemo DMG +20% for 10s after he Swirls',
    target: 'team',
    stage: 'premod',
    stat: 'anemoDmg',
    value: ({ giver }) => (giver.constellation >= 4 ? 20 : 0),
    blockedBy: needsConstellation(4),
    toggle: { kind: 'switch', label: 'After he Swirls', onWith: hasAbsorbed },
    confidence: 'sourced',
  },
  {
    id: 'varka-c4-element',
    label: 'C4: DMG +20% of the element he swirls',
    target: 'team',
    stage: 'premod',
    stat: ({ setting }) => ELEMENT_DMG_STAT[setting as Element],
    value: ({ giver }) => (giver.constellation >= 4 ? 20 : 0),
    blockedBy: needsConstellation(4),
    toggle: { kind: 'element', label: 'Swirled element', options: SWIRL_ELEMENTS },
    confidence: 'sourced',
  },
]

const LOHEN_BUFFS: TeamBuff[] = [
  {
    id: 'lohen-a4',
    label: 'A4: ATK +15% for a member who triggers a Cryo reaction while he is in Masterstroke',
    target: 'others',
    stage: 'premod',
    stat: 'atkPct',
    value: ({ giver }) => (ascensionOf(giver) >= 4 ? 15 : 0),
    blockedBy: needsAscension(4),
    toggle: { kind: 'switch', label: 'After such a reaction', onWith: (party, giver, receiver = giver) => reacts(party, receiver) },
    confidence: 'sourced',
  },
  {
    id: 'lohen-c2',
    label: 'C2: Elemental Mastery +200 after Evilsbane Blade',
    target: 'others',
    stage: 'premod',
    stat: 'elementalMastery',
    value: ({ giver }) => (giver.constellation >= 2 ? 200 : 0),
    blockedBy: needsConstellation(2),
    toggle: { kind: 'switch', label: 'After Evilsbane Blade' },
    confidence: 'sourced',
  },
]

const nicoleGrace = ({ giver, giverStats }: BuffContext) => {
  const level = skillLevel(giver, 3) - 1
  return Math.min(NICOLE_GRACE_CAP[level], (giverStats.atk ?? 0) * NICOLE_GRACE_ATK[level] / 100) + (giver.constellation >= 2 ? 300 : 0)
}
// Her ATK with her own Grace of Kenosis and Guidance of Theosis
const nicoleAtk = (context: BuffContext) => (context.giverStats.atk ?? 0) + nicoleGrace(context) + (ascensionOf(context.giver) >= 4 ? 300 : 0)
const nicoleHexerei = (context: BuffContext) => (context.hexerei >= 2 && HEXEREI.has(context.receiver.id) ? 3 * nicoleAtk(context) : 0)

// At C6 every member gets Guidance of Theosis, not only the active one
const guidance = (giver: GenshinCharacter) => ascensionOf(giver) >= 1
const C6_ALL: BuffToggle = { kind: 'switch', label: 'After her Skill' }
const NICOLE_BUFFS: TeamBuff[] = [
  {
    id: 'nicole-grace',
    label: 'Grace of Kenosis: ATK from a share of Nicole\'s, capped by Skill level (C2: +300 more)',
    target: 'team',
    stage: 'total',
    stat: 'atk',
    value: nicoleGrace,
    toggle: C6_ALL,
    confidence: 'sourced',
  },
  {
    id: 'nicole-guidance',
    label: 'Guidance of Theosis: ATK +300 for the active member (3s on the field, Hexerei at once)',
    target: 'active',
    stage: 'total',
    stat: 'atk',
    value: ({ giver }) => (guidance(giver) ? 300 : 0),
    blockedBy: needsAscension(1),
    toggle: C6_ALL,
    nonStacking: 'nicole-guidance',
    confidence: 'sourced',
  },
  {
    id: 'nicole-guidance-c6',
    label: 'C6: Guidance of Theosis reaches the whole team: ATK +300',
    target: 'team',
    stage: 'total',
    stat: 'atk',
    value: ({ giver }) => (giver.constellation >= 6 && guidance(giver) ? 300 : 0),
    blockedBy: needsConstellation(6),
    toggle: C6_ALL,
    nonStacking: 'nicole-guidance',
    confidence: 'sourced',
  },
  {
    id: 'nicole-c2-res',
    label: 'C2: Guidance of Theosis lowers the RES of the active member\'s element by 25%',
    target: 'active',
    stage: 'premod',
    stat: ({ receiver }) => (receiver.element ? `resShred:${receiver.element}` : undefined),
    value: ({ giver }) => (giver.constellation >= 2 && guidance(giver) ? 25 : 0),
    blockedBy: needsConstellation(2),
    toggle: C6_ALL,
    nonStacking: 'nicole-c2-res',
    confidence: 'sourced',
  },
  {
    id: 'nicole-c6-res',
    label: 'C6: C2\'s RES shred for the whole team\'s elements',
    target: 'team',
    stage: 'premod',
    stat: ({ receiver }) => (receiver.element ? `resShred:${receiver.element}` : undefined),
    value: ({ giver }) => (giver.constellation >= 6 && guidance(giver) ? 25 : 0),
    blockedBy: needsConstellation(6),
    toggle: C6_ALL,
    nonStacking: 'nicole-c2-res',
    confidence: 'sourced',
  },
  {
    id: 'nicole-c6-def',
    label: 'C6: members with Guidance of Theosis ignore 40% of DEF',
    target: 'team',
    stage: 'premod',
    stat: 'defIgnore',
    value: ({ giver }) => (giver.constellation >= 6 && guidance(giver) ? 40 : 0),
    blockedBy: needsConstellation(6),
    toggle: C6_ALL,
    confidence: 'sourced',
  },
  {
    id: 'nicole-c4',
    label: 'C4: Pathfinder\'s Blessing: 8 hits add 70% of Nicole\'s ATK',
    target: 'team',
    stage: 'premod',
    stat: 'hitFlat',
    flatElements: ['Pyro', 'Hydro', 'Electro', 'Cryo', 'Anemo', 'Geo', 'Dendro', 'Physical'],
    flatTriggers: 8,
    value: (context) => (context.giver.constellation >= 4 && guidance(context.giver) ? 0.7 * nicoleAtk(context) : 0),
    blockedBy: needsConstellation(4),
    toggle: { kind: 'switch', label: 'Pathfinder\'s Blessing' },
    confidence: 'sourced',
  },
  {
    id: 'nicole-projection',
    label:
      'Silent Contemplation: the active member\'s hits summon Arcane Projections, a share of their own ATK by her Burst level (Hexerei with 2 in the party: +300% of Nicole\'s ATK)',
    hitName: 'Arcane Projection',
    target: 'active',
    stage: 'premod',
    stat: 'extraHit',
    value: ({ giver }) => NICOLE_PROJECTION[burstLevel(giver, 5) - 1],
    hitFlatDmg: nicoleHexerei,
    toggle: { kind: 'stacks', label: 'Projections (every 3s)', max: () => 4, step: 1 },
    confidence: 'sourced',
  },
  {
    id: 'nicole-c1',
    label: 'C1: Arcane Projection: Unity, 600% of the active member\'s ATK every 6s',
    hitName: 'Arcane Projection: Unity',
    target: 'active',
    stage: 'premod',
    stat: 'extraHit',
    value: ({ giver }) => (giver.constellation >= 1 ? 600 : 0),
    hitFlatDmg: nicoleHexerei,
    blockedBy: needsConstellation(1),
    toggle: { kind: 'stacks', label: 'Times', max: () => 4, step: 1 },
    confidence: 'sourced',
  },
]

// Offensive Directive's share of his ATK: 15 stacks, one per hit. Stellar-Conduct DMG gets three times as much
const valeriyShare = ({ giver, giverStats, setting }: BuffContext) => {
  const level = Math.min(15, (giver.talents?.auto ?? 9) + (giver.constellation >= 3 ? 3 : 0)) - 1
  const momentum = ascensionOf(giver) >= 4 && typeof setting === 'number' ? setting : 0
  return (giverStats.atk ?? 0) * (VALERIY_DIRECTIVE[level] + VALERIY_MOMENTUM * momentum) / 100
}
const MOMENTUM: BuffToggle = { kind: 'stacks', label: 'Impact Momentum used (40 or more)', max: (giver) => (giver.constellation >= 4 ? 130 : 100), step: 5 }
const directiveReason = (stellar: boolean) => ({ receiver, reactions, setting }: BuffContext) =>
  reactions.includes('stellarconduct') !== stellar
    ? stellar ? 'Needs a team that triggers Stellar-Conduct' : 'In Radiance: Stellar-Conduct only Stellar-Conduct DMG gets it'
    : stellar && receiver.element !== 'Electro'
    ? 'Only for Electro Stellar-Conduct DMG'
    : setting === 0
    ? 'Turned off'
    : undefined
const VALERIY_BUFFS: TeamBuff[] = [
  {
    id: 'valeriy-directive-electro',
    label: 'Offensive Directive: the active member\'s Electro hits add a share of Valeriy\'s ATK, 15 hits',
    target: 'active',
    stage: 'premod',
    stat: 'hitFlat',
    flatElements: ['Electro'],
    flatTriggers: 15,
    value: (context) => (directiveReason(false)(context) ? 0 : valeriyShare(context)),
    blockedBy: directiveReason(false),
    toggle: MOMENTUM,
    confidence: 'sourced',
  },
  {
    id: 'valeriy-directive-stellar',
    label: 'Offensive Directive in Radiance: the active member\'s Electro Stellar-Conduct hits add a share of Valeriy\'s ATK, 15 hits',
    target: 'active',
    stage: 'premod',
    stat: 'specialFlat:stellarconduct',
    flatTriggers: 15,
    capsHits: true,
    value: (context) => (directiveReason(true)(context) ? 0 : 3 * valeriyShare(context)),
    blockedBy: directiveReason(true),
    toggle: MOMENTUM,
    confidence: 'sourced',
  },
  {
    id: 'valeriy-c2',
    label: 'C2: Elemental Mastery +100 for 18s after his Skill',
    target: 'team',
    stage: 'premod',
    stat: 'elementalMastery',
    value: ({ giver }) => (giver.constellation >= 2 ? 100 : 0),
    blockedBy: needsConstellation(2),
    toggle: { kind: 'switch', label: 'After his Skill' },
    confidence: 'sourced',
  },
  {
    id: 'valeriy-c6-rate',
    label: 'C6: Electro CRIT Rate +10% on enemies hit by his shells (Electro members)',
    target: 'team',
    stage: 'premod',
    stat: (context) => (receiverElement(context, ['Electro']) ? 'critRate' : undefined),
    value: ({ giver }) => (giver.constellation >= 6 ? 10 : 0),
    blockedBy: (context) => needsConstellation(6)(context) ?? onlyFor(['Electro'])(context),
    toggle: { kind: 'switch', label: 'Enemy hit' },
    confidence: 'sourced',
  },
  {
    id: 'valeriy-c6-dmg',
    label: 'C6: Electro Stellar-Conduct CRIT DMG +40% on enemies hit by his shells (Electro members)',
    target: 'team',
    stage: 'premod',
    stat: (context) => (receiverElement(context, ['Electro']) ? 'specialCritDmg:stellarconduct' : undefined),
    value: ({ giver }) => (giver.constellation >= 6 ? 40 : 0),
    blockedBy: (context) => needsConstellation(6)(context) ?? onlyFor(['Electro'])(context),
    toggle: { kind: 'switch', label: 'Enemy hit' },
    own: true,
    confidence: 'sourced',
  },
]

const MITYA_BUFFS: TeamBuff[] = [
  {
    id: 'mitya-a1',
    label: 'A1 (Steady State Core): Elemental Mastery +30 per Gradient Beacon he holds',
    target: 'team',
    stage: 'premod',
    stat: 'elementalMastery',
    value: ({ giver, setting }) => (ascensionOf(giver) >= 1 && typeof setting === 'number' ? 30 * setting : 0),
    blockedBy: needsAscension(1),
    toggle: { kind: 'stacks', label: 'Gradient Beacons', max: (giver) => (giver.constellation >= 1 ? 5 : 4), step: 1 },
    confidence: 'sourced',
  },
  {
    id: 'mitya-c1',
    label: 'C1: the active member\'s CRIT DMG +40% while the Detection Core is present',
    target: 'active',
    stage: 'premod',
    stat: 'critDmg',
    value: ({ giver }) => (giver.constellation >= 1 ? 40 : 0),
    blockedBy: needsConstellation(1),
    toggle: { kind: 'switch', label: 'Detection Core present' },
    confidence: 'sourced',
  },
  ...(['Cryo', 'Electro'] as const).map((element): TeamBuff => ({
    id: `mitya-c2-${element.toLowerCase()}`,
    label: `C2: enemy ${element} RES -20% in the Polestar Field with a Detection Core`,
    target: 'team',
    stage: 'premod',
    stat: `resShred:${element}`,
    value: ({ giver }) => (giver.constellation >= 2 ? 20 : 0),
    blockedBy: needsConstellation(2),
    toggle: { kind: 'switch', label: 'In the Polestar Field' },
    confidence: 'sourced',
  })),
  {
    id: 'mitya-c2-steady',
    label: 'C2 (Steady State Core): Elemental Mastery +123',
    target: 'team',
    stage: 'premod',
    stat: 'elementalMastery',
    value: ({ giver }) => (giver.constellation >= 2 ? 123 : 0),
    blockedBy: needsConstellation(2),
    toggle: { kind: 'switch', label: 'Steady State Core' },
    confidence: 'sourced',
  },
  {
    id: 'mitya-c2-overloaded',
    label: 'C2 (Overloaded Core): the active member\'s Elemental Mastery +234, instead of the Steady State one',
    target: 'active',
    stage: 'premod',
    stat: 'elementalMastery',
    value: ({ giver }) => (giver.constellation >= 2 ? 234 : 0),
    blockedBy: needsConstellation(2),
    toggle: { kind: 'switch', label: 'Overloaded Core', offByDefault: true },
    confidence: 'sourced',
  },
  {
    id: 'mitya-c6',
    label: 'C6: Stellar-Conduct DMG elevated by 20%',
    target: 'team',
    stage: 'premod',
    stat: 'specialElevation:stellarconduct',
    value: ({ giver }) => (giver.constellation >= 6 ? 20 : 0),
    blockedBy: needsConstellation(6),
    confidence: 'sourced',
  },
]

const jahodaC6 = ({ giver, receiver, moonsign }: BuffContext) => giver.constellation >= 6 && moonsign >= 2 && MOONSIGN.has(receiver.id)
const jahodaC6Reason = (context: BuffContext) =>
  needsConstellation(6)(context) ?? (context.moonsign < 2 ? 'Needs 2 Moonsign characters in the party' : 'Only for Moonsign members')
const JAHODA_BUFFS: TeamBuff[] = [
  {
    id: 'jahoda-a4',
    label: 'A4: the active member\'s Elemental Mastery +100 when her robots heal them above 70% HP',
    target: 'active',
    stage: 'premod',
    stat: 'elementalMastery',
    value: ({ giver }) => (ascensionOf(giver) >= 4 ? 100 : 0),
    blockedBy: needsAscension(4),
    toggle: { kind: 'switch', label: 'Healed above 70% HP' },
    confidence: 'sourced',
  },
  ...([['critRate', 5, 'CRIT Rate'], ['critDmg', 40, 'CRIT DMG']] as const).map(([stat, amount, name]): TeamBuff => ({
    id: `jahoda-c6-${stat}`,
    label: `C6 (Ascendant Gleam): Moonsign members' ${name} +${amount}% after her flask fills`,
    target: 'team',
    stage: 'premod',
    stat,
    value: (context) => (jahodaC6(context) ? amount : 0),
    blockedBy: jahodaC6Reason,
    toggle: { kind: 'switch', label: 'Flask filled' },
    confidence: 'sourced',
  })),
]

const needsGleam = ({ moonsign }: BuffContext) => (moonsign >= 2 ? undefined : 'Needs Moonsign: Ascendant Gleam')

const countOf = (party: CombatParty, elements: Element[]) => party.elements.filter((element) => elements.includes(element)).length

// Nightingale's Song: 21 stacks from Illuga's Burst and 5 per Geo Construct, up to 15 more, with someone who makes them.
// Its Geo and Lunar-Crystallize hits use the same stacks
const SONG_STACKS: BuffToggle = {
  kind: 'stacks',
  label: 'Nightingale\'s Song stacks',
  max: () => 36,
  step: 1,
  startWith: (party) => (makesConstruct(party) ? 36 : 21),
}
const HYDRO_GEO: BuffToggle = {
  kind: 'stacks',
  label: 'Hydro and Geo members',
  max: () => 3,
  step: 1,
  startWith: (party) => Math.min(3, countOf(party, ['Hydro', 'Geo'])),
}

const RESCUE: BuffToggle = {
  kind: 'stacks',
  label: 'Rescue Essentials',
  max: (giver) => (giver.constellation >= 2 ? 200 : 150),
  step: 10,
  startWith: (party, giver) => rescueEssentials(party, giver.constellation >= 2 ? 200 : 150),
}
const LUNAR_KIT_BUFFS: Record<string, TeamBuff[]> = {
  Columbina: [{
    id: 'columbina-burst-lunar',
    label: 'Burst domain: Lunar Reaction DMG Bonus by her burst level',
    target: 'team',
    stage: 'premod',
    stat: 'lunarBonus',
    value: ({ giver }) => COLUMBINA_LUNAR_DMG[burstLevel(giver, 5) - 1] ?? 0,
    toggle: { kind: 'switch', label: 'In her burst domain' },
    confidence: 'sourced',
  }],
  Lauma: [
    {
      id: 'lauma-pale-hymn',
      capsHits: true,
      label:
        'Pale Hymn: Lunar-Bloom DMG added per hit, a share of her Elemental Mastery by her burst level; one stack per Lunar-Bloom hit (18 from her Burst, 18 more from her hold Skill)',
      target: 'team',
      stage: 'premod',
      stat: 'specialFlat:lunarbloom',
      value: ({ giver, giverStats, setting }) => setting === 0 ? 0 : (LAUMA_PALE_HYMN_EM[burstLevel(giver, 3) - 1] ?? 0) * (giverStats.elementalMastery ?? 0),
      toggle: { kind: 'stacks', label: 'Pale Hymn stacks', max: () => 36, step: 1 },
      confidence: 'sourced',
    },
    {
      id: 'lauma-c2-pale-hymn',
      label: 'C2: Pale Hymn adds 400% of her Elemental Mastery more per Lunar-Bloom hit',
      target: 'team',
      stage: 'premod',
      stat: 'specialFlat:lunarbloom',
      value: ({ giver, giverStats }) => (giver.constellation >= 2 ? 4 * (giverStats.elementalMastery ?? 0) : 0),
      blockedBy: needsConstellation(2),
      toggle: { kind: 'switch', label: 'Pale Hymn stacks' },
      confidence: 'sourced',
    },
    {
      id: 'lauma-c2-lunarbloom-dmg',
      label: 'C2: Lunar-Bloom DMG +40% (Moonsign: Ascendant Gleam)',
      target: 'team',
      stage: 'premod',
      stat: 'special:lunarbloom',
      value: ({ giver, moonsign }) => (giver.constellation >= 2 && moonsign >= 2 ? 40 : 0),
      blockedBy: (c) => needsConstellation(2)(c) ?? needsGleam(c),
      confidence: 'sourced',
    },
    {
      id: 'lauma-a1-crit-rate',
      label: 'A1: Lunar-Bloom CRIT Rate +10% after her Skill (Moonsign: Ascendant Gleam)',
      target: 'team',
      stage: 'premod',
      stat: 'specialCritRate:lunarbloom',
      value: ({ giver, moonsign }) => (ascensionOf(giver) >= 1 && moonsign >= 2 ? 10 : 0),
      blockedBy: (c) => needsAscension(1)(c) ?? needsGleam(c),
      toggle: { kind: 'switch', label: 'After her Skill' },
      confidence: 'sourced',
    },
    {
      id: 'lauma-a1-crit-dmg',
      label: 'A1: Lunar-Bloom CRIT DMG +20% after her Skill (Moonsign: Ascendant Gleam)',
      target: 'team',
      stage: 'premod',
      stat: 'specialCritDmg:lunarbloom',
      value: ({ giver, moonsign }) => (ascensionOf(giver) >= 1 && moonsign >= 2 ? 20 : 0),
      blockedBy: (c) => needsAscension(1)(c) ?? needsGleam(c),
      toggle: { kind: 'switch', label: 'After her Skill' },
      confidence: 'sourced',
    },
  ],
  Aino: [
    {
      id: 'aino-c6-lunar',
      label: 'C6: Lunar Reaction DMG +15% for the active character after her Burst',
      target: 'active',
      stage: 'premod',
      stat: 'lunarBonus',
      value: ({ giver }) => (giver.constellation >= 6 ? 15 : 0),
      blockedBy: needsConstellation(6),
      toggle: { kind: 'switch', label: 'After her Burst' },
      confidence: 'sourced',
    },
    {
      id: 'aino-c6-lunar-gleam',
      label: 'C6: another +20% with Moonsign: Ascendant Gleam',
      target: 'active',
      stage: 'premod',
      stat: 'lunarBonus',
      value: ({ giver, moonsign }) => (giver.constellation >= 6 && moonsign >= 2 ? 20 : 0),
      blockedBy: (c) => needsConstellation(6)(c) ?? needsGleam(c),
      toggle: { kind: 'switch', label: 'Ascendant Gleam' },
      confidence: 'sourced',
    },
  ],
  Baizhu: [{
    id: 'baizhu-a4-lunarbloom',
    label: 'A4: Lunar-Bloom DMG +0.7% per 1,000 of his max HP (up to 50,000 HP) after his healing',
    target: 'team',
    stage: 'premod',
    stat: 'special:lunarbloom',
    value: ({ giver, giverStats }) => (ascensionOf(giver) >= 4 ? Math.min(50, (giverStats.hp ?? 0) / 1000) * 0.7 : 0),
    blockedBy: needsAscension(4),
    toggle: { kind: 'switch', label: 'After his healing' },
    confidence: 'sourced',
  }],
  Linnea: [{
    id: 'linnea-c1-lunarcrystallize',
    label: 'C1: Lunar-Crystallize DMG added per hit, 75% of her DEF',
    target: 'team',
    stage: 'premod',
    stat: 'specialFlat:lunarcrystallize',
    value: ({ giver, giverStats }) => (giver.constellation >= 1 ? 0.75 * (giverStats.def ?? 0) : 0),
    blockedBy: needsConstellation(1),
    toggle: { kind: 'switch', label: 'C1 stacks' },
    confidence: 'sourced',
  }],
  Illuga: [{
    id: 'illuga-burst-lunarcrystallize',
    label:
      'Shadowless Reflection: Nightingale\'s Song, the active member\'s Lunar-Crystallize hits add a share of his Elemental Mastery by Burst level, one stack each (21, up to 15 more from Geo Constructs)',
    target: 'active',
    stage: 'premod',
    stat: 'specialFlat:lunarcrystallize',
    capsHits: true,
    value: ({ giver, giverStats, setting }) => setting === 0 ? 0 : (ILLUGA_SONG_EM[burstLevel(giver, 3) - 1] ?? 0) * (giverStats.elementalMastery ?? 0),
    toggle: SONG_STACKS,
    confidence: 'confirmed',
  }, {
    // The user's screenshots of his whole kit (Oct 30 2026); amounts by Burst level from genshin-optimizer
    id: 'illuga-burst-geo',
    label:
      'Shadowless Reflection: Nightingale\'s Song, the active member\'s Geo hits add a share of his Elemental Mastery by Burst level, one stack each (21, up to 15 more from Geo Constructs)',
    target: 'active',
    stage: 'premod',
    stat: 'hitFlat',
    flatElements: ['Geo'],
    sharesHitsWith: 'lunarcrystallize',
    value: ({ giver, giverStats }) => (ILLUGA_SONG_GEO_EM[burstLevel(giver, 3) - 1] ?? 0) / 100 * (giverStats.elementalMastery ?? 0),
    toggle: SONG_STACKS,
    confidence: 'confirmed',
  }, {
    id: 'illuga-a4-geo',
    label:
      'Demonhunter\'s Dusk: Nightingale\'s Song adds 7/14/24% more of his Elemental Mastery to Geo hits with 1/2/3 Hydro or Geo members (on the same stacks)',
    target: 'active',
    stage: 'premod',
    stat: 'hitFlat',
    flatElements: ['Geo'],
    flatTriggersOf: 'illuga-burst-geo',
    sharesHitsWith: 'lunarcrystallize',
    value: ({ giver, giverStats, setting }) =>
      ascensionOf(giver) >= 4 && typeof setting === 'number' ? ([0, 0.07, 0.14, 0.24][setting] ?? 0) * (giverStats.elementalMastery ?? 0) : 0,
    blockedBy: needsAscension(4),
    toggle: HYDRO_GEO,
    confidence: 'confirmed',
  }, {
    // The A1 and A4 below are from the user's in-game screenshots (Oct 30 2026)
    id: 'illuga-a4-lunarcrystallize',
    label: 'Demonhunter\'s Dusk: Nightingale\'s Song adds 48/96/160% more of his Elemental Mastery to Lunar-Crystallize hits with 1/2/3 Hydro or Geo members',
    target: 'active',
    stage: 'premod',
    stat: 'specialFlat:lunarcrystallize',
    value: ({ giver, giverStats, setting }) =>
      ascensionOf(giver) >= 4 && typeof setting === 'number' ? ([0, 0.48, 0.96, 1.6][setting] ?? 0) * (giverStats.elementalMastery ?? 0) : 0,
    blockedBy: needsAscension(4),
    toggle: HYDRO_GEO,
    confidence: 'confirmed',
  }, {
    id: 'illuga-a1-crit',
    label: 'Torchforger\'s Covenant: Lightkeeper\'s Oath, Geo DMG CRIT Rate +5% and CRIT DMG +10% after his Skill or Burst (+10% and +30% at C6)',
    target: 'others',
    stage: 'premod',
    stat: 'critRate',
    value: (c) => (ascensionOf(c.giver) >= 1 && c.receiver.element === 'Geo' ? (c.giver.constellation >= 6 ? 10 : 5) : 0),
    blockedBy: (c) => needsAscension(1)(c) ?? (c.receiver.element === 'Geo' ? undefined : 'Only for Geo DMG (Geo members)'),
    toggle: { kind: 'switch', label: 'Lightkeeper\'s Oath' },
    confidence: 'confirmed',
  }, {
    id: 'illuga-a1-crit-dmg',
    label: 'Torchforger\'s Covenant: Lightkeeper\'s Oath, Geo DMG CRIT DMG +10% (+30% at C6)',
    target: 'others',
    stage: 'premod',
    stat: 'critDmg',
    value: (c) => (ascensionOf(c.giver) >= 1 && c.receiver.element === 'Geo' ? (c.giver.constellation >= 6 ? 30 : 10) : 0),
    blockedBy: (c) => needsAscension(1)(c) ?? (c.receiver.element === 'Geo' ? undefined : 'Only for Geo DMG (Geo members)'),
    toggle: { kind: 'switch', label: 'Lightkeeper\'s Oath' },
    confidence: 'confirmed',
  }, {
    id: 'illuga-a1-em',
    label: 'Torchforger\'s Covenant: at Moonsign: Ascendant Gleam, Lightkeeper\'s Oath also gives Elemental Mastery +50 (+80 at C6)',
    target: 'others',
    stage: 'premod',
    stat: 'elementalMastery',
    value: ({ giver, moonsign }) => (ascensionOf(giver) >= 1 && moonsign >= 2 ? (giver.constellation >= 6 ? 80 : 50) : 0),
    blockedBy: (c) => needsAscension(1)(c) ?? needsGleam(c),
    toggle: { kind: 'switch', label: 'Lightkeeper\'s Oath at Ascendant Gleam' },
    confidence: 'confirmed',
  }],
  Mona: [
    {
      id: 'mona-c1-lunarcharged',
      label: 'C1: Lunar-Charged DMG +15% against Omen-affected enemies',
      target: 'team',
      stage: 'premod',
      stat: 'special:lunarcharged',
      value: ({ giver }) => (giver.constellation >= 1 ? 15 : 0),
      blockedBy: needsConstellation(1),
      toggle: { kind: 'switch', label: 'Enemy with Omen' },
      own: true,
      confidence: 'sourced',
    },
    {
      id: 'mona-c1-lunarcrystallize',
      label: 'C1: Lunar-Crystallize DMG +15% against Omen-affected enemies',
      target: 'team',
      stage: 'premod',
      stat: 'special:lunarcrystallize',
      value: ({ giver }) => (giver.constellation >= 1 ? 15 : 0),
      blockedBy: needsConstellation(1),
      toggle: { kind: 'switch', label: 'Enemy with Omen' },
      own: true,
      confidence: 'sourced',
    },
  ],
  Ifa: [
    {
      id: 'ifa-a1-lunarcharged',
      label: 'A1: Lunar-Charged DMG +0.2% per Rescue Essential (up to 150, 200 at C2)',
      target: 'team',
      stage: 'premod',
      stat: 'special:lunarcharged',
      value: ({ giver, setting }) => (ascensionOf(giver) >= 1 && typeof setting === 'number' ? 0.2 * setting : 0),
      blockedBy: needsAscension(1),
      toggle: RESCUE,
      confidence: 'sourced',
    },
    {
      id: 'ifa-a1-stellarswirl',
      label: 'A1: Stellar Swirl DMG +0.24% per Rescue Essential (up to 150, 200 at C2)',
      target: 'team',
      stage: 'premod',
      stat: 'special:stellarswirl',
      value: ({ giver, setting }) => (ascensionOf(giver) >= 1 && typeof setting === 'number' ? 0.24 * setting : 0),
      blockedBy: needsAscension(1),
      toggle: RESCUE,
      confidence: 'sourced',
    },
  ],
}

// Chevreuse's Coordinated Tactics
const needsOverloadParty = ({ elements }: BuffContext) =>
  elements.every((element) => element === 'Pyro' || element === 'Electro') && elements.includes('Pyro') && elements.includes('Electro')
    ? undefined
    : 'Needs a party of only Pyro and Electro, one of each at least'

export const CHARACTER_BUFFS: Record<string, TeamBuff[]> = {
  // Mona's Hexerei: Secret Rite, from the user's screenshots (Oct 30 2026)
  Mona: [{
    id: 'mona-hexerei',
    label:
      'Hexerei: Secret Rite, with 2 Hexerei in the party, other members\' Vaporize DMG +5% per Astral Glow of Mercury stack (up to 3, from her Normal and Charged Attacks)',
    target: 'others',
    stage: 'premod',
    stat: 'vaporizeBonus',
    value: ({ setting, hexerei }) => (hexerei >= 2 && typeof setting === 'number' ? 5 * setting : 0),
    blockedBy: ({ hexerei }) => (hexerei < 2 ? 'Needs 2 Hexerei characters in the party' : undefined),
    toggle: { kind: 'stacks', label: 'Astral Glow of Mercury stacks', max: () => 3, step: 1 },
    confidence: 'confirmed',
  }],
  Varka: VARKA_BUFFS,
  Lohen: LOHEN_BUFFS,
  Nicole: NICOLE_BUFFS,
  Valeriy: VALERIY_BUFFS,
  Mitya: MITYA_BUFFS,
  Jahoda: JAHODA_BUFFS,
  Anastasya: ANASTASYA_BUFFS,
  Danica: DANICA_BUFFS,
  Bennett: [
    {
      id: 'bennett-burst-atk',
      label: 'Fantastic Voyage: ATK bonus from Bennett\'s base ATK',
      target: 'active',
      stage: 'total',
      stat: 'atk',
      value: ({ giver, giverBaseAtk }) => giverBaseAtk * (BENNETT_BURST_ATK[burstLevel(giver, 5) - 1] + (giver.constellation >= 1 ? 0.2 : 0)),
      toggle: { kind: 'switch', label: 'In Bennett\'s Burst field' },
      confidence: 'sourced',
    },
  ],
  KaedeharaKazuha: [
    {
      id: 'kazuha-a4',
      label: 'Poetics of Fuubutsu: 0.04% DMG Bonus per point of Kazuha\'s Elemental Mastery',
      target: 'team',
      stage: 'premod',
      stat: ({ setting }) => (typeof setting === 'string' && SWIRL_ELEMENTS.includes(setting as Element) ? ELEMENT_DMG_STAT[setting as Element] : undefined),
      value: ({ giver, giverStats }) => (ascensionOf(giver) >= 4 ? (giverStats.elementalMastery ?? 0) * 0.04 : 0),
      blockedBy: needsAscension(4),
      toggle: { kind: 'element', label: 'Swirled element', options: SWIRL_ELEMENTS },
      confidence: 'sourced',
    },
    {
      id: 'kazuha-c2',
      label: 'C2: Elemental Mastery +200 in Kazuha\'s Burst field',
      target: 'active',
      stage: 'premod',
      stat: 'elementalMastery',
      value: ({ giver }) => (giver.constellation >= 2 ? 200 : 0),
      blockedBy: needsConstellation(2),
      toggle: { kind: 'switch', label: 'In Kazuha\'s Burst field' },
      confidence: 'sourced',
    },
  ],
  Sucrose: [
    {
      id: 'sucrose-hexerei',
      label:
        'Hexerei: with 2 Hexerei in the party, Normal, Charged, Plunging, Skill and Burst DMG +5.71% after her Skill, and +7.14% more for Hexerei members after her Burst',
      target: 'team',
      stage: 'premod',
      stat: 'allDmg',
      value: ({ setting, hexerei, receiver }) =>
        hexerei < 2 || typeof setting !== 'number' || setting < 1 ? 0 : 5.7143 + (setting >= 2 && HEXEREI.has(receiver.id) ? 7.1429 : 0),
      blockedBy: ({ hexerei }) => (hexerei < 2 ? 'Needs 2 Hexerei characters in the party' : undefined),
      toggle: { kind: 'stacks', label: '1 after her Skill, 2 after her Burst too', max: () => 2, step: 1 },
      confidence: 'sourced',
    },
    {
      id: 'sucrose-a1',
      label: 'Catalyst Conversion: Elemental Mastery +50 for members of the swirled element',
      target: 'others',
      stage: 'premod',
      stat: 'elementalMastery',
      value: ({ giver, receiver, setting }) => (ascensionOf(giver) >= 1 && receiver.element === setting ? 50 : 0),
      blockedBy: (context) =>
        needsAscension(1)(context) ?? (context.receiver.element !== context.setting ? `Only for ${String(context.setting)} members` : undefined),
      toggle: { kind: 'element', label: 'Swirled element', options: SWIRL_ELEMENTS },
      confidence: 'sourced',
    },
    {
      id: 'sucrose-a4',
      label: 'Mollis Favonius: 20% of Sucrose\'s Elemental Mastery',
      target: 'others',
      stage: 'premod',
      stat: 'elementalMastery',
      value: ({ giver, giverStats }) => (ascensionOf(giver) >= 4 ? (giverStats.elementalMastery ?? 0) * 0.2 : 0),
      blockedBy: needsAscension(4),
      toggle: { kind: 'switch', label: 'After Sucrose\'s Skill or Burst hits' },
      confidence: 'sourced',
    },
    {
      id: 'sucrose-c6',
      label: 'C6: DMG Bonus +20% of the swirled element after her Burst',
      target: 'team',
      stage: 'premod',
      stat: ({ setting }) => (typeof setting === 'string' && SWIRL_ELEMENTS.includes(setting as Element) ? ELEMENT_DMG_STAT[setting as Element] : undefined),
      value: ({ giver }) => (giver.constellation >= 6 ? 20 : 0),
      blockedBy: needsConstellation(6),
      toggle: { kind: 'element', label: 'Swirled element', options: SWIRL_ELEMENTS },
      confidence: 'sourced',
    },
  ],
  Furina: [
    {
      id: 'furina-fanfare',
      // C0 builds up to 300 over the first seconds: 250 on average (our estimate)
      label: 'Let the People Rejoice: DMG Bonus per Fanfare point',
      target: 'team',
      stage: 'premod',
      stat: 'allDmg',
      value: ({ giver, setting }) => (typeof setting === 'number' ? setting * FURINA_DMG_PER_FANFARE[burstLevel(giver, 3) - 1] : 0),
      toggle: {
        kind: 'stacks',
        label: 'Fanfare points',
        max: (giver) => (giver.constellation >= 1 ? 400 : 300),
        step: 50,
        start: (giver) => (giver.constellation >= 1 ? 400 : 250),
      },
      confidence: 'sourced',
    },
  ],
  // From here to Zhongli: genshin-optimizer's sheets (Oct 26 2026). The squad's make-up isn't known here, so party
  // conditions are switches or stack counts; element-gated shreds go by the receiver's element (always in the party)
  Albedo: [
    {
      id: 'albedo-hexerei',
      label:
        'Hexerei: with 2 Hexerei in the party, Normal, Charged, Plunging, Skill and Burst DMG +4% per 1,000 of his DEF (up to 12%; +10% more per 1,000 for Hexerei members, up to 30%)',
      target: 'others',
      stage: 'premod',
      stat: 'allDmg',
      value: ({ giverStats, receiver, hexerei }) => {
        if (hexerei < 2) return 0
        const def = giverStats.def ?? 0
        return Math.min(12, def / 1000 * 4) + (HEXEREI.has(receiver.id) ? Math.min(30, def / 1000 * 10) : 0)
      },
      blockedBy: ({ hexerei }) => (hexerei < 2 ? 'Needs 2 Hexerei characters in the party' : undefined),
      toggle: { kind: 'switch', label: 'After his Skill creates a Solar or Silver Isotoma' },
      confidence: 'sourced',
    },
    {
      id: 'albedo-a4',
      label: 'Homuncular Nature: Elemental Mastery +125 after his Burst',
      target: 'team',
      stage: 'premod',
      stat: 'elementalMastery',
      value: ({ giver }) => (ascensionOf(giver) >= 4 ? 125 : 0),
      blockedBy: needsAscension(4),
      toggle: { kind: 'switch', label: 'After Albedo\'s Burst' },
      confidence: 'sourced',
    },
    {
      id: 'albedo-c6',
      label: 'C6: DMG +17% for shielded members in his Solar Isotoma field',
      target: 'team',
      stage: 'premod',
      stat: 'allDmg',
      value: ({ giver }) => (giver.constellation >= 6 ? 17 : 0),
      blockedBy: needsConstellation(6),
      toggle: { kind: 'switch', label: 'Shielded, in the field', onWith: crystallizes },
      confidence: 'sourced',
    },
  ],
  Barbara: [{
    id: 'barbara-c2',
    label: 'C2: Hydro DMG +15% for the active member during her Skill',
    target: 'active',
    stage: 'premod',
    stat: 'hydroDmg',
    value: ({ giver }) => (giver.constellation >= 2 ? 15 : 0),
    blockedBy: needsConstellation(2),
    toggle: { kind: 'switch', label: 'During Barbara\'s Skill' },
    confidence: 'sourced',
  }],
  Chevreuse: [
    {
      id: 'chevreuse-a1',
      label: 'Vanguard\'s Coordinated Tactics: the enemy\'s Pyro and Electro RES -40% after Overloaded, in a Pyro + Electro party',
      target: 'team',
      stage: 'premod',
      stat: (c) => (receiverElement(c, ['Pyro', 'Electro']) ? `resShred:${receiverElement(c, ['Pyro', 'Electro'])}` as EnemyDebuffKey : undefined),
      value: (c) => (ascensionOf(c.giver) >= 1 && !needsOverloadParty(c) ? 40 : 0),
      blockedBy: (c) => needsAscension(1)(c) ?? onlyFor(['Pyro', 'Electro'])(c) ?? needsOverloadParty(c),
      toggle: { kind: 'switch', label: 'After Overloaded (Pyro + Electro party only)' },
      confidence: 'sourced',
    },
    {
      id: 'chevreuse-a4',
      label: 'Vertical Force Coordination: Pyro and Electro members\' ATK +1% per 1,000 of her Max HP (up to 40%)',
      target: 'team',
      stage: 'premod',
      stat: 'atkPct',
      value: (c) => (ascensionOf(c.giver) >= 4 && receiverElement(c, ['Pyro', 'Electro']) ? Math.min(40, (c.giverStats.hp ?? 0) / 1000) : 0),
      blockedBy: (c) => needsAscension(4)(c) ?? onlyFor(['Pyro', 'Electro'])(c),
      toggle: { kind: 'switch', label: 'After her Overcharged Ball' },
      confidence: 'sourced',
    },
  ],
  Citlali: [{
    // From the user's screenshot of her C1 (Oct 30 2026)
    id: 'citlali-c1',
    label:
      'C1: Opalstar Vestments, the active member\'s Normal, Charged, Plunging, Skill and Burst hits add 200% of her Elemental Mastery, one Stellar Blade each (10, 3 more after Frozen or Melt)',
    target: 'others',
    stage: 'premod',
    stat: 'hitFlat',
    flatElements: ['Pyro', 'Hydro', 'Electro', 'Cryo', 'Anemo', 'Geo', 'Dendro', 'Physical'],
    value: ({ giver, giverStats }) => (giver.constellation >= 1 ? 2 * (giverStats.elementalMastery ?? 0) : 0),
    blockedBy: needsConstellation(1),
    toggle: {
      kind: 'stacks',
      label: 'Stellar Blades (10, +3 after Frozen or Melt)',
      max: () => 13,
      step: 1,
      startWith: (party) => (has('Pyro', 'Hydro')(party) ? 13 : 10),
    },
    confidence: 'confirmed',
  }, {
    id: 'citlali-a1',
    label: 'Itzpapa\'s Hymn: the enemy\'s Pyro and Hydro RES -20% after Frozen or Melt (-40% at C2)',
    target: 'team',
    stage: 'premod',
    stat: (c) => (receiverElement(c, ['Pyro', 'Hydro']) ? `resShred:${receiverElement(c, ['Pyro', 'Hydro'])}` as EnemyDebuffKey : undefined),
    value: ({ giver }) => (ascensionOf(giver) >= 1 ? (giver.constellation >= 2 ? 40 : 20) : 0),
    blockedBy: (c) => needsAscension(1)(c) ?? onlyFor(['Pyro', 'Hydro'])(c),
    toggle: { kind: 'switch', label: 'After Frozen or Melt' },
    confidence: 'sourced',
  }],
  Diona: [{
    id: 'diona-c6',
    label: 'C6: Elemental Mastery +200 above 50% HP in her Burst field',
    target: 'active',
    stage: 'premod',
    stat: 'elementalMastery',
    value: ({ giver }) => (giver.constellation >= 6 ? 200 : 0),
    blockedBy: needsConstellation(6),
    toggle: { kind: 'switch', label: 'In the field above 50% HP' },
    confidence: 'sourced',
  }],
  Escoffier: [{
    id: 'escoffier-a4',
    label: 'Inspiration-Immersed Seasoning: the enemy\'s Cryo and Hydro RES -5/10/15/55% with 1/2/3/4 Hydro or Cryo members',
    target: 'team',
    stage: 'premod',
    stat: (c) => (receiverElement(c, ['Cryo', 'Hydro']) ? `resShred:${receiverElement(c, ['Cryo', 'Hydro'])}` as EnemyDebuffKey : undefined),
    value: ({ giver, setting }) => (ascensionOf(giver) >= 4 && typeof setting === 'number' ? [0, 5, 10, 15, 55][setting] ?? 0 : 0),
    blockedBy: (c) => needsAscension(4)(c) ?? onlyFor(['Cryo', 'Hydro'])(c),
    toggle: { kind: 'stacks', label: 'Hydro and Cryo members', max: () => 4, step: 1, startWith: (party) => countOf(party, ['Hydro', 'Cryo']) },
    confidence: 'sourced',
  }],
  Faruzan: [
    {
      id: 'faruzan-burst',
      label: 'The Wind\'s Secret Ways: Anemo DMG Bonus (Prayerful Wind\'s Benefit) and the enemy\'s Anemo RES -30%',
      target: 'team',
      stage: 'premod',
      stat: 'anemoDmg',
      value: ({ giver }) => FARUZAN_BURST_ANEMO[burstLevel(giver, 5) - 1],
      toggle: { kind: 'switch', label: 'Prayerful Wind\'s Benefit' },
      confidence: 'sourced',
    },
    {
      id: 'faruzan-burst-shred',
      label: 'The Wind\'s Secret Ways: the enemy\'s Anemo RES -30% after the Burst or Pressurized Collapse hits',
      target: 'team',
      stage: 'premod',
      stat: 'resShred:Anemo',
      value: () => 30,
      toggle: { kind: 'switch', label: 'Enemy hit' },
      confidence: 'sourced',
    },
    {
      id: 'faruzan-c6',
      label: 'C6: Anemo CRIT DMG +40% with Prayerful Wind\'s Benefit',
      target: 'team',
      stage: 'premod',
      stat: 'critDmg',
      value: (c) => (c.giver.constellation >= 6 && c.receiver.element === 'Anemo' ? 40 : 0),
      blockedBy: (c) => needsConstellation(6)(c) ?? onlyFor(['Anemo'])(c),
      toggle: { kind: 'switch', label: 'Prayerful Wind\'s Benefit' },
      confidence: 'sourced',
    },
  ],
  Fischl: [{
    id: 'fischl-hexerei',
    label:
      'Hexerei: with 2 Hexerei in the party, the active member\'s ATK +22.5% after Overloaded or Elemental Mastery +90 after Electro-Charged or Lunar-Charged (x2 at C6)',
    target: 'active',
    stage: 'premod',
    stat: ({ setting }) => (setting === 1 ? 'atkPct' : setting === 2 ? 'elementalMastery' : undefined),
    value: ({ giver, setting, hexerei }) => (hexerei < 2 ? 0 : (setting === 1 ? 22.5 : 90) * (giver.constellation >= 6 ? 2 : 1)),
    blockedBy: ({ hexerei }) => (hexerei < 2 ? 'Needs 2 Hexerei characters in the party' : undefined),
    toggle: { kind: 'stacks', label: '1 ATK (Overloaded), 2 EM (Electro-Charged)', max: () => 2, step: 1, startWith: witchingReaction },
    confidence: 'sourced',
  }],
  Prune: [{
    id: 'prune-tolling-rally',
    label: 'Tolling Rally: DMG +0.025% per point of her ATK above 2,000, up to 50% (her C2 and Hexerei ATK included)',
    target: 'others',
    stage: 'premod',
    stat: 'allDmg',
    value: (context) => (ascensionOf(context.giver) >= 4 ? Math.min(50, Math.max(0, pruneAtk(context) - 2000) * 0.025) : 0),
    blockedBy: ({ giver }) => (ascensionOf(giver) < 4 ? 'Needs Prune at ascension 4' : 'Needs Prune above 2,000 ATK'),
    toggle: { kind: 'switch', label: 'After her elemental Oathhammer hits', onWith: hasAbsorbed },
    confidence: 'sourced',
  }, {
    id: 'prune-c6',
    label: 'C6: the active member\'s ATK +350 after a member with Tolling Rally triggers a reaction',
    target: 'active',
    stage: 'premod',
    stat: 'atk',
    value: ({ giver }) => (giver.constellation >= 6 && ascensionOf(giver) >= 4 ? 350 : 0),
    blockedBy: needsConstellation(6),
    toggle: { kind: 'switch', label: 'After such a reaction', onWith: hasAbsorbed },
    confidence: 'sourced',
  }, {
    id: 'prune-hexerei',
    label: 'Hexerei: with 2 Hexerei in the party, a Hexerei Anemo member\'s ATK +30% after they trigger Swirl or Stellar Swirl with Tolling Rally',
    target: 'others',
    stage: 'premod',
    stat: 'atkPct',
    value: ({ giver, receiver, hexerei }) => hexerei >= 2 && ascensionOf(giver) >= 4 && receiver.element === 'Anemo' && HEXEREI.has(receiver.id) ? 30 : 0,
    blockedBy: ({ receiver, hexerei }) =>
      hexerei < 2
        ? 'Needs 2 Hexerei characters in the party'
        : receiver.element !== 'Anemo' || !HEXEREI.has(receiver.id)
        ? 'Only for Hexerei Anemo members'
        : undefined,
    toggle: { kind: 'switch', label: 'After they Swirl with Tolling Rally', onWith: hasAbsorbed },
    confidence: 'sourced',
  }],
  Gorou: [
    {
      id: 'gorou-skill-def',
      label: 'Inuzaka All-Round Defense: DEF bonus in his field (Geo DMG +15% with 3 Geo members)',
      target: 'active',
      stage: 'premod',
      stat: 'def',
      value: ({ giver }) => GOROU_SKILL_DEF[skillLevel(giver, 3) - 1],
      toggle: { kind: 'switch', label: 'In Gorou\'s field' },
      confidence: 'sourced',
    },
    {
      id: 'gorou-skill-geo',
      label: 'Inuzaka All-Round Defense: Geo DMG +15% in his field with 3 Geo members',
      target: 'active',
      stage: 'premod',
      stat: 'geoDmg',
      value: ({ elements }) => (elements.filter((element) => element === 'Geo').length >= 3 ? 15 : 0),
      blockedBy: () => 'Needs 3 Geo members',
      toggle: { kind: 'switch', label: 'In Gorou\'s field' },
      confidence: 'sourced',
    },
    {
      id: 'gorou-a1',
      label: 'Rewards for Valor: DEF +25% after his Burst',
      target: 'team',
      stage: 'premod',
      stat: 'defPct',
      value: ({ giver }) => (ascensionOf(giver) >= 1 ? 25 : 0),
      blockedBy: needsAscension(1),
      toggle: { kind: 'switch', label: 'After Gorou\'s Burst' },
      confidence: 'sourced',
    },
    {
      id: 'gorou-c6',
      label: 'C6: Geo CRIT DMG +10/20/40% with 1/2/3 Geo members, after his Skill or Burst',
      target: 'team',
      stage: 'premod',
      stat: 'critDmg',
      value: (c) => (c.giver.constellation >= 6 && c.receiver.element === 'Geo' && typeof c.setting === 'number' ? [0, 10, 20, 40][c.setting] ?? 0 : 0),
      blockedBy: (c) => needsConstellation(6)(c) ?? onlyFor(['Geo'])(c),
      toggle: { kind: 'stacks', label: 'Geo members', max: () => 3, step: 1, startWith: (party) => Math.min(3, countOf(party, ['Geo'])) },
      confidence: 'sourced',
    },
  ],
  Iansan: [
    {
      id: 'iansan-burst-atk',
      label: 'The Three Principles of Power: ATK +27% of her ATK at 42 Nightsoul points (capped by Burst level)',
      target: 'active',
      stage: 'total',
      stat: 'atk',
      value: ({ giver, giverStats }) => Math.min(IANSAN_BURST_ATK_CAP[burstLevel(giver, 5) - 1], 0.27 * (giverStats.atk ?? 0)),
      toggle: { kind: 'switch', label: 'Kinetic Energy at 42' },
      confidence: 'sourced',
    },
    {
      id: 'iansan-c2',
      label: 'C2: ATK +30% for the active member while she is off-field',
      target: 'active',
      stage: 'premod',
      stat: 'atkPct',
      value: ({ giver }) => (giver.constellation >= 2 ? 30 : 0),
      blockedBy: needsConstellation(2),
      toggle: { kind: 'switch', label: 'Precise Movement, Iansan off-field' },
      confidence: 'sourced',
    },
    {
      id: 'iansan-c6',
      label: 'C6: DMG +25% for the active member (Extreme Force)',
      target: 'active',
      stage: 'premod',
      stat: 'allDmg',
      value: ({ giver }) => (giver.constellation >= 6 ? 25 : 0),
      blockedBy: needsConstellation(6),
      toggle: { kind: 'switch', label: 'Extreme Force' },
      confidence: 'sourced',
    },
  ],
  Shenhe: [
    {
      id: 'shenhe-quill',
      label: 'Spring Spirit Summoning: Icy Quill, Cryo hits add a share of Shenhe\'s ATK (82.2% at Skill level 10), for 5 hits after a press or 7 after a hold',
      target: 'team',
      stage: 'premod',
      stat: 'hitFlat',
      flatElements: ['Cryo'],
      value: ({ giver, giverStats }) => (giverStats.atk ?? 0) * SHENHE_QUILL_ATK[skillLevel(giver, 3) - 1] / 100,
      toggle: { kind: 'stacks', label: 'Quill hits (5 press, 7 hold)', max: () => 7, step: 1, start: () => 5 },
      confidence: 'confirmed',
    },
    {
      id: 'shenhe-a4-hold',
      label: 'Spirit Communion Seal: Normal, Charged and Plunging Attack DMG +15% after her Skill hold',
      target: 'team',
      stage: 'premod',
      stat: 'normalDmg',
      value: ({ giver }) => (ascensionOf(giver) >= 4 ? 15 : 0),
      blockedBy: needsAscension(4),
      toggle: { kind: 'switch', label: 'After her Skill hold', offByDefault: true },
      confidence: 'confirmed',
    },
    {
      id: 'shenhe-a4-hold-charged',
      label: 'Spirit Communion Seal: Charged Attack DMG +15% after her Skill hold',
      target: 'team',
      stage: 'premod',
      stat: 'chargedDmg',
      value: ({ giver }) => (ascensionOf(giver) >= 4 ? 15 : 0),
      blockedBy: needsAscension(4),
      toggle: { kind: 'switch', label: 'After her Skill hold', offByDefault: true },
      confidence: 'confirmed',
    },
    {
      id: 'shenhe-a4-hold-plunging',
      label: 'Spirit Communion Seal: Plunging Attack DMG +15% after her Skill hold',
      target: 'team',
      stage: 'premod',
      stat: 'plungingDmg',
      value: ({ giver }) => (ascensionOf(giver) >= 4 ? 15 : 0),
      blockedBy: needsAscension(4),
      toggle: { kind: 'switch', label: 'After her Skill hold', offByDefault: true },
      confidence: 'confirmed',
    },
    {
      id: 'shenhe-burst-shred',
      label: 'Divine Maiden\'s Deliverance: the enemy\'s Cryo and Physical RES shred in her field (her Icy Quill\'s flat DMG isn\'t counted)',
      target: 'team',
      stage: 'premod',
      stat: (c) => (c.receiver.element === 'Cryo' ? 'resShred:Cryo' : 'resShred:Physical'),
      value: ({ giver }) => SHENHE_BURST_RES[burstLevel(giver, 5) - 1],
      toggle: { kind: 'switch', label: 'In Shenhe\'s Burst field' },
      confidence: 'sourced',
    },
    {
      id: 'shenhe-a1',
      label: 'Deific Embrace: Cryo DMG +15% in her Burst field (+15% Cryo CRIT DMG at C2)',
      target: 'active',
      stage: 'premod',
      stat: 'cryoDmg',
      value: ({ giver }) => (ascensionOf(giver) >= 1 ? 15 : 0),
      blockedBy: needsAscension(1),
      toggle: { kind: 'switch', label: 'In Shenhe\'s Burst field' },
      confidence: 'sourced',
    },
    {
      id: 'shenhe-c2',
      label: 'C2: Cryo CRIT DMG +15% in her Burst field',
      target: 'active',
      stage: 'premod',
      stat: 'critDmg',
      value: (c) => (c.giver.constellation >= 2 && c.receiver.element === 'Cryo' ? 15 : 0),
      blockedBy: (c) => needsConstellation(2)(c) ?? onlyFor(['Cryo'])(c),
      toggle: { kind: 'switch', label: 'In Shenhe\'s Burst field' },
      confidence: 'sourced',
    },
    {
      id: 'shenhe-a4-press',
      label: 'Spirit Communion Seal: Skill and Burst DMG +15% after her Skill press',
      target: 'team',
      stage: 'premod',
      stat: 'skillDmg',
      value: ({ giver }) => (ascensionOf(giver) >= 4 ? 15 : 0),
      blockedBy: needsAscension(4),
      toggle: { kind: 'switch', label: 'After her Skill press' },
      confidence: 'sourced',
    },
    {
      id: 'shenhe-a4-press-burst',
      label: 'Spirit Communion Seal: Burst DMG +15% after her Skill press',
      target: 'team',
      stage: 'premod',
      stat: 'burstDmg',
      value: ({ giver }) => (ascensionOf(giver) >= 4 ? 15 : 0),
      blockedBy: needsAscension(4),
      toggle: { kind: 'switch', label: 'After her Skill press' },
      confidence: 'sourced',
    },
  ],
  Venti: [
    {
      id: 'venti-hexerei',
      label: 'Hexerei: with 2 Hexerei in the party, the active member\'s DMG +50% after his Burst swirls an element',
      target: 'active',
      stage: 'premod',
      stat: 'allDmg',
      value: ({ hexerei }) => (hexerei >= 2 ? 50 : 0),
      blockedBy: ({ hexerei }) => (hexerei < 2 ? 'Needs 2 Hexerei characters in the party' : undefined),
      toggle: { kind: 'switch', label: 'Burst swirled an element', onWith: hasAbsorbed },
      confidence: 'sourced',
    },
    {
      id: 'venti-c2',
      label: 'C2: the enemy\'s Anemo and Physical RES -12% after his Skill hits (-24% with 2 Hexerei in the party)',
      target: 'team',
      stage: 'premod',
      stat: (c) => (c.receiver.element === 'Anemo' ? 'resShred:Anemo' : 'resShred:Physical'),
      value: ({ giver, hexerei }) => (giver.constellation >= 2 ? (hexerei >= 2 ? 24 : 12) : 0),
      blockedBy: needsConstellation(2),
      toggle: { kind: 'switch', label: 'Hit by his Skill' },
      confidence: 'sourced',
    },
    {
      id: 'venti-c6',
      label: 'C6: the enemy\'s Anemo RES -20%, and RES of the absorbed element -20%, in his Burst',
      target: 'team',
      stage: 'premod',
      stat: (c) => (c.receiver.element ? `resShred:${c.receiver.element}` as EnemyDebuffKey : undefined),
      value: ({ giver }) => (giver.constellation >= 6 ? 20 : 0),
      blockedBy: needsConstellation(6),
      toggle: { kind: 'switch', label: 'In his Burst (Anemo or the absorbed element)' },
      confidence: 'sourced',
    },
  ],
  Vodyanitsa: [
    {
      id: 'vodyanitsa-lead-vocal',
      label:
        'Dirge of the Fandyr: Lead Vocal, the active member\'s Hydro and Cryo hits add 140 DMG per 1,000 of her Max HP above 40,000 (up to 3,500), for 25 hits',
      target: 'active',
      stage: 'premod',
      stat: 'hitFlat',
      flatElements: ['Hydro', 'Cryo'],
      value: ({ giver, giverStats }) => (ascensionOf(giver) >= 4 ? Math.min(3500, Math.max(0, (giverStats.hp ?? 0) - 40000) / 1000 * 140) : 0),
      blockedBy: needsAscension(4),
      toggle: { kind: 'stacks', label: 'Lead Vocal hits', max: () => 25, step: 1, startWith: (party) => (dealsStellarSwirl(party) ? 0 : 25) },
      confidence: 'confirmed',
    },
    {
      id: 'vodyanitsa-lead-vocal-swirl',
      label: 'Dirge of the Fandyr: with a Wandering Vortex, Lead Vocal adds 260 Stellar Swirl DMG per 1,000 of her Max HP above 40,000 (up to 6,500) instead',
      target: 'active',
      stage: 'premod',
      stat: 'specialFlat:stellarswirl',
      capsHits: true,
      value: (
        { giver, giverStats, setting },
      ) => (ascensionOf(giver) >= 4 && setting !== 0 ? Math.min(6500, Math.max(0, (giverStats.hp ?? 0) - 40000) / 1000 * 260) : 0),
      blockedBy: needsAscension(4),
      toggle: {
        kind: 'stacks',
        label: 'Lead Vocal hits with a Wandering Vortex',
        max: () => 25,
        step: 1,
        startWith: (party) => (dealsStellarSwirl(party) ? 25 : 0),
      },
      confidence: 'confirmed',
    },
    {
      id: 'vodyanitsa-a1-anemo',
      label: 'The Last Djeguako Songstress: generating or detonating a Wandering Vortex lowers the enemy\'s Anemo RES by 35%',
      target: 'team',
      stage: 'premod',
      stat: 'resShred:Anemo',
      value: ({ giver }) => (ascensionOf(giver) >= 1 ? 35 : 0),
      blockedBy: needsAscension(1),
      toggle: { kind: 'switch', label: 'Wandering Vortex', offByDefault: true, onWith: dealsStellarSwirl },
      confidence: 'confirmed',
    },
  ],
  YumemizukiMizuki: [{
    id: 'mizuki-vast-dream',
    label: 'Vast Be the Dream: in her Dreamdrifter state, Elemental Mastery +10% of hers for the other members',
    target: 'others',
    stage: 'premod',
    stat: 'elementalMastery',
    value: ({ giverStats }) => 0.1 * (giverStats.elementalMastery ?? 0),
    toggle: { kind: 'switch', label: 'Mizuki in Dreamdrifter' },
    confidence: 'confirmed',
  }, {
    id: 'mizuki-c2-dmg',
    label: 'C2: in her Dreamdrifter state, Pyro, Hydro, Cryo and Electro DMG +0.04% per point of her Elemental Mastery for the other members',
    target: 'others',
    stage: 'premod',
    stat: (
      c,
    ) => (['Pyro', 'Hydro', 'Cryo', 'Electro'].includes(c.receiver.element ?? '') ? `${c.receiver.element!.toLowerCase()}Dmg` as GenshinStatKey : 'pyroDmg'),
    value: ({ giver, giverStats, receiver }) =>
      giver.constellation >= 2 && ['Pyro', 'Hydro', 'Cryo', 'Electro'].includes(receiver.element ?? '') ? 0.04 * (giverStats.elementalMastery ?? 0) : 0,
    blockedBy: (c) =>
      needsConstellation(2)(c)
        ?? (['Pyro', 'Hydro', 'Cryo', 'Electro'].includes(c.receiver.element ?? '') ? undefined : 'Only for Pyro, Hydro, Cryo and Electro members'),
    toggle: { kind: 'switch', label: 'Mizuki in Dreamdrifter' },
    confidence: 'confirmed',
  }],
  Xilonen: [{
    id: 'xilonen-skill-shred',
    label: 'Yohual\'s Scratch: the enemy\'s RES shred for the party\'s Pyro, Hydro, Cryo, Electro (and Geo) elements while a Source Sample is active',
    target: 'team',
    stage: 'premod',
    stat: (
      c,
    ) => (c.receiver.element && c.receiver.element !== 'Anemo' && c.receiver.element !== 'Dendro'
      ? `resShred:${c.receiver.element}` as EnemyDebuffKey
      : undefined),
    value: ({ giver }) => XILONEN_SKILL_RES[skillLevel(giver, 3) - 1],
    blockedBy: (c) => (c.receiver.element === 'Anemo' || c.receiver.element === 'Dendro' ? 'Not for Anemo or Dendro members' : undefined),
    toggle: { kind: 'switch', label: 'Source Sample active' },
    confidence: 'sourced',
  }],
  Xingqiu: [{
    id: 'xingqiu-c2',
    label: 'C2: the enemy\'s Hydro RES -15% after his rain swords hit',
    target: 'team',
    stage: 'premod',
    stat: 'resShred:Hydro',
    value: ({ giver }) => (giver.constellation >= 2 ? 15 : 0),
    blockedBy: needsConstellation(2),
    toggle: { kind: 'switch', label: 'Hit by rain swords' },
    confidence: 'sourced',
  }],
  Yaoyao: [{
    id: 'yaoyao-c1',
    label: 'C1: Dendro DMG +15% after a Radish explodes',
    target: 'active',
    stage: 'premod',
    stat: 'dendroDmg',
    value: ({ giver }) => (giver.constellation >= 1 ? 15 : 0),
    blockedBy: needsConstellation(1),
    toggle: { kind: 'switch', label: 'Hit by a Radish' },
    confidence: 'sourced',
  }],
  Yelan: [{
    id: 'yelan-a4',
    label: 'Adapt With Ease: DMG +1%, +3.5% per second in her Burst (up to 50%), for the active member',
    target: 'active',
    stage: 'premod',
    stat: 'allDmg',
    value: ({ giver, setting }) => (ascensionOf(giver) >= 4 && typeof setting === 'number' ? Math.min(50, 1 + 3.5 * setting) : 0),
    blockedBy: needsAscension(4),
    toggle: { kind: 'stacks', label: 'Seconds into her Burst', max: () => 14, step: 1, start: () => 7 },
    confidence: 'sourced',
  }],
  Nilou: [
    {
      id: 'nilou-a1-em',
      label: 'Court of Dancing Petals: Golden Chalice\'s Bounty, Elemental Mastery +100 after being hit by Dendro attacks (Dendro and Hydro party only)',
      target: 'team',
      stage: 'premod',
      stat: 'elementalMastery',
      value: ({ giver }) => (ascensionOf(giver) >= 1 ? 100 : 0),
      blockedBy: needsAscension(1),
      toggle: { kind: 'switch', label: 'Golden Chalice\'s Bounty, hit by Dendro', offByDefault: true, onWith: chaliceParty },
      confidence: 'confirmed',
    },
    {
      id: 'nilou-a4-bloom',
      label: 'Dreamy Dance of Aeons: Bountiful Core (Bloom) DMG +9% per 1,000 of Nilou\'s Max HP above 30,000 (up to 400%)',
      target: 'team',
      stage: 'premod',
      stat: 'bloomBonus',
      value: ({ giver, giverStats }) => ascensionOf(giver) >= 4 ? Math.min(400, Math.max(0, (giverStats.hp ?? 0) - 30000) / 1000 * 9) : 0,
      blockedBy: needsAscension(4),
      toggle: { kind: 'switch', label: 'Golden Chalice\'s Bounty (Dendro and Hydro party)', offByDefault: true, onWith: chaliceParty },
      confidence: 'confirmed',
    },
  ],
  Zhongli: [
    {
      id: 'zhongli-shield-shred',
      label: 'Jade Shield: Elemental and Physical RES -20% for enemies near the shielded character',
      target: 'team',
      stage: 'premod',
      stat: 'resShred:all',
      value: () => 20,
      toggle: { kind: 'switch', label: 'Protected by the Jade Shield' },
      confidence: 'sourced',
    },
  ],
  Lisa: [
    {
      id: 'lisa-a4',
      label: 'Static Electricity Field: enemies hit by Lightning Rose have DEF -15%',
      target: 'team',
      stage: 'premod',
      stat: 'defShred',
      value: ({ giver }) => (ascensionOf(giver) >= 4 ? 15 : 0),
      blockedBy: needsAscension(4),
      toggle: { kind: 'switch', label: 'Enemy hit by Lightning Rose' },
      confidence: 'sourced',
    },
  ],
  Nahida: [
    {
      id: 'nahida-a1',
      label: 'Compassion Illuminated: 25% of the team\'s highest Elemental Mastery (max 250)',
      target: 'active',
      stage: 'premod',
      stat: 'elementalMastery',
      value: ({ giver, teamMaxElementalMastery }) => (ascensionOf(giver) >= 1 ? Math.min(250, teamMaxElementalMastery * 0.25) : 0),
      blockedBy: needsAscension(1),
      toggle: { kind: 'switch', label: 'In Nahida\'s Burst field' },
      confidence: 'sourced',
    },
    {
      id: 'nahida-c2-lunarbloom-crit-rate',
      label: 'C2: Lunar-Bloom CRIT Rate +10%',
      target: 'team',
      stage: 'premod',
      stat: 'specialCritRate:lunarbloom',
      value: ({ giver }) => (giver.constellation >= 2 ? 10 : 0),
      blockedBy: needsConstellation(2),
      confidence: 'sourced',
    },
    {
      id: 'nahida-c2-lunarbloom-crit-dmg',
      label: 'C2: Lunar-Bloom CRIT DMG +20%',
      target: 'team',
      stage: 'premod',
      stat: 'specialCritDmg:lunarbloom',
      value: ({ giver }) => (giver.constellation >= 2 ? 20 : 0),
      blockedBy: needsConstellation(2),
      confidence: 'sourced',
    },
  ],
}

// The Lunar characters' buffs go with any others they have (Mona's Hexerei is in the list above)
for (const [id, buffs] of [...Object.entries(LUNAR_KIT_BUFFS), ...Object.entries(MORE_BUFFS)]) CHARACTER_BUFFS[id] = [...(CHARACTER_BUFFS[id] ?? []), ...buffs]

// By GOOD set key, for a wearer with 4 pieces
const ownElementDmg = ({ receiver }: BuffContext) => (receiver.element ? ELEMENT_DMG_STAT[receiver.element] : undefined)
const needsHexerei = ({ giver }: BuffContext) => (HEXEREI.has(giver.id) ? undefined : 'Needs a Hexerei wearer')

// The different Gleaming Moon effects teammates give. The receiver's own set adds its share itself (combatEffects.ts)
const GLEAMING_MOON: BuffToggle = {
  kind: 'stacks',
  label: 'Gleaming Moon effects',
  max: () => 2,
  step: 1,
  startWith: ({ moonsign, gleamingMoon = [] }) => (moonsign > 0 ? gleamingMoon.length : 0),
}

// Only an Anemo character can Swirl, and only a Geo one in the party makes Crystallize shards to pick up
const cantSwirl = ({ giver }: BuffContext) => (giver.element && giver.element !== 'Anemo' ? `${giver.name} can't Swirl` : undefined)
const cantReact = ({ giver, elements }: BuffContext) => (reactsWith(giver.element, elements) ? undefined : `${giver.name} has no one to react with`)
const PETRA_ELEMENTS: Element[] = [...SWIRL_ELEMENTS, 'Geo']
const noShards = ({ elements, reactions, setting }: BuffContext) =>
  !elements.includes('Geo')
    ? 'Needs a Geo character in the party'
    : setting === 'Geo' && !reactions.includes('lunarcrystallize')
    ? 'Geo needs Lunar-Crystallize'
    : undefined

export const SET_4PC_BUFFS: Record<string, TeamBuff[]> = {
  // The wearer's element +20% for the party; with 2 Hexerei members +40%, for the element on the field too
  CelestialGift: [
    {
      id: 'celestial-gift-wearer-element',
      label: 'Celestial Gift 4-piece: DMG of the wearer\'s element +20%, or +40% with 2 Hexerei members',
      target: 'team',
      stage: 'premod',
      stat: ownElementDmg,
      value: ({ giver, receiver, hexerei }) => (HEXEREI.has(giver.id) && giver.element === receiver.element ? (hexerei >= 2 ? 40 : 20) : 0),
      blockedBy: (context) => needsHexerei(context) ?? 'Only for the wearer\'s element',
      toggle: { kind: 'switch', label: 'After the wearer\'s Skill' },
      nonStacking: 'celestial-gift',
      confidence: 'sourced',
    },
    {
      id: 'celestial-gift-active-element',
      label: 'Celestial Gift 4-piece: DMG of the active character\'s element +40% with 2 Hexerei members',
      target: 'active',
      stage: 'premod',
      stat: ownElementDmg,
      value: ({ giver, hexerei }) => (HEXEREI.has(giver.id) && hexerei >= 2 ? 40 : 0),
      blockedBy: (context) => needsHexerei(context) ?? 'Needs 2 Hexerei members',
      toggle: { kind: 'switch', label: 'After the wearer\'s Skill' },
      nonStacking: 'celestial-gift',
      confidence: 'sourced',
    },
  ],
  HeartOfTheFurnace: STELLAR_KINDS.map((kind): TeamBuff => ({
    id: `heart-of-the-furnace-${kind}`,
    label: `Heart of the Furnace 4-piece: ${STELLAR_LABELS[kind]} DMG +50% for the team`,
    target: 'team',
    stage: 'premod',
    stat: `special:${kind}`,
    value: () => 50,
    toggle: { kind: 'switch', label: 'After the wearer\'s Stellar Glimmer DMG' },
    nonStacking: `heart-of-the-furnace-${kind}`,
    confidence: 'sourced',
  })),
  SilkenMoonsSerenade: [
    {
      id: 'silken-moon-em-team',
      label: 'Gleaming Moon: Devotion: Elemental Mastery +60 (Nascent Gleam) or +120 (Ascendant Gleam)',
      target: 'team',
      stage: 'premod',
      stat: 'elementalMastery',
      value: ({ setting }) => (typeof setting === 'number' ? 60 * setting : 0),
      toggle: { kind: 'stacks', label: '1 Nascent, 2 Ascendant', max: () => 2, step: 1, startWith: ({ moonsign }) => Math.min(2, moonsign) },
      nonStacking: 'gleaming-moon-devotion',
      confidence: 'sourced',
    },
    {
      id: 'silken-moon-lunar-team',
      label: 'Lunar Reaction DMG +10% per different Gleaming Moon effect in the party',
      target: 'team',
      stage: 'premod',
      stat: 'lunarBonus',
      value: ({ setting }) => (typeof setting === 'number' ? 10 * setting : 0),
      toggle: GLEAMING_MOON,
      nonStacking: 'gleaming-moon-lunar',
      confidence: 'sourced',
    },
  ],
  NightOfTheSkysUnveiling: [{
    id: 'night-sky-lunar-team',
    label: 'Lunar Reaction DMG +10% per different Gleaming Moon effect in the party',
    target: 'team',
    stage: 'premod',
    stat: 'lunarBonus',
    value: ({ setting }) => (typeof setting === 'number' ? 10 * setting : 0),
    toggle: GLEAMING_MOON,
    nonStacking: 'gleaming-moon-lunar',
    confidence: 'sourced',
  }],
  DeepwoodMemories: [{
    id: 'deepwood-4pc-team',
    label: 'Deepwood Memories 4-piece: the enemy\'s Dendro RES -30% after the wearer\'s Skill or Burst hits, off the field too',
    target: 'team',
    stage: 'premod',
    stat: 'resShred:Dendro',
    value: () => 30,
    toggle: { kind: 'switch', label: 'Enemy hit by the wearer\'s Skill or Burst' },
    nonStacking: 'deepwood',
    confidence: 'sourced',
  }],
  ViridescentVenerer: [
    {
      id: 'vv-4pc-shred',
      label: 'Viridescent Venerer 4-piece: RES -40% to the swirled element',
      target: 'team',
      stage: 'premod',
      stat: ({ setting }) => (typeof setting === 'string' && SWIRL_ELEMENTS.includes(setting as Element) ? `resShred:${setting as Element}` : undefined),
      value: (context) => (cantSwirl(context) ? 0 : 40),
      blockedBy: cantSwirl,
      toggle: { kind: 'element', label: 'Swirled element', options: SWIRL_ELEMENTS },
      nonStacking: 'vv-4pc',
      confidence: 'sourced',
    },
  ],
  NoblesseOblige: [
    {
      id: 'noblesse-4pc',
      label: 'Noblesse Oblige 4-piece: ATK +20% for the team',
      target: 'team',
      stage: 'premod',
      stat: 'atkPct',
      value: () => 20,
      toggle: { kind: 'switch', label: 'After the wearer\'s Burst' },
      nonStacking: 'noblesse',
      confidence: 'sourced',
    },
  ],
  Instructor: [
    {
      id: 'instructor-4pc',
      label: 'Instructor 4-piece: Elemental Mastery +120 for the team',
      target: 'team',
      stage: 'premod',
      stat: 'elementalMastery',
      value: (context) => (cantReact(context) ? 0 : 120),
      blockedBy: cantReact,
      toggle: { kind: 'switch', label: 'After the wearer triggers a reaction' },
      nonStacking: 'instructor',
      confidence: 'sourced',
    },
  ],
  SongOfDaysPast: [
    {
      id: 'song-of-days-past-4pc',
      label: `Song of Days Past 4-piece: ${SONG_LABEL}`,
      target: 'active',
      stage: 'premod',
      stat: 'hitFlat',
      flatCategories: SONG_HITS.categories,
      flatTriggers: SONG_HITS.triggers,
      value: ({ setting, giver }) => (typeof setting === 'number' && healing(giver) ? songFlat(setting) : 0),
      blockedBy: ({ giver }) => (healing(giver) ? 'No healing recorded' : `${giver.name} doesn't heal`),
      toggle: { kind: 'stacks', label: SONG_TOGGLE, max: () => 15, step: 1, start: songHealing },
      nonStacking: SONG_HITS.group,
      confidence: 'unverified',
    },
  ],
  TenacityOfTheMillelith: [
    {
      id: 'millelith-4pc',
      label: 'Tenacity of the Millelith 4-piece: ATK +20% for the team',
      target: 'team',
      stage: 'premod',
      stat: 'atkPct',
      value: () => 20,
      toggle: { kind: 'switch', label: 'After the wearer\'s Skill hits' },
      nonStacking: 'millelith',
      confidence: 'sourced',
    },
  ],
  ScrollOfTheHeroOfCinderCity: [
    {
      id: 'cinder-city-4pc',
      label:
        'Scroll of the Hero of Cinder City 4-piece: DMG Bonus +12% for the elements in the wearer\'s reaction, +28% more from a Natlan wearer in Nightsoul\'s Blessing',
      target: 'team',
      stage: 'premod',
      stat: ({ receiver }) => (receiver.element ? ELEMENT_DMG_STAT[receiver.element] : undefined),
      value: ({ giver, receiver }) => (cinderCityReaches(giver, receiver) ? cinderCityBonus(giver.id) : 0),
      blockedBy: ({ giver, receiver }) => (cinderCityReaches(giver, receiver) ? undefined : `${giver.element} and ${receiver.element} don't react`),
      toggle: { kind: 'switch', label: 'After a reaction with this character\'s element' },
      nonStacking: 'cinder-city',
      confidence: 'sourced',
    },
  ],
  ArchaicPetra: [
    {
      id: 'petra-4pc',
      label: 'Archaic Petra 4-piece: DMG Bonus +35% for the crystallized element, Geo with Lunar-Crystallize',
      target: 'team',
      stage: 'premod',
      stat: ({ setting }) => (typeof setting === 'string' && PETRA_ELEMENTS.includes(setting as Element) ? ELEMENT_DMG_STAT[setting as Element] : undefined),
      value: (context) => (noShards(context) ? 0 : 35),
      blockedBy: noShards,
      toggle: { kind: 'element', label: 'Crystallized element', options: PETRA_ELEMENTS },
      nonStacking: 'petra',
      confidence: 'sourced',
    },
  ],
}

// Elemental resonance: a team of 4 with at least 2 members of an element. The giver is the team, not a member
// Lunar Reaction DMG per point of the giver's stat for Moonsign: Ascendant Gleam, by the giver's element, up to 36%
const ASCENDANT_GLEAM: Record<Element, { stat: GenshinStatKey, perPoint: number }> = {
  Pyro: { stat: 'atk', perPoint: 0.009 },
  Electro: { stat: 'atk', perPoint: 0.009 },
  Cryo: { stat: 'atk', perPoint: 0.009 },
  Hydro: { stat: 'hp', perPoint: 0.0006 },
  Geo: { stat: 'def', perPoint: 0.01 },
  Anemo: { stat: 'elementalMastery', perPoint: 0.0225 },
  Dendro: { stat: 'elementalMastery', perPoint: 0.0225 },
}

// Buffs any teammate can give, whoever they are
export const ANY_MEMBER_BUFFS: TeamBuff[] = [
  {
    id: 'moonsign-ascendant-gleam',
    label:
      'Moonsign: Ascendant Gleam: for 20s after a non-Moonsign teammate\'s Skill or Burst, Lunar Reaction DMG up by their stat (ATK, HP, DEF or EM by element), up to 36%',
    target: 'team',
    stage: 'premod',
    stat: 'lunarBonus',
    value: ({ giver, giverStats }) => {
      const scaling = giver.element ? ASCENDANT_GLEAM[giver.element] : undefined
      return scaling ? Math.min(36, (giverStats[scaling.stat] ?? 0) * scaling.perPoint) : 0
    },
    toggle: { kind: 'switch', label: 'Cast a Skill or Burst in the last 20s' },
    nonStacking: 'moonsign-ascendant-gleam',
    confidence: 'sourced',
  },
]

export const RESONANCE_BUFFS: Partial<Record<Element, TeamBuff[]>> = {
  Pyro: [{ id: 'resonance-pyro', label: 'Fervent Flames: ATK +25%', target: 'team', stage: 'premod', stat: 'atkPct', value: () => 25, confidence: 'sourced' }],
  Hydro: [{
    id: 'resonance-hydro',
    label: 'Soothing Water: Max HP +25%',
    target: 'team',
    stage: 'premod',
    stat: 'hpPct',
    value: () => 25,
    confidence: 'sourced',
  }],
  Cryo: [
    {
      id: 'resonance-cryo',
      label: 'Shattering Ice: CRIT Rate +15%',
      target: 'team',
      stage: 'premod',
      stat: 'critRate',
      value: () => 15,
      toggle: { kind: 'switch', label: 'Against Frozen or Cryo-affected enemies' },
      confidence: 'sourced',
    },
  ],
  Geo: [
    {
      id: 'resonance-geo',
      label: 'Enduring Rock: DMG Bonus +15%',
      target: 'team',
      stage: 'premod',
      stat: 'allDmg',
      value: () => 15,
      toggle: { kind: 'switch', label: 'Protected by a shield, or Moondrifts nearby' },
      confidence: 'sourced',
    },
    {
      id: 'resonance-geo-shred',
      label: 'Enduring Rock: the enemy\'s Geo RES -20% for 15s after a shielded (or near Moondrifts) member\'s hits',
      target: 'team',
      stage: 'premod',
      stat: 'resShred:Geo',
      value: () => 20,
      toggle: { kind: 'switch', label: 'Protected by a shield, or Moondrifts nearby' },
      confidence: 'sourced',
    },
  ],
  Dendro: [
    {
      id: 'resonance-dendro',
      label: 'Sprawling Greenery: Elemental Mastery +50',
      target: 'team',
      stage: 'premod',
      stat: 'elementalMastery',
      value: () => 50,
      confidence: 'sourced',
    },
    {
      id: 'resonance-dendro-burning',
      label: 'Sprawling Greenery: Elemental Mastery +30',
      target: 'team',
      stage: 'premod',
      stat: 'elementalMastery',
      value: () => 30,
      toggle: { kind: 'switch', label: 'After Burning, Quicken or Bloom' },
      confidence: 'sourced',
    },
    {
      id: 'resonance-dendro-aggravate',
      label: 'Sprawling Greenery: Elemental Mastery +20',
      target: 'team',
      stage: 'premod',
      stat: 'elementalMastery',
      value: () => 20,
      toggle: { kind: 'switch', label: 'After Aggravate, Spread, Hyperbloom or Burgeon' },
      confidence: 'sourced',
    },
  ],
}
