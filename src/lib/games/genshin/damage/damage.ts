import type { ReactionBonusKey } from 'lib/games/genshin/damage/combatEffects'
import {
  DEFAULT_SUPERCONDUCTS,
  defaultReaction,
  defaultTeamReactions,
  TEAM_SWIRLS,
} from 'lib/games/genshin/damage/defaultReactions'
import {
  DEFAULT_ROTATIONS,
  DEFAULT_SWIRLS,
  type DefaultRotationSpec,
  elementOfCharacter,
  type RotationContext,
  stellarKindOf,
} from 'lib/games/genshin/damage/defaultRotations'
import { EXTRA_HIT_LINES } from 'lib/games/genshin/damage/extraHitLines'
import talentData from 'lib/games/genshin/data/generated/talents.json'
import {
  type Element,
  ELEMENT_DMG_STAT,
  type GenshinCharacter,
  type GenshinStatKey,
} from 'lib/games/genshin/types'
import type { DamageLine } from 'lib/games/shared/damageBreakdown'

// Genshin damage, after genshin-optimizer's formula (https://github.com/frzyc/genshin-optimizer, MIT, Copyright (c) 2020
// frzyc). One hit is
//   (multiplier x scaling stat, summed over its terms) x (1 + DMG Bonus) x CRIT (average) x DEF x RES x amplifying
// with
//   DEF = (character level + 100) / ((character level + 100) + (enemy level + 100) x (1 - DEF shred))
//   RES = 1 - res / 2 below 0, 1 - res below 75%, 1 / (4 res + 1) above
//   amplifying (Vaporize, Melt) = reaction multiplier x (1 + 2.78 EM / (EM + 1400)), on the share of hits that react
// Aggravate and Spread add flat damage to each hit that triggers them, before the DMG Bonus, CRIT, DEF and RES:
//   1.15 (Aggravate) or 1.25 (Spread) x level multiplier x (1 + 5 EM / (EM + 1200))
// as genshin-optimizer's formula/src/data/common/reaction.ts has it (its transLvlMultis table, 1446.85 at level 90),
// checked against the KQM library's Additive and Amplifying Reactions pages (library.keqingmains.com).
// The DMG Bonus is the hit's element's (Physical or the character's) plus all-element DMG Bonus plus its kind's
// (Normal, Charged, Plunging Attack, Elemental Skill or Burst DMG Bonus). Reaction DMG bonuses (Crimson Witch...) add
// inside each reaction's Elemental Mastery bracket. Talent multipliers
// come from data/generated/talents.json (src/scripts/genshin/extractTalents.mjs).
//
// A rotation is a count of each talent hit. Every hit of one element shares the multipliers after the first bracket, so
// the rotation's damage is, per element and scaling stat, the sum of count x multiplier, times that stat, times the rest.
// Transformative reactions (Bloom, Hyperbloom, Swirl, Overloaded...) are counted as triggers, each
//   reaction multiplier x level multiplier x (1 + 16 EM / (EM + 2000)) x RES of the reaction's element
// with no DEF and no CRIT, after genshin-optimizer's reaction.ts (transInfo multipliers, transBase).
// Lunar and Stellar damage (Lunar-Charged, Lunar-Bloom, Lunar-Crystallize, Stellar-Conduct, Stellar Swirl) follows
// genshin-optimizer's wr/src/reaction/special.ts: no DEF and no DMG Bonus, but it can CRIT:
//   multiplier x (stat, or the level multiplier for a reaction) x reaction factor x (1 + 6 EM / (EM + 2000) + bonus)
//   x CRIT x RES
// Talent lines named Lunar-... or Stellar... deal it directly (factor 3 Lunar-Charged, 1 Lunar-Bloom, 1.6
// Lunar-Crystallize, 1 Stellar); Lunar-Charged (1.8) and Stellar Swirl (0.75) are also reactions with rotation lines.
// Teammates can add flat damage to each Lunar or Stellar hit (genshin-optimizer's <kind>_dmgInc: Lauma's Pale Hymn,
// Linnea, Illuga), after the Base DMG increase and before the EM bracket, and CRIT for one kind only (Nahida C2, Lauma).
// Stellar Swirl contribution (KQM's Stellar Glimmer guide, the user's link): each contributing character's damage is
// ranked, the highest counts in full, the second at 1/2 and the rest at 1/12. The rotation counts the character's own
// share at their rank against the teammates who can trigger it (Anemo and Cryo), compared by level multiplier, EM bracket
// and CRIT (DamageSetup.stellarContributors). Personal, non-commercial use.

export type ScalingStat = 'atk' | 'hp' | 'def' | 'elementalMastery'
export type Talent = 'auto' | 'skill' | 'burst'
export type TalentLevels = Record<Talent, number>

export type TalentHit = {
  key: string,
  label: string,
  talent: Talent,
  // 'other': extra hits that are no kind of attack, so no kind's DMG Bonus reaches them
  category: 'normal' | 'charged' | 'plunging' | 'skill' | 'burst' | 'other',
  // Its element when it isn't the character's own: 'party' is the teammates' (LINE_ELEMENTS)
  element?: LineElement,
  // [scaling stat, percent at talent levels 1-15]
  terms: [ScalingStat, number[]][],
  // Another talent's multiplier those terms are a share of (Razor's Burst copies his Normal Attacks): percent by level
  share?: { talent: Talent, values: number[] },
  // A plain normal, charged or plunging attack: Physical unless the character is a catalyst user or infused
  physical: boolean,
  // Times the line lands ("4-Hit DMG ×4"), for reactions that apply per hit
  times: number,
  // Lunar or Stellar damage instead of a standard hit, from the line's name
  special?: SpecialKind,
  // A hand-written line (EXTRA_HITS), not in the talent data: left out of "every Skill and Burst hit once"
  extra?: boolean,
}

// Lunar and Stellar damage dealt directly by talents: the reaction it counts as, its factor and the RES it uses
// Flat DMG added to each hit of some elements, for at most a number of hits in the rotation
// categories: only hits of these kinds, by their DMG Bonus stat (Yun Jin's Normal Attacks); no elements then means any
// group: only the largest of a group counts (Song of Days Past on the wearer and a teammate)
export type HitFlat = { flat: number, triggers: number, elements: DamageElement[], categories?: GenshinStatKey[], group?: string, sharesWith?: SpecialKind }

// sharesWith: its hit count runs out on that kind's direct hits too, and the kind's own hit-limited flat DMG on these hits
// (Illuga's Nightingale's Song), so each gets its share of the count

// Damage of a set amount that no stat, CRIT or DEF changes, only the enemy's RES to its element (Ocean-Hued Clam's foams)
export type FixedHit = { key: string, label: string, damage: number, element: DamageElement }

// Two lists of flat DMG together, keeping the largest of each group
export function joinHitFlats(own: HitFlat[], team: HitFlat[]): HitFlat[] {
  const all = [...own, ...team]
  return all.filter((entry, i) =>
    entry.group === undefined
    || !all.some((other, j) => other.group === entry.group && (other.flat > entry.flat || (other.flat === entry.flat && j < i)))
  )
}

export type SpecialKind = 'lunarcharged' | 'lunarbloom' | 'lunarcrystallize' | 'stellarconduct' | 'stellarswirl'
const SPECIAL: Record<SpecialKind, { pattern: RegExp, factor: number, resist?: DamageElement }> = {
  lunarcharged: { pattern: /Lunar-Charged/, factor: 3, resist: 'Electro' },
  lunarbloom: { pattern: /Lunar-Bloom/, factor: 1, resist: 'Dendro' },
  lunarcrystallize: { pattern: /Lunar-Crystallize/, factor: 1.6, resist: 'Geo' },
  // Stellar damage uses the character's own element's RES
  stellarconduct: { pattern: /Stellar-Conduct/, factor: 1 },
  stellarswirl: { pattern: /Stellar Swirl/, factor: 1 },
}

// The characters whose passive (Moonsign Benediction, Stellar Jubilee) turns reactions into Lunar or Stellar ones, and
// the Base DMG increase they give those reactions from their own stat, in percent per point, up to a cap. From the
// in-game passive descriptions the user pasted. The Lunar seven also raise the party's Moonsign level by one each
export type Benediction = { kinds: SpecialKind[], stat: GenshinStatKey, perPoint: number, cap: number }
const LUNAR_ALL: SpecialKind[] = ['lunarcharged', 'lunarbloom', 'lunarcrystallize']
const STELLAR_BOTH: SpecialKind[] = ['stellarconduct', 'stellarswirl']
export const BENEDICTIONS: Record<string, Benediction> = {
  Ineffa: { kinds: ['lunarcharged'], stat: 'atk', perPoint: 0.007, cap: 14 },
  Flins: { kinds: ['lunarcharged'], stat: 'atk', perPoint: 0.007, cap: 14 },
  Nefer: { kinds: ['lunarbloom'], stat: 'elementalMastery', perPoint: 0.0175, cap: 14 },
  Lauma: { kinds: ['lunarbloom'], stat: 'elementalMastery', perPoint: 0.0175, cap: 14 },
  Linnea: { kinds: ['lunarcrystallize'], stat: 'def', perPoint: 0.007, cap: 14 },
  Zibai: { kinds: ['lunarcrystallize'], stat: 'def', perPoint: 0.007, cap: 14 },
  Columbina: { kinds: LUNAR_ALL, stat: 'hp', perPoint: 0.0002, cap: 7 },
  Sandrone: { kinds: STELLAR_BOTH, stat: 'atk', perPoint: 0.007, cap: 14 },
  Odette: { kinds: STELLAR_BOTH, stat: 'atk', perPoint: 0.007, cap: 14 },
  TravelerCryo: { kinds: STELLAR_BOTH, stat: 'atk', perPoint: 0.0035, cap: 7 },
  Vesna: { kinds: ['stellarswirl'], stat: 'atk', perPoint: 0.007, cap: 14 },
  Anastasya: { kinds: STELLAR_BOTH, stat: 'atk', perPoint: 0.007, cap: 14 },
  Danica: { kinds: ['stellarconduct'], stat: 'atk', perPoint: 0.007, cap: 14 },
  Mitya: { kinds: ['stellarconduct'], stat: 'elementalMastery', perPoint: 0.028, cap: 14 },
}

export function benedictionValue(benediction: Benediction, stats: Partial<Record<GenshinStatKey, number>>): number {
  return Math.min(benediction.cap, (stats[benediction.stat] ?? 0) * benediction.perPoint)
}

// The Lunar and Stellar kinds a team (character ids, the receiver included) can trigger
export function teamReactions(ids: string[]): SpecialKind[] {
  return [...new Set(ids.flatMap((id) => BENEDICTIONS[id]?.kinds ?? []))]
}

// Hexerei characters (genshin-optimizer's sheets). The game unlocks it per character, but it is easy, so every one
// counts; most Hexerei effects need 2 of them in the party
export const HEXEREI = new Set(['Albedo', 'Durin', 'Fischl', 'Klee', 'Lohen', 'Mona', 'Nicole', 'Prune', 'Razor', 'Sucrose', 'Varka', 'Venti'])

export function hexereiCount(ids: string[]): number {
  return new Set(ids.filter((id) => HEXEREI.has(id))).size
}

// Moonsign characters (genshin-optimizer's isMoonsign): the Lunar seven, and three who raise the level without a Lunar
// reaction of their own
export const MOONSIGN = new Set(['Ineffa', 'Flins', 'Nefer', 'Lauma', 'Linnea', 'Zibai', 'Columbina', 'Aino', 'Illuga', 'Jahoda'])

// The party's Moonsign level: one per Moonsign character (1 Nascent Gleam, 2+ Ascendant Gleam)
export function moonsignLevel(ids: string[]): number {
  return ids.filter((id) => MOONSIGN.has(id)).length
}

// Hits that take the element of a Pyro, Hydro, Electro or Cryo teammate (Varka's right claymore, swirled elements,
// Jahoda's flask): 'party', or the character's own without such a teammate. 'partyOrPhysical': Physical without one
// 'physical': Skill and Burst lines that deal Physical DMG
export type LineElement = 'party' | 'partyOrPhysical' | 'physical'
const LINE_ELEMENTS: Record<string, [RegExp, LineElement][]> = {
  Varka: [
    [/^Sturm und Drang (1-Hit DMG|[23]-Hit DMG \(2\)|[45]-Hit DMG \(1\)|Charged Attack DMG \(1\))$/, 'partyOrPhysical'],
    [/^(C1: )?(Four Winds' Ascension|Azure Devour) DMG \(1\)/, 'partyOrPhysical'],
    [/^Skill 1-Hit DMG$/, 'party'],
  ],
  Prune: [[/^Clang Clang!|Oathhammer/, 'party']],
  Jahoda: [[/^Meowball|Robot DMG$/, 'party']],
  // The element their Burst or Skill absorbs
  TravelerAnemo: [[/^Additional Elemental DMG$|extra DMG$/, 'party']],
  Venti: [[/^Additional Elemental DMG$/, 'party']],
  Sucrose: [[/^Additional Elemental DMG$/, 'party']],
  KaedeharaKazuha: [[/^Additional Elemental DMG$|absorbed DMG$/, 'party']],
  Sayu: [[/ Elemental DMG$/, 'party']],
  Eula: [[/Lightfall Sword/, 'physical']],
  Freminet: [[/^Level [1-3] .*Physical DMG$|^Level 4 /, 'physical']],
  Xinyan: [[/^Skill DMG$/, 'physical']],
  ShikanoinHeizou: [[/^Windmuster Iris/, 'party']],
  Lynette: [[/^Vivid Shot/, 'party']],
  Chasca: [[/(Shining|Radiant) /, 'party']],
}

// That element: the first of Pyro, Hydro, Electro and Cryo among the teammates (the order these talents share)
export function partyElement(teamElements: Element[]): Element | undefined {
  return (['Pyro', 'Hydro', 'Electro', 'Cryo'] as const).find((element) => teamElements.includes(element))
}

// Stellar-Conduct's Polestar Field by its recorded hits (0-12, KQM): the multiplier on Stellar-Conduct damage and the
// Cryo and Electro DMG Bonus it gives characters inside it
export function polestarMultiplier(hits: number): number {
  const n = Math.max(0, Math.min(12, Math.round(hits)))
  return n === 0 ? 1 : 1.4 + 0.05 * n
}
export function polestarDmgBonus(hits: number): number {
  const n = Math.max(0, Math.min(12, Math.round(hits)))
  return n === 0 ? 20 : 28 + n
}

// Talent lines that deal Lunar or Stellar damage without saying so in their name, by character and label. Nefer's
// Shades: "DMG dealt by the shades is considered Lunar-Bloom DMG" (the user's screenshot of Phantasm Performance)
const SPECIAL_LINES: Record<string, Record<string, SpecialKind>> = {
  Nefer: {
    'Phantasm Performance 1-Hit DMG (Shades)': 'lunarbloom',
    'Phantasm Performance 2-Hit DMG (Shades)': 'lunarbloom',
    'Phantasm Performance 3-Hit DMG (Shades)': 'lunarbloom',
  },
  // Considered Stellar-Conduct reaction DMG (the in-game Detection Core tooltip)
  Mitya: {
    'Steady State Core Gradient Beacon Consumption DMG': 'stellarconduct',
    'Steady State Core Detonation DMG': 'stellarconduct',
  },
  // The rest from genshin-optimizer's sheets
  Flins: { 'Thunderous Symphony DMG': 'lunarcharged', 'Thunderous Symphony Additional DMG': 'lunarcharged' },
  Linnea: { 'Lumi Heavy Overdrive Hammer DMG': 'lunarcrystallize', 'Lumi Million Ton Crush DMG': 'lunarcrystallize' },
  Zibai: {
    'Spirit Steed\'s Stride 2-Hit DMG': 'lunarcrystallize',
    'Lunar Phase Shift 4-Hit Additional DMG': 'lunarcrystallize',
    'Skill 2-Hit DMG': 'lunarcrystallize',
  },
  Columbina: { 'Moondew Cleanse DMG ×3': 'lunarbloom' },
}

function specialKind(label: string, characterId?: string): SpecialKind | undefined {
  const listed = characterId ? SPECIAL_LINES[characterId]?.[label] : undefined
  if (listed) return listed
  return (Object.entries(SPECIAL) as [SpecialKind, (typeof SPECIAL)[SpecialKind]][]).find(([, info]) => info.pattern.test(label))?.[0]
}

type TalentFile = {
  characters: Record<string, {
    c3: Talent,
    c5: Talent,
    catalyst?: boolean,
    hits: { label: string, talent: string, category: string, terms: (string | number[])[][], physical?: boolean }[],
  }>,
}
const DATA = (talentData as unknown as TalentFile).characters

export type EnemySettings = {
  level: number,
  // Percent, the same for every element
  res: number,
}

// genshin-optimizer's default enemy
export const DEFAULT_ENEMY: EnemySettings = { level: 100, res: 10 }

export type DamageElement = Element | 'Physical'

// What the team does to the enemy (team/teamBuffs.ts), in percent
export type EnemyDebuffs = {
  defShred: number,
  // By element, plus 'all' for every element (Zhongli)
  resShred: Partial<Record<DamageElement | 'all', number>>,
  // DEF the receiver's hits ignore, on top of the shred (Nicole C6)
  defIgnore?: number,
}

// Hits a teammate's kit makes the character deal, of their own element: percent of their ATK plus flat DMG, count times
// (Nicole's Arcane Projections). No kind of attack, so no kind's DMG Bonus
export type TeamHit = { key: string, label: string, atk: number, flat: number, count: number }

export const NO_DEBUFFS: EnemyDebuffs = { defShred: 0, resShred: {} }

export type Reaction = 'none' | 'vaporize' | 'melt' | 'aggravate' | 'spread'

export type Rotation = {
  // Times each hit lands, by hit key
  counts: Record<string, number>,
  // Energy Recharge the build needs, typed in by hand (0: none); worked out from the rotation and team without it
  energyTarget?: number,
  // Talent levels with constellation boosts; missing means the character's own
  talents?: TalentLevels,
  // Normal, charged and plunging attacks deal the character's element (an infusion such as Hu Tao's skill)
  infusion: boolean,
  reaction: Reaction,
  // Percent of the character's elemental hits that trigger the reaction
  reactionShare: number,
  // Inside a Stellar-Conduct Polestar Field, and the hits it has recorded (0-12)
  polestar?: { active: boolean, hits: number },
  // The enemy is under Superconduct: Physical RES -40%. A Polestar Field takes its place, so the two never add up
  superconduct?: boolean,
  // Only this line counts, for the damage breakdown: leaves out the other teammates' hits (DamageSetup.teamHits)
  only?: string,
  // With only: the whole rotation's counts, which flat DMG with a hit limit is shared out over
  all?: Record<string, number>,
}

export type DamageSetup = {
  characterId: string,
  characterLevel: number,
  element?: Element,
  rotation: Rotation,
  // Energy Recharge the build needs for its Burst every rotation (damage/energy.ts), for the DPS score only
  energyNeed?: number,
  talents: TalentLevels,
  enemy: EnemySettings,
  debuffs: EnemyDebuffs,
  // Reaction DMG bonuses from sets (damage/combatEffects.ts), in percent
  reactionBonus?: Partial<Record<ReactionBonusKey, number>>,
  // Buffs to some hits only (Raiden's Resolve, Nahida's Tri-Karma bonus), from damage/combatEffects.ts
  hitBuffs?: HitBuff[],
  // The element of the lines that take a teammate's (partyElement)
  partyElement?: Element,
  teamHits?: TeamHit[],
  fixedHits?: FixedHit[],
  // The Lunar and Stellar kinds the team can trigger (teamReactions); missing means every kind
  teamReactions?: SpecialKind[],
  // Base DMG increase per Lunar or Stellar kind from teammates' passives (team/teamBuffs.ts), in percent. The character's
  // own passive is worked out from their stats; they add up
  baseBonus?: Partial<Record<SpecialKind, number>>,
  // Elevation per Lunar or Stellar kind, in percent: its own multiplier after CRIT (genshin-optimizer <kind>_specialDmg_)
  elevation?: Partial<Record<SpecialKind, number>>,
  // More hits of a triggered Lunar reaction on average, in percent (Columbina's A4); direct Lunar hits don't get it
  reactionExtra?: Partial<Record<SpecialKind, number>>,
  // Flat DMG teammates add to hits of some elements, up to a number of hits (Shenhe's Icy Quill, Vodyanitsa's Lead Vocal)
  hitFlats?: HitFlat[],
  // Reaction DMG Bonus per point of the character's Elemental Mastery, in percent (Mizuki's Dreamdrifter Swirl bonus)
  reactionBonusPerEm?: Partial<Record<ReactionBonusKey, number>>,
  // Flat DMG added to some reactions per point of the character's Elemental Mastery (percent of EM), for at most a number
  // of triggers (Mizuki C1: Swirl and Stellar Swirl + 1,100% EM, 3 times)
  reactionFlatPerEm?: Partial<Record<TransformativeReaction, { perEm: number, hits: number }>>,
  // Transformative reactions that don't normally CRIT: their CRIT Rate, in percent, at a CRIT DMG of 100% (Nahida C2)
  reactionCrit?: Partial<Record<ReactionBonusKey, number>>,
  // Flat DMG teammates add to such reactions, for at most a number of triggers (Lauma's Pale Hymn)
  reactionFlat?: Partial<Record<ReactionBonusKey, { flat: number, hits: number }>>,
  // Reaction DMG Bonus from the build's own stats (Nilou's Max HP, Ineffa's ATK)
  reactionBonusFromStat?: ReactionFromStat[],
  // Per Lunar or Stellar kind: flat damage added to each hit, and CRIT Rate / CRIT DMG for it, from teammates
  specialFlat?: Partial<Record<SpecialKind, number>>,
  // How many hits of a kind get that flat DMG, when it runs out (Lauma's Pale Hymn stacks); every hit when left out
  specialFlatHits?: Partial<Record<SpecialKind, number>>,
  specialCrit?: Partial<Record<SpecialKind, { rate: number, dmg: number }>>,
  // Per Lunar or Stellar kind: flat DMG from the character's own ATK or another stat (percent of it), for at most a number
  // of hits (Danica's C2)
  specialFlatPerAtk?: Partial<Record<SpecialKind, OwnSpecialFlat>>,
  // Percent on the base multiplier of triggered Stellar Swirls, not of talent hits (Anastasya's A4)
  stellarSwirlBase?: number,
  // Stellar Swirl contribution scores of the teammates who can trigger it (stellarContribution)
  stellarContributors?: number[],
  // The same for the Lunar reactions' own damage: teammates of the two elements that make them
  lunarContributors?: Partial<Record<SpecialKind, number[]>>,
}

// Contribution weights by rank, for Stellar Swirl and the Lunar reactions (KQM's Lunar and Stellar guides): the highest
// counts in full, the second at 1/2, the rest at 1/12
const CONTRIBUTION_WEIGHTS = [1, 1 / 2, 1 / 12]

// How much a character's Stellar Swirl hit deals, for ranking contributions: level multiplier x EM bracket x CRIT
export function stellarContribution(level: number, stats: Partial<Record<GenshinStatKey, number>>, bonus = 0): number {
  const em = stats.elementalMastery ?? 0
  const crit = 1 + Math.min(Math.max(stats.critRate ?? 0, 0), 100) / 100 * (stats.critDmg ?? 0) / 100
  return reactionLevelMultiplier(level) * (1 + 6 * em / (em + 2000) + bonus) * crit
}

export type OwnSpecialFlat = { perAtk: number, hits: number, stat?: ScalingStat }
// Percent of DMG Bonus per point of a stat above a floor, up to a cap, for these reactions
export type ReactionFromStat = { keys: ReactionBonusKey[], stat: GenshinStatKey, per: number, over?: number, cap?: number }
// Grows with a stat above a floor, up to a cap
export type FromStat = { stat: GenshinStatKey, per: number, over?: number, cap?: number }

// A buff to some hits only, as data (it goes to the search's worker)
export type HitBuff = {
  // The hits it reaches: by label (or key, when two lines share a label), by kind, or both (a hit matches either), minus excluded labels
  labels?: string[],
  categories?: TalentHit['category'][],
  excludeLabels?: string[],
  // Only lines of this talent, when labels repeat across talents
  talent?: Talent,
  // Raises the hit's own multiplier by this fraction (Neuvillette's Judgment x160% is 0.6)
  scale?: number,
  // Adds percent of a stat to each hit (Raiden's Resolve, Redhorn's DEF)
  addTerms?: Partial<Record<ScalingStat, number>>,
  // At most this many hits get addTerms and addFromStat (Shenhe's Icy Quill)
  addHits?: number,
  // Flat DMG per hit from a stat above a floor, up to a cap (Clorinde's A1); by: times this stat too (Sayu's C6)
  addFromStat?: FromStat & { by?: GenshinStatKey },
  // DMG Bonus, CRIT Rate, CRIT DMG and DEF ignore for these hits, in percent
  dmgBonus?: number,
  // At most this many hits of the rotation get dmgBonus and special.bonus (Skirk's Void Rifts, 10 hits)
  bonusHits?: number,
  critRate?: number,
  critDmg?: number,
  defIgnore?: number,
  // DMG Bonus and CRIT Rate per point of Elemental Mastery (or stat) above a floor, up to caps (Nahida's A4)
  fromEm?: {
    over: number,
    stat?: GenshinStatKey,
    dmgPer?: number,
    dmgCap?: number,
    critPer?: number,
    critCap?: number,
    critDmgPer?: number,
    critDmgCap?: number,
  },
  // These hits deal x(1 + per x the stat, up to cap), worked out per build, for at most hits of them (Durin's A4: 3% per
  // 100 ATK up to 75%, 10 hits)
  scaleFromStat?: { stat: GenshinStatKey, per: number, cap: number, hits?: number },
  // For the Lunar and Stellar lines it reaches (which skip the bonuses above): reaction DMG Bonus, and CRIT Rate and
  // CRIT DMG per point of ATK up to caps, in percent (Danica's Will to Purge)
  // terms: percent of a stat added to the line's multiplier (Nefer C1). flat: added after it, like specialFlat (Zibai A1).
  // scale: x(1 + per x the stat above the floor, up to the cap) (Odette A4)
  special?: {
    bonus?: number,
    critFromAtk?: { rate: number, rateCap: number, dmg: number, dmgCap: number },
    critDmg?: number,
    terms?: Partial<Record<ScalingStat, number>>,
    flat?: Partial<Record<ScalingStat, number>>,
    scale?: FromStat,
  },
  // Leaves out Physical lines (Epochal Advent's Cryo CRIT Rate)
  elementalOnly?: boolean,
  // Only Physical lines (Mika's C6)
  physicalOnly?: boolean,
  // These attacks deal the character's element (an infusion only some attacks have)
  infuse?: boolean,
}

const fromStat = (source: FromStat, get: (stat: GenshinStatKey) => number) =>
  Math.min(source.cap ?? Infinity, Math.max(0, get(source.stat) - (source.over ?? 0)) * source.per)

function buffReaches(buff: HitBuff, hit: TalentHit): boolean {
  if (buff.excludeLabels?.includes(hit.label)) return false
  const physical = hit.physical || hit.element === 'physical'
  if (buff.talent && buff.talent !== hit.talent) return false
  if ((buff.elementalOnly && physical) || (buff.physicalOnly && !physical)) return false
  if (buff.physicalOnly && !buff.labels && !buff.categories) return true
  return !!buff.labels?.includes(hit.label) || !!buff.labels?.includes(hit.key) || !!buff.categories?.includes(hit.category)
}

// An infusion makes a plain attack elemental, from the rotation's switch or a buff
const isInfused = (buffs: HitBuff[], hit: TalentHit, infusion: boolean) =>
  hit.physical && (infusion || buffs.some((buff) => buff.infuse && buffReaches({ ...buff, elementalOnly: false }, hit)))

// Which buffs reach a hit, by their place in the list
function reachingBuffs(buffs: HitBuff[], hit: TalentHit, infusion: boolean): number[] {
  const dealt = isInfused(buffs, hit, infusion) ? { ...hit, physical: false } : hit
  return buffs.flatMap((buff, i) => (buffReaches(buff, dealt) ? [i] : []))
}

// The DMG Bonus stat for each kind of hit
const CATEGORY_DMG: Record<TalentHit['category'], GenshinStatKey | undefined> = {
  other: undefined,
  normal: 'normalDmg',
  charged: 'chargedDmg',
  plunging: 'plungingDmg',
  skill: 'skillDmg',
  burst: 'burstDmg',
}

function characterData(characterId: string) {
  return DATA[characterId]
}

export function hasTalentData(characterId: string): boolean {
  return characterData(characterId) !== undefined
}

// A hit's key: its talent and name, with " #2" and so on when a name repeats, so saved rotations survive the data being
// regenerated (keys used to be the hit's position in the data file, "talent:12")
function hitKeys(hits: { talent: string, label: string }[]): string[] {
  const seen = new Map<string, number>()
  return hits.map((hit) => {
    const base = `${hit.talent}:${hit.label}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n > 1 ? `${base} #${n}` : base
  })
}

// Lines that were one and are two now (Zibai's "a%+b% DEF" attacks): a saved count goes to both
const SPLIT_LINES: Record<string, string[]> = { Zibai: ['skill:Lunar Phase Shift 3-Hit DMG', 'skill:Lunar Phase Shift Charged Attack DMG'] }

// Saved rotation counts with old position keys ("talent:12") turned into name keys; other keys stay as they are
export function migrateRotationCounts(id: string, counts: Record<string, number>): Record<string, number> {
  const hits = characterData(id)?.hits ?? []
  const keys = hitKeys(hits)
  return Object.fromEntries(
    Object.entries(counts).flatMap(([key, count]) => {
      if (SPLIT_LINES[id]?.includes(key)) return [[`${key} (1)`, count], [`${key} (2)`, count]]
      const old = /^(\w+):(\d+)$/.exec(key)
      const index = old ? Number(old[2]) : -1
      return [[old && hits[index]?.talent === old[1] ? keys[index] : key, count]]
    }),
  )
}

export function characterHits(characterId: string): TalentHit[] {
  const data = characterData(characterId)
  if (!data) return []
  const extras = extraHitsOf(characterId)
  const hits = [...data.hits, ...extras.map((extra) => ({ ...extra, terms: extra.terms as (string | number[])[][], physical: false }))]
  const keys = hitKeys(hits)
  return hits.map((hit, i) => ({
    key: keys[i],
    label: hit.label,
    talent: hit.talent as Talent,
    category: hit.category as TalentHit['category'],
    terms: hit.terms as [ScalingStat, number[]][],
    physical: !!hit.physical && !data.catalyst,
    times: Number(/×(\d+)$/.exec(hit.label)?.[1] ?? 1),
    special: specialKind(hit.label, characterId),
    element: LINE_ELEMENTS[characterId]?.find(([pattern]) => pattern.test(hit.label))?.[1],
    ...(i >= data.hits.length ? { extra: true, share: extras[i - data.hits.length].share } : {}),
  }))
}

// Hits talents.json doesn't have (genshin-optimizer's sheets leave them out), written by hand from KQM's guides, with
// how many the default rotation has: stellar 'with' only when the team can trigger Stellar Swirl (Radiance), 'without'
// only when it can't
export type ExtraHit = {
  label: string,
  talent: Talent,
  category: TalentHit['category'],
  terms: [ScalingStat, number[]][],
  defaultCount: number,
  stellar?: 'with' | 'without',
  minConstellation?: number,
  share?: TalentHit['share'],
}
const flatAllLevels = (value: number) => Array.from({ length: 15 }, () => value)
// A talent line dealing part or a multiple of its damage again (constellation copies of an attack)
const scaledLine = (characterId: string, label: string, scale: number): [ScalingStat, number[]][] =>
  (DATA[characterId]?.hits.find((hit) => hit.label === label)?.terms ?? []).map(([stat, values]) => [
    stat as unknown as ScalingStat,
    (values as unknown as number[]).map((value) => value * scale),
  ])
// A line that isn't in the talent data, with a multiplier for every level
const extraHit = (
  label: string,
  talent: Talent,
  category: TalentHit['category'],
  terms: [ScalingStat, number[]][],
  minConstellation = 0,
): ExtraHit => ({ label, talent, category, terms, defaultCount: 0, minConstellation })

// Nicole's Arcane Projections by Burst level, percent of the triggering character's ATK (genshin-optimizer skillParam)
export const NICOLE_PROJECTION = [99, 108, 117, 126, 135, 144, 153, 162, 171, 180, 190.8, 201.6, 212.4, 223.2, 234]

const extraHitsOf = (characterId: string): ExtraHit[] => [...(EXTRA_HITS[characterId] ?? []), ...(EXTRA_HIT_LINES[characterId] ?? [])]

const EXTRA_HITS: Record<string, ExtraHit[]> = {
  // Varka, Lohen, Prune, Mitya and Nicole, from genshin-optimizer's sheets; their counts come from DEFAULT_COUNTS
  Varka: [
    ...['Four Winds\' Ascension DMG (1)', 'Four Winds\' Ascension DMG (2)', 'Azure Devour DMG (1) ×2', 'Azure Devour DMG (2) ×2'].map((label) =>
      extraHit(`C1: ${label}`, 'skill', label.startsWith('Azure') ? 'charged' : 'skill', scaledLine('Varka', label, 2), 1)
    ),
    extraHit('C2: additional strike', 'skill', 'other', [['atk', flatAllLevels(800)]], 2),
  ],
  Lohen: [extraHit('C2: Evilsbane Blade', 'skill', 'other', [['atk', flatAllLevels(500)]], 2)],
  Prune: [
    extraHit('A1: Banehunter Oathhammer DMG', 'burst', 'burst', [['atk', flatAllLevels(150)]]),
    extraHit('C4: Banehunter Oathhammer ricochet DMG', 'burst', 'burst', [['atk', flatAllLevels(80)]], 4),
  ],
  Mitya: [extraHit('C4: Detection Core Stellar-Conduct DMG', 'skill', 'skill', [['elementalMastery', flatAllLevels(300)]], 4)],
  Nicole: [
    extraHit('Arcane Projection DMG', 'burst', 'other', [['atk', NICOLE_PROJECTION]]),
    extraHit('C1: Arcane Projection: Unity DMG', 'burst', 'other', [['atk', flatAllLevels(600)]], 1),
  ],
  // Mizuki, from the in-game text (the user's screenshots, Nov 7 2026; confirmed). Vast Be the Dream (her Additional
  // Talent, Lucid Revelation): when she Swirls or Stellar Swirls in Dreamdrifter, her next periodic AoE Anemo hit deals
  // 1,000% of her EM more, once every 2.5s (about 4 per Skill: Dreamdrifter lasts up to 10s with her A1's 2 x 2.5s); in
  // Radiance: Stellar Swirl she also deals an extra 1,000% EM Anemo hit counted as Stellar Swirl reaction DMG. The
  // lines keep their first names ("Witch's Revelation") so saved rotations stay valid. C1 (in-game text, the user's screenshot; confirmed): with each
  // Twenty-Three Nights' Awaiting proc (once per 3.5s, about 3 per Skill) an extra attack of 1,000% EM Anemo DMG, or in
  // Radiance: Stellar Swirl 400% EM counted as Stellar Swirl reaction DMG
  // Anastasya's C6 (genshin-optimizer): Honor repeats Doom's third attack at 250%, Love Triumph at 200%. Counts come from
  // DEFAULT_COUNTS
  Anastasya: (['Stellar-Conduct', 'Stellar Swirl'] as const).flatMap((kind): ExtraHit[] => [
    {
      label: `C6: Doom 3-Hit ${kind} DMG`,
      talent: 'burst',
      category: 'burst',
      terms: scaledLine('Anastasya', `Doom 3-Hit ${kind} DMG`, 2.5),
      defaultCount: 0,
      minConstellation: 6,
    },
    {
      label: `C6: Triumph ${kind} DMG`,
      talent: 'burst',
      category: 'burst',
      terms: scaledLine('Anastasya', `Triumph ${kind} DMG`, 2),
      defaultCount: 0,
      minConstellation: 6,
    },
  ]),
  // Danica's C2 (genshin-optimizer): the Will to Purge she can use at once with Cleansing Edict, at 150%
  Danica: [{
    label: 'C2: Cleansing Edict, Will to Purge Stellar-Conduct DMG',
    talent: 'skill',
    category: 'skill',
    terms: scaledLine('Danica', 'Will to Purge Stellar-Conduct DMG', 1.5),
    defaultCount: 0,
    minConstellation: 2,
  }],
  YumemizukiMizuki: [
    {
      label: 'Witch\'s Revelation: boosted Dreamdrifter hit',
      talent: 'skill',
      category: 'skill',
      terms: [['elementalMastery', flatAllLevels(1000)]],
      // In every team: the extra Stellar Swirl hit comes on top of it
      defaultCount: 4,
    },
    {
      label: 'Witch\'s Revelation: direct Stellar Swirl (Radiance)',
      talent: 'skill',
      category: 'skill',
      terms: [['elementalMastery', flatAllLevels(1000)]],
      defaultCount: 4,
      stellar: 'with',
    },
    {
      label: 'C1: extra attack',
      talent: 'skill',
      category: 'skill',
      terms: [['elementalMastery', flatAllLevels(1000)]],
      defaultCount: 3,
      stellar: 'without',
      minConstellation: 1,
    },
    {
      label: 'C1: extra attack, direct Stellar Swirl (Radiance)',
      talent: 'skill',
      category: 'skill',
      terms: [['elementalMastery', flatAllLevels(400)]],
      defaultCount: 3,
      stellar: 'with',
      minConstellation: 1,
    },
  ],
}

// Talent levels with the constellations that add 3 levels to one talent each (C3 and C5; for some the Normal Attack)
export function boostedTalents(character: GenshinCharacter): TalentLevels {
  const base = character.talents ?? { auto: 9, skill: 9, burst: 9 }
  const { c3, c5 } = characterData(character.id) ?? { c3: 'skill', c5: 'burst' }
  const boost = (talent: Talent) => (character.constellation >= 3 && talent === c3) || (character.constellation >= 5 && talent === c5) ? 3 : 0
  return {
    auto: Math.min(15, base.auto + boost('auto')),
    skill: Math.min(15, base.skill + boost('skill')),
    burst: Math.min(15, base.burst + boost('burst')),
  }
}

export function rotationTalents(character: GenshinCharacter, rotation: Rotation): TalentLevels {
  return rotation.talents ?? boostedTalents(character)
}

// With a Stellar Swirl enabler in the team (teamKinds has 'stellarswirl'), a default Swirl becomes Stellar Swirl: its
// Anemo hit and a level 1 Vortex explosion per trigger (level 2 is set by hand on the Rotation card)
function withStellar(reactions: { reaction: TransformativeReaction, count: number }[], teamKinds: SpecialKind[]) {
  if (!teamKinds.includes('stellarswirl')) return reactions
  return reactions.flatMap((entry) =>
    entry.reaction === 'swirl'
      ? [{ reaction: 'stellarswirl' as const, count: entry.count }, { reaction: 'stellarvortex1' as const, count: entry.count }]
      : [entry]
  )
}

// Default counts for characters whose Skill and Burst lines exclude each other, so "every line once" would mix two ways
// of playing. Our own estimates (unverified), edit them on the Rotation card
const DEFAULT_COUNTS: Record<string, (teamElements: Element[], constellation: number) => Record<string, number>> = {
  // Blessing of Honor (hold Skill), on the field: three full strings of Blessed Spear attacks in its 15s, the Burst and
  // the three slashes of Doom. In Radiance each attack's last instance is the Stellar one, so 2-Hit keeps one of its two
  // Cryo instances, 4- and 5-Hit two of three, 1- and 3-Hit none. Stellar Swirl with an Anemo and no Electro teammate
  Anastasya: (teamElements, constellation) => {
    const kind = stellarKindOf(teamElements)
    const strings = 3
    return {
      'skill:Hold Skill DMG': 1,
      'skill:2-Hit Cryo DMG ×2': strings / 2,
      'skill:4-Hit Cryo DMG ×3': strings * 2 / 3,
      'skill:5-Hit Cryo DMG ×3': strings * 2 / 3,
      ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`skill:${n}-Hit ${kind} DMG`, strings])),
      [`burst:The Evernight Yields to Dawn ${kind} DMG`]: 1,
      'burst:Doom 1-Hit Cryo DMG ×5': 1,
      ...Object.fromEntries([1, 2, 3].map((n) => [`burst:Doom ${n}-Hit ${kind} DMG`, 1])),
      ...(constellation >= 6 ? { [`burst:C6: Doom 3-Hit ${kind} DMG`]: 1 } : {}),
    }
  },
  // One 12s Sturm und Drang: three strings of Normal Attacks and the two uses of Four Winds' Ascension, one as Azure
  // Devour. C1's extra use deals double, C2 adds a strike to each, and at C6 each one brings a free one of the other
  Varka: (_, constellation) => {
    const free = constellation >= 6 ? 1 : 0
    const strings = Object.fromEntries(
      characterHits('Varka').filter((hit) => /^Sturm und Drang \d-Hit/.test(hit.label)).map((hit) => [hit.key, 3]),
    )
    return {
      'skill:Skill DMG': 1,
      ...strings,
      'skill:Four Winds\' Ascension DMG (1)': 1 + free,
      'skill:Four Winds\' Ascension DMG (2)': 1 + free,
      'skill:Azure Devour DMG (1) ×2': 1 + 2 * free,
      'skill:Azure Devour DMG (2) ×2': 1 + 2 * free,
      ...(constellation >= 1 ? { 'skill:C1: Four Winds\' Ascension DMG (1)': 1, 'skill:C1: Four Winds\' Ascension DMG (2)': 1 } : {}),
      ...(constellation >= 2 ? { 'skill:C2: additional strike': constellation >= 6 ? 6 : 3 } : {}),
      'burst:Skill 1-Hit DMG': 1,
      'burst:Skill 2-Hit DMG': 1,
    }
  },
  // One 13s Masterstroke: three strings, Etched Into Bone and Soul as often as it allows (3, 5 at C6) and the Burst
  Lohen: (_, constellation) => ({
    ...Object.fromEntries(characterHits('Lohen').filter((hit) => /^skill:\d-Hit/.test(hit.key)).map((hit) => [hit.key, 3])),
    'skill:Etched Into Bone and Soul DMG ×4': constellation >= 6 ? 5 : 3,
    'burst:Skill DMG ×6': 1,
    ...(constellation >= 2 ? { 'skill:C2: Evilsbane Blade': 3 } : {}),
  }),
  // Off the field: the Witchlure Bell about every 2s of its 12s (16s at C6), each Swirl bringing an Oathhammer
  Prune: (_, constellation) => {
    const bells = constellation >= 6 ? 8 : 6
    return {
      'skill:Ring-A-Ding-Ding! Hexhunter Chime DMG': 1,
      'skill:Clang Clang! Witch-tribution Comes! DMG': 1,
      'burst:Skill DMG': 1,
      'burst:Witchlure Bell DMG': bells,
      'burst:A1: Banehunter Oathhammer DMG': bells,
      ...(constellation >= 4 ? { 'burst:C4: Banehunter Oathhammer ricochet DMG': bells + 1 } : {}),
    }
  },
  Nicole: () => ({ 'skill:Skill DMG': 1, 'burst:Skill DMG': 1 }),
  // One Point-Blank Bombardment, the Skill, and the Burst's shells about once a second for 12s
  Valeriy: () => ({
    'auto:Direct-Fire Mortar: Point-Blank Bombardment DMG': 1,
    'skill:Skill DMG': 1,
    'burst:Skill DMG': 1,
    'burst:Thunderburst Shell DMG': 12,
  }),
  // Detection Core: Steady State, off the field in a Stellar-Conduct team: the Core about every 3s of its 25s, about 10
  // Beacons past the limit consumed (one is made every 1.5s), and the ones he holds detonated at the end
  Mitya: (_, constellation) => ({
    'skill:Tap Skill DMG': 1,
    'skill:Steady State Core DMG': 8,
    'skill:Steady State Core Gradient Beacon Consumption DMG': 10,
    'skill:Steady State Core Detonation DMG': constellation >= 1 ? 5 : 4,
    'burst:Skill DMG': 1,
    ...(constellation >= 4 ? { 'skill:C4: Detection Core Stellar-Conduct DMG': 3 } : {}),
  }),
  // Without Ascendant Gleam: the full flask bursts, and the robots only heal
  Jahoda: () => ({ 'skill:Filled Treasure Flask DMG': 1, 'burst:Skill DMG': 1 }),
  // The next five are single-target estimates from the talents' durations and intervals (Dec 29 2026).
  // Six Frostflake Arrows during her 15s Burst, whose shards hit one enemy about once a second; the Lotus hits when it lands and when it bursts
  Ganyu: () => ({
    'auto:Frostflake Arrow DMG': 6,
    'auto:Frostflake Arrow Bloom DMG': 6,
    'skill:Skill DMG': 2,
    'burst:Ice Shard DMG': 14,
  }),
  // Five Normal Attack strings in the Burst's 10s; the jellyfish ripples every 2s for 12s
  SangonomiyaKokomi: (_, constellation) => ({
    'auto:1-Hit DMG': 5,
    'auto:2-Hit DMG': 5,
    'auto:3-Hit DMG': 5,
    'skill:Ripple DMG': 6,
    'burst:Skill DMG': 1,
    ...(constellation >= 1 ? { 'auto:C1: swimming fish DMG': 5 } : {}),
  }),
  // Five Normal Attack strings; Tri-Karma Purification every 2.5s for 20s
  Nahida: (_, constellation) => ({
    'auto:1-Hit DMG': 5,
    'auto:2-Hit DMG': 5,
    'auto:3-Hit DMG': 5,
    'auto:4-Hit DMG': 5,
    'skill:Hold DMG': 1,
    'skill:Tri-Karma Purification DMG': 8,
    ...(constellation >= 6 ? { 'skill:C6: Tri-Karma Purification: Karmic Oblivion DMG': 6 } : {}),
  }),
  // Support: both Skill uses and the field, which strikes at most every 2.5s. No Burst: it takes the field away
  Dehya: () => ({
    'skill:Indomitable Flame DMG': 1,
    'skill:Ranging Flame DMG': 1,
    'skill:Field DMG': 5,
  }),
  // Support: Rush, the two hits that fill her Nightsoul points (45 + 2 x 35 of 90), and the Burst
  Xilonen: () => ({
    'skill:Rush DMG': 1,
    'auto:Blade Roller 1-Hit DMG': 1,
    'auto:Blade Roller 2-Hit DMG': 1,
    'burst:Skill DMG': 1,
  }),
  // Off the field (Maid: Royal Guard): the Storm Anchor's coordinated attacks, one Will to Protect and the Burst
  Danica: () => ({
    'skill:Skill DMG': 1,
    'skill:Storm Anchor Coordinated Attack DMG': 12,
    'skill:Will to Protect Stellar-Conduct DMG': 1,
    'burst:1-Hit Electro DMG': 1,
    'burst:1-Hit Stellar-Conduct DMG': 1,
    'burst:2/3/4-Hit Electro DMG': 3,
    'burst:5-Hit Electro DMG': 1,
    'burst:5-Hit Stellar-Conduct DMG': 1,
  }),
}

// Cryo and Electro in the party keep Superconduct up (12s, renewed by every trigger)
export const makesSuperconduct = (party: (Element | undefined)[]) => party.includes('Cryo') && party.includes('Electro')

// The counts by hit key of a default rotation written by line label (damage/defaultRotations.ts)
function specCounts(characterId: string, spec: DefaultRotationSpec, teamElements: Element[]): Record<string, number> {
  const [strings, length] = spec.normals ?? [0, 0]
  const counts: Record<string, number> = {}
  for (const hit of characterHits(characterId)) {
    // Lines in an absorbed element need a teammate who has one
    if (hit.element === 'party' && teamElements.length > 0 && !partyElement(teamElements)) continue
    const n = Number(/^auto:(\d)-Hit /.exec(hit.key)?.[1] ?? 0)
    const count = !hit.extra && n > 0 && n <= length ? strings : spec[hit.talent]?.[hit.key.slice(hit.talent.length + 1)] ?? 0
    if (count > 0) counts[hit.key] = count
  }
  return counts
}

// A team with Cryo, Electro and a Stellar-Conduct enabler fights in a Polestar Field: Stellar-Conduct hits only exist inside one.
// It records Cryo and Electro hits (0-12, starting over every 4s); about half is our estimate, KQM gives no usual number
const DEFAULT_POLESTAR_HITS = 6

// A character's default rotation: DEFAULT_COUNTS or DEFAULT_ROTATIONS (every Elemental Skill and Burst hit once for
// anyone in neither), plus default reactions. Swirl takes the first teammate element it can swirl (teamElements), Pyro
// without a team; Stellar Swirl instead when the team can trigger it (teamKinds). Hand-written lines (EXTRA_HITS) come in
// with their own counts, for the team and constellation.
export function defaultRotation(characterId: string, teamElements: Element[] = [], teamKinds: SpecialKind[] = [], constellation = 0): Rotation {
  const own = DEFAULT_COUNTS[characterId]?.(teamElements, constellation)
  const entry = DEFAULT_ROTATIONS[characterId]
  const context: RotationContext = { elements: teamElements, kinds: teamKinds, constellation }
  const spec = typeof entry === 'function' ? entry(context) : entry
  const counts = own ?? (spec
    ? specCounts(characterId, spec, teamElements)
    : Object.fromEntries(characterHits(characterId).filter((hit) => !hit.extra && hit.talent !== 'auto').map((hit) => [hit.key, 1])))
  const stellar = teamKinds.includes('stellarswirl')
  for (const extra of own ? [] : extraHitsOf(characterId)) {
    if (extra.defaultCount === 0 || constellation < (extra.minConstellation ?? 0)) continue
    if ((extra.stellar === 'with' && !stellar) || (extra.stellar === 'without' && stellar)) continue
    counts[`${extra.talent}:${extra.label}`] = extra.defaultCount
  }
  const reactions = (Object.entries(spec?.reactions ?? {}) as [TransformativeReaction, number][]).map(([reaction, count]) => ({ reaction, count }))
  for (const [reaction, count] of Object.entries(defaultTeamReactions(characterId, teamElements)) as [TransformativeReaction, number][]) {
    const kind = NEEDS[reaction]
    if (!kind || teamKinds.includes(kind)) reactions.push({ reaction, count })
  }
  const swirls = DEFAULT_SWIRLS[characterId] ?? (teamElements.length > 0 ? TEAM_SWIRLS[characterId] : undefined)
  if (swirls) reactions.push({ reaction: 'swirl', count: swirls })
  for (const { reaction, count } of withStellar(reactions, teamKinds)) {
    const { variants } = TRANSFORMATIVE[reaction]
    const variant = (teamElements as DamageElement[]).find((element) => variants.includes(element))
    if (reaction === 'swirl' && !variant && teamElements.length > 0) continue
    counts[variants.length > 1 ? `reaction:${reaction}:${variant ?? variants[0]}` : `reaction:${reaction}`] = count
  }
  const party = [elementOfCharacter(characterId), ...teamElements]
  // A Polestar Field takes Superconduct's place
  const field = teamKinds.includes('stellarconduct') && party.includes('Cryo') && party.includes('Electro')
  const superconducts = !field && makesSuperconduct(party) ? DEFAULT_SUPERCONDUCTS[characterId] : undefined
  if (superconducts) counts['reaction:superconduct'] = superconducts
  return {
    counts,
    infusion: spec?.infusion ?? false,
    ...defaultReaction(characterId, elementOfCharacter(characterId), teamElements),
    ...(field ? { polestar: { active: true, hits: DEFAULT_POLESTAR_HITS } } : {}),
    ...(!field && makesSuperconduct(party) ? { superconduct: true } : {}),
  }
}

// Ways of playing a character that change more than the hit counts: the Rotation card shows a button for each instead of
// Default. combatSettings are the character's own effect toggles (damage/combatEffects.ts) that go with it
export type RotationMode = {
  id: string,
  label: string,
  description: string,
  onField: boolean,
  counts: Record<string, number>,
  combatSettings: Record<string, boolean | number>,
}

export function rotationModes(characterId: string, teamElements: Element[] = [], constellation = 0): RotationMode[] {
  const standard = () => defaultRotation(characterId, teamElements, [], constellation).counts
  if (characterId === 'Mitya') {
    return [
      {
        id: 'steady',
        label: 'Steady',
        description: 'Detection Core: Steady State (tap Skill), off the field',
        onField: false,
        counts: standard(),
        combatSettings: { 'mitya-core': 2, 'mitya-beacons': constellation >= 1 ? 5 : 4, 'mitya-c1': false },
      },
      // About 12 Beacons over 15s on the field in three Charged Attacks (C6: a 34% chance to make another each)
      {
        id: 'overloaded',
        label: 'Overloaded',
        description: 'Detection Core: Overloaded (hold Skill), on the field: Gradient Detonation uses the Gradient Beacons',
        onField: true,
        counts: {
          'skill:Hold Skill DMG': 1,
          'auto:Gradient Detonation DMG': 3,
          'auto:Gradient Detonation Stellar-Conduct DMG': constellation >= 6 ? 16 : 12,
          'burst:Skill DMG': 1,
          ...(constellation >= 4 ? { 'skill:C4: Detection Core Stellar-Conduct DMG': constellation >= 6 ? 3 : 2 } : {}),
        },
        combatSettings: { 'mitya-core': 1, 'mitya-beacons': 0, 'mitya-c1': true },
      },
    ]
  }
  if (characterId === 'Jahoda') {
    return [
      { id: 'no-gleam', label: 'No Gleam', description: 'Without a second Moonsign character', onField: true, counts: standard(), combatSettings: {} },
      // The Burst's two robots (12s, about one shot each every 2.4s) and the flask's Meowballs, both of the enemy's element
      {
        id: 'ascendant-gleam',
        label: 'Ascendant Gleam',
        description: 'With another Moonsign character: Meowballs and attacking robots, in the element of a Pyro, Hydro, Electro or Cryo teammate',
        onField: false,
        counts: {
          'skill:Meowball DMG': constellation >= 1 ? 7.5 : 5,
          'burst:Skill DMG': 1,
          'burst:Purrsonal Coordinated Assistance Robot DMG': teamElements.length > 0 && partyElement(teamElements) === 'Electro' ? 15 : 10,
        },
        combatSettings: {},
      },
    ]
  }
  if (characterId === 'Danica') {
    return [
      {
        id: 'royal-guard',
        label: 'Royal Guard',
        description: 'Maid: Royal Guard, off the field: the Storm Anchor follows the others, Will to Protect and her Burst',
        onField: false,
        counts: standard(),
        combatSettings: { 'danica-form': 2 },
      },
      // Three Storm Anchor strings; each fills Will to Cleanse once (4 x 25) and the Burst fills it once more. Our estimate
      {
        id: 'cleaner',
        label: 'Cleaner',
        description: 'Maid: Cleaner, on the field: Storm Anchor Normal Attacks, Will to Purge each time it fills, and her Burst',
        onField: true,
        counts: {
          ...Object.fromEntries(
            Object.entries(standard()).filter(([key]) => !key.includes('Coordinated Attack') && !key.includes('Will to Protect')),
          ),
          ...Object.fromEntries(
            characterHits('Danica').filter((hit) => hit.key.startsWith('skill:Storm Anchor Normal Attack')).map((hit) => [hit.key, 3]),
          ),
          'skill:Will to Purge Stellar-Conduct DMG': 4,
        },
        combatSettings: { 'danica-form': 1 },
      },
    ]
  }
  // Off-field counts for these five are estimates like their DEFAULT_COUNTS
  if (characterId === 'Ganyu') {
    return [
      {
        id: 'on-field',
        label: 'On field',
        description: 'Frostflake Arrows inside her Burst',
        onField: true,
        counts: standard(),
        combatSettings: { 'ganyu-a4': true },
      },
      // Her A4 is only for whoever is on the field
      {
        id: 'off-field',
        label: 'Off field',
        description: 'Skill and Burst, then someone else takes the field',
        onField: false,
        counts: { 'skill:Skill DMG': 2, 'burst:Ice Shard DMG': 14 },
        combatSettings: { 'ganyu-a4': false },
      },
    ]
  }
  if (characterId === 'SangonomiyaKokomi') {
    return [
      {
        id: 'on-field',
        label: 'On field',
        description: 'Normal Attacks during her Burst, with the jellyfish out',
        onField: true,
        counts: standard(),
        combatSettings: { 'kokomi-burst': true, 'kokomi-c6': true },
      },
      // The Burst's effects end when she leaves the field
      {
        id: 'off-field',
        label: 'Off field',
        description: 'Healer: the jellyfish alone, no Burst',
        onField: false,
        counts: { 'skill:Ripple DMG': 6 },
        combatSettings: { 'kokomi-burst': false, 'kokomi-c6': false },
      },
    ]
  }
  if (characterId === 'Nahida') {
    return [
      {
        id: 'on-field',
        label: 'On field',
        description: 'Normal Attacks in her Burst field, and Tri-Karma Purification',
        onField: true,
        counts: standard(),
        combatSettings: { 'nahida-a1-own': true },
      },
      // Her A1 is only for whoever is on the field
      {
        id: 'off-field',
        label: 'Off field',
        description: 'Hold Skill, then Tri-Karma Purification from the others\' reactions',
        onField: false,
        counts: { 'skill:Hold DMG': 1, 'skill:Tri-Karma Purification DMG': 8 },
        combatSettings: { 'nahida-a1-own': false },
      },
    ]
  }
  if (characterId === 'Mavuika') {
    return [
      { id: 'on-field', label: 'On field', description: 'Flamestrider attacks and her Burst', onField: true, counts: standard(), combatSettings: {} },
      // A Ring about every 2s for 16s. Our estimate
      {
        id: 'off-field',
        label: 'Off field',
        description: 'Tap Skill: Rings of Searing Radiance follow the others, and her Burst',
        onField: false,
        counts: { 'skill:Skill DMG': 1, 'skill:Ring of Searing Radiance DMG': 8, 'burst:Skill DMG': 1 },
        combatSettings: {},
      },
    ]
  }
  if (characterId === 'Venti') {
    return [
      // His shots keep the Stormeye up 2s longer, so 10s of it, about 8 of them shooting: two and a half strings. C2: the second
      // Skill deals three times its damage. Our estimate
      {
        id: 'on-field',
        label: 'On field',
        description: 'Windsunder Arrows during his Burst, with another Hexerei character',
        onField: true,
        counts: {
          ...standard(),
          'auto:Hexerei: Windsunder Arrow DMG ×8': 2.5,
          ...(constellation >= 1 ? { 'auto:C1: extra Windsunder Arrow DMG ×12': 2.5 } : {}),
          ...(constellation >= 2 ? { 'skill:Press DMG': 1, 'skill:C2: Press extra DMG (Hexerei)': 1 } : {}),
          'burst:DoT': 25,
          'burst:Additional Elemental DMG': 19,
        },
        combatSettings: {},
      },
      {
        id: 'off-field',
        label: 'Off field',
        description: 'Skill and Burst, then someone else takes the field',
        onField: false,
        counts: standard(),
        combatSettings: {},
      },
    ]
  }
  // Hyperbloom needs Dendro and Hydro teammates; without them she has only her Default
  if (characterId === 'RaidenShogun' && teamElements.includes('Dendro') && teamElements.includes('Hydro')) {
    return [
      { id: 'on-field', label: 'On field', description: 'Musou Isshin: her Burst', onField: true, counts: standard(), combatSettings: {} },
      // Her Eye strikes about once a second for 20s and sets off most of the Dendro Cores. Our estimate
      {
        id: 'hyperbloom',
        label: 'Hyperbloom',
        description: 'Off the field: the Eye of Stormy Judgment sets off Dendro Cores',
        onField: false,
        counts: { 'skill:Skill DMG': 1, 'skill:Coordinated ATK DMG': 20, 'reaction:hyperbloom': 15 },
        combatSettings: {},
      },
    ]
  }
  if (characterId !== 'Anastasya') return []
  const kind = stellarKindOf(teamElements)
  return [
    {
      id: 'on-field',
      label: 'On field',
      description: 'Blessing of Honor (hold Skill): spear attacks, her Burst and Doom, with 4 Accolades',
      onField: true,
      counts: defaultRotation(characterId, teamElements, [], constellation).counts,
      combatSettings: { 'anastasya-blessing': 2, 'anastasya-accolades': 4 },
    },
    // One 20s Palestar Crown with the Burst up: an attack every 2s, whose second instance is the Stellar one in Radiance.
    // While she is Sealed off the field her own Accolade goes to the others, until C1 lets her keep it
    {
      id: 'off-field',
      label: 'Off field',
      description: 'Blessing of Love (tap Skill): 10 Palestar Crown attacks over 20s, her Burst and Triumph',
      onField: false,
      counts: {
        'skill:Tap Skill DMG': 1,
        'skill:Palestar Crown Cryo DMG ×2': 5,
        [`skill:Palestar Crown ${kind} DMG`]: 10,
        'burst:To the New World Skill DMG': 1,
        [`burst:Palestar Crown Additional ${kind} DMG`]: 10,
        [`burst:Triumph ${kind} DMG`]: 1,
        ...(constellation >= 6 ? { [`burst:C6: Triumph ${kind} DMG`]: 1 } : {}),
      },
      combatSettings: { 'anastasya-blessing': 1, 'anastasya-accolades': constellation >= 1 ? 1 : 0 },
    },
  ]
}

export function hitMultiplier(hit: TalentHit, levels: TalentLevels): Partial<Record<ScalingStat, number>> {
  const level = Math.max(1, Math.min(15, levels[hit.talent]))
  const result: Partial<Record<ScalingStat, number>> = {}
  const share = hit.share ? (hit.share.values[Math.max(1, Math.min(15, levels[hit.share.talent])) - 1] ?? 0) / 100 : 1
  for (const [stat, values] of hit.terms) result[stat] = (result[stat] ?? 0) + (values[level - 1] ?? 0) * share
  return result
}

// "176% ATK + 352% EM"
export function describeMultiplier(multiplier: Partial<Record<ScalingStat, number>>): string {
  const names: Record<ScalingStat, string> = { atk: 'ATK', hp: 'HP', def: 'DEF', elementalMastery: 'EM' }
  return (Object.entries(multiplier) as [ScalingStat, number][]).map(([stat, value]) => `${value.toFixed(1)}% ${names[stat]}`).join(' + ')
}

export const AMPLIFYING: Record<'vaporize' | 'melt', Partial<Record<Element, number>>> = {
  vaporize: { Pyro: 1.5, Hydro: 2 },
  melt: { Pyro: 2, Cryo: 1.5 },
}

// Aggravate and Spread: the element that triggers them and their reaction multiplier
export const CATALYZE: Record<'aggravate' | 'spread', Partial<Record<Element, number>>> = {
  aggravate: { Electro: 1.15 },
  spread: { Dendro: 1.25 },
}

const REACTION_TABLES = { ...AMPLIFYING, ...CATALYZE }

export function reactionsFor(element: Element | undefined): Reaction[] {
  return (['vaporize', 'melt', 'aggravate', 'spread'] as const).filter((reaction) => element && REACTION_TABLES[reaction][element])
}

// genshin-optimizer's transLvlMultis (the game's level multiplier for reactions), by character level 1-90
const REACTION_LEVEL_MULTIPLIER = [
  Number.NaN,
  17.165606,
  18.535048,
  19.904854,
  21.274902,
  22.6454,
  24.649612,
  26.640642,
  28.868587,
  31.36768,
  34.143345,
  37.201,
  40.66,
  44.446667,
  48.56352,
  53.74848,
  59.081898,
  64.420044,
  69.72446,
  75.12314,
  80.58478,
  86.11203,
  91.70374,
  97.24463,
  102.812645,
  108.40956,
  113.20169,
  118.102905,
  122.97932,
  129.72733,
  136.29291,
  142.67085,
  149.02902,
  155.41699,
  161.8255,
  169.10631,
  176.51808,
  184.07274,
  191.70952,
  199.55692,
  207.38205,
  215.3989,
  224.16566,
  233.50217,
  243.35057,
  256.06308,
  268.5435,
  281.52606,
  295.01364,
  309.0672,
  323.6016,
  336.75754,
  350.5303,
  364.4827,
  378.61917,
  398.6004,
  416.39825,
  434.387,
  452.95105,
  472.60623,
  492.8849,
  513.56854,
  539.1032,
  565.51056,
  592.53876,
  624.4434,
  651.47015,
  679.4968,
  707.79407,
  736.67145,
  765.64026,
  794.7734,
  824.67737,
  851.1578,
  877.74207,
  914.2291,
  946.74677,
  979.4114,
  1011.223,
  1044.7917,
  1077.4437,
  1109.9976,
  1142.9766,
  1176.3695,
  1210.1844,
  1253.8357,
  1288.9528,
  1325.4841,
  1363.4569,
  1405.0974,
  1446.8535,
  1462.788,
  1475.6956,
  1497.9644,
  1516.9423,
  1561.468,
  1593.5062,
  1621.0258,
  1643.8679,
  1662.1382,
  1674.8092,
]

export function reactionLevelMultiplier(level: number): number {
  return REACTION_LEVEL_MULTIPLIER[Math.max(1, Math.min(100, Math.round(level)))]
}

// Per element: the summed multipliers (percent) of each scaling stat over the whole rotation
// catalyze: Aggravate or Spread's flat damage per reacting hit before Elemental Mastery; hits: how many hits the group has
type ElementTerms = {
  element: DamageElement,
  // The hit kind's DMG Bonus (Normal Attack DMG...)
  typeStat?: GenshinStatKey,
  // Flat DMG of teammates' hits, summed over them (DamageSetup.teamHits)
  flat?: number,
  terms: [ScalingStat, number][],
  dmgStat?: GenshinStatKey,
  res: number,
  amplifies: number,
  // The reaction's DMG bonus from sets, as a fraction
  reactionBonus: number,
  catalyze: number,
  hits: number,
  // From hit-specific buffs, in percent
  dmgBonus: number,
  critRate: number,
  critDmg: number,
  defIgnore: number,
  fromEm: NonNullable<HitBuff['fromEm']>[],
  scaleFromStat: NonNullable<HitBuff['scaleFromStat']>[],
  // Flat DMG from stats, with how many hits get it
  added: { source: NonNullable<HitBuff['addFromStat']>, hits: number }[],
}

// transformative: summed reaction multiplier x level multiplier x RES over the rotation, before Elemental Mastery
// transformative: per reaction, the summed multiplier x level multiplier x RES and the reaction's DMG bonus (a fraction);
// special ones (Lunar, Stellar) can CRIT and take the smaller EM bracket.
// special: direct Lunar and Stellar talent damage, the summed multipliers per stat x factor x RES
export type PreparedDamage = {
  groups: ElementTerms[],
  def: number,
  // For hits with DEF ignore of their own: the DEF multiplier with that ignore on top of the shred
  defWithIgnore: (ignore: number) => number,
  reactionShare: number,
  // count and res for flat damage per hit
  transformative: {
    base: number,
    // Flat DMG per point of EM, already times the triggers it reaches and RES (DamageSetup.reactionFlatPerEm)
    flatEm: number,
    bonus: number,
    perEm: number,
    special: boolean,
    kind?: SpecialKind,
    key: ReactionBonusKey,
    // CRIT multiplier of a reaction that normally has none, and teammates' flat DMG over its triggers
    crit: number,
    flat: number,
    count: number,
    res: number,
    // Contribution scores of the teammates who share the reaction
    contributors: number[],
  }[],
  special: {
    terms: [ScalingStat, number][],
    bonus: number,
    perEm: number,
    kind: SpecialKind,
    hits: number,
    res: number,
    critFromAtk: NonNullable<NonNullable<HitBuff['special']>['critFromAtk']>[],
    critDmg: number,
    // Flat DMG by stat over all its hits, RES included, and multipliers that grow with a stat
    flat: [ScalingStat, number][],
    scale: FromStat[],
  }[],
  specialFlat: Partial<Record<SpecialKind, number>>,
  specialFlatHits: Partial<Record<SpecialKind, number>>,
  specialCrit: Partial<Record<SpecialKind, { rate: number, dmg: number }>>,
  specialFlatPerAtk: Partial<Record<SpecialKind, OwnSpecialFlat>>,
  bonusFromStat: ReactionFromStat[],
  // The rotation's main reaction (Vaporize, Spread...)
  reaction: Reaction,
  characterLevel: number,
  // The Base DMG increase per Lunar or Stellar kind: from teammates, and the character's own passive
  baseBonus: Partial<Record<SpecialKind, number>>,
  elevation: Partial<Record<SpecialKind, number>>,
  reactionExtra: Partial<Record<SpecialKind, number>>,
  // hits: how many of the rotation's hits it can reach
  // hits: how many use up its count, ownHits: the ones it lands on
  hitFlats: (HitFlat & { hits: number, ownHits: number })[],
  // Hits of each Lunar or Stellar kind in the whole rotation, direct ones and reactions
  specialHits: Partial<Record<SpecialKind, number>>,
  // Damage no stat changes, RES included (DamageSetup.fixedHits)
  fixed: number,
  ownBenediction?: Benediction,
}

// Transformative reactions: genshin-optimizer's transInfo multipliers, which elements trigger them, and the element
// the damage is (Swirl takes the swirled element's)
// Lunar-Charged and Stellar Swirl are 'special': they can CRIT and take 6 EM / (EM + 2000) instead of 16 EM / (EM + 2000)
export type TransformativeReaction =
  | 'overloaded'
  | 'electrocharged'
  | 'superconduct'
  | 'shattered'
  | 'swirl'
  | 'burning'
  | 'bloom'
  | 'hyperbloom'
  | 'burgeon'
  | 'lunarcharged'
  | 'lunarcrystallize'
  | 'stellarswirl'
  | 'stellarvortex1'
  | 'stellarvortex2'
const TRANSFORMATIVE: Record<
  TransformativeReaction,
  { label: string, multiplier: number, triggeredBy: Element[], variants: DamageElement[], special?: boolean }
> = {
  overloaded: { label: 'Overloaded', multiplier: 2.75, triggeredBy: ['Pyro', 'Electro'], variants: ['Pyro'] },
  electrocharged: { label: 'Electro-Charged', multiplier: 2, triggeredBy: ['Electro', 'Hydro'], variants: ['Electro'] },
  superconduct: { label: 'Superconduct', multiplier: 1.5, triggeredBy: ['Cryo', 'Electro'], variants: ['Cryo'] },
  shattered: { label: 'Shattered', multiplier: 3, triggeredBy: ['Geo'], variants: ['Physical'] },
  swirl: { label: 'Swirl', multiplier: 0.6, triggeredBy: ['Anemo'], variants: ['Pyro', 'Hydro', 'Electro', 'Cryo'] },
  burning: { label: 'Burning (per tick)', multiplier: 0.25, triggeredBy: ['Pyro', 'Dendro'], variants: ['Pyro'] },
  bloom: { label: 'Bloom (per Dendro Core)', multiplier: 2, triggeredBy: ['Dendro', 'Hydro'], variants: ['Dendro'] },
  hyperbloom: { label: 'Hyperbloom (per Sprawling Shot)', multiplier: 3, triggeredBy: ['Electro'], variants: ['Dendro'] },
  burgeon: { label: 'Burgeon (per Dendro Core)', multiplier: 3, triggeredBy: ['Pyro'], variants: ['Dendro'] },
  lunarcharged: { label: 'Lunar-Charged', multiplier: 1.8, triggeredBy: ['Electro', 'Hydro'], variants: ['Electro'], special: true },
  // One Moondrift's hit: 0.96, which the contribution weights of four (1 + 1/2 + 1/12 + 1/12) bring to KQM's 1.6, like
  // Lunar-Charged's 1.8 to its 3 (HoYoWiki's Lunar Reactions page)
  lunarcrystallize: { label: 'Lunar-Crystallize (per Moondrift hit)', multiplier: 0.96, triggeredBy: ['Geo', 'Hydro'], variants: ['Geo'], special: true },
  // Stellar Swirl's first Anemo hit, then its Vortex's Cryo explosion (x2 at level 1, x3 at level 2; KQM)
  stellarswirl: { label: 'Stellar Swirl (Anemo hit)', multiplier: 0.75, triggeredBy: ['Anemo'], variants: ['Anemo'], special: true },
  stellarvortex1: { label: 'Stellar Vortex explosion, level 1', multiplier: 2, triggeredBy: ['Anemo', 'Cryo'], variants: ['Cryo'], special: true },
  stellarvortex2: { label: 'Stellar Vortex explosion, level 2', multiplier: 3, triggeredBy: ['Anemo', 'Cryo'], variants: ['Cryo'], special: true },
}

export type TransformativeLine = { key: string, label: string, reaction: TransformativeReaction, variant: DamageElement }

// The Lunar or Stellar kind a reaction needs someone in the team to enable
const NEEDS: Partial<Record<TransformativeReaction, SpecialKind>> = {
  lunarcharged: 'lunarcharged',
  lunarcrystallize: 'lunarcrystallize',
  stellarswirl: 'stellarswirl',
  stellarvortex1: 'stellarswirl',
  stellarvortex2: 'stellarswirl',
}

// The reaction DMG bonus each reaction takes
const BONUS_KEY: Partial<Record<TransformativeReaction, ReactionBonusKey>> = { stellarvortex1: 'stellarswirl', stellarvortex2: 'stellarswirl' }

// The transformative reactions a character of this element triggers, as rotation lines ('reaction:swirl:Pyro'). Lunar and
// Stellar ones only when the team can trigger them (team: teamReactions; missing means every kind)
export function transformativeLines(element: Element | undefined, team?: SpecialKind[]): TransformativeLine[] {
  if (!element) return []
  return (Object.entries(TRANSFORMATIVE) as [TransformativeReaction, (typeof TRANSFORMATIVE)[TransformativeReaction]][])
    .filter(([reaction, info]) => info.triggeredBy.includes(element) && (!team || !NEEDS[reaction] || team.includes(NEEDS[reaction])))
    .flatMap(([reaction, info]) =>
      info.variants.map((variant) => ({
        key: info.variants.length > 1 ? `reaction:${reaction}:${variant}` : `reaction:${reaction}`,
        label: info.variants.length > 1 ? `${info.label} (${variant})` : info.label,
        reaction,
        variant,
      }))
    )
}

// One trigger's damage before Elemental Mastery and RES, for showing on the Rotation card
export function transformativeBase(reaction: TransformativeReaction, characterLevel: number): number {
  return TRANSFORMATIVE[reaction].multiplier * reactionLevelMultiplier(characterLevel)
}

function resMultiplier(res: number): number {
  if (res < 0) return 1 - res / 2
  if (res < 0.75) return 1 - res
  return 1 / (4 * res + 1)
}

// The element a hit deals: its own, a teammate's (party) for some, or Physical
export function elementOfHit(hit: TalentHit, element: Element | undefined, party: Element | undefined, infusion: boolean): DamageElement {
  if (hit.element === 'physical' || (hit.physical && !infusion)) return 'Physical'
  if (hit.element) return party ?? (hit.element === 'partyOrPhysical' ? 'Physical' : element ?? 'Physical')
  return element ?? 'Physical'
}

// Everything that's the same for every build, worked out once
export function prepareDamage(setup: DamageSetup): PreparedDamage {
  const { rotation, enemy, element } = setup
  // Inside a Polestar Field (when the team can make one): Cryo and Electro DMG Bonus, and Physical RES -40%, which
  // Superconduct gives on its own
  const polestar = rotation.polestar?.active && (!setup.teamReactions || setup.teamReactions.includes('stellarconduct')) ? rotation.polestar : undefined
  const debuffs = polestar || rotation.superconduct
    ? { ...setup.debuffs, resShred: { ...setup.debuffs.resShred, Physical: (setup.debuffs.resShred.Physical ?? 0) + 40 } }
    : setup.debuffs
  const fieldDmg = polestar && (element === 'Cryo' || element === 'Electro') ? polestarDmgBonus(polestar.hits) : 0
  // By element, hit kind and the hit-specific buffs that reach it ("Pyro|skillDmg|0,2")
  const byElement = new Map<string, Map<ScalingStat, number>>()
  // Hits per group, for Aggravate and Spread's flat damage on each
  const hitCounts = new Map<string, number>()
  const hitBuffs = setup.hitBuffs ?? []
  const allCounts = rotation.all ?? rotation.counts
  const reactionBonus = (key: ReactionBonusKey) => (setup.reactionBonus?.[key] ?? 0) / 100
  // Added terms with a hit limit are shared out over every hit they reach
  const addShares = hitBuffs.map((buff, index) => {
    if (buff.addHits === undefined) return 1
    const hits = characterHits(setup.characterId).reduce(
      (sum, hit) =>
        sum + (!hit.special && reachingBuffs(hitBuffs, hit, rotation.infusion).includes(index) ? Math.max(0, allCounts[hit.key] ?? 0) * hit.times : 0),
      0,
    )
    return hits > 0 ? Math.min(1, buff.addHits / hits) : 0
  })
  // The same for DMG Bonuses with a hit limit
  const bonusShares = hitBuffs.map((buff) => {
    if (buff.bonusHits === undefined) return 1
    const hits = characterHits(setup.characterId).reduce((sum, hit) => {
      const dealt = isInfused(hitBuffs, hit, rotation.infusion) ? { ...hit, physical: false } : hit
      return sum + (!!hit.special === !!buff.special && buffReaches(buff, dealt) ? Math.max(0, allCounts[hit.key] ?? 0) * hit.times : 0)
    }, 0)
    return hits > 0 ? Math.min(1, buff.bonusHits / hits) : 0
  })
  // Direct Lunar and Stellar damage, by kind and the hit buffs made for such lines ("stellarconduct|0")
  const special = new Map<string, Map<ScalingStat, number>>()
  // Direct Lunar and Stellar hits per group, for flat damage added to each
  const specialHits = new Map<string, number>()
  for (const hit of characterHits(setup.characterId)) {
    const count = rotation.counts[hit.key] ?? 0
    if (count <= 0) continue
    if (hit.special) {
      const own = hitBuffs.flatMap((buff, i) => (buff.special && buffReaches(buff, hit) ? [i] : []))
      const key = `${hit.special}|${own.join(',')}`
      const terms = special.get(key) ?? new Map<ScalingStat, number>()
      // Only multiplier scales carry over to Lunar and Stellar lines (Nefer's Veils on her Shades)
      const scale = 1 + hitBuffs.reduce((sum, buff) => sum + (buffReaches(buff, hit) ? buff.scale ?? 0 : 0), 0)
      for (const [stat, value] of Object.entries(hitMultiplier(hit, setup.talents)) as [ScalingStat, number][]) {
        terms.set(stat, (terms.get(stat) ?? 0) + count * value * scale)
      }
      for (const i of own) {
        for (const [stat, value] of Object.entries(hitBuffs[i].special?.terms ?? {}) as [ScalingStat, number][]) {
          terms.set(stat, (terms.get(stat) ?? 0) + count * hit.times * value * scale)
        }
      }
      special.set(key, terms)
      specialHits.set(key, (specialHits.get(key) ?? 0) + count * (hit.times ?? 1))
      continue
    }
    const reaching = reachingBuffs(hitBuffs, hit, rotation.infusion)
    const hitElement = elementOfHit(hit, element, setup.partyElement, isInfused(hitBuffs, hit, rotation.infusion))
    const key = `${hitElement}|${CATEGORY_DMG[hit.category] ?? ''}|${reaching.join(',')}`
    const terms = byElement.get(key) ?? new Map<ScalingStat, number>()
    const scale = 1 + reaching.reduce((sum, i) => sum + (hitBuffs[i].scale ?? 0), 0)
    for (const [stat, value] of Object.entries(hitMultiplier(hit, setup.talents)) as [ScalingStat, number][]) {
      terms.set(stat, (terms.get(stat) ?? 0) + count * value * scale)
    }
    // Added terms land on each hit of the line
    for (const i of reaching) {
      for (const [stat, value] of Object.entries(hitBuffs[i].addTerms ?? {}) as [ScalingStat, number][]) {
        terms.set(stat, (terms.get(stat) ?? 0) + count * hit.times * value * addShares[i])
      }
    }
    byElement.set(key, terms)
    hitCounts.set(key, (hitCounts.get(key) ?? 0) + count * hit.times)
  }
  const groupOf = ([key, terms]: [string, Map<ScalingStat, number>]): ElementTerms => {
    const [hitElement, typeStat, reachingText] = key.split('|') as [DamageElement, GenshinStatKey | '', string]
    const places = reachingText ? reachingText.split(',').map(Number) : []
    const reaching = places.map((i) => hitBuffs[i])
    const shred = (debuffs.resShred[hitElement] ?? 0) + (debuffs.resShred.all ?? 0)
    const reacts = hitElement !== 'Physical'
    const amplifies = reacts && (rotation.reaction === 'vaporize' || rotation.reaction === 'melt') ? AMPLIFYING[rotation.reaction][hitElement] ?? 0 : 0
    const catalyzeMultiplier = reacts && (rotation.reaction === 'aggravate' || rotation.reaction === 'spread')
      ? CATALYZE[rotation.reaction][hitElement] ?? 0
      : 0
    return {
      element: hitElement,
      typeStat: typeStat || undefined,
      terms: [...terms],
      dmgStat: hitElement === 'Physical' ? 'physicalDmg' : ELEMENT_DMG_STAT[hitElement],
      res: resMultiplier((enemy.res - shred) / 100),
      amplifies,
      reactionBonus: rotation.reaction === 'none' ? 0 : reactionBonus(rotation.reaction),
      catalyze: catalyzeMultiplier * reactionLevelMultiplier(setup.characterLevel),
      hits: hitCounts.get(key) ?? 0,
      dmgBonus: places.reduce((sum, i) => sum + (hitBuffs[i].dmgBonus ?? 0) * bonusShares[i], 0) + (hitElement === element ? fieldDmg : 0),
      critRate: reaching.reduce((sum, buff) => sum + (buff.critRate ?? 0), 0),
      critDmg: reaching.reduce((sum, buff) => sum + (buff.critDmg ?? 0), 0),
      defIgnore: reaching.reduce((sum, buff) => sum + (buff.defIgnore ?? 0), 0),
      fromEm: reaching.flatMap((buff) => (buff.fromEm ? [buff.fromEm] : [])),
      scaleFromStat: reaching.flatMap((buff) => (buff.scaleFromStat ? [buff.scaleFromStat] : [])),
      added: places.flatMap((i) => {
        const source = hitBuffs[i].addFromStat
        return source ? [{ source, hits: (hitCounts.get(key) ?? 0) * addShares[i] }] : []
      }),
    }
  }
  const groups = [...byElement].map(groupOf)
  // Teammates' hits of the character's own element
  for (const hit of setup.teamHits ?? []) {
    if (hit.count <= 0 || (rotation.only !== undefined && rotation.only !== hit.key)) continue
    groups.push({ ...groupOf([`${element ?? 'Physical'}||`, new Map([['atk', hit.count * hit.atk]])]), flat: hit.count * hit.flat, hits: 0 })
  }
  // How many hits of the rotation each flat DMG can land on
  const flatHits = (setup.hitFlats ?? []).map(({ elements, categories }) =>
    characterHits(setup.characterId).reduce((sum, hit) => {
      const count = allCounts[hit.key] ?? 0
      if (count <= 0 || hit.special) return sum
      const typeStat = CATEGORY_DMG[hit.category]
      const hitElement = elementOfHit(hit, element, setup.partyElement, isInfused(hitBuffs, hit, rotation.infusion))
      return sum + (flatReaches({ elements, categories }, hitElement, typeStat) ? count * hit.times : 0)
    }, 0)
  )
  const kindTotals: Partial<Record<SpecialKind, number>> = {}
  for (const hit of characterHits(setup.characterId)) {
    const count = allCounts[hit.key] ?? 0
    if (hit.special && count > 0) kindTotals[hit.special] = (kindTotals[hit.special] ?? 0) + count * hit.times
  }
  // Reactions of a kind use up the same hit-limited flat DMG as its direct hits
  for (const line of transformativeLines(element, setup.teamReactions)) {
    const kind = NEEDS[line.reaction]
    const count = allCounts[line.key] ?? 0
    if (kind && count > 0) kindTotals[kind] = (kindTotals[kind] ?? 0) + count
  }
  const fixed = (setup.fixedHits ?? []).reduce((sum, hit) => {
    if (rotation.only !== undefined && rotation.only !== hit.key) return sum
    const shred = (debuffs.resShred[hit.element] ?? 0) + (debuffs.resShred.all ?? 0)
    return sum + hit.damage * resMultiplier((enemy.res - shred) / 100)
  }, 0)
  const characterFactor = setup.characterLevel + 100
  const defWithIgnore = (ignore: number) =>
    characterFactor
    / (characterFactor + (enemy.level + 100) * Math.max(0, 1 - debuffs.defShred / 100) * Math.max(0, 1 - (ignore + (debuffs.defIgnore ?? 0)) / 100))
  const def = defWithIgnore(0)
  const transformative: PreparedDamage['transformative'] = []
  for (const line of transformativeLines(element, setup.teamReactions)) {
    const count = rotation.counts[line.key] ?? 0
    if (count <= 0) continue
    const shred = (debuffs.resShred[line.variant] ?? 0) + (debuffs.resShred.all ?? 0)
    const res = resMultiplier((enemy.res - shred) / 100)
    const swirlBase = NEEDS[line.reaction] === 'stellarswirl' ? 1 + (setup.stellarSwirlBase ?? 0) / 100 : 1
    const base = count * transformativeBase(line.reaction, setup.characterLevel) * swirlBase * res
    const bonusKey = BONUS_KEY[line.reaction] ?? (line.reaction as ReactionBonusKey)
    const kind = NEEDS[line.reaction]
    const flat = setup.reactionFlatPerEm?.[line.reaction]
    transformative.push({
      base,
      flatEm: flat ? (flat.perEm / 100) * Math.min(count, flat.hits) * res : 0,
      bonus: reactionBonus(bonusKey) + (line.reaction === 'swirl' && line.variant === 'Hydro' ? reactionBonus('hydroswirl') : 0),
      perEm: (setup.reactionBonusPerEm?.[bonusKey] ?? 0) / 100,
      special: !!TRANSFORMATIVE[line.reaction].special,
      kind,
      key: bonusKey,
      crit: 1 + Math.min(100, setup.reactionCrit?.[bonusKey] ?? 0) / 100,
      flat: (setup.reactionFlat?.[bonusKey]?.flat ?? 0) * Math.min(count, setup.reactionFlat?.[bonusKey]?.hits ?? 0) * res,
      count,
      res,
      contributors: (kind === 'stellarswirl' ? setup.stellarContributors : kind && setup.lunarContributors?.[kind]) ?? [],
    })
  }
  const specialGroups = [...special].map(([key, terms]) => {
    const [kind, reachingText] = key.split('|') as [SpecialKind, string]
    const places = reachingText ? reachingText.split(',').map(Number) : []
    const reaching = places.map((i) => hitBuffs[i])
    const resist = SPECIAL[kind].resist ?? element ?? 'Physical'
    const shred = (debuffs.resShred[resist] ?? 0) + (debuffs.resShred.all ?? 0)
    // Stellar-Conduct damage grows with the Polestar Field's recorded hits
    const field = kind === 'stellarconduct' && polestar ? polestarMultiplier(polestar.hits) : 1
    const res = resMultiplier((enemy.res - shred) / 100)
    const scale = SPECIAL[kind].factor * field * res
    return {
      terms: [...terms].map(([stat, value]): [ScalingStat, number] => [stat, value * scale]),
      bonus: reactionBonus(kind) + places.reduce((sum, i) => sum + (hitBuffs[i].special?.bonus ?? 0) * bonusShares[i], 0) / 100,
      critFromAtk: reaching.flatMap((buff) => (buff.special?.critFromAtk ? [buff.special.critFromAtk] : [])),
      critDmg: reaching.reduce((sum, buff) => sum + (buff.special?.critDmg ?? 0), 0),
      flat: reaching.flatMap((buff) =>
        (Object.entries(buff.special?.flat ?? {}) as [ScalingStat, number][]).map(([stat, value]): [ScalingStat, number] => [
          stat,
          value * (specialHits.get(key) ?? 0) * res,
        ])
      ),
      scale: reaching.flatMap((buff) => (buff.special?.scale ? [buff.special.scale] : [])),
      // Reaction DMG Bonus per point of EM reaches the direct hits of its kind too (Mizuki's Dreamdrifter on direct Stellar Swirl)
      perEm: (setup.reactionBonusPerEm?.[kind as ReactionBonusKey] ?? 0) / 100,
      kind,
      hits: specialHits.get(key) ?? 0,
      res,
    }
  })
  return {
    groups,
    def,
    defWithIgnore,
    reactionShare: Math.max(0, Math.min(100, rotation.reactionShare)) / 100,
    transformative,
    special: specialGroups,
    baseBonus: setup.baseBonus ?? {},
    elevation: setup.elevation ?? {},
    reactionExtra: setup.reactionExtra ?? {},
    hitFlats: (setup.hitFlats ?? []).map((flat, i) => ({
      ...flat,
      ownHits: flatHits[i],
      hits: flatHits[i] + (flat.sharesWith ? kindTotals[flat.sharesWith] ?? 0 : 0),
    })),
    specialHits: kindTotals,
    fixed,
    ownBenediction: BENEDICTIONS[setup.characterId],
    specialFlat: setup.specialFlat ?? {},
    specialFlatHits: setup.specialFlatHits ?? {},
    specialCrit: setup.specialCrit ?? {},
    specialFlatPerAtk: setup.specialFlatPerAtk ?? {},
    bonusFromStat: setup.reactionBonusFromStat ?? [],
    reaction: rotation.reaction,
    characterLevel: setup.characterLevel,
  }
}

const flatReaches = ({ elements, categories }: Pick<HitFlat, 'elements' | 'categories'>, element: DamageElement, typeStat: GenshinStatKey | undefined) =>
  categories
    ? !!typeStat && categories.includes(typeStat) && (elements.length === 0 || elements.includes(element))
    : elements.includes(element)

// The rotation's damage from final stats; get reads a stat (a record or the optimizer's vectors)
export function preparedDamage(prepared: PreparedDamage, get: (stat: GenshinStatKey) => number): number {
  const critRate = get('critRate')
  const critDmg = get('critDmg')
  const allDmg = get('allDmg')
  let total = 0
  // Flat DMG per hit from teammates, spread over the hits of its elements, at most its trigger count of them
  const flatShares = prepared.hitFlats.map((entry) => ({
    reaches: (group: ElementTerms) => flatReaches(entry, group.element, group.typeStat),
    share: entry.hits > 0 ? entry.flat * Math.min(1, entry.triggers / entry.hits) : 0,
  }))
  // Reaction DMG Bonus that grows with the build's stats
  const bonusFor = (key: ReactionBonusKey) =>
    prepared.bonusFromStat.reduce((sum, bonus) => sum + (bonus.keys.includes(key) ? fromStat(bonus, get) / 100 : 0), 0)
  const mainBonus = prepared.reaction === 'none' ? 0 : bonusFor(prepared.reaction)
  for (const group of prepared.groups) {
    let base = group.flat ?? 0
    for (const [stat, multiplier] of group.terms) base += multiplier / 100 * get(stat)
    for (const { source, hits } of group.added) base += fromStat(source, get) * hits * (source.by ? get(source.by) : 1)
    for (const flat of flatShares) if (flat.share > 0 && flat.reaches(group)) base += group.hits * flat.share
    if (group.catalyze > 0) {
      const em = get('elementalMastery')
      base += prepared.reactionShare * group.hits * group.catalyze * (1 + 5 * em / (em + 1200) + group.reactionBonus + mainBonus)
    }
    let amplify = 1
    if (group.amplifies > 0) {
      const em = get('elementalMastery')
      amplify = 1 + prepared.reactionShare * (group.amplifies * (1 + 2.78 * em / (em + 1400) + group.reactionBonus + mainBonus) - 1)
    }
    let dmgBonus = group.dmgBonus
    let groupCrit = critRate + group.critRate
    let groupCritDmg = critDmg + group.critDmg
    for (const scale of group.scaleFromStat) {
      const share = scale.hits !== undefined && group.hits > 0 ? Math.min(1, scale.hits / group.hits) : 1
      base *= 1 + Math.min(scale.cap, get(scale.stat) * scale.per) * share
    }
    for (const fromEm of group.fromEm) {
      const over = Math.max(0, get(fromEm.stat ?? 'elementalMastery') - fromEm.over)
      dmgBonus += Math.min(fromEm.dmgCap ?? Infinity, over * (fromEm.dmgPer ?? 0))
      groupCrit += Math.min(fromEm.critCap ?? Infinity, over * (fromEm.critPer ?? 0))
      groupCritDmg += Math.min(fromEm.critDmgCap ?? Infinity, over * (fromEm.critDmgPer ?? 0))
    }
    const crit = 1 + Math.min(Math.max(groupCrit, 0), 100) / 100 * groupCritDmg / 100
    // total is multiplied by the shared DEF multiplier at the end; hits with DEF ignore of their own get the difference
    const defRatio = group.defIgnore > 0 && prepared.def > 0 ? prepared.defWithIgnore(group.defIgnore) / prepared.def : 1
    total += base * (1 + ((group.dmgStat ? get(group.dmgStat) : 0) + (group.typeStat ? get(group.typeStat) : 0) + allDmg + dmgBonus) / 100) * group.res
      * amplify * crit
      * defRatio
  }
  let transformative = 0
  if (prepared.transformative.length > 0 || prepared.special.length > 0) {
    const em = get('elementalMastery')
    const fromEm = 16 * em / (em + 2000)
    const specialFromEm = 6 * em / (em + 2000)
    const crit = 1 + Math.min(Math.max(critRate, 0), 100) / 100 * critDmg / 100
    // Lunar and Stellar Base DMG increase: the teammates' plus the character's own passive
    const own = prepared.ownBenediction
    const ownValue = own ? Math.min(own.cap, get(own.stat) * own.perPoint) : 0
    const baseFactor = (kind: SpecialKind | undefined) => {
      if (!kind) return 1
      return 1 + ((prepared.baseBonus[kind] ?? 0) + (own?.kinds.includes(kind) ? ownValue : 0)) / 100
    }
    // CRIT with a kind's own CRIT Rate and CRIT DMG on top
    const critFor = (kind: SpecialKind | undefined, fromAtk: PreparedDamage['special'][number]['critFromAtk'] = [], lineCritDmg = 0) => {
      const extra = kind ? prepared.specialCrit[kind] : undefined
      if (!extra && fromAtk.length === 0 && lineCritDmg === 0) return crit
      let rate = critRate + (extra?.rate ?? 0)
      let dmg = critDmg + (extra?.dmg ?? 0) + lineCritDmg
      for (const bonus of fromAtk) {
        rate += Math.min(bonus.rateCap, get('atk') * bonus.rate)
        dmg += Math.min(bonus.dmgCap, get('atk') * bonus.dmg)
      }
      return 1 + Math.min(Math.max(rate, 0), 100) / 100 * dmg / 100
    }
    // Flat DMG per hit, spread over the kind's hits when only some of them get it
    const kindHits = (kind: SpecialKind) =>
      Math.max(
        prepared.specialHits[kind] ?? 0,
        prepared.transformative.reduce((sum, r) => sum + (r.special && r.kind === kind ? r.count : 0), 0)
          + prepared.special.reduce((sum, g) => sum + (g.kind === kind ? g.hits : 0), 0),
      )
    // Hits of other damage that use up the same count
    const sharedHits = (kind: SpecialKind) => prepared.hitFlats.reduce((most, flat) => (flat.sharesWith === kind ? Math.max(most, flat.ownHits) : most), 0)
    const flatFor = (kind: SpecialKind | undefined) => {
      if (!kind) return 0
      const flat = prepared.specialFlat[kind] ?? 0
      const cap = prepared.specialFlatHits[kind]
      const fromAtk = prepared.specialFlatPerAtk[kind]
      if (!fromAtk && (!flat || cap === undefined)) return flat
      const hits = kindHits(kind)
      if (hits <= 0) return 0
      return flat * Math.min(1, (cap ?? Infinity) / (hits + sharedHits(kind)))
        + (fromAtk ? fromAtk.perAtk / 100 * get(fromAtk.stat ?? 'atk') * Math.min(1, fromAtk.hits / hits) : 0)
    }
    const elevated = (kind: SpecialKind | undefined) => (kind ? 1 + (prepared.elevation[kind] ?? 0) / 100 : 1)
    for (const reaction of prepared.transformative) {
      if (!reaction.special) {
        transformative += (reaction.base + reaction.flat + reaction.flatEm * em)
          * (1 + fromEm + reaction.bonus + bonusFor(reaction.key) + reaction.perEm * em) * reaction.crit
        continue
      }
      const multiplier = 1 + specialFromEm + reaction.bonus + bonusFor(reaction.key) + reaction.perEm * em
      let value = (reaction.base * baseFactor(reaction.kind) + flatFor(reaction.kind) * reaction.count * reaction.res + reaction.flatEm * em) * multiplier
        * critFor(reaction.kind) * elevated(reaction.kind) * (1 + (reaction.kind ? prepared.reactionExtra[reaction.kind] ?? 0 : 0) / 100)
      if (reaction.contributors.length > 0) {
        // The character's share at their rank among the teammates who also contribute
        // (the party's Lunar Base DMG increase is everyone's, so it doesn't move anyone up)
        const ownBase = reaction.kind === 'stellarswirl' ? baseFactor(reaction.kind) : 1
        const own = reactionLevelMultiplier(prepared.characterLevel) * ownBase * multiplier * critFor(reaction.kind)
        const rank = reaction.contributors.filter((other) => other > own).length
        value *= CONTRIBUTION_WEIGHTS[Math.min(rank, CONTRIBUTION_WEIGHTS.length - 1)]
      }
      transformative += value
    }
    for (const group of prepared.special) {
      let base = 0
      for (const [stat, multiplier] of group.terms) base += multiplier / 100 * get(stat)
      for (const scale of group.scale) base *= 1 + fromStat(scale, get)
      let flat = flatFor(group.kind) * group.hits * group.res
      for (const [stat, percent] of group.flat) flat += percent / 100 * get(stat)
      transformative += (base * baseFactor(group.kind) + flat) * (1 + specialFromEm + group.bonus + bonusFor(group.kind) + group.perEm * em)
        * critFor(group.kind, group.critFromAtk, group.critDmg) * elevated(group.kind)
    }
  }
  return total * prepared.def + transformative + prepared.fixed
}

export function rotationDamage(stats: Partial<Record<GenshinStatKey, number>>, setup: DamageSetup): number {
  return preparedDamage(prepareDamage(setup), (stat) => stats[stat] ?? 0)
}

// What a hit's attack category is called, for the Rotation card and the damage breakdown
export const HIT_CATEGORY_LABELS: Record<string, string> = {
  normal: 'Normal Attack',
  charged: 'Charged Attack',
  plunging: 'Plunging Attack',
  skill: 'Elemental Skill',
  burst: 'Elemental Burst',
  other: 'Other hits',
}

// The rotation's counted lines, talent hits and reactions, for the damage breakdown (shared/damageBreakdown.ts)
export function rotationLines(
  characterId: string,
  element: Element | undefined,
  rotation: Rotation,
  team?: SpecialKind[],
  teamHits: TeamHit[] = [],
  fixedHits: FixedHit[] = [],
): DamageLine[] {
  return [
    ...characterHits(characterId).map((hit) => ({
      key: hit.key,
      label: hit.label,
      group: HIT_CATEGORY_LABELS[hit.category] ?? hit.category,
      count: rotation.counts[hit.key] ?? 0,
    })),
    ...transformativeLines(element, team).map((line) => ({ key: line.key, label: line.label, group: 'Reactions', count: rotation.counts[line.key] ?? 0 })),
    ...teamHits.map((hit) => ({ key: hit.key, label: hit.label, group: 'Teammates', count: hit.count })),
    ...fixedHits.map((hit) => ({ key: hit.key, label: hit.label, group: 'Artifact set', count: 1 })),
  ]
}

// The rotation with only one line in it
export function singleLineRotation(rotation: Rotation, line: DamageLine): Rotation {
  return { ...rotation, counts: { [line.key]: line.count }, only: line.key, all: rotation.counts }
}
