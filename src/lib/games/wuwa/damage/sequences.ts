import type {
  WuwaCombatEffect,
  WuwaEffectToggle,
} from 'lib/games/wuwa/damage/combatEffects'
import type {
  FromStat,
  HitType,
  LineBuff,
  LineRetype,
  LineScale,
  LineScope,
  StatFromStat,
} from 'lib/games/wuwa/damage/damage'
import {
  annaInConcord,
  answersUnison,
  dealsEchoSkillDmg,
  gainsShields,
  inflictsNegativeStatus,
  setsOffSuisuiCrit,
  shiftsHack,
  shiftsTuneStrain,
  unisonBoonStacks,
} from 'lib/games/wuwa/damage/setTriggers'
import { dealsStatus } from 'lib/games/wuwa/damage/statusDamage'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import type { Bonus } from 'lib/games/wuwa/stats/computeStats'
import type {
  WuwaBuffContext,
  WuwaTeamBuff,
} from 'lib/games/wuwa/team/buffs'
import type { ElementDmgKey } from 'lib/games/wuwa/types'

// The damage side of every Resonator's Sequences (Resonance Chain), for their own rotation damage (SEQUENCE_EFFECTS, next
// to the kit in combatEffects.ts) and for the team (SEQUENCE_TEAM_BUFFS, next to team/buffs.ts). Read by hand from the
// datamine (Arikatsu/WutheringWaves_Data, branch 4.0: BinData/resonate_chain/resonantchain.json with the English
// MultiText, Dec 29 2026). Personal, non-commercial use.
//
// How the game's wording is counted, as in the kits:
//   "DMG Multiplier increased by X%"        -> scale (adds to the line's other multiplier boosts)
//   "deals X% more DMG", "DMG increased by" -> DMG Bonus on those lines
//   "Amplified"                             -> DMG Amplified
//   "targets take X% more DMG from her"     -> taken, a multiplier of its own
// Conditions start met, like the kits, except the ones a normal fight often misses (offByDefault). Counts of extra hits
// are for one rotation (damage/defaultRotations.ts) and are our estimate where the text gives none.
// Left out: healing, shields, energy and Concerto Energy, cooldowns and extra charges (raise the rotation's counts by hand),
// and interruption.
// What Sequences do for Negative Status, Tune and Hack damage is mostly in damage/statusKits.ts and team/statusBuffs.ts.
// Five Sequences change a kit entry instead: Lupa S3's Glory, Phrolova S2, Galbrena S2, Aemeath S3, Youhu S2 (combatEffects.ts).

type Per<T> = T | ((n: number) => T)

type Spec = {
  // A switch's label, or [label, max, start] for stacks
  toggle?: string | [string, number, number?],
  off?: boolean,
  unverified?: boolean,
  // n is the stack count, 1 without stacks
  bonus?: Per<Bonus>,
  amplify?: Per<Partial<Record<HitType | 'all', number>>>,
  defIgnore?: number,
  resShred?: Per<number>,
  scale?: Per<LineScale[]>,
  buffs?: Per<LineBuff[]>,
  retype?: LineRetype[],
  fromStats?: StatFromStat[],
  // [name, type, % of ATK, hits in a rotation]
  hits?: Per<[string, HitType, number, number][]>,
  casts?: Per<(LineScope & { casts: number })[]>,
}

type PartySpec = {
  toggle?: string | [string, number, number?],
  off?: WuwaTeamBuff['offByDefault'],
  stat: WuwaTeamBuff['stat'],
  element?: ElementDmgKey,
  // The giver has it even where off starts it off for others
  ownOn?: boolean,
  // Only for "the incoming Resonator" (WuwaTeamBuff.incoming)
  incoming?: boolean,
  value: number | ((n: number) => number),
}

type Entry = { sequence: number, label: string, own?: Spec, party?: PartySpec, team?: (id: string) => WuwaTeamBuff }

const own = (sequence: number, label: string, spec: Spec): Entry => ({ sequence, label, own: spec })
// For every Resonator in the team, the giver included
const all = (sequence: number, label: string, spec: PartySpec): Entry => ({ sequence, label, own: ownShare(spec), party: spec })
// For the others only: the incoming Resonator, or a part the giver gets another way
const others = (sequence: number, label: string, spec: PartySpec): Entry => ({ sequence, label, party: spec })

const per = <T>(value: Per<T>, n: number): T => (typeof value === 'function' ? (value as (n: number) => T)(n) : value)
const countOf = (setting: boolean | number) => (typeof setting === 'number' ? setting : 1)

function toggleOf(toggle: Spec['toggle']): WuwaEffectToggle | undefined {
  if (!toggle) return undefined
  if (typeof toggle === 'string') return { kind: 'switch', label: toggle }
  const [label, max, start] = toggle
  return { kind: 'stacks', label, max, ...(start === undefined ? {} : { start }) }
}

// What a team buff does for its giver. 'elementDmg' becomes the giver's own element when the entry is built
function ownShare({ toggle, off, ownOn, stat, value }: PartySpec): Spec & { elementDmg?: Per<number> } {
  const base = { toggle, off: Boolean(off) && !ownOn }
  if (stat === 'elementDmg') return { ...base, elementDmg: value }
  if (stat === 'resShred') return { ...base, resShred: value }
  if (stat.startsWith('amplify:')) return { ...base, amplify: (n) => ({ [stat.slice('amplify:'.length)]: per(value, n) }) }
  return { ...base, bonus: (n) => ({ [stat]: per(value, n) }) }
}

function ownEffect(charId: string, id: string, { sequence, label }: Entry, spec: Spec & { elementDmg?: Per<number> }): WuwaCombatEffect {
  const { bonus, amplify, resShred, scale, buffs, hits, casts, elementDmg } = spec
  const element = CHARACTER_INFO[charId]?.element
  const statBonus: Per<Bonus> | undefined = elementDmg !== undefined && element ? (n) => ({ [element]: per(elementDmg, n) }) : bonus
  return {
    id,
    label: `S${sequence}: ${label}`,
    toggle: toggleOf(spec.toggle),
    ...(spec.off ? { offByDefault: true } : {}),
    minSequence: sequence,
    ...(statBonus ? { bonus: ({ setting }) => per(statBonus, countOf(setting)) } : {}),
    ...(amplify ? { amplify: ({ setting }) => per(amplify, countOf(setting)) } : {}),
    ...(spec.defIgnore ? { defIgnore: spec.defIgnore } : {}),
    ...(resShred !== undefined ? { resShred: ({ setting }) => per(resShred, countOf(setting)) } : {}),
    ...(scale ? { lineScale: ({ setting }) => per(scale, countOf(setting)) } : {}),
    ...(buffs ? { lineBuffs: ({ setting }) => per(buffs, countOf(setting)) } : {}),
    ...(spec.retype ? { retype: spec.retype } : {}),
    ...(spec.fromStats ? { statsFromStats: spec.fromStats } : {}),
    ...(hits
      ? {
        extraHits: ({ setting }) =>
          per(hits, countOf(setting)).map(([name, type, multiplier, count], i) => ({ key: `sequence:${id}:${i}`, label: name, type, multiplier, count })),
      }
      : {}),
    ...(casts ? { extraCasts: ({ setting }) => per(casts, countOf(setting)) } : {}),
    confidence: spec.unverified ? 'unverified' : 'sourced',
  }
}

function teamBuff(id: string, { sequence, label }: Entry, { toggle, off, stat, element, incoming, value }: PartySpec): WuwaTeamBuff {
  return {
    id,
    label: `S${sequence}: ${label}`,
    stat,
    minSequence: sequence,
    ...(element ? { element } : {}),
    ...(incoming ? { incoming } : {}),
    ...(off ? { offByDefault: off } : {}),
    toggle: toggleOf(toggle),
    value: (c: WuwaBuffContext) => (c.setting === false ? 0 : per(value, countOf(c.setting))),
    confidence: 'sourced',
  }
}

// Lines by how their label starts, with the fraction their multiplier goes up by
const scaled = (scale: number, ...labelStart: string[]): LineScale[] => [{ labelStart, scale }]
const flatPoints = (points: number) => Array<number>(10).fill(points)
// "For every 1% of Energy Regen over 100%", full at 260%
const perEr = (value: number): FromStat => ({ stat: 'energyRegen', above: 100, upTo: 260, per: value })
const aboveEr = (c: WuwaBuffContext, value: number, max: number) => Math.min(max, Math.max(0, c.giverStats.energyRegen - 100) * value)

// Suoming's buffs per Unison Boon the incoming Resonator holds
const PER_BOON: Pick<PartySpec, 'toggle' | 'off' | 'incoming'> = {
  toggle: ['Unison Boon stacks', 4],
  off: (receiverId) => !answersUnison(receiverId),
  incoming: true,
}
const boonStart: WuwaTeamBuff['startWith'] = (others, giverId, _, sequences) => unisonBoonStacks([...others, giverId], sequences.hsin)

const AFTER_LIBERATION = 'After their Liberation'
const AFTER_INTRO = 'After their Intro'

// Additional Multiplier per point, by skill level, for the Sequences that raise it (the kits' own tables)
const INCANDESCENCE = [22.4, 24.24, 26.08, 28.65, 30.49, 32.6, 35.54, 38.48, 41.42, 44.54]
const BLAZE = [5, 5.41, 5.82, 6.4, 6.81, 7.28, 7.94, 8.59, 9.25, 9.95]
const RING_OF_CHAINSAW = [1.3, 1.42, 1.52, 1.67, 1.78, 1.89, 2.07, 2.24, 2.4, 2.59]
const SOUL_RAID = [10.64, 11.51, 12.39, 13.6, 14.46, 15.46, 16.85, 18.23, 19.64, 21.1]
const STARDOME = [10.89, 11.79, 12.68, 13.94, 14.84, 15.85, 17.28, 18.7, 20.14, 21.65]
const fireOfLife = (points: number[]): FromStat => ({ stat: 'hp', above: 25000, upTo: 50000, per: points.map((p) => p * 0.46 / 1000) })

const GALBRENA_DEMON = ['Basic Attack - Seraphic Execution', 'Heavy Attack - Flamewing Verdict', 'Mid-air Attack - Hellsent Barrage']
const XUANLING_FEATHER = [
  'Heavy Attack - Azure Sword Stance',
  'Heavy Attack - Feather Sword Stance',
  'Mid-air Attack - Feather Sword Stance: Feather Fall',
  'Basic Attack - Havoc in Bloom',
  'Dodge Counter - Havoc in Bloom',
]
const HAVOC_IN_WITHERED_WOOD = 'Shadow of Xuanling: Still as Withered Wood'
const JUQUE = 'Juque Perdition'

const SEQUENCES: Record<string, Entry[]> = {
  'yangyang': [
    own(1, 'Aero DMG +15% for 8s after her Intro Skill', { toggle: AFTER_INTRO, bonus: { aeroDmg: 15 } }),
    own(3, 'Resonance Skill DMG +40%', { bonus: { skillDmg: 40 } }),
    own(4, 'Feather Release DMG +95%', { buffs: [{ labelStart: 'Feather Release', dmgBonus: 95 }] }),
    own(5, 'Wind Spirals (Liberation) DMG +85%', { buffs: [{ section: 'liberation', dmgBonus: 85 }] }),
    all(6, 'Team ATK +20% for 20s after Feather Release', { toggle: 'After Feather Release', stat: 'atkPct', value: 20 }),
  ],
  'chixia': [
    own(1, 'Boom Boom always crits', { buffs: [{ labelStart: 'Boom Boom', critRate: 100 }] }),
    own(3, 'Blazing Flames (Liberation) DMG +40% to targets below 50% HP', {
      toggle: 'Target below 50% HP',
      off: true,
      buffs: [{ section: 'liberation', dmgBonus: 40 }],
    }),
    own(5, 'ATK +30% more at max Numbingly Spicy! stacks', { toggle: 'At max stacks', bonus: { atkPct: 30 } }),
    all(6, 'Team Basic Attack DMG +25% for 15s after Boom Boom', { toggle: 'After Boom Boom', stat: 'basicDmg', value: 25 }),
  ],
  'verina': [
    all(4, 'Team Spectro DMG +15% for 24s after Starflower Blooms, her Liberation or Outro', {
      toggle: 'After those skills',
      stat: 'spectroDmg',
      element: 'spectroDmg',
      value: 15,
    }),
    own(6, 'Starflower Blooms DMG +20%, and each Heavy and Mid-air one adds a Coordinated Attack (2 a rotation)', {
      buffs: [{ labelStart: ['Heavy Attack: Starflower Blooms', 'Mid-air Attack: Starflower Blooms'], dmgBonus: 20 }],
      casts: [{ labelStart: 'Coordinated Attack', casts: 2 }],
    }),
  ],
  'rover-spectro': [
    own(1, 'Crit Rate +15% for 7s after their Resonance Skill', { toggle: 'After their Skill', bonus: { critRate: 15 } }),
    own(2, 'Spectro DMG +20%', { bonus: { spectroDmg: 20 } }),
    own(3, 'Energy Regen +20%', { bonus: { energyRegen: 20 } }),
    own(5, 'Resonance Liberation DMG +40%', { bonus: { libDmg: 40 } }),
    all(6, 'Target\'s Spectro RES -10% for 20s after their Resonance Skill hits', {
      toggle: 'After their Skill',
      stat: 'resShred',
      element: 'spectroDmg',
      value: 10,
    }),
  ],
  'sanhua': [
    own(1, 'Crit Rate +15% for 10s after Basic Attack 5', { toggle: 'After Basic Attack 5', bonus: { critRate: 15 } }),
    own(3, 'DMG +35% to targets below 70% HP', { toggle: 'Target below 70% HP', bonus: { glacioDmg: 35 } }),
    own(4, 'The Detonate after her Liberation deals 120% more DMG (one of the rotation\'s two, so half)', {
      toggle: AFTER_LIBERATION,
      buffs: [{ labelStart: 'Detonate', dmgBonus: 60 }],
    }),
    own(5, 'Ice Burst Crit DMG +100%', { buffs: [{ labelStart: ['Glacier Burst', 'Ice Prism Burst', 'Ice Thorn Burst'], critDmg: 100 }] }),
    all(6, 'Team ATK +10% per Ice Prism or Glacier detonated, up to 2', { toggle: ['Stacks', 2], stat: 'atkPct', value: (n) => 10 * n }),
  ],
  'taoqi': [
    own(2, 'Unmovable (Liberation) Crit Rate +20% and Crit DMG +20%', { buffs: [{ section: 'liberation', critRate: 20, critDmg: 20 }] }),
    own(4, 'DEF +50% for 5s after Strategic Parry, once per 15s', { toggle: 'After Strategic Parry', off: true, bonus: { defPct: 50 } }),
    own(5, 'Power Shift (Timed Counters) DMG +50%', { buffs: [{ labelStart: 'Timed Counters', dmgBonus: 50 }] }),
    own(6, 'Basic and Heavy Attack DMG +40% while Rocksteady Shield holds', { toggle: 'Shield up', bonus: { basicDmg: 40, heavyDmg: 40 } }),
  ],
  'baizhi': [
    own(2, 'Glacio DMG +15% for 12s after Emergency Plan with 4 Concentration', { toggle: 'With 4 Concentration', bonus: { glacioDmg: 15 } }),
    own(3, 'Max HP +12% for 10s after her Intro Skill', { toggle: AFTER_INTRO, bonus: { hpPct: 12 } }),
    own(4, 'Remnant Entities 2 more times, each +1.2% of her Max HP', {
      buffs: [{ labelStart: 'Remnant Entities', multiplier: flatPoints(1.2) }],
      casts: [{ labelStart: 'Remnant Entities', casts: 2 }],
    }),
    all(6, 'Glacio DMG +12% for 20s for everyone near when Euphonia is picked up', {
      toggle: 'Euphonia picked up',
      stat: 'glacioDmg',
      element: 'glacioDmg',
      value: 12,
    }),
  ],
  'encore': [
    own(1, 'Fusion DMG +3% per Basic Attack hit, up to 4', { toggle: ['Stacks', 4], bonus: (n) => ({ fusionDmg: 3 * n }) }),
    own(3, 'Cloudy Frenzy and Cosmos Rupture DMG Multipliers +40%', { scale: scaled(0.4, 'Cloudy Frenzy', 'Cosmos Rupture') }),
    all(4, 'Team Fusion DMG +20% for 30s after Cosmos Rupture', {
      toggle: 'After Cosmos Rupture',
      stat: 'fusionDmg',
      element: 'fusionDmg',
      value: 20,
    }),
    own(5, 'Resonance Skill DMG +35%', { bonus: { skillDmg: 35 } }),
    own(6, 'Lost Lamb: ATK +5% per stack during Cosmos Rave, up to 5', {
      toggle: ['Stacks', 5],
      buffs: (n) => [{ section: 'liberation', atkPct: 5 * n }, { labelStart: 'Cosmos Rupture', atkPct: 5 * n }],
    }),
  ],
  'danjin': [
    own(1, 'ATK +5% per hit on a target with Incinerating Will, up to 6', { toggle: ['Stacks', 6], bonus: (n) => ({ atkPct: 5 * n }) }),
    own(2, 'DMG +20% to targets with Incinerating Will', { toggle: 'Target has Incinerating Will', bonus: { havocDmg: 20 } }),
    own(3, 'Resonance Liberation DMG +30%', { bonus: { libDmg: 30 } }),
    own(4, 'Crit Rate +15% with more than 60 Ruby Blossom', { toggle: 'More than 60 Ruby Blossom', bonus: { critRate: 15 } }),
    own(5, 'Havoc DMG +15%', { bonus: { havocDmg: 15 } }),
    own(5, 'Havoc DMG +15% more below 60% HP', { toggle: 'Below 60% HP', off: true, bonus: { havocDmg: 15 } }),
    all(6, 'Team ATK +20% for 20s after Chaoscleave', { toggle: 'After Chaoscleave', stat: 'atkPct', value: 20 }),
  ],
  'aalto': [
    own(2, 'ATK +15% against targets taunted by Mist Avatars', { toggle: 'Target taunted', bonus: { atkPct: 15 } }),
    own(3, 'Basic and Mid-air Attacks through the Mist fire 2 more bullets for 50% of their DMG (counted as 50% in all)', {
      toggle: 'Through the Mist',
      unverified: true,
      scale: [{ section: 'normal', labelStart: ['Stage', 'Mid-air Attack'], scale: 0.5 }],
    }),
    own(4, 'Mist Bullets DMG +30%', { buffs: [{ labelStart: 'Mist Bullet', dmgBonus: 30 }] }),
    own(5, 'Aero DMG +25% for 6s in Mistcloak Dash', { toggle: 'After Mistcloak Dash', bonus: { aeroDmg: 25 } }),
    own(6, 'Crit Rate +8% through the Gate of Quandary, and Heavy Attack DMG +50%', {
      toggle: 'Through the Gate',
      bonus: { critRate: 8, heavyDmg: 50 },
    }),
  ],
  'jiyan': [
    own(2, 'ATK +28% for 15s after his Intro Skill', { toggle: AFTER_INTRO, bonus: { atkPct: 28 } }),
    own(3, 'Crit Rate +16% and Crit DMG +32% for 8s after his Skill, Liberation, Finale or Intro', {
      toggle: 'After those skills',
      bonus: { critRate: 16, critDmg: 32 },
    }),
    all(4, 'Team Heavy Attack DMG +25% for 30s after his Liberation or Finale', { toggle: AFTER_LIBERATION, stat: 'heavyDmg', value: 25 }),
    own(5, 'ATK +3% per hit, up to 15', { toggle: ['Stacks', 15], bonus: (n) => ({ atkPct: 3 * n }) }),
    own(5, 'Discipline (Outro) DMG Multiplier 120% higher', { buffs: [{ section: 'outro', multiplier: Array<number>(10).fill(120) }] }),
    own(6, 'Emerald Storm: Finale DMG Multiplier +120% per Momentum, up to 2', {
      toggle: ['Momentum', 2],
      scale: (n) => scaled(1.2 * n, 'Emerald Storm: Finale'),
    }),
  ],
  'mortefi': [
    own(1, 'The active Resonator\'s Resonance Skills fire 2 Marcato each during Burning Rhapsody', {
      toggle: ['Skills cast', 10, 2],
      casts: (n) => [{ labelStart: 'Marcato', casts: 2 * n }],
    }),
    own(3, 'Marcato Crit DMG +30%', { buffs: [{ labelStart: 'Marcato', critDmg: 30 }] }),
    own(4, 'Burning Rhapsody lasts 7s longer (17s instead of 10s: 14 more Marcato at the rotation\'s rate)', {
      casts: [{ labelStart: 'Marcato', casts: 14 }],
    }),
    own(5, 'His Skill and Fury Fugue fire 4 Marcato each at half DMG', { casts: [{ labelStart: 'Marcato', casts: 4 }] }),
    all(6, 'Team ATK +20% for 20s after his Liberation', { toggle: AFTER_LIBERATION, stat: 'atkPct', value: 20 }),
  ],
  'camellya': [
    own(1, 'Crit DMG +28% for 18s after her Intro Skill', { toggle: AFTER_INTRO, bonus: { critDmg: 28 } }),
    own(2, 'Ephemeral DMG Multiplier +120%', { scale: scaled(1.2, 'Ephemeral') }),
    own(3, 'Fervor Efflorescent (Liberation) DMG Multiplier +50%', { scale: [{ section: 'liberation', scale: 0.5 }] }),
    own(3, 'ATK +58% in Budding Mode (her Resonance Skill lines and Liberation)', {
      toggle: 'In Budding Mode',
      buffs: [{ section: 'skill', atkPct: 58 }, { section: 'liberation', atkPct: 58 }],
    }),
    all(4, 'Team Basic Attack DMG +25% for 30s after her Intro Skill', { toggle: AFTER_INTRO, stat: 'basicDmg', value: 25 }),
    own(5, 'Intro Skill DMG Multiplier +303%, Outro Skill +68%', { scale: [{ section: 'intro', scale: 3.03 }, { section: 'outro', scale: 0.68 }] }),
    own(6, 'Sweet Dream +150% more', { toggle: 'In Budding Mode', scale: [{ section: 'skill', scale: 1.5 }] }),
    own(6, 'Perennial: one more hit of 100% of Ephemeral DMG', { toggle: 'Perennial cast', casts: [{ labelStart: 'Ephemeral', casts: 1 }] }),
  ],
  'calcharo': [
    own(2, 'Resonance Skill DMG +30% for 15s after his Intro Skill', { toggle: AFTER_INTRO, bonus: { skillDmg: 30 } }),
    own(3, 'Electro DMG +25% in Deathblade Gear', {
      toggle: 'In Deathblade Gear',
      buffs: [
        // "Necessary Means" comes after the state ends
        { labelStart: ['Hounds Roar', '"Death Messenger"'], dmgBonus: 25 },
        { section: 'liberation', labelStart: ['Heavy Attack', 'Dodge Counter'], dmgBonus: 25 },
      ],
    }),
    all(4, 'Team Electro DMG +20% for 30s after his Outro Skill', {
      toggle: 'After his Outro',
      stat: 'electroDmg',
      element: 'electroDmg',
      value: 20,
    }),
    own(5, 'Wanted Criminal and "Necessary Means" DMG +50%', {
      buffs: [{ section: 'intro', dmgBonus: 50 }, { labelStart: '"Necessary Means"', dmgBonus: 50 }],
    }),
    own(6, 'Each "Death Messenger" adds 2 Phantoms of 100% ATK (3 casts)', { hits: [['Phantom Coordinated Attack', 'liberation', 100, 6]] }),
  ],
  'yinlin': [
    own(1, 'Magnetic Roar and Lightning Execution DMG +70%', { buffs: [{ labelStart: ['Magnetic Roar', 'Lightning Execution'], dmgBonus: 70 }] }),
    own(3, 'Judgment Strike DMG Multiplier +55%', { scale: scaled(0.55, 'Judgment Strike') }),
    all(4, 'Team ATK +20% for 12s after Judgment Strike hits', { toggle: 'After Judgment Strike', stat: 'atkPct', value: 20 }),
    own(5, 'Thundering Wrath (Liberation) DMG +100% to marked targets', {
      toggle: 'Target marked',
      buffs: [{ section: 'liberation', dmgBonus: 100 }],
    }),
    own(6, 'Furious Thunder: 419.59% ATK on 4 Basic Attack hits after her Liberation', {
      toggle: AFTER_LIBERATION,
      hits: [['Furious Thunder', 'skill', 419.59, 4]],
    }),
  ],
  'lingyang': [
    own(3, 'Basic Attack DMG +20% and Resonance Skill DMG +10% during Lion\'s Vigor', {
      toggle: 'In Lion\'s Vigor',
      bonus: { basicDmg: 20, skillDmg: 10 },
    }),
    all(4, 'Team Glacio DMG +20% for 30s after his Outro Skill', {
      toggle: 'After his Outro',
      stat: 'glacioDmg',
      element: 'glacioDmg',
      value: 20,
    }),
    own(5, 'Liberation deals 200% ATK more', { hits: [['Strive: Lion\'s Vigor', 'liberation', 200, 1]] }),
    own(6, 'The Basic Attack after each Mountain Roamer gets +100% Basic Attack DMG (3 of the 4 Feral Gyrate 1)', {
      buffs: [{ labelStart: 'Feral Gyrate Stage 1', dmgBonus: 75 }],
    }),
  ],
  'yuanwu': [
    own(3, 'Thunder Wedge Coordinated Attacks +20% of his DEF', {
      buffs: [{ labelStart: 'Thunder Wedge Coordinated Attack', multiplier: flatPoints(20) }],
    }),
    own(5, 'Resonance Liberation DMG +50% with a Thunder Wedge on the field', { toggle: 'Thunder Wedge up', bonus: { libDmg: 50 } }),
    all(6, 'Team DEF +32% near the Thunder Wedge', { toggle: 'Near the Thunder Wedge', stat: 'defPct', value: 32 }),
  ],
  'rover-havoc': [
    own(1, 'Resonance Skill DMG +30%', { bonus: { skillDmg: 30 } }),
    all(4, 'Target\'s Havoc RES -10% for 20s after Devastation or their Liberation', {
      toggle: 'After Devastation or Liberation',
      stat: 'resShred',
      element: 'havocDmg',
      value: 10,
    }),
    own(5, 'Umbra Basic Attack 5 deals 50% of its DMG again', { scale: scaled(0.5, 'Umbra: Basic Attack Stage 5') }),
    own(6, 'Crit Rate +25% in Dark Surge', { buffs: [{ labelStart: 'Umbra', critRate: 25 }] }),
  ],
  'jianxin': [
    own(4, 'Purification Force Field (Liberation) DMG +80% for 14s after Primordial Chi Spiral', {
      toggle: 'After Primordial Chi Spiral',
      buffs: [{ section: 'liberation', dmgBonus: 80 }],
    }),
    own(6, 'Special Chi Counter: 556.67% ATK after a Pushing Punch', {
      toggle: 'Special Chi Counter cast',
      hits: [['Special Chi Counter', 'heavy', 556.67, 1]],
    }),
  ],
  'jinhsi': [
    own(1, 'Illuminous Epiphany DMG +20% per Herald of Revival, up to 4', {
      toggle: ['Herald of Revival', 4],
      buffs: (n) => [{ labelStart: 'Illuminous Epiphany', dmgBonus: 20 * n }],
    }),
    own(3, 'ATK +25% per Immortal\'s Descendancy, a stack per Intro Skill for 20s', {
      toggle: ['Stacks', 2, 1],
      bonus: (n) => ({ atkPct: 25 * n }),
    }),
    all(4, 'Team DMG Bonus +20% for 20s after her Liberation or Illuminous Epiphany', {
      toggle: 'After those skills',
      stat: 'elementDmg',
      value: 20,
    }),
    own(5, 'Purge of Light (Liberation) DMG Multiplier +120%', { scale: [{ section: 'liberation', scale: 1.2 }] }),
    own(6, 'Illuminous Epiphany DMG Multiplier +45%', { scale: scaled(0.45, 'Illuminous Epiphany') }),
    own(6, 'The multiplier from Incandescence is 45% higher', {
      toggle: ['Incandescence', 50],
      buffs: (n) => [{ labelStart: 'Illuminous Epiphany: Stella Glamor', multiplier: INCANDESCENCE.map((points) => points * n * 0.45) }],
    }),
  ],
  'xiangli-yao': [
    own(1, 'Law of Reigns fires 6 Convolution Matrices of 8% of its multiplier', { scale: scaled(0.48, 'Law of Reigns') }),
    own(2, 'Crit DMG +30% for 8s after his Skill or Liberation', { toggle: 'After his Skill or Liberation', bonus: { critDmg: 30 } }),
    own(3, 'Decipher, Divergence and Law of Reigns DMG +63%, 5 times per Liberation (5 of the rotation\'s 6 casts)', {
      toggle: AFTER_LIBERATION,
      buffs: [{ labelStart: ['Decipher', 'Divergence', 'Law of Reigns'], dmgBonus: 52.5 }],
    }),
    all(4, 'Team Resonance Liberation DMG +25% for 30s after his Liberation', { toggle: AFTER_LIBERATION, stat: 'libDmg', value: 25 }),
    own(5, 'Cogitation Model DMG Multiplier +100%', { scale: scaled(1, 'Cogitation Model') }),
    own(5, 'Chain Rule (Outro) DMG Multiplier +222%', { scale: [{ section: 'outro', scale: 2.22 }] }),
    own(6, 'Law of Reigns DMG Multiplier +76%', { scale: scaled(0.76, 'Law of Reigns') }),
  ],
  'changli': [
    own(1, 'DMG +10% from Tripartite Flames and Flaming Sacrifice', {
      buffs: [{ labelStart: ['True Sight', 'Flaming Sacrifice'], dmgBonus: 10 }],
    }),
    own(2, 'Crit Rate +25% for 8s after gaining Enflamement', { toggle: 'After Enflamement', bonus: { critRate: 25 } }),
    own(3, 'Radiance of Fealty (Liberation) DMG +80%', { buffs: [{ section: 'liberation', dmgBonus: 80 }] }),
    all(4, 'Team ATK +20% for 30s after her Intro Skill', { toggle: AFTER_INTRO, stat: 'atkPct', value: 20 }),
    own(5, 'Flaming Sacrifice DMG Multiplier +50% and DMG +50%', {
      scale: scaled(0.5, 'Flaming Sacrifice'),
      buffs: [{ labelStart: 'Flaming Sacrifice', dmgBonus: 50 }],
    }),
    own(6, 'Tripartite Flames, Flaming Sacrifice and her Liberation ignore 40% DEF', {
      buffs: [{ labelStart: ['True Sight', 'Flaming Sacrifice'], defIgnore: 40 }, { section: 'liberation', defIgnore: 40 }],
    }),
  ],
  'zhezhi': [
    own(1, 'Crit Rate +10% for 27s after Creation\'s Zenith', { toggle: 'After Creation\'s Zenith', bonus: { critRate: 10 } }),
    own(2, '6 more Inklit Spirits', { casts: [{ labelStart: 'Inklit Spirit', casts: 6 }] }),
    own(3, 'ATK +15% per Manifestation, Stroke of Genius or Creation\'s Zenith, up to 3', {
      toggle: ['Stacks', 3],
      bonus: (n) => ({ atkPct: 15 * n }),
    }),
    all(4, 'Team ATK +20% for 30s after her Liberation', { toggle: AFTER_LIBERATION, stat: 'atkPct', value: 20 }),
    own(5, 'Every 3 Inklit Spirits summon one more at 140% DMG (9 for 27)', { casts: [{ labelStart: 'Inklit Spirit', casts: 12.6 }] }),
    own(6, 'Each Stroke of Genius or Creation\'s Zenith adds 120% of Stroke of Genius DMG (3 casts)', {
      casts: [{ labelStart: 'Stroke of Genius', casts: 3.6 }],
    }),
  ],
  'lumi': [
    own(2, 'Energized Pounce and Rebound ignore 20% DEF', { buffs: [{ labelStart: ['Energized Pounce', 'Energized Rebound'], defIgnore: 20 }] }),
    own(3, 'Squeakie Express (Liberation) DMG +30%', { buffs: [{ section: 'liberation', dmgBonus: 30 }] }),
    own(4, 'Basic Attack DMG +30%', { bonus: { basicDmg: 30 } }),
    own(5, 'Laser DMG Multiplier +100% with Spark full', { toggle: 'Spark full', scale: scaled(1, 'Single Laser Beam') }),
    all(6, 'Team ATK +20% for 20s after her Liberation', { toggle: AFTER_LIBERATION, stat: 'atkPct', value: 20 }),
  ],
  'youhu': [
    own(3, 'ATK +20%', { bonus: { atkPct: 20 } }),
    own(5, 'Crit Rate +15% for 14s after her Intro Skill', { toggle: AFTER_INTRO, bonus: { critRate: 15 } }),
    own(6, 'Crit DMG +15% per Antique Appraisal, up to 4', { toggle: ['Sky Blue', 4], bonus: (n) => ({ critDmg: 15 * n }) }),
  ],
  'the-shorekeeper': [
    all(2, 'Team ATK +40% in the Outer Stellarealm', { toggle: 'In the Stellarealm', stat: 'atkPct', value: 40 }),
    own(6, 'Discernment DMG Multiplier +42% and Crit DMG +500%', {
      scale: scaled(0.42, 'Discernment'),
      buffs: [{ labelStart: 'Discernment', critDmg: 500 }],
    }),
  ],
  'roccia': [
    all(2, 'Team Havoc DMG +10% per Real Fantasy, up to 3, and 10% more at 3', {
      toggle: ['Stacks', 3],
      stat: 'havocDmg',
      element: 'havocDmg',
      value: (n) => 10 * n + (n >= 3 ? 10 : 0),
    }),
    own(3, 'Crit Rate +10% and Crit DMG +30% for 15s after her Intro Skill', { toggle: AFTER_INTRO, bonus: { critRate: 10, critDmg: 30 } }),
    own(4, 'Real Fantasy DMG Multiplier +60% for 12s after Acrobatic Trick', {
      toggle: 'After her Skill',
      scale: [{ section: 'forte', scale: 0.6 }],
    }),
    own(5, 'Commedia Improvviso! (Liberation) DMG Multiplier +20%, Heavy Attack +80%', {
      scale: [{ section: 'liberation', scale: 0.2 }, { section: 'normal', labelStart: 'Heavy Attack', scale: 0.8 }],
    }),
    own(6, 'Real Fantasy ignores 60% DEF for 12s after her Liberation', {
      toggle: AFTER_LIBERATION,
      buffs: [{ section: 'forte', defIgnore: 60 }],
    }),
    own(6, 'Reality Recreation: 100% of Real Fantasy Stage 3 per cast (our estimate: 3 in the 12s)', {
      toggle: ['Casts', 6, 3],
      casts: (n) => [{ section: 'forte', labelStart: 'Stage 3', casts: n }],
    }),
  ],
  'carlotta': [
    own(1, 'Crit Rate +12.5% on targets with Deconstruction', { toggle: 'Target has Deconstruction', bonus: { critRate: 12.5 } }),
    own(2, 'Fatal Finale DMG Multiplier +126%', { scale: scaled(1.26, 'Fatal Finale') }),
    own(3, 'Art of Violence and Chromatic Splendor DMG Multipliers +93%', { scale: [{ section: 'skill', scale: 0.93 }] }),
    own(3, 'Kaleidoscope Sparks: 1,032.18% ATK more at the end of her Outro', { hits: [['Kaleidoscope Sparks', 'outro', 1032.18, 1]] }),
    all(4, 'Team Resonance Skill DMG +25% for 30s after her Heavy Attacks', { toggle: 'After a Heavy Attack', stat: 'skillDmg', value: 25 }),
    own(5, 'Imminent Oblivion DMG Multiplier +47%', { scale: scaled(0.47, 'Imminent Oblivion') }),
    own(6, 'Death Knell DMG Multiplier +186.6%', { scale: scaled(1.866, 'Death Knell') }),
  ],
  'brant': [
    own(1, 'DMG +20% per stack after his Intro or a Mid-air flip, up to 3', { toggle: ['Stacks', 3], bonus: (n) => ({ fusionDmg: 20 * n }) }),
    own(2, 'Mid-air Attack and Returned from Ashes Crit Rate +30%', {
      buffs: [{ labelStart: ['Mid-air Attack', 'Returned from Ashes'], critRate: 30 }],
    }),
    own(2, 'The next Resonator\'s Resonance Skill sets off 2 blasts of 440% of his ATK after his Outro', {
      toggle: 'They use their Skill',
      hits: [['The Course is Set! blast', 'basic', 440, 2]],
    }),
    own(3, 'Returned from Ashes DMG Multiplier +42%', { scale: scaled(0.42, 'Returned from Ashes') }),
    own(5, 'Basic Attack DMG +15% for 10s after dealing Basic Attack DMG', { bonus: { basicDmg: 15 } }),
    own(6, 'Mid-air Attack DMG Multiplier +30%, and Returned from Ashes blasts again for 30% of its DMG', {
      scale: [{ labelStart: 'Mid-air Attack', scale: 0.3 }, { labelStart: 'Returned from Ashes', scale: 0.426 }],
    }),
  ],
  'phoebe': [
    own(1, 'Absolution: Dawn of Enlightenment DMG Multiplier +480% instead of +255%', {
      toggle: 'In Absolution',
      scale: [{ section: 'liberation', scale: 2.25 }],
    }),
    own(1, 'Confession: Dawn of Enlightenment DMG Multiplier +90%', {
      toggle: 'In Confession',
      off: true,
      scale: [{ section: 'liberation', scale: 0.9 }],
    }),
    own(2, 'Absolution: Outro Skill DMG Amplified 120% on targets with Spectro Frazzle', {
      toggle: 'In Absolution',
      buffs: [{ section: 'outro', amplify: 120 }],
    }),
    own(3, 'Absolution: Starflash DMG Multiplier +91%', { toggle: 'In Absolution', scale: scaled(0.91, 'Heavy Attack: Starflash') }),
    own(3, 'Confession: Starflash DMG Multiplier +249%', { toggle: 'In Confession', off: true, scale: scaled(2.49, 'Heavy Attack: Starflash') }),
    all(4, 'Target\'s Spectro RES -10% for 30s after her Basic Attacks or Dodge Counters', {
      toggle: 'After her Basic Attack',
      stat: 'resShred',
      element: 'spectroDmg',
      value: 10,
    }),
    own(5, 'Spectro DMG +12% for 15s after her Intro Skill', { toggle: AFTER_INTRO, bonus: { spectroDmg: 12 } }),
    own(6, 'ATK +10% for 20s and one more Starflash per Ring of Mirrors (1 a rotation)', {
      toggle: 'In Absolution or Confession',
      bonus: { atkPct: 10 },
      casts: [{ labelStart: 'Heavy Attack: Starflash', casts: 1 }],
    }),
  ],
  'rover-aero': [
    own(3, 'Aero DMG +15%', { bonus: { aeroDmg: 15 } }),
    own(4, 'Resonance Skill DMG +15% for 5s after Cloudburst Dance', { toggle: 'After Cloudburst Dance', bonus: { skillDmg: 15 } }),
    own(5, 'Omega Storm (Liberation) DMG Multiplier +20%', { scale: [{ section: 'liberation', scale: 0.2 }] }),
    own(6, 'Unbound Flow DMG Multiplier +30%', { scale: scaled(0.3, 'Unbound Flow') }),
  ],
  'cantarella': [
    own(1, 'Graceful Step, Flickering Reverie and Perception Drain DMG Multipliers +50%', {
      scale: scaled(0.5, 'Graceful Step', 'Flickering Reverie', 'Perception Drain'),
    }),
    own(2, 'Jolt DMG Multiplier +245%', { scale: scaled(2.45, 'Jolt') }),
    own(3, 'Flowing Suffocation DMG Multiplier +370%', { scale: scaled(3.7, 'Flowing Suffocation') }),
    own(5, '5 more Dreamweavers (26 instead of 21)', { scale: scaled(5 / 21, 'Diffusion') }),
    own(6, 'Phantom Sting DMG Multiplier +80%', { scale: scaled(0.8, 'Phantom Sting') }),
    own(6, 'Ignores 30% DEF for 10s after her Liberation', { toggle: AFTER_LIBERATION, defIgnore: 30 }),
  ],
  'ciaccona': [
    own(1, 'ATK +35% for 10s after her Basic Attack', { toggle: 'After her Basic Attack', bonus: { atkPct: 35 } }),
    all(2, 'Team Aero DMG +40% during Singer\'s Triple Cadenza', {
      toggle: 'During her Liberation',
      stat: 'aeroDmg',
      element: 'aeroDmg',
      value: 40,
    }),
    own(4, 'Quadruple Downbeat and her Resonance Liberation DMG ignore 45% DEF', {
      buffs: [{ labelStart: 'Quadruple Downbeat', defIgnore: 45 }, { types: ['liberation'], defIgnore: 45 }],
    }),
    own(5, 'Resonance Liberation DMG +40%', { bonus: { libDmg: 40 } }),
    own(6, 'Solo Concert deals 220% ATK more (the text gives no rate, counted once)', {
      toggle: ['Hits', 10, 1],
      unverified: true,
      hits: (n) => [['Solo Concert', 'liberation', 220, n]],
    }),
  ],
  'zani': [
    own(1, 'Spectro DMG +50% for 14s after Targeted Action or Forcible Riposte', { toggle: 'After those skills', bonus: { spectroDmg: 50 } }),
    own(2, 'Crit Rate +20%, Targeted Action and Forcible Riposte DMG Multipliers +80%', {
      bonus: { critRate: 20 },
      scale: scaled(0.8, 'Targeted Action', 'Forcible Riposte'),
    }),
    own(3, 'The Last Stand: 8% ATK more per Blaze consumed in Inferno Mode, up to 1,200%', {
      toggle: ['Blazes consumed', 150, 120],
      buffs: (n) => [{ labelStart: 'The Last Stand', multiplier: flatPoints(8 * n) }],
    }),
    all(4, 'Team ATK +20% for 30s after her Intro Skill', { toggle: AFTER_INTRO, stat: 'atkPct', value: 20 }),
    own(5, 'Rekindle DMG Multiplier +120%', { scale: scaled(1.2, 'Rekindle') }),
    own(6, 'Heavy Slash DMG Multipliers +40%', { scale: scaled(0.4, 'Heavy Slash') }),
    own(6, 'Nightfall\'s multiplier per Blaze is 40% higher (the text could also mean 40% ATK more per Blaze)', {
      toggle: ['Blaze per Nightfall', 40],
      unverified: true,
      buffs: (n) => [{ labelStart: 'Heavy Slash - Nightfall', multiplier: BLAZE.map((points) => points * n * 0.4) }],
    }),
  ],
  'lupa': [
    own(1, 'Crit Rate +20% for 10s after her Liberation', { toggle: AFTER_LIBERATION, bonus: { critRate: 20 } }),
    all(2, 'Team Fusion DMG +20% per stack from her Liberation, Wolf\'s Gnawing, Wolf\'s Claw or Firestrike, up to 2', {
      toggle: ['Stacks', 2],
      stat: 'fusionDmg',
      element: 'fusionDmg',
      value: (n) => 20 * n,
    }),
    own(3, 'Nowhere to Run! DMG Multiplier +100%', { scale: scaled(1, 'Nowhere to Run!') }),
    own(4, 'Dance With the Wolf: Climax DMG Multiplier +125%', { scale: scaled(1.25, 'Dance With the Wolf: Climax') }),
    own(5, 'Resonance Liberation DMG +15% for 10s after her Intro Skill', { toggle: AFTER_INTRO, bonus: { libDmg: 15 } }),
    own(6, 'Climax, Fire-Kissed Glory and Nowhere to Run! ignore 30% DEF', {
      buffs: [{ labelStart: ['Dance With the Wolf', 'Nowhere to Run!'], defIgnore: 30 }, { section: 'liberation', labelStart: 'Skill', defIgnore: 30 }],
    }),
    own(6, 'Dance With the Wolf is always Climax (1 a rotation)', {
      casts: [{ labelStart: 'Dance With the Wolf: Climax', casts: 1 }, { labelStart: 'Dance With the Wolf DMG', casts: -1 }],
    }),
  ],
  'phrolova': [
    own(1, 'Movement of Fate and Finality and Murmurs in a Haunting Dream DMG Multipliers +80%', {
      scale: scaled(0.8, 'Movement of Fate', 'Murmurs in a Haunting Dream'),
    }),
    own(2, 'Scarlet Coda DMG Multiplier +75% (its Aftersound part too, counted above)', { scale: scaled(0.75, 'Scarlet Coda') }),
    own(3, 'Echo Skill DMG Amplified 80%', { amplify: { echo: 80 } }),
    all(4, 'Team DMG Bonus +20% for 30s after her Echo Skill', { toggle: 'After her Echo Skill', stat: 'elementDmg', value: 20 }),
    own(6, 'Enhanced Attack - Hecate DMG Multiplier +24%', { scale: scaled(0.24, 'Enhanced Attack - Hecate') }),
    own(6, 'Apparition of Beyond: 216.42% ATK during Movement and Murmurs (1 each)', {
      hits: [['Apparition of Beyond - Hecate', 'echo', 216.42, 2]],
    }),
    own(6, 'Havoc DMG +60% in Maestro while on the field (Hecate\'s attacks)', {
      toggle: 'On the field in Maestro',
      buffs: [{ labelStart: ['Basic Attack - Hecate', 'Enhanced Attack - Hecate'], dmgBonus: 60 }],
    }),
    own(6, 'Targets take 40% more DMG from Hecate while she is off the field in Maestro (instead of the 60%)', {
      toggle: 'Off the field in Maestro',
      off: true,
      buffs: [{ labelStart: ['Basic Attack - Hecate', 'Enhanced Attack - Hecate'], taken: 40 }],
    }),
  ],
  'cartethyia': [
    own(1, 'Fleurdelys\'s Crit DMG +25% per 30 Conviction, up to 4, until Blade of Howling Squall', {
      toggle: ['Stacks', 4],
      buffs: (n) => [{ section: 'forte', critDmg: 25 * n }, { section: 'liberation', critDmg: 25 * n }],
    }),
    own(2, 'Cartethyia\'s Basic, Heavy, Dodge Counter and Intro DMG Multipliers +50%, Mid-air Attack +200%', {
      scale: [
        { section: 'normal', labelStart: ['Stage', 'Heavy Attack', 'Dodge Counter'], scale: 0.5 },
        { section: 'intro', scale: 0.5 },
        { section: 'normal', labelStart: 'Mid-air Attack', scale: 2 },
      ],
    }),
    own(3, 'Blade of Howling Squall DMG Multiplier +100%', { scale: scaled(1, 'Blade of Howling Squall') }),
    all(4, 'Team DMG Bonus +20% for 20s after the team inflicts a Negative Status', {
      toggle: 'After a Negative Status',
      stat: 'elementDmg',
      value: 20,
    }),
    own(6, 'Targets take 40% more DMG from Fleurdelys', { buffs: [{ section: 'forte', taken: 40 }, { section: 'liberation', taken: 40 }] }),
  ],
  'augusta': [
    own(1, 'Crit DMG +15% per Crown of Wills, up to 2 (4 at Sequence 6)', { toggle: ['Crown of Wills', 4, 2], bonus: (n) => ({ critDmg: 15 * n }) }),
    own(1, 'One more Crown of Wills: Electro DMG +15% per stack past the first', {
      toggle: ['Stacks past the first', 3, 1],
      bonus: (n) => ({ electroDmg: 15 * n }),
    }),
    own(2, 'Crit Rate +20% per Crown of Wills, up to 2 (4 at Sequence 6)', { toggle: ['Crown of Wills', 4, 2], bonus: (n) => ({ critRate: 20 * n }) }),
    own(2, 'Crit DMG +2% per 1% Crit Rate over 100%, up to 100%', {
      fromStats: [{ to: 'critDmg', stat: 'critRate', above: 100, upTo: 150, per: 2 }],
    }),
    own(3, 'Thunderoar, Undying Sunlight: Plunge and Sublime is the Sun DMG Multipliers +25%', {
      scale: scaled(
        0.25,
        'Heavy Attack - Thunderoar',
        'Dodge Counter - Thunderoar',
        'Resonance Skill - Undying Sunlight: Plunge',
        'Sublime is the Sun',
      ),
    }),
    all(4, 'Team ATK +20% for 30s after her Intro Skill', { toggle: AFTER_INTRO, stat: 'atkPct', value: 20 }),
    own(6, 'Crit DMG +2% per 1% Crit Rate over 150%, up to 50% (set her Crown of Wills stacks to 4)', {
      fromStats: [{ to: 'critDmg', stat: 'critRate', above: 150, upTo: 175, per: 2 }],
    }),
    own(6, 'Thunder Rage: 2 hits of 100% ATK per Spinslash and Uppercut (1 cast each)', { hits: [['Thunder Rage', 'heavy', 100, 4]] }),
  ],
  'iuno': [
    own(1, 'ATK +40% in Lunar Cycle', { toggle: 'In Lunar Cycle', bonus: { atkPct: 40 } }),
    all(2, 'All DMG Amplified 40% for Resonators with 10 Blessing of the Wan Light', {
      toggle: 'With 10 stacks',
      off: (receiverId) => !gainsShields(receiverId),
      ownOn: true,
      stat: 'amplify:all',
      value: 40,
    }),
    own(3, 'Moonbow attacks and Arc Beyond the Edge DMG Amplified 65% in Lunar Cycle', {
      toggle: 'In Lunar Cycle',
      buffs: [{ labelStart: ['Moonbow - ', 'Enhanced Moonbow', 'Arc Beyond the Edge', 'Enhanced Arc Beyond the Edge'], amplify: 65 }],
    }),
    own(5, 'Resonance Liberation DMG +20%', { bonus: { libDmg: 20 } }),
    own(6, 'Absolute Fullness DMG Multiplier +1,600%', { scale: scaled(16, 'Absolute Fullness') }),
  ],
  'buling': [
    own(1, 'Flashing Thunder Spell - Harmony Crit Rate +20%', { buffs: [{ labelStart: 'Flashing Thunder Spell - Harmony', critRate: 20 }] }),
    all(6, 'Heaven, Earth, Mind also gives the active Resonator Resonance Skill DMG +50%', {
      toggle: 'In Heaven, Earth, Mind',
      stat: 'skillDmg',
      value: 50,
    }),
  ],
  'galbrena': [
    own(1, 'Seraphic Execution, Flamewing Verdict, Hellsent Barrage and Ravage Crit DMG +2% per Afterflame, up to 80%', {
      toggle: ['Afterflame', 40, 24],
      buffs: (n) => [{ labelStart: [...GALBRENA_DEMON, 'Resonance Skill - Ravage'], critDmg: 2 * n }],
    }),
    own(3, 'Hellfire Absolution DMG Multiplier +130%', { scale: [{ section: 'liberation', scale: 1.3 }] }),
    all(4, 'Team DMG Bonus +20% for 20s after the team casts an Echo Skill', { toggle: 'After an Echo Skill', stat: 'elementDmg', value: 20 }),
    own(5, 'Encroach, Ascent of Malice and Ravage DMG Multipliers +150%', {
      scale: scaled(1.5, 'Resonance Skill - Encroach', 'Resonance Skill - Ascent of Malice', 'Resonance Skill - Ravage'),
    }),
    own(6, 'Seraphic Execution, Flamewing Verdict and Hellsent Barrage DMG Multipliers +60% more', {
      toggle: 'In Eternal Hypostasis',
      scale: scaled(0.6, ...GALBRENA_DEMON),
    }),
    own(6, 'Those attacks and Ravage Amplified 0.875% per Afterflame, up to 35%', {
      toggle: ['Afterflame', 40, 24],
      buffs: (n) => [{ labelStart: [...GALBRENA_DEMON, 'Resonance Skill - Ravage'], amplify: 0.875 * n }],
    }),
  ],
  'chisa': [
    own(1, 'ATK +30% for 15s after inflicting Unseen Snare', { toggle: 'After Unseen Snare', bonus: { atkPct: 30 } }),
    own(2, 'Ignores 10% Havoc RES', { resShred: 10 }),
    all(2, 'DMG Bonus +50% for Resonators with Thread of Bane', {
      toggle: 'With Thread of Bane',
      off: (receiverId, _, team) => !dealsStatus(receiverId) && !inflictsNegativeStatus(receiverId, team),
      ownOn: true,
      stat: 'elementDmg',
      value: 50,
    }),
    own(3, 'Sawring - Blitz, Chainsaw Mode - Dodge Counter and Sawring - Eradication DMG Multipliers +120%', {
      scale: scaled(1.2, 'Sawring - Blitz', 'Chainsaw Mode - Dodge Counter', 'Sawring - Eradication'),
    }),
    own(3, 'The multiplier from Ring of Chainsaw is 120% higher', {
      toggle: ['Points consumed', 100],
      buffs: (n) => [{ labelStart: 'Sawring - Eradication', multiplier: RING_OF_CHAINSAW.map((points) => points * n * 1.2) }],
    }),
    own(5, 'Moment of Nihility (Liberation) DMG +100%', { buffs: [{ section: 'liberation', dmgBonus: 100 }] }),
    own(6, 'Targets with Unseen Snare - Finality take 40% more DMG from her', {
      toggle: 'Target has Unseen Snare - Finality',
      buffs: [{ taken: 40 }],
    }),
  ],
  'qiuyuan': [
    own(1, 'Crit Rate +20%', { bonus: { critRate: 20 } }),
    all(2, 'Bamboo\'s Shade: team Echo Skill DMG Amplified 30%', { toggle: 'In Bamboo\'s Shade', stat: 'amplify:echo', value: 30 }),
    own(3, 'Sundering Strike (Liberation) DMG Multiplier +500%; To Teach, To Save and To Sacrifice +600%', {
      scale: [
        { section: 'liberation', scale: 5 },
        ...scaled(6, 'Thus Spoke the Blade: To Teach', 'Thus Spoke the Blade: To Save', 'Thus Spoke the Blade: To Sacrifice'),
      ],
    }),
    own(3, 'Straw Cape in Drizzly Rain and the Outro after it, which replaces his usual one: 500% ATK each', {
      toggle: 'Straw Cape cast',
      casts: [{ section: 'outro', casts: -1 }],
      hits: [['Straw Cape in Drizzly Rain', 'echo', 500, 1], ['Sheath Fallen, New Shoots Revealed', 'echo', 500, 1]],
    }),
    own(4, 'ATK +20%', { bonus: { atkPct: 20 } }),
    own(5, 'Ignores 15% DEF', { defIgnore: 15 }),
    own(6, '600% ATK on leaving Inksplash of Mind', { hits: [['Inksplash of Mind ends', 'echo', 600, 1]] }),
    own(6, 'Crit DMG +100% for 6s after Straw Cape (To Teach, To Save, To Sacrifice)', {
      toggle: 'After Straw Cape',
      buffs: [{ labelStart: 'Thus Spoke the Blade: To', critDmg: 100 }],
    }),
  ],
  'lynae': [
    own(1, 'Polychrome Leap DMG Multiplier +120%', { scale: scaled(1.2, 'Basic Attack - Polychrome Leap') }),
    own(2, 'All DMG Amplified 25%', { amplify: { all: 25 } }),
    others(2, 'All DMG Amplified 25% for 14s for the incoming Resonator', { toggle: 'After her Outro', incoming: true, stat: 'amplify:all', value: 25 }),
    own(3, 'Visual Impact and Iridescent Splash DMG Multipliers +90%', {
      scale: scaled(0.9, 'Basic Attack - Visual Impact', 'Basic Attack - Iridescent Splash'),
    }),
    own(3, 'Additive Color Spectro DMG +55% per Premixed Hue, up to 25 (one a second at 120+ Lumiflow; our estimate: 10)', {
      toggle: ['Premixed Hue', 25, 10],
      buffs: (n) => [{ labelStart: 'Additive Color', dmgBonus: 55 * n }],
    }),
    own(4, 'ATK +20%', { bonus: { atkPct: 20 } }),
    own(5, 'Prismatic Overblast DMG Multiplier +70%', { scale: scaled(0.7, 'Prismatic Overblast') }),
    own(6, 'Targets take 30% more DMG from Iridescent Splash and Visual Impact per Color of Soul, up to 3', {
      toggle: ['Color of Soul', 3],
      buffs: (n) => [{ labelStart: ['Basic Attack - Iridescent Splash', 'Basic Attack - Visual Impact'], taken: 30 * n }],
    }),
  ],
  'mornye': [
    own(2, 'Crit DMG +0.2% per 1% Energy Regen above 100%, up to 32%, on targets with Interfered Marker', {
      toggle: 'Target has Interfered Marker',
      fromStats: [{ to: 'critDmg', ...perEr(0.2) }],
    }),
    {
      sequence: 2,
      label: 'Crit DMG from her Energy Regen (32% at 260%) on targets with Interfered Marker',
      team: (id) => ({
        ...teamBuff(id, { sequence: 2, label: '' }, { toggle: 'Target has Interfered Marker', stat: 'critDmg', value: 0 }),
        value: (c) => (c.setting === false ? 0 : aboveEr(c, 0.2, 32)),
      }),
    },
    own(5, 'Critical Protocol DMG Multiplier +40%, Particle Jet +160%', {
      scale: [{ section: 'liberation', scale: 0.4 }, ...scaled(1.6, 'Tune Rupture Response - Particle Jet')],
    }),
    own(6, 'Critical Protocol DMG +400%', { buffs: [{ section: 'liberation', dmgBonus: 400 }] }),
  ],
  'luuk-herssen': [
    own(1, 'Mid-air Attack DMG +150% (Gavel of Earthshaker too)', {
      buffs: [{ labelStart: ['Mid-air Attack', 'Gavel of Earthshaker'], dmgBonus: 150 }],
    }),
    own(2, 'Rewritten in Winter\'s Margins (Liberation) DMG Multiplier +60%', { scale: [{ section: 'liberation', scale: 0.6 }] }),
    own(3, 'Aureole of Execution, Gavel of Earthshaker and Ichor Deposit DMG Multipliers +136%', {
      toggle: 'In Aureate Judge',
      scale: scaled(1.36, 'Aureole of Execution', 'Gavel of Earthshaker', 'Ichor Deposit'),
    }),
    all(4, 'Team DMG +20% for 20s after a Tune Break', { toggle: 'After a Tune Break', stat: 'elementDmg', value: 20 }),
    own(5, 'Intro and Outro Skill DMG +80%, Golden Reflux DMG Multiplier +50%', {
      buffs: [{ section: 'intro', dmgBonus: 80 }, { section: 'outro', dmgBonus: 80 }],
      scale: scaled(0.5, 'Golden Reflux'),
    }),
    own(6, 'Aureole of Execution, Ichor Deposit and Gavel of Earthshaker DMG +30% for 25s after a Tune Break', {
      toggle: 'After a Tune Break',
      buffs: [{ labelStart: ['Aureole of Execution', 'Ichor Deposit', 'Gavel of Earthshaker'], dmgBonus: 30 }],
    }),
    own(6, 'Liberation DMG +40% per Endnotes on the Endgame, up to 3', {
      toggle: ['Endnotes', 3],
      buffs: (n) => [{ section: 'liberation', dmgBonus: 40 * n }],
    }),
  ],
  'aemeath': [
    own(1, 'Heavy Attack - Aemeath and Mech Crit DMG +300% in Instant Response', {
      toggle: 'In Instant Response',
      buffs: [{ labelStart: ['Heavy Attack - Aemeath', 'Heavy Attack - Mech'], critDmg: 300 }],
    }),
    own(2, 'Seraphic Duet DMG Multipliers +100%', { scale: scaled(1, 'Seraphic Duet') }),
    own(3, 'Heavenfall Edict: Finale DMG Multiplier +100%, Overdrive +40%', {
      scale: [...scaled(1, 'Heavenfall Edict: Finale'), ...scaled(0.4, 'Heavenfall Edict: Overdrive')],
    }),
    own(3, 'Between the Stars: Crit DMG +60% and Finale DMG Amplified 25% once the team inflicts her mode\'s status', {
      toggle: 'After Tune Rupture or Fusion Burst',
      bonus: { critDmg: 60 },
      buffs: [{ labelStart: 'Heavenfall Edict: Finale', amplify: 25 }],
    }),
    all(4, 'Team DMG Bonus +20% for 30s after her Intro, Sync Strike or Seraphic Duet', {
      toggle: 'After those skills',
      stat: 'elementDmg',
      value: 20,
    }),
    own(6, 'Targets take 40% more Resonance Liberation DMG from her', { buffs: [{ types: ['liberation'], taken: 40 }] }),
  ],
  'sigrika': [
    own(1, 'Elucidated, Decipher, BIG BOOMY BOOM! and Soliskin to the Aid DMG Multipliers +70%', {
      scale: scaled(0.7, 'Basic Attack - Elucidated', 'Dodge Counter - Decipher', 'BIG BOOMY BOOM!', 'Soliskin to the Aid'),
    }),
    own(2, 'Learn My True Name DMG Multiplier +120%', { scale: scaled(1.2, 'Forte Circuit - Learn My True Name') }),
    own(3, 'Innate Gift? stacks to 4 and stays: 60% more Amplified on Learn My True Name, 45% more on the Runic attacks', {
      toggle: '4 stacks kept',
      buffs: [{ labelStart: 'Forte Circuit - Learn My True Name', amplify: 60 }, { labelStart: 'Runic', amplify: 45 }],
    }),
    all(4, 'Team ATK +20% for 20s after the team casts an Echo Skill', { toggle: 'After an Echo Skill', stat: 'atkPct', value: 20 }),
    own(5, 'Where Trust Leads Me! (Liberation) DMG Multiplier +30%', { scale: [{ section: 'liberation', scale: 0.3 }] }),
    own(6, 'Targets take 30% more DMG from her', { buffs: [{ taken: 30 }] }),
    own(6, 'Runic attacks and Learn My True Name: Amplified 15% and 7.5% DEF ignored per Innate Gift?, up to 4', {
      toggle: ['Innate Gift?', 4],
      buffs: (n) => [{ labelStart: ['Runic', 'Forte Circuit - Learn My True Name'], amplify: 15 * n, defIgnore: 7.5 * n }],
    }),
  ],
  'denia': [
    own(1, 'Crit DMG +30%', { bonus: { critDmg: 30 } }),
    all(2, 'Fusion DMG +50% for 15s for Resonators inflicting Fusion Burst (Resonance Mode - Fusion Burst)', {
      toggle: 'After inflicting Fusion Burst',
      off: true,
      stat: 'fusionDmg',
      element: 'fusionDmg',
      value: 50,
    }),
    own(2, 'Ignores 1% Fusion RES per Degenerate Voidmatter, up to 10 (Resonance Mode - Fusion Burst)', {
      toggle: ['Stacks', 10],
      off: true,
      resShred: (n) => n,
    }),
    own(2, 'Banish - Breakdown Form DMG Multiplier +40%', { scale: scaled(0.4, 'Banish - Breakdown Form') }),
    own(3, 'Final Act - Breakdown Form DMG Multiplier +80%', { scale: scaled(0.8, 'Final Act - Breakdown Form') }),
    own(3, 'Banish - Breakdown Form Stage 2: +150% per Dark Core for 2 more', {
      toggle: ['Dark Cores past 3', 2],
      scale: (n) => scaled(1.5 * n, 'Banish - Breakdown Form Stage 2'),
    }),
    own(3, 'Stagecraft Form Stage 4 DMG Multiplier +1,200% for all 5 Dark Cores, as Resonance Liberation DMG', {
      toggle: 'With 5 Dark Cores',
      scale: scaled(12, 'Basic Attack - Stagecraft Form Stage 4'),
      retype: [{ labelStart: 'Basic Attack - Stagecraft Form Stage 4', to: 'liberation' }],
    }),
    own(3, 'Phantom Bubble instead of Stage 4: +1,200% for all 5 Dark Cores, as Resonance Liberation DMG', {
      toggle: 'Dark Cores on Phantom Bubble',
      off: true,
      scale: scaled(12, 'Phantom Bubble'),
      retype: [{ labelStart: 'Phantom Bubble', to: 'liberation' }],
    }),
    own(4, 'Erosion Field hits every 3s instead of 4s', { casts: [{ labelStart: 'Erosion Field', casts: 7 / 3 }] }),
    own(5, 'Final Act - Stagecraft Form DMG +100%', { buffs: [{ labelStart: 'Final Act - Stagecraft Form', dmgBonus: 100 }] }),
    own(6, 'ATK +60% and Fusion DMG +60% in Entropy Shift', { toggle: 'In Entropy Shift', bonus: { atkPct: 60, fusionDmg: 60 } }),
  ],
  'rebecca': [
    own(1, 'Basic Attack, Heavy Attack - Huntress, Tactical Dodge and Dodge Counter DMG Multipliers +50%', {
      scale: scaled(0.5, 'Basic Attack - ', 'Heavy Attack - Huntress', 'Tactical Dodge - ', 'Dodge Counter - '),
    }),
    all(2, 'Team DMG Bonus +20% for 30s after her Intro Skill or Liberation', {
      toggle: 'After her Intro or Liberation',
      stat: 'elementDmg',
      value: 20,
    }),
    all(2, 'All DMG Amplified 15% for 30s for Resonators inflicting Hack - Shifting', {
      toggle: 'After Hack - Shifting',
      off: (receiverId) => !shiftsHack(receiverId),
      ownOn: true,
      stat: 'amplify:all',
      value: 15,
    }),
    own(3, 'Party \'til Dawn! and BOOM! Fireworks! DMG Multipliers +60%', { scale: [{ section: 'liberation', scale: 0.6 }] }),
    own(4, 'A Girl Gets What She Wants! gives 60% more: Crit DMG +18% and 9% DEF ignored', {
      toggle: 'With 120 Hot Hand',
      bonus: { critDmg: 18 },
      defIgnore: 9,
    }),
    own(5, 'Basic Attack DMG +20% for 8s after inflicting Hack - Shifting', { toggle: 'After Hack - Shifting', bonus: { basicDmg: 20 } }),
    own(6, 'Her Basic Attack DMG Bonus is 40% higher', { buffs: [{ types: ['basic'], dmgBonus: { stat: 'basicDmg', upTo: 1000, per: 0.4 } }] }),
    own(6, 'Rat-tat-tat! and Bang-bang-bang! add 900% ATK (1 cast each)', { hits: [['Rat-tat-tat! / Bang-bang-bang! extra hit', 'basic', 900, 2]] }),
  ],
  'lucilla': [
    own(1, 'Crit Rate +20% for 10s after Spotlight', { toggle: 'After Spotlight', bonus: { critRate: 20 } }),
    all(2, 'Echo Skill DMG +40% for the team (Resonance Mode - Echo)', {
      toggle: 'Echo mode, after her Liberation',
      off: (receiverId) => !dealsEchoSkillDmg(receiverId),
      stat: 'echoDmg',
      value: 40,
    }),
    own(3, 'Letting It Go DMG Multiplier +100%', { scale: scaled(1, 'Letting It Go') }),
    own(4, 'ATK +10% per Oblivion for 6s, up to 3', { toggle: ['Stacks', 3], bonus: (n) => ({ atkPct: 10 * n }) }),
    own(5, 'Oblivion DMG Multiplier +50%', { scale: scaled(0.5, 'Oblivion') }),
    own(6, 'Letting It Go DMG +200% per Remembrance, up to 3', {
      toggle: ['Remembrance', 3],
      buffs: (n) => [{ labelStart: 'Letting It Go', dmgBonus: 200 * n }],
    }),
  ],
  'lucy': [
    own(1, 'ATK +20% for 14s after her Intro Skill', { toggle: AFTER_INTRO, bonus: { atkPct: 20 } }),
    own(2, 'Pulse Interference adds 450% ATK as Heavy Attack DMG (1 cast)', { hits: [['Pulse Interference extra hit', 'heavy', 450, 1]] }),
    own(2, 'SQL: Multithreading DMG Multiplier +560% instead of +270%', {
      toggle: 'SQL consumed',
      scale: scaled(2.9, 'Heavy Attack - Multithreading'),
    }),
    own(3, 'Override DMG Multiplier +50% and Crit DMG +100%, Cripple Movement and Data Crash +65%', {
      scale: [
        ...scaled(0.5, 'Resonance Liberation - '),
        ...scaled(0.65, 'Spoofing Program: Cripple Movement', 'Hack Response - Data Crash'),
      ],
      buffs: [{ labelStart: 'Resonance Liberation - ', critDmg: 100 }],
    }),
    all(4, 'Team DMG Bonus +20% for 20s after inflicting Hack - Shifting', { toggle: 'After Hack - Shifting', stat: 'elementDmg', value: 20 }),
    own(6, 'Targets with Hack take 40% more Heavy Attack DMG and 60% more Hack DMG from her', {
      toggle: 'Target has Hack',
      buffs: [{ types: ['heavy'], taken: 40 }, { types: ['hack'], taken: 60 }],
    }),
  ],
  'hiyuki': [
    own(1, 'Foreclaimed Self Normal Attack DMG Multipliers +120%', {
      scale: scaled(
        1.2,
        'Basic Attack - Foreclaimed Self',
        'Heavy Attack - Foreclaimed Self',
        'Mid-air Attack - Foreclaimed Self',
        'Mid-air Plunging Attack - Foreclaimed Self',
        'Dodge Counter - Foreclaimed Self',
      ),
    }),
    own(2, 'Iai DMG Multiplier +125%', { scale: scaled(1.25, 'Basic Attack - Iai') }),
    own(3, 'Frost Splinter and Bitterfrost DMG Multipliers +160%', { scale: scaled(1.6, 'Heavy Attack - Frost Splinter', 'Heavy Attack - Bitterfrost') }),
    all(4, 'Team DMG +20% for 30s after her Resonance Skill', { toggle: 'After her Skill', stat: 'elementDmg', value: 20 }),
    own(5, 'Resonance Skill - Present Self, Jade Cleave and Petalfall DMG Multipliers +80%', {
      scale: scaled(0.8, 'Resonance Skill - Present Self', 'Frostblight'),
    }),
    own(6, 'Foreclaiming (both Liberations) Crit DMG +500%', { buffs: [{ labelStart: 'Foreclaiming', critDmg: 500 }] }),
    own(6, 'Crit DMG +40% at 2 stacks of Snow Rust', { toggle: '2 Snow Rust', bonus: { critDmg: 40 } }),
  ],
  'rover-electro': [
    own(3, 'Overshock DMG Multiplier +20%', { scale: scaled(0.2, 'Overshock') }),
    own(4, 'Ultimate Tactics (Liberation) DMG Multiplier +20%', { scale: [{ section: 'liberation', scale: 0.2 }] }),
    own(5, 'Crit DMG +20% in Apex Resonance', { toggle: 'In Apex Resonance', bonus: { critDmg: 20 } }),
    own(6, 'Thrum of All Sounds and Thunder Bane DMG Multipliers +20%', { scale: scaled(0.2, 'Thrum of All Sounds', 'Thunder Bane') }),
  ],
  'yangyang-xuanling': [
    own(1, 'Unfaltering: 337.98% ATK per Sword Stance Flow (2 casts)', {
      hits: [['Shadow of Xuanling: Unfaltering', 'heavy', 337.98, 2]],
    }),
    own(2, 'Azure and Feather Heavy Attacks, Feather Fall and Havoc in Bloom DMG +100%', {
      buffs: [{ labelStart: XUANLING_FEATHER, dmgBonus: 100 }],
    }),
    own(3, 'Hush of a Thousand Voices DMG Amplified 175%', { buffs: [{ labelStart: 'Hush of a Thousand Voices', amplify: 175 }] }),
    all(4, 'Team ATK +20% for 20s after her Intro or Sword Stance skills', { toggle: 'After those skills', stat: 'atkPct', value: 20 }),
    own(6, 'Targets take 40% more Heavy Attack DMG from her with Voice Flux', {
      toggle: 'With Voice Flux',
      buffs: [{ types: ['heavy'], taken: 40 }],
    }),
    own(6, 'Still as Withered Wood: 337.98% ATK that always crits, up to 5 times', {
      toggle: ['Hits', 5],
      hits: (n) => [[HAVOC_IN_WITHERED_WOOD, 'heavy', 337.98, n]],
      buffs: [{ section: 'sequence', labelStart: HAVOC_IN_WITHERED_WOOD, critRate: 100 }],
    }),
  ],
  'suisui': [
    all(2, 'Crit DMG +50% for 30s in the Ceaseless Landscape after inflicting a Negative Status or consuming Havoc Bane', {
      toggle: 'After a Negative Status',
      off: (receiverId, _, team) => !setsOffSuisuiCrit(receiverId, team) && !dealsStatus(receiverId),
      ownOn: true,
      stat: 'critDmg',
      value: 50,
    }),
    own(5, 'Drizzle Stance Basic and Heavy Attack DMG Multipliers +100%', {
      scale: scaled(1, 'Basic Attack - Drizzle Stance', 'Heavy Attack - Drizzle Stance'),
    }),
    own(6, 'Tinkling Jade (Intro) and Awakening Spring Crit DMG +500%', {
      buffs: [{ section: 'intro', critDmg: 500 }, { labelStart: 'Awakening Spring', critDmg: 500 }],
    }),
  ],
  'qingxiao': [
    own(1, 'Crit Rate +16%', { bonus: { critRate: 16 } }),
    own(1, 'Juque Perdition: 400% ATK, taken 4% higher per Exorcising Seal it removes (25: x2)', {
      hits: [[JUQUE, 'basic', 400, 1]],
      buffs: [{ section: 'sequence', labelStart: JUQUE, taken: 100 }],
    }),
    own(2, 'Heavy Attack - Stringblade DMG Multiplier +40%', { scale: scaled(0.4, 'Heavy Attack - Stringblade') }),
    own(3, 'Billows Beneath Heaven (Liberation) Crit DMG +100%', { buffs: [{ section: 'liberation', critDmg: 100 }] }),
    own(3, 'World in Chorus: Heaven\'s Reckoning DMG Multiplier +3% per Mindlock on the target, up to 25', {
      toggle: ['Mindlock stacks', 25, 13],
      scale: (n) => scaled(0.03 * n, 'Heaven\'s Reckoning'),
    }),
    all(4, 'ATK +20% for 8s for Resonators inflicting Tune Strain - Shifting', {
      toggle: 'After Tune Strain - Shifting',
      off: (receiverId) => !shiftsTuneStrain(receiverId),
      ownOn: true,
      stat: 'atkPct',
      value: 20,
    }),
    own(5, 'Severing Note: Judgement DMG Multiplier +100%', { scale: scaled(1, 'Severing Note: Judgement') }),
    own(6, 'Targets take 40% more DMG from Stringblade Heavy Attack, Heaven\'s Reckoning and her Liberation', {
      buffs: [{ labelStart: ['Heavy Attack - Stringblade', 'Heaven\'s Reckoning'], taken: 40 }, { section: 'liberation', taken: 40 }],
    }),
    own(6, 'Juque Perdition: 40% more taken, and Amplified and DMG Bonus 2% each per Mindlock, +5% more for the first 7', {
      toggle: ['Mindlock stacks', 25, 13],
      buffs: (n) => {
        const perStack = 2 * n + 5 * Math.min(7, n)
        return [{ section: 'sequence', labelStart: JUQUE, taken: 40, amplify: perStack, dmgBonus: perStack }]
      },
    }),
  ],
  'hsin': [
    own(1, 'Manifold Unison Intro Skills DMG Multiplier +15% (Resonance Mode - Unison)', {
      scale: scaled(0.15, 'Intro Skill - Answering Form: Manifold Unison', 'Intro Skill - Illumining Form: Manifold Unison'),
    }),
    own(1, 'Manifold Unison Intro Skills DMG Multiplier +10% per Unison Boon, up to 4', {
      toggle: ['Unison Boon stacks', 4, 2],
      scale: (n) => scaled(0.1 * n, 'Intro Skill - Answering Form: Manifold Unison', 'Intro Skill - Illumining Form: Manifold Unison'),
    }),
    own(2, 'Realm Wanderer, Realm Protector, Beholding and Stilling All Horizons DMG Multipliers +60%', {
      scale: scaled(
        0.6,
        'Heavy Attack - Answering Form: Realm',
        'Heavy Attack - Illumining Form: Beholding All Horizons',
        'Heavy Attack - Illumining Form: Stilling All Horizons',
      ),
    }),
    own(3, 'Pillars Across Heaven DMG Multiplier +70%', { scale: scaled(0.7, 'Pillars Across Heaven') }),
    own(3, 'Pillars Across Heaven Crit DMG +20% (Resonance Mode - Unison)', {
      toggle: 'Unison mode',
      buffs: [{ labelStart: 'Pillars Across Heaven', critDmg: 20 }],
    }),
    own(3, 'Pillars Across Heaven Crit DMG +15% per Unison Boon, up to 4', {
      toggle: ['Unison Boon stacks', 4, 2],
      buffs: (n) => [{ labelStart: 'Pillars Across Heaven', critDmg: 15 * n }],
    }),
    all(4, 'Team DMG Bonus +20% for 30s after Electro Flare, Electro Rage, Unison or Unison Response', {
      toggle: 'After one of those',
      stat: 'elementDmg',
      value: 20,
    }),
    own(6, 'Targets take 40% more Resonance Skill DMG from her, which ignores 20% DEF', { buffs: [{ types: ['skill'], taken: 40, defIgnore: 20 }] }),
  ],
  'jingran': [
    own(1, 'Encroaching Yin, Netherworld Traverse, Scorching Yang and Afterlife\'s Guide DMG Multipliers +80%', {
      scale: [{ section: 'skill', scale: 0.8 }],
    }),
    own(2, 'Soul Raid and Stardome Meander DMG Multipliers +46%', {
      scale: scaled(0.46, 'Heavy Attack - Soul Raid', 'Heavy Attack - Stardome Meander'),
    }),
    own(2, 'Fire of Life\'s multiplier increase is 46% higher', {
      toggle: 'In Yinghuo, with Fire of Life',
      buffs: [
        { labelStart: 'Heavy Attack - Soul Raid', multiplier: fireOfLife(SOUL_RAID) },
        { labelStart: 'Heavy Attack - Stardome Meander', multiplier: fireOfLife(STARDOME) },
      ],
    }),
    own(2, 'Netherworld\'s Boon: Soul Raid and Stardome Meander Amplified 180% for 4s (our estimate: 2 of the rotation\'s 4 casts)', {
      toggle: ['Casts boosted (of 4)', 4, 2],
      buffs: (n) => [{ labelStart: ['Heavy Attack - Soul Raid', 'Heavy Attack - Stardome Meander'], amplify: 45 * n }],
    }),
    own(3, 'Yin-Yang Everflow: 14 more ATK per 1,000 Max HP (50 in all), up to 2,500 in all, for 15s after his Liberation', {
      toggle: AFTER_LIBERATION,
      fromStats: [{ to: 'atk', stat: 'hp', upTo: 50000, per: 0.014 }],
    }),
    all(4, 'Team DMG Bonus +20% for 30s after a teammate gains a Shield', { toggle: 'After a Shield', stat: 'elementDmg', value: 20 }),
    own(6, 'Targets take 40% more Heavy Attack DMG from him', { buffs: [{ types: ['heavy'], taken: 40 }] }),
    own(6, 'Chimei Wangliang DMG Multiplier +80%, and up to 8 more of them in Yinghuo', {
      toggle: ['More Chimei Wangliang', 8],
      scale: scaled(0.8, 'Chimei Wangliang'),
      casts: (n) => [{ labelStart: 'Chimei Wangliang', casts: n }],
    }),
  ],
  'suoming': [
    own(1, 'Intro Skill DMG Multipliers +60%', { scale: [{ section: 'intro', scale: 0.6 }] }),
    own(2, 'Crit DMG +40%', { bonus: { critDmg: 40 } }),
    others(2, 'Crit DMG +10% for the incoming Resonator', { toggle: 'After her Outro', incoming: true, stat: 'critDmg', value: 10 }),
    {
      sequence: 2,
      label: 'Crit DMG +6% per Unison Boon for the incoming Resonator, up to 4 (9% with her Sequence 6)',
      team: (id) => ({
        ...teamBuff(id, { sequence: 2, label: '' }, { ...PER_BOON, stat: 'critDmg', value: 0 }),
        startWith: boonStart,
        value: (c) => 6 * countOf(c.setting) * (c.giver.sequence >= 6 ? 1.5 : 1),
      }),
    },
    own(3, 'Basic Attack DMG Amplified 30% for 25s after her Liberation', { toggle: AFTER_LIBERATION, amplify: { basic: 30 } }),
    own(4, 'ATK +20%', { bonus: { atkPct: 20 } }),
    own(5, 'Miasma Lock DMG Multiplier +40%', { scale: scaled(0.4, 'Resonance Liberation - Umbral Canopy: Miasma Lock') }),
    {
      sequence: 6,
      label: 'Each Unison Boon gives 50% more: Electro DMG +10% per stack, up to 4',
      team: (id) => ({
        ...teamBuff(id, { sequence: 6, label: '' }, { ...PER_BOON, stat: 'electroDmg', element: 'electroDmg', value: (n) => 10 * n }),
        startWith: boonStart,
      }),
    },
    own(6, 'Engraved Heart DMG Multiplier +50%', { scale: scaled(0.5, 'Basic Attack - Umbral Canopy: Engraved Heart') }),
    own(6, 'Crit DMG +200% more with Seal Master', { toggle: 'Seal Master', off: true, bonus: { critDmg: 200 } }),
  ],
  'lily': [
    others(2, 'Crit Rate +2% per Dream Aroma, a stack per Intro Skill during Cradle Lullaby', {
      toggle: ['Dream Aroma stacks (0-4)', 4],
      stat: 'critRate',
      value: (n) => 2 * n,
    }),
    others(2, 'Crit DMG +6% per Dream Aroma, a stack per Intro Skill during Cradle Lullaby', {
      toggle: ['Dream Aroma stacks (0-4)', 4],
      stat: 'critDmg',
      value: (n) => 6 * n,
    }),
    own(6, 'Fairytale\'s Finale and Phantasm\'s End DMG +100%, Eternal Bloom +700%', {
      buffs: [
        { labelStart: ['Heavy Attack - Fairytale\'s Finale', 'Heavy Attack - Phantasm\'s End'], dmgBonus: 100 },
        { labelStart: 'Intro Skill - Eternal Bloom', dmgBonus: 700 },
      ],
    }),
  ],
  'lucielle': [
    own(2, 'Heartforge - Ambush: Crit DMG +0.25% per 1% Energy Regen above 100%, up to 40%', {
      toggle: 'With Reel-In Ready and Ambush',
      fromStats: [{ to: 'critDmg', ...perEr(0.25) }],
    }),
    {
      sequence: 2,
      label: 'Heartforge - Ambush: Crit DMG from her Energy Regen (40% at 260%), for Resonators inflicting Tune Concord or Tune Rupture - Shifting',
      team: (id) => ({
        ...teamBuff(id, { sequence: 2, label: '' }, { toggle: 'They inflict the Shifting', off: true, stat: 'critDmg', value: 0 }),
        value: (c) => (c.setting === false ? 0 : aboveEr(c, 0.25, 40)),
      }),
    },
    own(5, 'Wave Chaser Crit Rate +0.5% (up to 80%) and DMG +0.25% (up to 40%) per 1% Energy Regen above 100%', {
      buffs: [{ labelStart: 'Basic Attack - Wave Chaser', critRate: perEr(0.5), dmgBonus: perEr(0.25) }],
    }),
    own(6, 'Reel in the Big One DMG Multiplier +40%, Crit DMG +3.125% per 1% Energy Regen above 100% (up to 500%)', {
      scale: [{ section: 'liberation', scale: 0.4 }],
      buffs: [{ section: 'liberation', critDmg: perEr(3.125) }],
    }),
  ],
  'anna': [
    own(1, 'Crescent Moon Waltz DMG Multiplier +100%', { scale: scaled(1, 'Basic Attack - Crescent Moon Waltz') }),
    others(2, 'Bloodbathed: DMG +1% more per Bloodthirst consumed, up to 40% (Resonance Mode - Tune Rupture)', {
      toggle: ['Bloodthirst consumed (0-40)', 40],
      off: (receiverId, _, team) => annaInConcord([receiverId, ...team]),
      stat: 'elementDmg',
      value: (n) => n,
    }),
    own(3, 'Voracity: Eclipse and Evernight DMG Multipliers +80%', {
      scale: scaled(0.8, 'Resonance Skill - Voracity: Eclipse', 'Resonance Skill - Voracity: Evernight'),
    }),
    own(4, 'ATK +20%', { bonus: { atkPct: 20 } }),
    own(5, 'Moonlit Kiss (Liberation) DMG Multiplier +50%', { scale: [{ section: 'liberation', scale: 0.5 }] }),
    others(6, 'All DMG Amplified 25% for 16s for the incoming Resonator with Bloodbathed', {
      toggle: 'After her Outro',
      incoming: true,
      stat: 'amplify:all',
      value: 25,
    }),
    own(6, 'Voracity: Eclipse DMG +2% more per Bloodthirst it consumes, up to 100', {
      toggle: ['Bloodthirst stacks', 100],
      buffs: (n) => [{ labelStart: 'Resonance Skill - Voracity: Eclipse', dmgBonus: 2 * n }],
    }),
    own(6, 'Crescent Moon Waltz and Voracity: Eclipse Crit DMG +300% for 8s after Pyre of Desire', {
      toggle: 'After Pyre of Desire',
      buffs: [{ labelStart: ['Basic Attack - Crescent Moon Waltz', 'Resonance Skill - Voracity: Eclipse'], critDmg: 300 }],
    }),
  ],
}

// Ids by Sequence and position: 'jiyan-s4', then 'jiyan-s4-2' for a second effect of the same Sequence
function withIds(charId: string, entries: Entry[]): { id: string, entry: Entry }[] {
  const seen = new Map<number, number>()
  return entries.map((entry) => {
    const n = (seen.get(entry.sequence) ?? 0) + 1
    seen.set(entry.sequence, n)
    return { id: `${charId}-s${entry.sequence}${n > 1 ? `-${n}` : ''}`, entry }
  })
}

export const SEQUENCE_EFFECTS: Record<string, WuwaCombatEffect[]> = Object.fromEntries(
  Object.entries(SEQUENCES).map(([charId, entries]) => [
    charId,
    withIds(charId, entries).flatMap(({ id, entry }) => (entry.own ? [ownEffect(charId, id, entry, entry.own)] : [])),
  ]),
)

export const SEQUENCE_TEAM_BUFFS: Record<string, WuwaTeamBuff[]> = Object.fromEntries(
  Object.entries(SEQUENCES).map(([charId, entries]) => [
    charId,
    withIds(charId, entries).flatMap(({ id, entry }) => {
      if (entry.team) return [{ ...entry.team(id), label: `S${entry.sequence}: ${entry.label}` }]
      return entry.party ? [teamBuff(id, entry, entry.party)] : []
    }),
  ]),
)
