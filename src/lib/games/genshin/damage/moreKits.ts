import type {
  CombatContext,
  CombatEffect,
  EffectToggle,
} from 'lib/games/genshin/damage/combatEffects'
import {
  boostedTalents,
  type HitBuff,
  partyElement,
  type SpecialKind,
} from 'lib/games/genshin/damage/damage'
import {
  BURST_ENERGY_COST,
  KIT_SCALINGS as S,
} from 'lib/games/genshin/damage/kitScalings'
import type { ScreenStats } from 'lib/games/genshin/data/screenPassives'
import { baseAtkOf } from 'lib/games/genshin/stats/baseStats'
import { ascensionOf } from 'lib/games/genshin/team/buffHelpers'
import { YUN_JIN_A4 } from 'lib/games/genshin/team/moreBuffs'
import {
  ABSORBED,
  chaliceParty,
  crystallizes,
  dealsStellarConduct,
  dealsStellarSwirl,
  draconicGlories,
  durinLight,
  durinLightReacts,
  has,
  hasAbsorbed,
  makesConstruct,
  nightsoulBursts,
  notFromFontaine,
  offTheField,
  onTheField,
  type PartyCondition,
  reacts,
  rescueEssentials,
} from 'lib/games/genshin/team/partyConditions'
import {
  type Element,
  ELEMENT_DMG_STAT,
  type GenshinStatKey,
} from 'lib/games/genshin/types'

// Own kit effects added in the Dec 2026 review of every character against genshin-optimizer's sheets (MIT, Copyright (c)
// 2020 frzyc), on top of damage/combatEffects.ts KIT_EFFECTS. Buffs a character gives the party and gets too are in
// team/moreBuffs.ts (`own`). Extra hits these talents add are lines in damage/extraHitLines.ts, counted by hand

type Stats = Partial<Record<GenshinStatKey, number>>
type Context = CombatContext & {
  // Stacks, 1 for a switch
  n: number,
  // The talent's place in a by-level list
  level: (talent: 'auto' | 'skill' | 'burst') => number,
  // The constellation
  con: number,
}
type Fixed<T> = T | ((context: Context) => T)

type Kit = {
  id: string,
  label: string,
  // Needed ascension, constellation, Hexerei members, Moonsign level, and Lunar or Stellar kind (any of a list)
  a?: number,
  c?: number,
  hex?: boolean,
  gleam?: boolean,
  kind?: SpecialKind[],
  // A switch that starts on (sw) or off (off), or stacks (st)
  sw?: string,
  off?: string,
  st?: [label: string, max: number, start?: number],
  // Whether a switch starts on, from the party
  onWith?: PartyCondition,
  // How many stacks it starts with, from the party
  start?: (party: CombatContext['party'], character: CombatContext['character']) => number,
  // Fixed stats are per stack
  stats?: Fixed<Stats>,
  hits?: Fixed<HitBuff[]>,
  final?: (stats: (key: GenshinStatKey | 'baseAtk') => number, context: Context) => Stats,
  reactions?: Fixed<ReturnType<NonNullable<CombatEffect['reactions']>>>,
  debuffs?: Fixed<ReturnType<NonNullable<CombatEffect['debuffs']>>>,
  specialCrit?: ReturnType<NonNullable<CombatEffect['specialCrit']>>,
  elevation?: ReturnType<NonNullable<CombatEffect['elevation']>>,
  specialFlat?: Fixed<ReturnType<NonNullable<CombatEffect['specialFlatPerAtk']>>>,
  reactionFlats?: Fixed<ReturnType<NonNullable<CombatEffect['reactionFlats']>>>,
  fromStat?: ReturnType<NonNullable<CombatEffect['reactionsFromStat']>>,
  talents?: ReturnType<NonNullable<CombatEffect['talentBoost']>>,
}

function kit(spec: Kit): CombatEffect {
  const { stats, final, sw, off, st } = spec
  const read = (context: CombatContext): Context => {
    const levels = boostedTalents(context.character)
    return {
      ...context,
      n: typeof context.setting === 'number' ? context.setting : 1,
      level: (talent) => levels[talent] - 1,
      con: context.character.constellation,
    }
  }
  const counts = ({ character, hexerei, party }: CombatContext) =>
    (!spec.a || ascensionOf(character) >= spec.a) && (!spec.c || character.constellation >= spec.c) && (!spec.hex || hexerei >= 2)
    && (!spec.gleam || party.moonsign >= 2) && (!spec.kind || spec.kind.some((kind) => party.reactions.includes(kind)))
  // A fixed value or a function of the context, nothing when a condition isn't met
  const part = <T extends object>(value: Fixed<T> | undefined, none: T) =>
    value === undefined ? undefined : (context: CombatContext): T => !counts(context) ? none : typeof value === 'function' ? value(read(context)) : value
  const toggle: EffectToggle | undefined = st
    ? {
      kind: 'stacks',
      label: st[0],
      max: st[1],
      ...(spec.start
        ? { start: (character, party) => party && spec.start!(party, character) }
        : st[2] === undefined
        ? {}
        : { start: () => st[2] }),
    }
    : sw ?? off
    ? { kind: 'switch', label: (sw ?? off)!, ...(off ? { offByDefault: true } : {}), ...(spec.onWith ? { onWith: spec.onWith } : {}) }
    : undefined
  const parts = {
    toggle,
    premod: part(
      typeof stats === 'object' && st
        ? ({ n }: Context) => Object.fromEntries(Object.entries(stats).map(([key, value]) => [key, value * n])) as Stats
        : stats,
      {},
    ),
    hits: part(spec.hits, []),
    final: final && ((screen: ScreenStats, context: CombatContext): Stats => (counts(context) ? final((key) => screen[key] ?? 0, read(context)) : {})),
    reactions: part(spec.reactions, {}),
    debuffs: part(spec.debuffs, {}),
    specialCrit: part(spec.specialCrit, {}),
    elevation: part(spec.elevation, {}),
    specialFlatPerAtk: part(spec.specialFlat, {}),
    reactionFlats: part(spec.reactionFlats, {}),
    reactionsFromStat: part(spec.fromStat, []),
    talentBoost: part(spec.talents, {}),
  }
  return {
    id: spec.id,
    label: spec.label,
    confidence: 'sourced',
    ...Object.fromEntries(Object.entries(parts).filter(([, value]) => value !== undefined)),
  }
}

// How many members have one of these elements
const members = (party: CombatContext['party'], ...elements: Element[]) => party.elements.filter((element) => elements.includes(element)).length

// DMG Bonus for the element a Skill or Burst absorbs (damage.ts partyElement), none without a teammate to absorb it from
const absorbedDmg = (party: CombatContext['party'], value: number): Stats => {
  const element = partyElement(party.elements)
  return element ? { [ELEMENT_DMG_STAT[element]]: value } : {}
}

const ATTACKS: HitBuff['categories'] = ['normal', 'charged', 'plunging']
const ALL_KINDS: HitBuff['categories'] = ['normal', 'charged', 'plunging', 'skill', 'burst']
const infuse: HitBuff = { categories: ATTACKS, infuse: true }
const attacks = (value: number): Stats => ({ normalDmg: value, chargedDmg: value, plungingDmg: value })
const stellar = (value: number) => ({ stellarconduct: value, stellarswirl: value })
const lunar = (value: number) => ({ lunarcharged: value, lunarbloom: value, lunarcrystallize: value })
const STELLAR: SpecialKind[] = ['stellarconduct', 'stellarswirl']
const BLOOMS = ['bloom', 'hyperbloom', 'burgeon'] as const

// The Traveler's upgraded Charged Attack, by element
const SESSHOU = [1, 2, 3, 4].map((n) => `Sesshou Sakura DMG: Level ${n}`)
const PRESSURE = [
  'Level 0 Shattering Pressure DMG',
  ...[1, 2, 3].flatMap((n) => [`Level ${n} Shattering Pressure Cryo DMG`, `Level ${n} Shattering Pressure Physical DMG`]),
  'Level 4 Shattering Pressure DMG',
]
const PROJECTIONS = ['1-Mirror Projection Attack DMG', '2-Mirror Projection Attack DMG ×2', '3-Mirror Projection Attack DMG ×3']
const NIGHT_WATCH = ['Swift Hunt DMG (1)', 'Swift Hunt DMG (2)', 'Impale the Night DMG (1)', 'Impale the Night DMG (2)', 'Impale the Night DMG (3) ×3']
const FURINA_MEMBERS = ['Gentilhomme Usher DMG', 'Surintendante Chevalmarin DMG', 'Mademoiselle Crabaletta DMG']
const FLAMESTRIDER_NORMAL = [1, 2, 3, 4, 5].map((n) => `Flamestrider Normal Attack ${n}-Hit DMG`)
const FLAMESTRIDER_CHARGED = ['Flamestrider Charged Attack Cyclic DMG', 'Flamestrider Charged Attack Final DMG']
const NEFER_SHADES = [
  'Phantasm Performance 1-Hit DMG (Shades)',
  'Phantasm Performance 2-Hit DMG (Shades)',
  'Phantasm Performance 3-Hit DMG (Shades)',
  'C6: Phantasm Performance 2-Hit Lunar-Bloom DMG (Nefer)',
  'C6: Phantasm Performance extra Lunar-Bloom DMG',
]
const DUSK_BOLTS = ['Dusk Bolt 1-Hit DMG', 'Dusk Bolt 2-Hit DMG (1)', 'Dusk Bolt 2-Hit DMG (2)', 'Dusk Bolt 3-Hit DMG']
// Only Radiance's lines: the first Prism Shot and the plain Ray don't get Sandrone's A1
const PRISM = ['Prism Shot Stellar-Conduct DMG', 'Prism Shot Stellar Swirl DMG']
const RAY = ['Convective Inhibition Ray Stellar-Conduct DMG', 'Convective Inhibition Ray Stellar Swirl DMG']
const BEAM = [
  'Charged Attack Condensed Beam DMG',
  'Charged Attack Condensed Beam Stellar-Conduct DMG',
  'Charged Attack Condensed Beam Stellar Swirl DMG',
]
const SPIRIT_BLADE = [
  'Windborne Sword Lv. 2 Spirit Blade DMG',
  'Windborne Sword Lv. 3 Spirit Blade DMG ×4',
  'Windborne Sword Lv. 3 Spirit Blade Final Hit DMG',
  'Windborne Sword Lv. 2 Spirit Blade Stellar Swirl DMG',
  'Windborne Sword Lv. 3 Spirit Blade Stellar Swirl DMG ×4',
  'Windborne Sword Lv. 3 Spirit Blade Final Hit Stellar Swirl DMG',
  'Spirit Blade DMG',
  'Spirit Blade Stellar Swirl DMG',
  'C6: extra Spirit Blade DMG',
  'C6: extra Spirit Blade Stellar Swirl DMG',
]
const ODETTE_STELLAR = [
  'Coda at Dawn\'s Tolling Stellar-Conduct Swirl DMG',
  '"Plume" Dance Move Stellar-Conduct Swirl DMG',
  '"Wing" Dance Move Stellar-Conduct Swirl DMG',
  'Stellar Swirl DMG',
  'C1: Stellar-Conduct DMG',
  'C1: Stellar Swirl DMG',
  'C4: Stellar-Conduct DMG',
  'C4: Stellar Swirl DMG',
]
const CHASCA_SHELLS = ['Multitarget Fire Tap DMG', 'Shadowhunt Shell DMG', 'Shining Shadowhunt Shell DMG']

export const MORE_KITS: Record<string, CombatEffect[]> = {
  TravelerAnemo: [
    kit({ id: 'traveler-anemo-c2', label: 'C2: Energy Recharge +16%', c: 2, stats: { energyRecharge: 16 } }),
  ],
  TravelerDendro: [
    kit({
      id: 'traveler-dendro-a4',
      label: 'Verdant Luxury: Skill DMG +0.15% and Burst DMG +0.1% per Elemental Mastery',
      a: 4,
      final: (s) => ({ skillDmg: 0.15 * s('elementalMastery'), burstDmg: 0.1 * s('elementalMastery') }),
    }),
  ],
  TravelerHydro: [
    kit({
      id: 'traveler-hydro-charged-hp',
      label: 'Charged Attack: Tidebound adds another 100% of ATK at 50% HP or more',
      sw: 'HP condition met',
      hits: [{ labels: ['Tidebound DMG (1)', 'Tidebound DMG (2)'], addTerms: { atk: 100 } }],
    }),
    kit({
      id: 'traveler-hydro-suffusion',
      label: 'Aquacrest Saber: Dewdrops add a share of Max HP while HP is above 50%',
      sw: 'Above 50% HP',
      hits: ({ level }) => [{ labels: ['Dewdrop DMG'], addTerms: { hp: S.travelerHydroDewdrop[level('skill')] } }],
    }),
    kit({
      id: 'traveler-hydro-a4',
      label: 'Clear Waters: Torrent Surge adds 45% of the HP Dewdrops used (up to 6 x 4% of Max HP, at most 5,000 DMG)',
      a: 4,
      st: ['Times HP was used', 6],
      hits: ({ n }) => [{ labels: ['Torrent Surge DMG'], addFromStat: { stat: 'hp', per: 0.45 * 0.04 * n, cap: 5000 } }],
    }),
  ],
  TravelerPyro: [
    kit({ id: 'traveler-pyro-c4', label: 'C4: Pyro DMG +20% after the Burst', c: 4, sw: 'After the Burst', stats: { pyroDmg: 20 } }),
    kit({
      id: 'traveler-pyro-c6',
      label: 'C6: Normal, Charged and Plunging Attacks are infused with Pyro in Nightsoul\'s Blessing, CRIT DMG +40%',
      c: 6,
      sw: 'In Nightsoul\'s Blessing',
      hits: [{ categories: ATTACKS, infuse: true, critDmg: 40 }],
    }),
  ],
  TravelerCryo: [
    kit({
      id: 'traveler-cryo-frostglow',
      label: 'Frostglow: each Ice Javelin adds a share of ATK per stack',
      st: ['Frostglow', 8],
      hits: ({ n, level }) => [
        { labels: ['Ice Javelin DMG'], addTerms: { atk: n * S.travelerCryoJavelin[level('burst')] } },
        { labels: ['Stellar-Conduct Ice Javelin Single Strike DMG'], special: { terms: { atk: n * S.travelerCryoStellarConduct[level('burst')] } } },
        { labels: ['Stellar Swirl Ice Javelin Single Strike DMG'], special: { terms: { atk: n * S.travelerCryoStellarSwirl[level('burst')] } } },
      ],
    }),
    kit({
      id: 'traveler-cryo-a1',
      label: 'A1: with Stellar-Conduct in the party, Normal, Charged (not Freezing Ice) and Plunging Attacks deal Cryo DMG and add 80% of ATK',
      a: 1,
      kind: ['stellarconduct'],
      sw: 'Radiance: Stellar-Conduct',
      onWith: dealsStellarConduct,
      hits: [{ categories: ATTACKS, excludeLabels: ['Freezing Ice DMG (1)', 'Freezing Ice DMG (2)'], infuse: true, addTerms: { atk: 80 } }],
    }),
    kit({
      id: 'traveler-cryo-a4',
      label: 'A4: Elemental Mastery +8% of ATK (up to 160)',
      a: 4,
      final: (s) => ({ elementalMastery: Math.min(160, 0.08 * s('atk')) }),
    }),
  ],
  Jean: [kit({ id: 'jean-c1', label: 'C1: Skill DMG +40% after holding it for 1s', c: 1, sw: 'Held 1s', stats: { skillDmg: 40 } })],
  Kaeya: [
    kit({
      id: 'kaeya-c1',
      label: 'C1: Normal and Charged Attack CRIT Rate +15% against enemies affected by Cryo',
      c: 1,
      sw: 'Enemy affected by Cryo',
      hits: [{ categories: ['normal', 'charged'], critRate: 15 }],
    }),
  ],
  Amber: [
    kit({ id: 'amber-a1', label: 'Every Arrow Finds Its Target: Burst CRIT Rate +10%', a: 1, hits: [{ categories: ['burst'], critRate: 10 }] }),
    kit({ id: 'amber-a4', label: 'Precise Shot: ATK +15% after an Aimed Shot hits a weak point', a: 4, sw: 'Weak point hit', stats: { atkPct: 15 } }),
    kit({
      id: 'amber-c2',
      label: 'C2: Baron Bunny\'s explosion deals 200% more DMG when detonated by hand',
      c: 2,
      sw: 'Detonated by hand',
      hits: [{ labels: ['Explosion DMG'], dmgBonus: 200 }],
    }),
  ],
  Xiao: [
    kit({
      id: 'xiao-burst',
      label: 'Bane of All Evil: Normal, Charged and Plunging Attack DMG Bonus by Burst level, infused with Anemo',
      sw: 'During the Burst',
      stats: ({ level }) => attacks(S.xiaoBurst[level('burst')]),
      hits: [infuse],
    }),
    kit({ id: 'xiao-a1', label: 'Conqueror of Evil: DMG +5%, +5% every 3s in the Burst (up to 25%)', a: 1, st: ['Stacks', 5], stats: { allDmg: 5 } }),
    kit({ id: 'xiao-a4', label: 'Dissolution Eon: Skill DMG +15% per use (up to 3)', a: 4, st: ['Skill uses', 3], stats: { skillDmg: 15 } }),
    kit({
      id: 'xiao-c2',
      label: 'C2: Energy Recharge +25% while off the field',
      c: 2,
      off: 'Off the field',
      onWith: offTheField,
      stats: { energyRecharge: 25 },
    }),
  ],
  Klee: [
    kit({
      id: 'klee-badges',
      label: 'Hexerei: with 2 Hexerei in the party, Boom-Boom Strike deals x1.15/1.3/1.5 with 1/2/3 Boom Badges',
      hex: true,
      st: ['Boom Badges', 3],
      hits: ({ n }) => [{ labels: ['Boom-Boom Strike DMG'], scale: [0, 0.15, 0.3, 0.5][n] ?? 0 }],
    }),
    kit({
      id: 'klee-a1',
      label: 'Pounding Surprise: Boom-Boom Strike (a Charged Attack with an Explosive Spark) DMG +50%',
      a: 1,
      hits: [{ labels: ['Boom-Boom Strike DMG'], dmgBonus: 50 }],
    }),
    kit({ id: 'klee-c1', label: 'C1 (Hexerei): ATK +60% after her chained explosion', c: 1, sw: 'After the explosion', stats: { atkPct: 60 } }),
    kit({
      id: 'klee-c4',
      label: 'C4 (Hexerei): Sparkly Explosion DMG +100% while she is on the field',
      c: 4,
      sw: 'On the field',
      onWith: onTheField,
      hits: [{ labels: ['C4: Sparkly Explosion DMG'], dmgBonus: 100 }],
    }),
    kit({ id: 'klee-c6-own', label: 'C6 (Hexerei): her own Pyro DMG +50% after her Burst', c: 6, sw: 'After her Burst', stats: { pyroDmg: 50 } }),
  ],
  Tartaglia: [kit({ id: 'tartaglia-passive', label: 'Master of Weaponry: Normal Attack level +1', talents: { auto: 1 } })],
  Qiqi: [
    kit({
      id: 'qiqi-c2',
      label: 'C2: Normal and Charged Attack DMG +15% against enemies affected by Cryo',
      c: 2,
      sw: 'Enemy affected by Cryo',
      stats: { normalDmg: 15, chargedDmg: 15 },
    }),
    kit({ id: 'qiqi-c2-atk', label: 'C2: ATK +50% with Stellar reactions in the party', c: 2, kind: STELLAR, stats: { atkPct: 50 } }),
  ],
  Xinyan: [
    kit({
      id: 'xinyan-c2',
      label: 'C2: the Burst\'s Physical DMG has 100% more CRIT Rate',
      c: 2,
      hits: [{ labels: ['Skill DMG'], talent: 'burst', critRate: 100 }],
    }),
    kit({ id: 'xinyan-c6', label: 'C6: Charged Attacks add 50% of DEF', c: 6, hits: [{ categories: ['charged'], addTerms: { def: 50 } }] }),
  ],
  Rosaria: [
    kit({
      id: 'rosaria-a1',
      label: 'Regina Probationum: CRIT Rate +12% after hitting from behind with the Skill',
      a: 1,
      sw: 'Hit from behind',
      stats: { critRate: 12 },
    }),
    kit({ id: 'rosaria-c1', label: 'C1: Normal Attack DMG +10% after a CRIT hit', c: 1, sw: 'After a CRIT hit', stats: { normalDmg: 10 } }),
  ],
  Yanfei: [
    kit({
      id: 'yanfei-burst',
      label: 'Done Deal: Charged Attack DMG Bonus by Burst level',
      sw: 'Brilliance',
      stats: ({ level }) => ({ chargedDmg: S.yanfeiBurst[level('burst')] }),
    }),
    kit({
      id: 'yanfei-a1',
      label: 'Proviso: Pyro DMG +5% per Scarlet Seal used (3, 4 at C6)',
      a: 1,
      st: ['Scarlet Seals', 4],
      stats: ({ n, con }) => ({ pyroDmg: 5 * Math.min(n, con >= 6 ? 4 : 3) }),
    }),
    kit({
      id: 'yanfei-c2',
      label: 'C2: Charged Attack CRIT Rate +20% against enemies below 50% HP',
      c: 2,
      sw: 'Enemy below 50% HP',
      hits: [{ categories: ['charged'], critRate: 20 }],
    }),
  ],
  Thoma: [
    kit({
      id: 'thoma-a4',
      label: 'Flaming Assault: Fiery Collapse adds 2.2% of Max HP',
      a: 4,
      hits: [{ labels: ['Fiery Collapse DMG'], addTerms: { hp: 2.2 } }],
    }),
  ],
  Eula: [
    kit({
      id: 'eula-lightfall',
      label: 'Lightfall Sword: a share of ATK per Energy stack, by Burst level',
      // 13 or so without C6, which starts it at 5 and adds more
      st: ['Lightfall stacks', 30, 13],
      hits: ({ n, level }) => [{ labels: ['Lightfall Sword Base DMG'], addTerms: { atk: n * S.eulaLightfall[level('burst')] } }],
    }),
    kit({
      id: 'eula-hold-shred-own',
      label: 'Icetide Vortex: the enemy\'s Physical and Cryo RES shred after her Skill hold uses up Grimheart',
      sw: 'After her Skill hold',
      debuffs: ({ level }) => ({ resShred: { Physical: S.eulaResShred[level('skill')], Cryo: S.eulaResShred[level('skill')] } }),
    }),
    kit({ id: 'eula-c1', label: 'C1: Physical DMG +30% after Grimheart is used up', c: 1, sw: 'Grimheart used', stats: { physicalDmg: 30 } }),
    kit({
      id: 'eula-c4',
      label: 'C4: Lightfall Sword DMG +25% against enemies below 50% HP',
      c: 4,
      sw: 'Enemy below 50% HP',
      hits: [{ labels: ['Lightfall Sword Base DMG'], dmgBonus: 25 }],
    }),
  ],
  Sayu: [
    kit({
      id: 'sayu-c2',
      label: 'C2: Fuufuu Whirlwind Kick DMG +3.3% (press), up to +66% (hold)',
      c: 2,
      hits: [
        { labels: ['Fuufuu Whirlwind Kick Press DMG'], dmgBonus: 3.3 },
        { labels: ['Fuufuu Whirlwind Kick Hold DMG', 'Fuufuu Whirlwind Kick Elemental DMG'], dmgBonus: 66 },
      ],
    }),
    kit({
      id: 'sayu-c6',
      label: 'C6: Muji-Muji Daruma adds 0.2% of ATK per Elemental Mastery (up to 400%)',
      c: 6,
      hits: [{ labels: ['Muji-Muji Daruma DMG'], addFromStat: { stat: 'elementalMastery', per: 0.002, cap: 4, by: 'atk' } }],
    }),
  ],
  YaeMiko: [
    kit({
      id: 'yae-a4',
      label: 'Enlightened Blessing: Skill DMG +0.15% per Elemental Mastery',
      a: 4,
      final: (s) => ({ skillDmg: 0.15 * s('elementalMastery') }),
    }),
    kit({
      id: 'yae-enhanced-sakura',
      label: 'Upgraded Sesshou Sakura: a hit adds 80% of ATK once every 2.5s (5 per Skill)',
      sw: 'Unlocked',
      hits: [{ labels: SESSHOU, addTerms: { atk: 80 }, addHits: 5 }],
    }),
    kit({ id: 'yae-c4-burst', label: 'C4: Burst DMG +100%', c: 4, stats: { burstDmg: 100 } }),
    kit({ id: 'yae-c6', label: 'C6: Sesshou Sakura (level 2 and up) ignores 60% of DEF', c: 6, hits: [{ labels: SESSHOU.slice(1), defIgnore: 60 }] }),
    kit({ id: 'yae-c6-stellar', label: 'C6: Stellar-Conduct CRIT DMG +200%', c: 6, specialCrit: { stellarconduct: { dmg: 200 } } }),
  ],
  ShikanoinHeizou: [
    kit({
      id: 'heizou-declension',
      label: 'Declension: the Skill adds a share of ATK per stack, and more with Conviction at 4',
      st: ['Declension stacks', 4],
      hits: ({ n, level }) => [{
        labels: ['Skill DMG'],
        addTerms: { atk: n * S.heizouStack[level('skill')] + (n >= 4 ? S.heizouConviction[level('skill')] : 0) },
      }],
    }),
    kit({
      id: 'heizou-c6',
      label: 'C6: Skill CRIT Rate +4% per Declension stack, CRIT DMG +32% with Conviction',
      c: 6,
      st: ['Declension stacks', 4],
      hits: ({ n }) => [{ labels: ['Skill DMG'], critRate: 4 * n, critDmg: n >= 4 ? 32 : 0 }],
    }),
  ],
  Kirara: [
    kit({
      id: 'kirara-a4',
      label: 'Pupillary Variance: Skill DMG +0.4% and Burst DMG +0.3% per 1,000 Max HP',
      a: 4,
      final: (s) => ({ skillDmg: 0.0004 * s('hp'), burstDmg: 0.0003 * s('hp') }),
    }),
  ],
  Aloy: [
    kit({
      id: 'aloy-coil',
      label: 'Coil: Normal Attack DMG Bonus by Skill level, infused with Cryo at 4 (Rushing Ice)',
      st: ['Coil stacks (4: Rushing Ice)', 4],
      stats: ({ n, level }) => ({ normalDmg: [S.aloyCoil1, S.aloyCoil2, S.aloyCoil3, S.aloyCoil4][n - 1]?.[level('skill')] ?? 0 }),
      hits: ({ n }) => (n >= 4 ? [{ categories: ['normal'], infuse: true }] : []),
    }),
    kit({ id: 'aloy-a1-own', label: 'Combat Override: ATK +16% after gaining a Coil', a: 1, sw: 'After a Coil', stats: { atkPct: 16 } }),
    kit({ id: 'aloy-a4', label: 'Strong Strike: Cryo DMG +3.5% every 1s in Rushing Ice (up to 35%)', a: 4, st: ['Stacks', 10], stats: { cryoDmg: 3.5 } }),
  ],
  YunJin: [
    kit({
      id: 'yunjin-burst-own',
      label: 'Cliffbreaker\'s Banner: her own Normal Attack hits add a share of DEF (A4: more by the elements in the party), 30 hits',
      sw: 'After her Burst',
      hits: ({ level, character, party }) => [{
        categories: ['normal'],
        addTerms: { def: S.yunJinDef[level('burst')] + (ascensionOf(character) >= 4 ? YUN_JIN_A4[new Set(party.elements).size] ?? 0 : 0) },
        addHits: 30,
      }],
    }),
    kit({ id: 'yunjin-c4', label: 'C4: DEF +20% after a Crystallize reaction', c: 4, sw: 'After Crystallize', onWith: crystallizes, stats: { defPct: 20 } }),
  ],
  KukiShinobu: [
    kit({
      id: 'kuki-a4',
      label: 'Heart\'s Repose: Skill hits add 25% of Elemental Mastery',
      a: 4,
      hits: [{ categories: ['skill'], addTerms: { elementalMastery: 25 } }],
    }),
    kit({
      id: 'kuki-c6',
      label: 'C6: Elemental Mastery +150 when her HP drops below 25%',
      c: 6,
      off: 'Dropped below 25% HP',
      stats: { elementalMastery: 150 },
    }),
  ],
  Collei: [
    kit({
      id: 'collei-c1',
      label: 'C1: Energy Recharge +20% while off the field',
      c: 1,
      sw: 'Off the field',
      onWith: offTheField,
      stats: { energyRecharge: 20 },
    }),
  ],
  Dori: [
    kit({
      id: 'dori-c6',
      label: 'C6: Normal Attacks are infused with Electro after the Skill',
      c: 6,
      sw: 'After the Skill',
      hits: [{ categories: ['normal'], infuse: true }],
    }),
  ],
  Candace: [
    kit({
      id: 'candace-burst-own',
      label: 'Prayer of the Crimson Crown: Normal Attacks are infused with Hydro, DMG +20% (A4: +0.5% per 1,000 Max HP)',
      sw: 'After her Burst',
      hits: ({ character }) => [
        { categories: ['normal'], infuse: true, dmgBonus: 20 },
        ...(ascensionOf(character) >= 4 ? [{ categories: ['normal'], fromEm: { stat: 'hp', over: 0, dmgPer: 0.0005 } } satisfies HitBuff] : []),
      ],
    }),
    kit({ id: 'candace-c2', label: 'C2: Max HP +20% after the Skill hits', c: 2, sw: 'Skill hit', stats: { hpPct: 20 } }),
  ],
  Layla: [
    kit({
      id: 'layla-a4',
      label: 'Sweet Slumber Undisturbed: Shooting Stars add 1.5% of Max HP',
      a: 4,
      hits: [{ labels: ['Shooting Star DMG'], addTerms: { hp: 1.5 } }],
    }),
    kit({
      id: 'layla-c4-own',
      label: 'C4: Normal and Charged Attacks add 5% of Max HP',
      c: 4,
      sw: 'Dawn Star',
      hits: [{ categories: ['normal', 'charged'], addTerms: { hp: 5 } }],
    }),
    kit({
      id: 'layla-c6',
      label: 'C6: Shooting Star and Starlight Slug DMG +40%',
      c: 6,
      hits: [{ labels: ['Shooting Star DMG', 'Starlight Slug DMG'], dmgBonus: 40 }],
    }),
  ],
  Wanderer: [
    kit({
      id: 'wanderer-skill',
      label: 'Hanega: Song of the Wind: Normal and Charged Attack multipliers rise by Skill level',
      sw: 'During the Skill',
      hits: ({ level }) => [
        { categories: ['normal'], talent: 'auto', scale: S.wandererNormal[level('skill')] / 100 },
        { categories: ['charged'], talent: 'auto', scale: S.wandererCharged[level('skill')] / 100 },
      ],
    }),
    kit({
      id: 'wanderer-a1-pyro',
      label: 'Jade-Claimed Flower: ATK +30% when the Skill touches Pyro',
      a: 1,
      off: 'Touched Pyro',
      onWith: has('Pyro'),
      stats: { atkPct: 30 },
    }),
    kit({
      id: 'wanderer-a1-cryo',
      label: 'Jade-Claimed Flower: CRIT Rate +20% when the Skill touches Cryo',
      a: 1,
      off: 'Touched Cryo',
      onWith: has('Cryo'),
      stats: { critRate: 20 },
    }),
    kit({ id: 'wanderer-c2', label: 'C2: Burst DMG +4% per Kuugoryoku point used (up to 200%)', c: 2, st: ['Points used', 50], stats: { burstDmg: 4 } }),
  ],
  Alhaitham: [
    kit({
      id: 'alhaitham-infusion',
      label: 'Chisel-Light Mirror: Normal, Charged and Plunging Attacks are infused with Dendro',
      sw: 'With a Mirror',
      hits: [infuse],
    }),
    kit({
      id: 'alhaitham-a4',
      label: 'Mysteries Laid Bare: Projection Attack and Burst DMG +0.1% per Elemental Mastery (up to 100%)',
      a: 4,
      hits: [PROJECTIONS, undefined].map((labels) => ({ ...(labels ? { labels } : { categories: ['burst'] }), fromEm: { over: 0, dmgPer: 0.1, dmgCap: 100 } })),
    }),
    kit({ id: 'alhaitham-c2', label: 'C2: Elemental Mastery +50 per Mirror made (up to 4)', c: 2, st: ['Stacks', 4], stats: { elementalMastery: 50 } }),
    kit({ id: 'alhaitham-c4-own', label: 'C4: Dendro DMG +10% per Mirror the Burst makes', c: 4, st: ['Mirrors made', 3], stats: { dendroDmg: 10 } }),
    kit({
      id: 'alhaitham-c6',
      label: 'C6: CRIT Rate +10% and CRIT DMG +70% after making a Mirror at 3',
      c: 6,
      sw: 'Made one at 3 Mirrors',
      stats: { critRate: 10, critDmg: 70 },
    }),
  ],
  Kaveh: [
    kit({ id: 'kaveh-infusion', label: 'Painted Dome: Normal, Charged and Plunging Attacks are infused with Dendro', sw: 'During the Burst', hits: [infuse] }),
    kit({
      id: 'kaveh-a4',
      label: 'A Craftsman\'s Curious Conceptions: Elemental Mastery +25 per stack in the Burst',
      a: 4,
      st: ['Stacks', 4],
      stats: { elementalMastery: 25 },
    }),
    kit({ id: 'kaveh-c4', label: 'C4: his Dendro Cores\' Bloom DMG +60%', c: 4, reactions: { bloom: 60 } }),
  ],
  Lynette: [
    kit({
      id: 'lynette-a4',
      label: 'Props Positively Prepped: Burst DMG +15% after the Bogglecat Box changes element',
      a: 4,
      sw: 'Changed element',
      onWith: hasAbsorbed,
      stats: { burstDmg: 15 },
    }),
    kit({
      id: 'lynette-c6',
      label: 'C6: Anemo DMG +20% and an Anemo infusion after Enigma Thrust',
      c: 6,
      sw: 'After Enigma Thrust',
      stats: { anemoDmg: 20 },
      hits: [infuse],
    }),
  ],
  Lyney: [
    kit({
      id: 'lyney-prop-surplus',
      label: 'Bewildering Lights: the Skill adds a share of ATK per Prop Surplus stack',
      st: ['Prop Surplus', 5],
      hits: ({ n, level }) => [{ labels: ['Skill DMG'], talent: 'skill', addTerms: { atk: n * S.lyneyProp[level('skill')] } }],
    }),
    kit({
      id: 'lyney-a1',
      label: 'Perilous Performance: Pyrotechnic Strikes add 80% of ATK after the Prop Arrow uses HP',
      a: 1,
      sw: 'Prop Arrow used HP',
      hits: [{ labels: ['Pyrotechnic Strike DMG', 'C6: Pyrotechnic Strike: Reprised DMG'], addTerms: { atk: 80 } }],
    }),
    kit({
      id: 'lyney-a4',
      label: 'Conclusive Ovation: DMG +60% against enemies affected by Pyro, +20% more per other Pyro member (up to 2)',
      a: 4,
      sw: 'Enemy affected by Pyro',
      stats: ({ party }) => ({ allDmg: 60 + 20 * Math.min(2, Math.max(0, members(party, 'Pyro') - 1)) }),
    }),
    kit({ id: 'lyney-c2', label: 'C2: CRIT DMG +20% every 2s on the field (up to 60%)', c: 2, st: ['Stacks', 3], stats: { critDmg: 20 } }),
  ],
  Freminet: [
    kit({
      id: 'freminet-a4',
      label: 'Parallel Condensers: Shattering Pressure DMG +40% after he triggers Shatter',
      a: 4,
      sw: 'After Shatter',
      onWith: has('Hydro'),
      hits: [{ labels: PRESSURE, dmgBonus: 40 }],
    }),
    kit({
      id: 'freminet-burst',
      label: 'Subnautical Hunter: Frost DMG x2',
      sw: 'During the Burst',
      hits: [{ labels: ['Frost DMG'], scale: 1 }],
    }),
    kit({ id: 'freminet-c1', label: 'C1: Shattering Pressure CRIT Rate +15%', c: 1, hits: [{ labels: PRESSURE, critRate: 15 }] }),
    kit({
      id: 'freminet-c4',
      label: 'C4: ATK +9% per Frozen, Shatter or Superconduct (up to 2)',
      c: 4,
      st: ['Stacks', 2],
      start: (party) => (has('Hydro', 'Electro')(party) ? 2 : 0),
      stats: { atkPct: 9 },
    }),
    kit({
      id: 'freminet-c6',
      label: 'C6: CRIT DMG +12% per Frozen, Shatter or Superconduct (up to 3)',
      c: 6,
      st: ['Stacks', 3],
      start: (party) => (has('Hydro', 'Electro')(party) ? 3 : 0),
      stats: { critDmg: 12 },
    }),
  ],
  Wriothesley: [
    kit({
      id: 'wriothesley-skill',
      label: 'Icefang Rush: Normal Attack multipliers rise by Skill level (their Stellar-Conduct copies too)',
      sw: 'Chilling Penalty',
      hits: ({ level }) => [{ categories: ['normal'], talent: 'auto', scale: S.wriothesleyFist[level('skill')] / 100 }],
    }),
    kit({
      id: 'wriothesley-a1',
      label: 'There Shall Be a Plea for Justice: Rebuke: Vaulting Fist, Charged Attack DMG +50% (C1: +200%)',
      a: 1,
      sw: 'Rebuke',
      stats: ({ con }) => ({ chargedDmg: con >= 1 ? 200 : 50 }),
    }),
    kit({
      id: 'wriothesley-radiance',
      label: 'With Stellar-Conduct in the party: Stellar-Conduct DMG +30%',
      kind: ['stellarconduct'],
      sw: 'Radiance: Stellar-Conduct',
      reactions: { stellarconduct: 30 },
    }),
    kit({
      id: 'wriothesley-c1-radiance',
      label: 'C1: the 5-Hit and Charged Attack\'s Stellar-Conduct hits deal +50% DMG',
      c: 1,
      hits: [{ labels: ['5-Hit Stellar-Conduct DMG', 'Charged Attack Stellar-Conduct DMG'], special: { bonus: 50 } }],
    }),
    kit({
      id: 'wriothesley-a4',
      label: 'There Shall Be a Reckoning for Sin: ATK +6% per Prosecution Edict',
      a: 4,
      st: ['Prosecution Edicts', 5],
      stats: { atkPct: 6 },
    }),
    kit({ id: 'wriothesley-c2', label: 'C2: Burst DMG +40% per Prosecution Edict', c: 2, st: ['Prosecution Edicts', 5], stats: { burstDmg: 40 } }),
    kit({
      id: 'wriothesley-c2-outside',
      label: 'C2: outside Radiance, Normal Attacks deal x1.25 and Charged Attacks x1.3',
      c: 2,
      off: 'Outside Radiance',
      onWith: (party) => !dealsStellarConduct(party),
      hits: [{ categories: ['normal'], talent: 'auto', scale: 0.25 }, { categories: ['charged'], talent: 'auto', scale: 0.3 }],
    }),
    kit({
      id: 'wriothesley-c6',
      label: 'C6: Rebuke CRIT Rate +10% and CRIT DMG +80%',
      c: 6,
      sw: 'Rebuke',
      hits: [{ categories: ['charged'], critRate: 10, critDmg: 80 }],
    }),
  ],
  Charlotte: [
    kit({
      id: 'charlotte-a4',
      label: 'Diversified Investigation: Cryo DMG +5% per non-Fontaine member',
      a: 4,
      st: ['Non-Fontaine members', 3],
      start: notFromFontaine,
      stats: { cryoDmg: 5 },
    }),
    kit({
      id: 'charlotte-c2',
      label: 'C2: ATK +10/20/30% after the Skill hits 1/2/3 enemies',
      c: 2,
      st: ['Enemies hit', 3],
      start: () => 1,
      stats: { atkPct: 10 },
    }),
    kit({ id: 'charlotte-c4', label: 'C4: Burst DMG +10% against marked enemies', c: 4, sw: 'Enemy marked', stats: { burstDmg: 10 } }),
  ],
  Xianyun: [
    kit({
      id: 'xianyun-a4-own',
      label: 'Consider, the Adeptus in Her Realm: her own Plunging Attacks add 200% of ATK (up to 9,000; C2: 400%, up to 18,000), 8 hits',
      a: 4,
      sw: 'Adeptal Assistance',
      hits: ({ con }) => [{ categories: ['plunging'], addFromStat: { stat: 'atk', per: con >= 2 ? 4 : 2, cap: con >= 2 ? 18000 : 9000 }, addHits: 8 }],
    }),
    kit({ id: 'xianyun-c2', label: 'C2: ATK +20% after the Skill', c: 2, sw: 'After the Skill', stats: { atkPct: 20 } }),
    kit({
      id: 'xianyun-c6',
      label: 'C6: Driftcloud Wave CRIT DMG +15/35/70% after 1/2/3 leaps',
      c: 6,
      st: ['Leaps', 3],
      hits: ({ n }) => [{ labels: [1, 2, 3].map((i) => `Driftcloud Wave DMG (${i})`), critDmg: [0, 15, 35, 70][n] ?? 0 }],
    }),
  ],
  Chiori: [
    kit({ id: 'chiori-a1', label: 'Tailor Made: Tailoring infuses her attacks with Geo', a: 1, sw: 'Tailoring', hits: [infuse] }),
    kit({
      id: 'chiori-a4',
      label: 'The Finishing Touch: Geo DMG +20% after a member makes a Geo construct',
      a: 4,
      sw: 'Geo construct made',
      onWith: makesConstruct,
      stats: { geoDmg: 20 },
    }),
    kit({ id: 'chiori-c6', label: 'C6: Normal Attacks add 235% of DEF', c: 6, hits: [{ categories: ['normal'], addTerms: { def: 235 } }] }),
  ],
  Sigewinne: [
    kit({
      id: 'sigewinne-tier',
      label: 'Rebound Hydrotherapy: Bolstering Bubblebalm DMG +5% per size (held up to 2)',
      st: ['Bubblebalm size', 2],
      hits: ({ n }) => [{ labels: ['Bolstering Bubblebalm DMG'], scale: 0.05 * n }],
    }),
    kit({ id: 'sigewinne-a1-own', label: 'Requires Appropriate Rest: Hydro DMG +8% after the Skill', a: 1, sw: 'After the Skill', stats: { hydroDmg: 8 } }),
    kit({
      id: 'sigewinne-c6',
      label: 'C6: Burst CRIT Rate +0.4% and CRIT DMG +2.2% per 1,000 Max HP (up to 20% and 110%)',
      c: 6,
      hits: [{ categories: ['burst'], fromEm: { stat: 'hp', over: 0, critPer: 0.0004, critCap: 20, critDmgPer: 0.0022, critDmgCap: 110 } }],
    }),
  ],
  Sethos: [
    kit({
      id: 'sethos-a4',
      label: 'The Sand King\'s Boon: Shadowpiercing Shots add 700% of Elemental Mastery, 4 shots',
      a: 4,
      sw: 'Scorching Sandshade',
      hits: [{ labels: ['Shadowpiercing Shot DMG'], addTerms: { elementalMastery: 700 }, addHits: 4 }],
    }),
    kit({
      id: 'sethos-burst',
      label: 'Twilight Meditation: Dusk Bolts, Charged Attack DMG, add a share of Elemental Mastery',
      hits: ({ level }) => [{ labels: DUSK_BOLTS, addTerms: { elementalMastery: S.sethosBurst[level('burst')] } }],
    }),
    kit({ id: 'sethos-c1', label: 'C1: Shadowpiercing Shot CRIT Rate +15%', c: 1, hits: [{ labels: ['Shadowpiercing Shot DMG'], critRate: 15 }] }),
    kit({ id: 'sethos-c2', label: 'C2: Electro DMG +15% per stack (up to 2)', c: 2, st: ['Stacks', 2], stats: { electroDmg: 15 } }),
  ],
  Clorinde: [
    kit({
      id: 'clorinde-a1',
      label: 'Dark-Shattering Flame: Night Watch attacks and the Burst add 20% of ATK per stack (up to 1,800; C2: 30%, up to 2,700)',
      a: 1,
      st: ['Stacks', 3],
      start: (party) => (party.elements.some((element) => element !== 'Electro') ? 3 : 0),
      hits: ({ n, con }) =>
        [NIGHT_WATCH, undefined].map((labels) => ({
          ...(labels ? { labels } : { categories: ['burst'] }),
          addFromStat: { stat: 'atk', per: (con >= 2 ? 0.3 : 0.2) * n, cap: con >= 2 ? 2700 : 1800 },
        })),
    }),
    kit({
      id: 'clorinde-a4',
      label: 'Lawful Remuneration: CRIT Rate +10% per change of Bond of Life (up to 2)',
      a: 4,
      st: ['Stacks', 2],
      stats: { critRate: 10 },
    }),
    kit({
      id: 'clorinde-c4',
      label: 'C4: Burst DMG +2% per 1% of Bond of Life (up to 200%)',
      c: 4,
      st: ['Bond of Life (% of Max HP)', 100],
      stats: { burstDmg: 2 },
    }),
    kit({
      id: 'clorinde-c6',
      label: 'C6: CRIT Rate +10% and CRIT DMG +70% after the Skill',
      c: 6,
      sw: 'After the Skill',
      stats: { critRate: 10, critDmg: 70 },
    }),
  ],
  Kachina: [
    kit({ id: 'kachina-a1', label: 'Mountain Echoes: Geo DMG +20% after a Nightsoul Burst', a: 1, sw: 'After a Nightsoul Burst', stats: { geoDmg: 20 } }),
    kit({ id: 'kachina-a4', label: 'The Weight of Stone: Turbo Twirly adds 20% of DEF', a: 4, hits: [{ categories: ['skill'], addTerms: { def: 20 } }] }),
  ],
  Mualani: [
    kit({
      id: 'mualani-momentum',
      label: 'Sharky\'s Bite adds a share of Max HP per Wave Momentum, more for the Surging Bite at 3',
      st: ['Wave Momentum (3: Surging Bite)', 3],
      hits: ({ n, level }) => [{
        labels: ['Sharky\'s Bite Base DMG'],
        addTerms: { hp: n * S.mualaniStack[level('skill')] + (n >= 3 ? S.mualaniSurging[level('skill')] : 0) },
      }],
    }),
    kit({
      id: 'mualani-a4',
      label: 'Natlan\'s Greatest Guide: the Burst adds 15% of Max HP per Wavechaser\'s Exploits stack',
      a: 4,
      st: ['Stacks', 3],
      start: (party) => Math.min(3, Math.ceil(nightsoulBursts(party, 20))),
      hits: ({ n }) => [{ categories: ['burst'], addTerms: { hp: 15 * n } }],
    }),
    kit({
      id: 'mualani-c1',
      label: 'C1: the first Surging Bite in Nightsoul\'s Blessing adds 66% of Max HP',
      c: 1,
      sw: 'First Surging Bite',
      hits: ({ con }) => [{ labels: ['Sharky\'s Bite Base DMG'], addTerms: { hp: 66 }, ...(con >= 6 ? {} : { addHits: 1 }) }],
    }),
    kit({ id: 'mualani-c4', label: 'C4: Burst DMG +75%', c: 4, stats: { burstDmg: 75 } }),
  ],
  Chasca: [
    kit({
      id: 'chasca-a1',
      label: 'Bullet Trick: Shining Shadowhunt Shell DMG +15/35/65% with 1/2/3 Pyro, Hydro, Cryo or Electro elements in the party (one more at C2)',
      a: 1,
      sw: 'Nightsoul\'s Blessing',
      hits: ({ party, con }) => {
        const elements = new Set(party.elements.filter((element) => element !== 'Anemo' && element !== 'Geo' && element !== 'Dendro')).size
        return [{ labels: ['Shining Shadowhunt Shell DMG'], dmgBonus: [0, 15, 35, 65][Math.min(3, elements + (con >= 2 ? 1 : 0))] }]
      },
    }),
    kit({
      id: 'chasca-c6',
      label: 'C6: Multitarget shots\' CRIT DMG +120%',
      c: 6,
      sw: 'Fatal Rounds',
      onWith: hasAbsorbed,
      hits: [{ labels: CHASCA_SHELLS, critDmg: 120 }],
    }),
  ],
  Ororon: [
    kit({
      id: 'ororon-c1',
      label: 'C1: Hypersense DMG +50% against marked enemies',
      c: 1,
      sw: 'Enemy marked',
      hits: [{ labels: ['A1: Hypersense DMG'], dmgBonus: 50 }],
    }),
    kit({
      id: 'ororon-c2',
      label: 'C2: Electro DMG +8% after the Burst, +8% more per enemy hit (up to 40%)',
      c: 2,
      st: ['Enemies hit', 4],
      start: () => 1,
      stats: ({ n }) => ({ electroDmg: 8 + 8 * n }),
    }),
  ],
  LanYan: [
    kit({
      id: 'lanyan-a4',
      label: 'Skyfeather Blessing: the Skill adds 309% and the Burst 774% of Elemental Mastery',
      a: 4,
      hits: [{ categories: ['skill'], addTerms: { elementalMastery: 309 } }, { categories: ['burst'], addTerms: { elementalMastery: 774 } }],
    }),
  ],
  Ineffa: [
    kit({
      id: 'ineffa-c1-own',
      label: 'C1: Lunar-Charged DMG +2.5% per 100 ATK (up to 50%)',
      c: 1,
      sw: 'After her shield',
      fromStat: [{ keys: ['lunarcharged'], stat: 'atk', per: 0.025, cap: 50 }],
    }),
  ],

  // Characters with more in damage/combatEffects.ts
  KamisatoAyaka: [
    kit({
      id: 'ayaka-c6',
      label: 'C6: Charged Attack DMG +298%, once every 10s (2 a rotation)',
      c: 6,
      sw: 'Usurahi Butou',
      hits: [{ categories: ['charged'], dmgBonus: 298, bonusHits: 6 }],
    }),
  ],
  Lisa: [
    kit({
      id: 'lisa-a4-own',
      label: 'Static Electricity Field: enemies hit by Lightning Rose have DEF -15%',
      a: 4,
      sw: 'Hit by Lightning Rose',
      debuffs: { defShred: 15 },
    }),
  ],
  Barbara: [kit({ id: 'barbara-c2-own', label: 'C2: Hydro DMG +15% during her Skill', c: 2, sw: 'During the Skill', stats: { hydroDmg: 15 } })],
  Diluc: [
    kit({ id: 'diluc-c1', label: 'C1: DMG +15% against enemies above 50% HP', c: 1, sw: 'Enemy above 50% HP', stats: { allDmg: 15 } }),
    kit({ id: 'diluc-c2', label: 'C2: ATK +10% per hit taken (up to 3)', c: 2, st: ['Stacks', 3], stats: { atkPct: 10 } }),
    kit({
      id: 'diluc-c4',
      label: 'C4: the 2nd and 3rd Skill hits\' DMG +40% in rhythm',
      c: 4,
      sw: 'In rhythm',
      hits: [{ labels: ['2-Hit DMG', '3-Hit DMG'], talent: 'skill', dmgBonus: 40 }],
    }),
    kit({
      id: 'diluc-c6',
      label: 'C6: the next 2 Normal Attacks after each of his 6 Skill hits deal +30% DMG',
      c: 6,
      sw: 'After the Skill',
      hits: [{ categories: ['normal'], dmgBonus: 30, bonusHits: 12 }],
    }),
  ],
  Razor: [
    kit({
      id: 'razor-c6',
      label: 'C6 (Hexerei): CRIT Rate +10% and CRIT DMG +50%',
      c: 6,
      hex: true,
      sw: 'After a lightning strike',
      stats: { critRate: 10, critDmg: 50 },
    }),
  ],
  Fischl: [kit({ id: 'fischl-c2', label: 'C2: summoning Oz adds 200% of ATK', c: 2, hits: [{ labels: ['Summoning DMG'], addTerms: { atk: 200 } }] })],
  Bennett: [
    kit({
      id: 'bennett-burst-own',
      label: 'Fantastic Voyage: his own ATK bonus from base ATK (+20% at C1)',
      sw: 'In his Burst field',
      final: (s, { level, con }) => ({ atk: s('baseAtk') * (S.bennettAtk[level('burst')] + (con >= 1 ? 0.2 : 0)) }),
    }),
    kit({
      id: 'bennett-c2',
      label: 'C2: Energy Recharge +30% below 70% HP',
      c: 2,
      off: 'Below 70% HP',
      // Nothing of his own takes his HP; Furina's Skill does
      onWith: ({ members = [] }) => members.some(({ id }) => id === 'Furina'),
      stats: { energyRecharge: 30 },
    }),
  ],
  Keqing: [
    kit({ id: 'keqing-c4', label: 'C4: ATK +25% after an Electro reaction', c: 4, sw: 'After an Electro reaction', onWith: reacts, stats: { atkPct: 25 } }),
    kit({
      id: 'keqing-c6',
      label: 'C6: Electro DMG +6% each for a Normal Attack, Charged Attack, Skill and Burst',
      c: 6,
      st: ['Stacks', 4],
      stats: { electroDmg: 6 },
    }),
  ],
  Faruzan: [
    kit({
      id: 'faruzan-burst-own',
      label: 'The Wind\'s Secret Ways: her own Anemo DMG Bonus, and the enemy\'s Anemo RES -30%',
      sw: 'Prayerful Wind\'s Benefit',
      stats: ({ level }) => ({ anemoDmg: S.faruzanAnemo[level('burst')] }),
      debuffs: { resShred: { Anemo: 30 } },
    }),
    {
      id: 'faruzan-a4-own',
      label: 'Lost Wisdom of the Seven Caverns: her own Anemo hits add 32% of her base ATK',
      toggle: { kind: 'switch', label: 'Prayerful Wind\'s Benefit' },
      hitFlats: ({ character }) => ascensionOf(character) >= 4 ? [{ flat: 0.32 * baseAtkOf(character), triggers: Infinity, elements: ['Anemo'] }] : [],
      confidence: 'sourced',
    },
    kit({
      id: 'faruzan-c6-own',
      label: 'C6: Anemo CRIT DMG +40%',
      c: 6,
      sw: 'Prayerful Wind\'s Benefit',
      hits: [{ categories: ALL_KINDS, elementalOnly: true, critDmg: 40 }],
    }),
  ],
  Venti: [
    kit({
      id: 'venti-c2-own',
      label: 'C2: the enemy\'s Anemo and Physical RES -12% after his Skill hits (-24% with 2 Hexerei in the party)',
      c: 2,
      sw: 'Hit by his Skill',
      debuffs: ({ hexerei }) => ({ resShred: { Anemo: hexerei >= 2 ? 24 : 12, Physical: hexerei >= 2 ? 24 : 12 } }),
    }),
    kit({
      id: 'venti-c4-own',
      label: 'C4: Anemo DMG +25% after his Skill or Burst (Hexerei) or an energy pickup',
      c: 4,
      sw: 'After his Skill or Burst',
      stats: { anemoDmg: 25 },
    }),
    kit({
      id: 'venti-c6-own',
      label: 'C6: the enemy\'s Anemo RES and RES of the absorbed element -20% in his Burst',
      c: 6,
      sw: 'In his Burst',
      // His absorbed element is the first of these in the party (damage/damage.ts elementOfHit)
      debuffs: ({ party }) => {
        const absorbed = (['Pyro', 'Hydro', 'Electro', 'Cryo'] as Element[]).find((element) => party.elements.includes(element))
        return { resShred: { Anemo: 20, ...(absorbed ? { [absorbed]: 20 } : {}) } }
      },
    }),
    kit({ id: 'venti-c6-crit', label: 'C6 (Hexerei): CRIT DMG +100% against enemies in his Burst', c: 6, sw: 'In his Burst', stats: { critDmg: 100 } }),
  ],
  KaedeharaKazuha: [
    kit({
      id: 'kazuha-a4-own',
      label: 'Poetics of Fuubutsu: +0.04% DMG of the element he absorbs per point of his Elemental Mastery',
      a: 4,
      sw: 'After a Swirl',
      final: (s, { party }) => absorbedDmg(party, 0.04 * s('elementalMastery')),
    }),
    kit({ id: 'kazuha-c2-own', label: 'C2: Elemental Mastery +200 in his Burst field', c: 2, sw: 'In his Burst field', stats: { elementalMastery: 200 } }),
    kit({
      id: 'kazuha-plunge',
      label: 'Midare Ranzan: the Plunging Attack after his Skill deals Anemo DMG',
      sw: 'After the Skill',
      hits: [{ categories: ['plunging'], infuse: true }],
    }),
    kit({
      id: 'kazuha-c6',
      label: 'C6: an Anemo infusion, and Normal, Charged and Plunging Attack DMG +0.2% per Elemental Mastery',
      c: 6,
      sw: 'After the Skill or Burst',
      final: (s) => attacks(0.2 * s('elementalMastery')),
      hits: [infuse],
    }),
  ],
  Sucrose: [
    kit({
      id: 'sucrose-hexerei-own',
      label: 'Hexerei: with 2 Hexerei in the party, her own DMG +5.71% after her Skill, and +7.14% more after her Burst',
      hex: true,
      st: ['1 after her Skill, 2 after her Burst too', 2],
      stats: ({ n }) => ({ allDmg: n >= 2 ? 5.7143 + 7.1429 : 5.7143 }),
    }),
    kit({
      id: 'sucrose-c6-own',
      label: 'C6: +20% DMG of the element her Burst absorbs',
      c: 6,
      sw: 'After her Burst',
      stats: ({ party }) => absorbedDmg(party, 20),
    }),
  ],
  Beidou: [
    kit({
      id: 'beidou-counter',
      label: 'Tidecaller: the Skill adds a share of ATK per hit taken (up to 2)',
      st: ['Hits taken', 2],
      hits: ({ n, level }) => [{ labels: ['Base DMG'], addTerms: { atk: n * S.beidouCounter[level('skill')] } }],
    }),
  ],
  Xingqiu: [
    kit({
      id: 'xingqiu-c2-own',
      label: 'C2: the enemy\'s Hydro RES -15% after his rain swords hit',
      c: 2,
      sw: 'Hit by rain swords',
      debuffs: { resShred: { Hydro: 15 } },
    }),
    kit({ id: 'xingqiu-c4', label: 'C4: the Skill deals x1.5 during the Burst', c: 4, sw: 'During the Burst', hits: [{ categories: ['skill'], scale: 0.5 }] }),
  ],
  Zhongli: [
    kit({
      id: 'zhongli-shield-own',
      label: 'Jade Shield: Elemental and Physical RES -20% for nearby enemies',
      sw: 'Protected by the Jade Shield',
      debuffs: { resShred: { all: 20 } },
    }),
    kit({
      id: 'zhongli-a4',
      label: 'Dominance of Earth: Normal, Charged and Plunging Attacks add 1.39%, Skill hits 1.9% and the Burst 33% of Max HP',
      a: 4,
      hits: [
        { categories: ATTACKS, addTerms: { hp: 1.39 } },
        { categories: ['skill'], addTerms: { hp: 1.9 } },
        { categories: ['burst'], addTerms: { hp: 33 } },
      ],
    }),
  ],
  Ganyu: [
    kit({
      id: 'ganyu-a1',
      label: 'Undivided Heart: Frostflake Arrow and Bloom CRIT Rate +20% after firing one',
      a: 1,
      sw: 'After a Frostflake Arrow',
      hits: [{ labels: ['Frostflake Arrow DMG', 'Frostflake Arrow Bloom DMG'], critRate: 20 }],
    }),
  ],
  HuTao: [
    kit({ id: 'hutao-c2', label: 'C2: Blood Blossom adds 10% of Max HP', c: 2, hits: [{ labels: ['Blood Blossom DMG'], addTerms: { hp: 10 } }] }),
    kit({
      id: 'hutao-c6',
      label: 'C6: CRIT Rate +100% for 10s when her HP drops below 25% (once per 60s)',
      c: 6,
      off: 'Dropped below 25% HP',
      stats: { critRate: 100 },
    }),
  ],
  Yoimiya: [
    kit({
      id: 'yoimiya-skill',
      label: 'Niwabi Fire-Dance: Normal Attack multipliers rise by Skill level, infused with Pyro',
      sw: 'During the Skill',
      hits: ({ level }) => [{ categories: ['normal'], infuse: true, scale: S.yoimiyaNormal[level('skill')] / 100 }],
    }),
    kit({
      id: 'yoimiya-c6',
      label: 'C6: Normal Attacks have a 50% chance to fire another Blazing Arrow at 60% DMG, 30% more on average',
      c: 6,
      sw: 'During the Skill',
      hits: ({ level }) => [{ categories: ['normal'], scale: 0.3 * (1 + S.yoimiyaNormal[level('skill')] / 100) }],
    }),
    kit({ id: 'yoimiya-c1', label: 'C1: ATK +20% after an enemy with Aurous Blaze is defeated', c: 1, off: 'Defeated an enemy', stats: { atkPct: 20 } }),
    kit({ id: 'yoimiya-c2', label: 'C2: Pyro DMG +25% after a Pyro CRIT hit', c: 2, sw: 'After a CRIT hit', stats: { pyroDmg: 25 } }),
  ],
  Albedo: [
    kit({
      id: 'albedo-a4-own',
      label: 'Homuncular Nature: Elemental Mastery +125 after his Burst',
      a: 4,
      sw: 'After his Burst',
      stats: { elementalMastery: 125 },
    }),
    kit({
      id: 'albedo-c6-own',
      label: 'C6: DMG +17% while shielded in his Solar Isotoma field',
      c: 6,
      sw: 'Shielded, in the field',
      onWith: crystallizes,
      stats: { allDmg: 17 },
    }),
    kit({
      id: 'albedo-a1-hexerei',
      label: 'A1 (Hexerei): Transient Blossoms add 240% of DEF',
      a: 1,
      hex: true,
      sw: 'Silver Isotoma',
      hits: [{ labels: ['Transient Blossom DMG'], addTerms: { def: 240 } }],
    }),
    kit({
      id: 'albedo-c1',
      label: 'C1 (Hexerei): with 2 Hexerei in the party, DEF +50%',
      c: 1,
      hex: true,
      sw: 'After a Transient Blossom',
      stats: { defPct: 50 },
    }),
    kit({
      id: 'albedo-c6-hexerei',
      label: 'C6 (Hexerei): Fatal Blossoms add 250% of DEF',
      c: 6,
      hex: true,
      hits: [{ labels: ['Fatal Blossom DMG'], addTerms: { def: 250 } }],
    }),
  ],
  Diona: [
    kit({ id: 'diona-c2', label: 'C2: Skill DMG +15%', c: 2, stats: { skillDmg: 15 } }),
    kit({ id: 'diona-c6-hp', label: 'C6: Max HP +25%', c: 6, stats: { hpPct: 25 } }),
    kit({
      id: 'diona-c6-own',
      label: 'C6: Elemental Mastery +200 above 50% HP in her Burst field',
      c: 6,
      sw: 'In the field above 50% HP',
      stats: { elementalMastery: 200 },
    }),
  ],
  Mona: [
    // Waterborne Destiny shows on the character screen: data/screenPassives.ts
    kit({
      id: 'mona-c6',
      // About two a rotation: each takes 3s to fill, in Illusory Torrent or beside an enemy with Omen (our estimate)
      label: 'C6: her next Charged Attack deals +60% DMG per second in Illusory Torrent or near an Omen (up to 3s), 2 a rotation',
      c: 6,
      st: ['Seconds', 3],
      hits: ({ n }) => [{ categories: ['charged'], dmgBonus: 60 * n, bonusHits: 2 }],
    }),
    kit({
      id: 'mona-c6-omen',
      label: 'C6: Charged Attacks deal x2 against enemies with Omen',
      c: 6,
      sw: 'Enemy has Omen',
      hits: [{ categories: ['charged'], scale: 1 }],
    }),
  ],
  RaidenShogun: [
    kit({
      id: 'raiden-eye-own',
      label: 'Eye of Stormy Judgment: Burst DMG Bonus from her 90 energy cost, by Skill level',
      sw: 'Has the Eye',
      stats: ({ level }) => ({ burstDmg: S.raidenEye[level('skill')] * BURST_ENERGY_COST.RaidenShogun }),
    }),
    // Enlightened One shows on the character screen: data/screenPassives.ts
    kit({ id: 'raiden-c2', label: 'C2: the Burst ignores 60% of DEF', c: 2, hits: [{ categories: ['burst'], defIgnore: 60 }] }),
  ],
  Gorou: [
    kit({
      id: 'gorou-skill-own',
      label: 'Inuzaka All-Round Defense: DEF bonus in his field, by Skill level',
      sw: 'In his field',
      stats: ({ level }) => ({ def: S.gorouDef[level('skill')] }),
    }),
    kit({
      id: 'gorou-skill-geo-own',
      label: 'Inuzaka All-Round Defense: Geo DMG +15% with 3 Geo members',
      sw: 'In his field',
      stats: ({ party }) => (members(party, 'Geo') >= 3 ? { geoDmg: 15 } : {}),
    }),
    kit({ id: 'gorou-a1-own', label: 'Heedless of the Wind and Weather: DEF +25% after his Burst', a: 1, sw: 'After his Burst', stats: { defPct: 25 } }),
    kit({
      id: 'gorou-a4',
      label: 'A Favor Repaid: the Skill adds 156% and the Burst\'s hits 15.6% of DEF',
      a: 4,
      hits: [{ categories: ['skill'], addTerms: { def: 156 } }, { categories: ['burst'], addTerms: { def: 15.6 } }],
    }),
    kit({
      id: 'gorou-c6-own',
      label: 'C6: Geo CRIT DMG +10/20/40% with 1/2/3 Geo members',
      c: 6,
      sw: 'After his Skill or Burst',
      hits: ({ party }) => [{ categories: ALL_KINDS, elementalOnly: true, critDmg: [0, 10, 20, 40][Math.min(3, members(party, 'Geo'))] }],
    }),
  ],
  Yelan: [
    kit({
      id: 'yelan-a4-own',
      label: 'Adapt With Ease: DMG +1%, +3.5% per second in her Burst (up to 50%), while she is on the field',
      a: 4,
      st: ['Seconds into her Burst', 14, 7],
      stats: ({ n, onField }) => (onField ? { allDmg: Math.min(50, 1 + 3.5 * n) } : {}),
    }),
  ],
  Shenhe: [
    kit({
      id: 'shenhe-quill-own',
      label: 'Icy Quill: her own Cryo hits add a share of her ATK, for 5 hits after a press or 7 after a hold',
      st: ['Quill hits (5 press, 7 hold)', 7, 5],
      hits: ({ n, level }) => [{ categories: ALL_KINDS, elementalOnly: true, addTerms: { atk: S.shenheQuill[level('skill')] }, addHits: n }],
    }),
    kit({
      id: 'shenhe-burst-own',
      label: 'Divine Maiden\'s Deliverance: the enemy\'s Cryo and Physical RES shred in her field',
      sw: 'In the field',
      debuffs: ({ level }) => ({ resShred: { Cryo: S.shenheRes[level('burst')], Physical: S.shenheRes[level('burst')] } }),
    }),
    kit({ id: 'shenhe-a1-own', label: 'Deific Embrace: Cryo DMG +15% in her Burst field', a: 1, sw: 'In the field', stats: { cryoDmg: 15 } }),
    kit({
      id: 'shenhe-a4-own',
      label: 'Spirit Communion Seal: Skill and Burst DMG +15% after her Skill press',
      a: 4,
      sw: 'After her Skill press',
      stats: { skillDmg: 15, burstDmg: 15 },
    }),
    kit({
      id: 'shenhe-a4-hold-own',
      label: 'Spirit Communion Seal: Normal, Charged and Plunging Attack DMG +15% after her Skill hold',
      a: 4,
      off: 'After her Skill hold',
      stats: attacks(15),
    }),
    kit({
      id: 'shenhe-c2-own',
      label: 'C2: Cryo CRIT DMG +15% in her Burst field',
      c: 2,
      sw: 'In the field',
      hits: [{ categories: ALL_KINDS, elementalOnly: true, critDmg: 15 }],
    }),
    kit({
      id: 'shenhe-c4',
      label: 'C4: the Skill\'s DMG +5% per Skyfrost Mantra (up to 50)',
      c: 4,
      st: ['Skyfrost Mantra', 50],
      hits: ({ n }) => [{ categories: ['skill'], dmgBonus: 5 * n }],
    }),
  ],
  Tighnari: [
    kit({
      id: 'tighnari-a1',
      label: 'Keen Sight: Elemental Mastery +50 after a Wreath Arrow',
      a: 1,
      sw: 'After a Wreath Arrow',
      stats: { elementalMastery: 50 },
    }),
    kit({ id: 'tighnari-c1', label: 'C1: Charged Attack CRIT Rate +15%', c: 1, hits: [{ categories: ['charged'], critRate: 15 }] }),
    kit({ id: 'tighnari-c2', label: 'C2: Dendro DMG +20% with enemies in his Skill field', c: 2, sw: 'Enemies in the field', stats: { dendroDmg: 20 } }),
  ],
  Nilou: [
    kit({
      id: 'nilou-a1-own',
      label: 'Golden Chalice\'s Bounty: Elemental Mastery +100 after being hit by Dendro attacks',
      a: 1,
      off: 'Hit by Dendro',
      onWith: chaliceParty,
      stats: { elementalMastery: 100 },
    }),
    // The teammates' half is team/buffs.ts nilou-a4-bloom
    kit({
      id: 'nilou-a4-own',
      label: 'Dreamy Dance of Aeons: her own Bountiful Core (Bloom) DMG +9% per 1,000 Max HP above 30,000 (up to 400%)',
      a: 4,
      off: 'Golden Chalice\'s Bounty (Dendro and Hydro party)',
      onWith: chaliceParty,
      fromStat: [{ keys: ['bloom'], stat: 'hp', per: 0.009, over: 30000, cap: 400 }],
    }),
    kit({ id: 'nilou-c1', label: 'C1: Luminous Illusion DMG +65%', c: 1, hits: [{ labels: ['Luminous Illusion Wheel DMG'], dmgBonus: 65 }] }),
  ],
  Cyno: [
    kit({ id: 'cyno-burst-em', label: 'Sacred Rite: Wolf\'s Swiftness: Elemental Mastery +100', sw: 'During the Burst', stats: { elementalMastery: 100 } }),
    kit({
      id: 'cyno-a4',
      label:
        'Authority Over the Nine Bows: Pactsworn Pathclearer Normal Attacks add 150% and Duststalker Bolts 250% of Elemental Mastery (their Stellar-Conduct hits 600%)',
      a: 4,
      hits: [
        { categories: ['normal'], talent: 'burst', addTerms: { elementalMastery: 150 } },
        { labels: ['A1: Duststalker Bolt DMG'], addTerms: { elementalMastery: 250 } },
        { labels: ['A1: Duststalker Bolt Stellar-Conduct DMG'], special: { flat: { elementalMastery: 600 } } },
      ],
    }),
    kit({ id: 'cyno-c2-electro', label: 'C2: Electro DMG +10% per Normal Attack hit (up to 5)', c: 2, st: ['Stacks', 5], stats: { electroDmg: 10 } }),
  ],
  Nahida: [
    kit({
      id: 'nahida-burst-pyro',
      label: 'Illusory Heart: Tri-Karma Purification DMG Bonus with 1 or 2 Pyro members in the party (one more at C1)',
      sw: 'During her Burst',
      hits: ({ party, con, level }) => {
        const pyro = members(party, 'Pyro')
        if (pyro === 0) return []
        return [{ labels: ['Tri-Karma Purification DMG'], dmgBonus: (pyro + (con >= 1 ? 1 : 0) >= 2 ? S.nahidaPyro2 : S.nahidaPyro1)[level('burst')] }]
      },
    }),
    kit({
      id: 'nahida-a1-own',
      label: 'Compassion Illuminated: 25% of her own Elemental Mastery in her Burst field (up to 250; a teammate with more isn\'t counted)',
      a: 1,
      sw: 'In her Burst field',
      final: (s) => ({ elementalMastery: Math.min(250, 0.25 * s('elementalMastery')) }),
    }),
    kit({ id: 'nahida-c2-lunar-own', label: 'C2: Lunar-Bloom CRIT Rate +10% and CRIT DMG +20%', c: 2, specialCrit: { lunarbloom: { rate: 10, dmg: 20 } } }),
    kit({
      id: 'nahida-c4',
      label: 'C4: Elemental Mastery +100/120/140/160 with 1/2/3/4 marked enemies',
      c: 4,
      st: ['Marked enemies', 4],
      start: () => 1,
      stats: ({ n }) => ({ elementalMastery: 80 + 20 * n }),
    }),
    kit({
      id: 'nahida-c6-a4',
      label: 'C6: Karmic Oblivion gets the A4 bonuses too',
      c: 6,
      hits: [{ labels: ['C6: Tri-Karma Purification: Karmic Oblivion DMG'], fromEm: { over: 200, dmgPer: 0.1, dmgCap: 80, critPer: 0.03, critCap: 24 } }],
    }),
  ],
  Yaoyao: [
    kit({ id: 'yaoyao-c1-own', label: 'C1: Dendro DMG +15% after a Radish explodes', c: 1, sw: 'Hit by a Radish', stats: { dendroDmg: 15 } }),
    kit({
      id: 'yaoyao-c4',
      label: 'C4: Elemental Mastery +0.3% of Max HP (up to 120)',
      c: 4,
      sw: 'After the Skill or Burst',
      final: (s) => ({ elementalMastery: Math.min(120, 0.003 * s('hp')) }),
    }),
  ],
  Baizhu: [
    kit({
      id: 'baizhu-a1',
      label: 'Five Fortunes Forever: Dendro DMG +25% while the active member is at 50% HP or more',
      a: 1,
      sw: 'Active member at 50% HP or more',
      stats: { dendroDmg: 25 },
    }),
    kit({
      id: 'baizhu-a4-own',
      label: 'All Things Are of the Earth: his own Bloom-type, Burning, Aggravate, Spread and Lunar-Bloom DMG by his Max HP',
      a: 4,
      sw: 'After his healing',
      fromStat: [
        { keys: ['burning', ...BLOOMS], stat: 'hp', per: 0.002, cap: 100 },
        { keys: ['aggravate', 'spread'], stat: 'hp', per: 0.0008, cap: 40 },
        { keys: ['lunarbloom'], stat: 'hp', per: 0.0007, cap: 35 },
      ],
    }),
    kit({ id: 'baizhu-c6', label: 'C6: Spiritveins add 8% of Max HP', c: 6, hits: [{ labels: ['Spiritvein DMG'], addTerms: { hp: 8 } }] }),
  ],
  Neuvillette: [
    kit({
      id: 'neuvillette-c2',
      label: 'C2: Equitable Judgment CRIT DMG +14% per Past Draconic Glory (up to 3)',
      c: 2,
      st: ['Draconic Glories', 3],
      start: draconicGlories,
      hits: ({ n }) => [{ labels: ['Charged Attack: Equitable Judgment', 'C6: extra current DMG'], critDmg: 14 * n }],
    }),
  ],
  Furina: [
    kit({
      id: 'furina-members',
      label: 'Salon Members deal x1.1/1.2/1.3/1.4 with 1/2/3/4 members above 50% HP to draw from',
      st: ['Members losing HP', 4],
      start: ({ elements }) => Math.min(4, elements.length),
      hits: ({ n }) => [{ labels: FURINA_MEMBERS, scale: 0.1 * n }],
    }),
    kit({
      id: 'furina-a4',
      label: 'Unheard Confession: Salon Member DMG +0.7% per 1,000 Max HP (up to 28%)',
      a: 4,
      hits: [{ labels: FURINA_MEMBERS, fromEm: { stat: 'hp', over: 0, dmgPer: 0.0007, dmgCap: 28 } }],
    }),
    kit({
      id: 'furina-c2',
      label: 'C2: Max HP +0.35% per Fanfare point over the maximum (up to 140%)',
      c: 2,
      st: ['Max HP bonus (%)', 140],
      stats: { hpPct: 1 },
    }),
    kit({
      id: 'furina-c6',
      label: 'C6: attacks are infused with Hydro and add 18% of Max HP (Pneuma: +25% more), 6 hits',
      c: 6,
      st: ['1 Ousia, 2 Pneuma', 2],
      hits: ({ n }) => [infuse, { categories: ATTACKS, addTerms: { hp: n >= 2 ? 43 : 18 }, addHits: 6 }],
    }),
  ],
  Chevreuse: [
    kit({
      id: 'chevreuse-a1-own',
      label: 'Vanguard\'s Coordinated Tactics: the enemy\'s Pyro and Electro RES -40% after Overloaded (Pyro + Electro party)',
      a: 1,
      sw: 'After Overloaded',
      debuffs: ({ party: { elements } }) =>
        elements.every((element) => element === 'Pyro' || element === 'Electro') && elements.includes('Pyro') && elements.includes('Electro')
          ? { resShred: { Pyro: 40, Electro: 40 } }
          : {},
    }),
    kit({
      id: 'chevreuse-a4-own',
      label: 'Vertical Force Coordination: her own ATK +1% per 1,000 Max HP (up to 40%)',
      a: 4,
      sw: 'After her Overcharged Ball',
      final: (s) => ({ atk: s('baseAtk') * Math.min(40, s('hp') / 1000) / 100 }),
    }),
  ],
  Arlecchino: [
    kit({
      id: 'arlecchino-c6-burst',
      label: 'C6: the Burst adds 700% of ATK x Bond of Life',
      c: 6,
      st: ['Bond of Life (% of Max HP)', 200, 85],
      hits: ({ n }) => [{ categories: ['burst'], addTerms: { atk: 7 * n } }],
    }),
  ],
  Emilie: [
    kit({
      id: 'emilie-c6',
      label: 'C6: Normal and Charged Attacks are infused with Dendro and add 300% of ATK',
      c: 6,
      sw: 'After the Skill or Burst',
      hits: [{ categories: ['normal', 'charged'], infuse: true, addTerms: { atk: 300 } }],
    }),
  ],
  Kinich: [
    kit({
      id: 'kinich-c2-first',
      label: 'C2: the first Scalespiker Cannon in Nightsoul\'s Blessing deals +100% DMG',
      c: 2,
      hits: ['Scalespiker Cannon DMG', 'C6: Scalespiker Cannon bounce DMG'].map((label) => ({ labels: [label], dmgBonus: 100, bonusHits: 1 })),
    }),
  ],
  Xilonen: [
    kit({
      id: 'xilonen-shred-own',
      label: 'Yohual\'s Scratch: the enemy\'s Geo RES shred, by Skill level',
      sw: 'Source Sample active',
      debuffs: ({ level }) => ({ resShred: { Geo: S.xilonenRes[level('skill')] } }),
    }),
    kit({
      id: 'xilonen-a1',
      label: 'Netotiliztli\'s Echoes: Normal and Plunging Attack DMG +30% with fewer than 2 converted Samples',
      a: 1,
      off: 'Fewer than 2 converted',
      // Each Pyro, Hydro, Electro or Cryo member converts one
      onWith: (party) => members(party, ...ABSORBED) < 2,
      stats: { normalDmg: 30, plungingDmg: 30 },
    }),
    kit({ id: 'xilonen-a4', label: 'Portable Armored Sheath: DEF +20% after a Nightsoul Burst', a: 4, sw: 'After a Nightsoul Burst', stats: { defPct: 20 } }),
    kit({
      id: 'xilonen-c4-own',
      label: 'C4: her own attacks add 65% of DEF, 6 hits',
      c: 4,
      sw: 'After the Skill',
      hits: [{ categories: ATTACKS, addTerms: { def: 65 }, addHits: 6 }],
    }),
    kit({
      id: 'xilonen-c6',
      label: 'C6: Normal and Plunging Attacks add 300% of DEF',
      c: 6,
      sw: 'Imperishable Night\'s Blessing',
      hits: [{ categories: ['normal', 'plunging'], addTerms: { def: 300 } }],
    }),
  ],
  Mavuika: [
    kit({
      id: 'mavuika-c2-flamestrider',
      label: 'C2: Flamestrider Normal Attacks add 60%, Charged Attacks 90% and Sunfell Slice 120% of ATK',
      c: 2,
      sw: 'Flamestrider form',
      hits: [
        { labels: FLAMESTRIDER_NORMAL, addTerms: { atk: 60 } },
        { labels: FLAMESTRIDER_CHARGED, addTerms: { atk: 90 } },
        { categories: ['burst'], addTerms: { atk: 120 } },
      ],
    }),
  ],
  Citlali: [
    kit({
      id: 'citlali-a4',
      label: 'Mamaloaco\'s Frigid Rain: Frostfall Storm adds 90% and Ice Storm 1,200% of Elemental Mastery',
      a: 4,
      hits: [{ labels: ['Frostfall Storm DMG'], addTerms: { elementalMastery: 90 } }, { labels: ['Ice Storm DMG'], addTerms: { elementalMastery: 1200 } }],
    }),
    kit({ id: 'citlali-c2-own', label: 'C2: Elemental Mastery +125', c: 2, stats: { elementalMastery: 125 } }),
    kit({ id: 'citlali-c6-own', label: 'C6: her own DMG +2.5% per point (up to 40)', c: 6, st: ['Points', 40], stats: { allDmg: 2.5 } }),
  ],
  Iansan: [
    kit({
      id: 'iansan-burst-own',
      label: 'The Three Principles of Power: ATK +27% of her ATK at 42 Nightsoul points, while she is on the field (capped by Burst level)',
      sw: 'On the field, Kinetic Energy at 42',
      onWith: onTheField,
      final: (s, { level }) => ({ atk: Math.min(S.iansanCap[level('burst')], 0.27 * s('atk')) }),
    }),
    kit({
      id: 'iansan-a1',
      label: 'Enhanced Resistance Training: ATK +20% after Swift Stormflight',
      a: 1,
      sw: 'After Swift Stormflight',
      stats: { atkPct: 20 },
    }),
    kit({
      id: 'iansan-c6-own',
      label: 'C6: DMG +25% while she is on the field (Extreme Force)',
      c: 6,
      sw: 'Extreme Force',
      onWith: onTheField,
      stats: { allDmg: 25 },
    }),
  ],
  YumemizukiMizuki: [
    kit({
      id: 'mizuki-c6-em',
      label: 'C6: CRIT Rate +0.04% (up to 20%) and CRIT DMG +0.16% (up to 80%) per Elemental Mastery above 500',
      c: 6,
      final: (s) => {
        const over = Math.max(0, s('elementalMastery') - 500)
        return { critRate: Math.min(20, 0.04 * over), critDmg: Math.min(80, 0.16 * over) }
      },
    }),
  ],
  Varesa: [
    kit({
      id: 'varesa-c4-plunge',
      label: 'C4: Plunging Attacks add 500% of ATK (up to 20,000) after a Burst outside Fiery Passion',
      c: 4,
      sw: 'Diligent Refinement',
      hits: [{ categories: ['plunging'], excludeLabels: ['Volcano Kablam DMG'], addFromStat: { stat: 'atk', per: 5, cap: 20000 }, addHits: 1 }],
    }),
    kit({
      id: 'varesa-c4-burst',
      label: 'C4: Fiery Passion Flying Kick and Volcano Kablam DMG +100%',
      c: 4,
      sw: 'In Fiery Passion',
      hits: [{ labels: ['Fiery Passion Flying Kick DMG', 'Volcano Kablam DMG'], dmgBonus: 100 }],
    }),
    kit({
      id: 'varesa-c6',
      label: 'C6: Plunging Attack and Burst CRIT Rate +10% and CRIT DMG +100%',
      c: 6,
      hits: [{ categories: ['plunging', 'burst'], critRate: 10, critDmg: 100 }],
    }),
  ],
  Escoffier: [
    kit({
      id: 'escoffier-a4-own',
      label: 'Inspiration-Immersed Seasoning: the enemy\'s Cryo and Hydro RES -5/10/15/55% with 1/2/3/4 Hydro or Cryo members',
      a: 4,
      sw: 'Hit by her Skill or Burst',
      debuffs: ({ party }) => {
        const shred = [0, 5, 10, 15, 55][members(party, 'Hydro', 'Cryo')] ?? 0
        return { resShred: { Cryo: shred, Hydro: shred } }
      },
    }),
  ],
  Ifa: [
    kit({
      id: 'ifa-a1-own',
      label: 'A1: Lunar-Charged DMG +0.2% and Stellar Swirl DMG +0.24% per Rescue Essential (up to 150, 200 at C2)',
      a: 1,
      st: ['Rescue Essentials', 200],
      start: (party) => rescueEssentials(party, 200),
      reactions: ({ n, con }) => {
        const points = Math.min(n, con >= 2 ? 200 : 150)
        return { lunarcharged: 0.2 * points, stellarswirl: 0.24 * points }
      },
    }),
    kit({
      id: 'ifa-a4',
      label: 'Mutual Aid Agreement: Elemental Mastery +80 after a Nightsoul Burst',
      a: 4,
      sw: 'After a Nightsoul Burst',
      stats: { elementalMastery: 80 },
    }),
    kit({ id: 'ifa-c4', label: 'C4: Elemental Mastery +100 after the Burst', c: 4, sw: 'After the Burst', stats: { elementalMastery: 100 } }),
  ],
  Skirk: [
    kit({
      id: 'skirk-c2',
      label: 'C2: ATK +70% after the Burst\'s Havoc: Extinction. It reaches her Seven-Phase Flash attacks only, so turn it on for rotations without Burst hits',
      c: 2,
      off: 'Havoc: Extinction',
      stats: { atkPct: 70 },
    }),
  ],
  Lauma: [
    kit({
      id: 'lauma-pale-hymn-own',
      label: 'Pale Hymn: her own Lunar-Bloom DMG adds a share of Elemental Mastery by Burst level (C2: +400%), up to 36 hits',
      sw: 'Pale Hymn stacks',
      specialFlat: ({ level, con }) => ({
        lunarbloom: { stat: 'elementalMastery', perAtk: 100 * S.laumaPaleHymn[level('burst')] + (con >= 2 ? 400 : 0), hits: 36 },
      }),
    }),
    kit({
      id: 'lauma-pale-hymn-bloom-own',
      label: 'Pale Hymn: her own Bloom, Hyperbloom and Burgeon add a share of Elemental Mastery by Burst level (C2: +500%), up to 36 triggers',
      sw: 'Pale Hymn stacks',
      reactionFlats: ({ level, con }) => {
        const flat = { perEm: S.laumaBloom[level('burst')] + (con >= 2 ? 500 : 0), hits: 36 }
        return { bloom: flat, hyperbloom: flat, burgeon: flat }
      },
    }),
    kit({
      id: 'lauma-a1-own',
      label: 'A1: Lunar-Bloom CRIT Rate +10% and CRIT DMG +20% after her Skill (Moonsign: Ascendant Gleam)',
      a: 1,
      gleam: true,
      sw: 'After her Skill',
      specialCrit: { lunarbloom: { rate: 10, dmg: 20 } },
    }),
    kit({ id: 'lauma-c2-own', label: 'C2: Lunar-Bloom DMG +40% (Moonsign: Ascendant Gleam)', c: 2, gleam: true, reactions: { lunarbloom: 40 } }),
  ],
  Aino: [
    kit({
      id: 'aino-c6-own',
      label: 'C6: Lunar Reaction DMG +15% after her Burst (+20% more at Moonsign: Ascendant Gleam), while she is on the field',
      c: 6,
      sw: 'On the field, after her Burst',
      onWith: onTheField,
      reactions: ({ party }) => lunar(party.moonsign >= 2 ? 35 : 15),
    }),
  ],
  Durin: [
    kit({
      id: 'durin-light-own',
      label: 'A1: in his light form, the enemy\'s Pyro RES -20% (-35% with 2 Hexerei in the party)',
      a: 1,
      off: 'Light form',
      // The default rotation's form (defaultRotations.ts Durin)
      onWith: (party) => durinLight(party) && durinLightReacts(party),
      debuffs: ({ hexerei }) => ({ resShred: { Pyro: hexerei >= 2 ? 35 : 20 } }),
    }),
  ],
  Linnea: [
    kit({
      id: 'linnea-c1-own',
      label: 'C1: her own Lunar-Crystallize hits add 75% of DEF (x1.5 at C6), Million Ton Crush 150% per stack instead (5; C6: 10 at x0.75)',
      c: 1,
      sw: 'C1 stacks',
      specialFlat: ({ con }) => ({ lunarcrystallize: { stat: 'def', perAtk: con >= 6 ? 112.5 : 75, hits: Infinity } }),
      hits: ({ con }) => [{ labels: ['Lumi Million Ton Crush DMG'], special: { flat: { def: con >= 6 ? 1125 - 112.5 : 750 - 75 } } }],
    }),
    kit({
      id: 'linnea-c2-crush',
      label: 'C2: Million Ton Crush CRIT DMG +150%',
      c: 2,
      hits: [{ labels: ['Lumi Million Ton Crush DMG'], special: { critDmg: 150 } }],
    }),
  ],
  Nefer: [
    kit({
      id: 'nefer-c1',
      label: 'C1: Phantasm Performance\'s Lunar-Bloom hits gain 60% of Elemental Mastery',
      c: 1,
      hits: [{ labels: NEFER_SHADES, special: { terms: { elementalMastery: 60 } } }],
    }),
  ],
  Columbina: [
    kit({
      id: 'columbina-burst-own',
      label: 'Burst domain: her own Lunar Reaction DMG Bonus, by Burst level',
      sw: 'In her Burst domain',
      reactions: ({ level }) => lunar(S.columbinaLunar[level('burst')]),
    }),
    kit({
      id: 'columbina-c4',
      label: 'C4: Gravity Interference adds 12.5% of Max HP (Lunar-Bloom: 2.5% per hit)',
      c: 4,
      hits: [
        { labels: ['Gravity Interference: Lunar-Charged DMG', 'Gravity Interference: Lunar-Crystallize DMG'], special: { flat: { hp: 12.5 } } },
        { labels: ['Gravity Interference: Lunar-Bloom DMG ×5'], special: { flat: { hp: 2.5 } } },
      ],
    }),
  ],
  Zibai: [
    kit({
      id: 'zibai-a1',
      label: 'A1: Spirit Steed\'s Stride 2-Hit adds 60% of DEF',
      a: 1,
      sw: 'Selenic Descent',
      hits: [{ labels: ['Spirit Steed\'s Stride 2-Hit DMG'], special: { flat: { def: 60 } } }],
    }),
    kit({
      id: 'zibai-c1',
      label: 'C1: the first Spirit Steed\'s Stride in a Lunar Phase Shift deals +220% Lunar-Crystallize DMG',
      c: 1,
      hits: [{ labels: ['Spirit Steed\'s Stride 2-Hit DMG'], special: { bonus: 220 }, bonusHits: 1 }],
    }),
    kit({
      id: 'zibai-c2-stride',
      label: 'C2: Spirit Steed\'s Stride 2-Hit adds 550% of DEF more (Moonsign: Ascendant Gleam)',
      c: 2,
      gleam: true,
      hits: [{ labels: ['Spirit Steed\'s Stride 2-Hit DMG'], special: { flat: { def: 550 } } }],
    }),
    kit({
      id: 'zibai-c4',
      label: 'C4: Lunar Phase Shift 4-Hit Additional DMG x2.5',
      c: 4,
      sw: 'Scattermoon Splendor',
      hits: [{ labels: ['Lunar Phase Shift 4-Hit Additional DMG'], scale: 1.5 }],
    }),
  ],
  Sandrone: [
    kit({ id: 'sandrone-a1-prism', label: 'A1: the second Prism Shot deals x4 while Decoding', a: 1, sw: 'Decoding', hits: [{ labels: PRISM, scale: 3 }] }),
    kit({
      id: 'sandrone-a1-ray',
      label: 'A1: Convective Inhibition Ray deals +10% per stack',
      a: 1,
      st: ['Stacks', 10],
      hits: ({ n }) => [{ labels: RAY, scale: 0.1 * n }],
    }),
    kit({
      id: 'sandrone-c2',
      label: 'C2: Condensed Beam CRIT DMG +40%, +20% per stack (up to 3)',
      c: 2,
      st: ['Stacks', 3],
      hits: ({ n }) => [{ labels: BEAM, critDmg: 40 + 20 * n, special: { critDmg: 40 + 20 * n } }],
    }),
  ],
  Vodyanitsa: [
    kit({
      id: 'vodyanitsa-song',
      label: 'Song of Ages Past: her Burst\'s multiplier rises by Burst level',
      sw: 'Song of Ages Past',
      hits: ({ level }) => [{ categories: ['burst'], scale: S.vodyanitsaSong[level('burst')] / 100 }],
    }),
    kit({
      id: 'vodyanitsa-lead-vocal-own',
      label: 'Lead Vocal: her own Hydro hits add 140 DMG per 1,000 Max HP above 40,000 (up to 3,500), 25 hits',
      a: 4,
      sw: 'On the field',
      onWith: (party) => onTheField(party) && !dealsStellarSwirl(party),
      hits: [{ categories: ALL_KINDS, elementalOnly: true, addFromStat: { stat: 'hp', per: 0.14, over: 40000, cap: 3500 }, addHits: 25 }],
    }),
  ],
  Vesna: [
    kit({
      id: 'vesna-a1',
      label: 'A1: Spirit Blades deal +10% per stack (up to 6)',
      a: 1,
      st: ['Stacks', 6],
      hits: ({ n }) => [{ labels: SPIRIT_BLADE, scale: 0.1 * n }],
    }),
    kit({ id: 'vesna-c2', label: 'C2: ATK +40% at 6 A1 stacks', c: 2, sw: '6 stacks', stats: { atkPct: 40 } }),
  ],
  Odette: [
    kit({
      id: 'odette-a4',
      label: 'A4: her Stellar reaction hits deal x(1 + 1.5% per 100 ATK above 1,000), up to 30%',
      a: 4,
      hits: [{ labels: ODETTE_STELLAR, special: { scale: { stat: 'atk', per: 0.00015, over: 1000, cap: 0.3 } } }],
    }),
    kit({ id: 'odette-c6-self', label: 'C6: her own Stellar reaction DMG elevated by another 20%', c: 6, elevation: stellar(20) }),
  ],
}
