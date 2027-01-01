import type {
  CombatContext,
  CombatEffect,
  CombatParty,
  EffectToggle,
} from 'lib/games/genshin/damage/combatEffects'
import type { SpecialKind } from 'lib/games/genshin/damage/damage'
import { BURST_ENERGY_COST } from 'lib/games/genshin/damage/kitScalings'
import { healing } from 'lib/games/genshin/data/healers'
import {
  hpChanges,
  othersHpChange,
} from 'lib/games/genshin/data/kitConditions'
import { makesShield } from 'lib/games/genshin/data/shielders'
import {
  NIGHTSOUL,
  reactsAbout,
  reactsWith,
} from 'lib/games/genshin/team/buffHelpers'
import {
  type Element,
  ELEMENT_DMG_STAT,
  type GenshinCharacter,
  type GenshinStatKey,
} from 'lib/games/genshin/types'

// What the wearer's own weapon does in combat, for the weapons not written out in combatEffects.ts WEAPON_EFFECTS (which
// joins them). Amounts and conditions from genshin-optimizer's weapon sheets (MIT, Copyright (c) 2020 frzyc), read Dec 30
// 2026. What reaches teammates is in team/weaponBuffs.ts. Every 3 to 5 star weapon needs an entry in one of the three, or a
// reason in WEAPONS_WITHOUT_EFFECTS (weaponEffects.test.ts); the page says when the worn one has none.
//
// Where a condition isn't always met, `start` or `onWith` says how much of it we count; "our estimate" when no source does

type Stats = Partial<Record<GenshinStatKey, number>>
// R1, with a quarter of it more per refinement; or all five where the steps differ
type Value = number | readonly [number, number, number, number, number]
type Amounts = Partial<Record<GenshinStatKey | 'ownElement', Value>>

const at = (value: Value, refinement: number) => (typeof value === 'number' ? value * (1 + 0.25 * (refinement - 1)) : value[refinement - 1] ?? value[4])
const count = ({ setting }: Pick<CombatContext, 'setting'>) => (typeof setting === 'number' ? setting : 1)

function amounts(values: Amounts, { character, refinement }: Pick<CombatContext, 'character' | 'refinement'>, times = 1): Stats {
  const stats: Stats = {}
  for (const [key, value] of Object.entries(values) as [GenshinStatKey | 'ownElement', Value][]) {
    const stat = key === 'ownElement' ? character.element && ELEMENT_DMG_STAT[character.element] : key
    if (stat) stats[stat] = (stats[stat] ?? 0) + times * at(value, refinement)
  }
  return stats
}

type Extra = Omit<CombatEffect, 'id' | 'label' | 'toggle' | 'premod' | 'confidence'> & { confidence?: CombatEffect['confidence'] }

// Always on, but not on the stat screen (DMG for one kind of hit)
const always = (id: string, label: string, values: Amounts, extra: Extra = {}): CombatEffect => ({
  id,
  label,
  premod: (c) => amounts(values, c),
  confidence: 'sourced',
  ...extra,
})
// Behind a switch, on unless onWith says otherwise
type OnWith = (party: CombatParty, character: GenshinCharacter) => boolean
const when = (id: string, label: string, sw: string, values: Amounts, onWith?: OnWith | 'off', extra: Extra = {}): CombatEffect => ({
  ...always(id, label, values, extra),
  toggle: { kind: 'switch', label: sw, ...(onWith === 'off' ? { offByDefault: true } : onWith ? { onWith } : {}) },
})
// Per stack; start: how many we count, all of them without it
const perStack = (
  id: string,
  label: string,
  max: number,
  values: Amounts,
  start?: number | ((character: GenshinCharacter, party?: CombatParty) => number | undefined),
  extra: Extra = {},
): CombatEffect => ({
  ...always(id, label, values, extra),
  toggle: { kind: 'stacks', label: 'Stacks', max, ...(start === undefined ? {} : { start: typeof start === 'number' ? () => start : start }) } as EffectToggle,
  premod: (c) => amounts(values, c, count(c)),
})
// From the party alone
const byParty = (id: string, label: string, premod: NonNullable<CombatEffect['premod']>): CombatEffect => ({ id, label, premod, confidence: 'sourced' })

const has = (...elements: Element[]): OnWith => ({ elements: members }) => members.some((element) => elements.includes(element))
const triggers = (...kinds: SpecialKind[]): OnWith => ({ reactions }) => kinds.some((kind) => reactions.includes(kind))
const LUNAR: SpecialKind[] = ['lunarcharged', 'lunarbloom', 'lunarcrystallize']
const STELLAR: SpecialKind[] = ['stellarconduct', 'stellarswirl']
const isStellar = triggers(...STELLAR)
const each = <T>(kinds: SpecialKind[], value: T) => Object.fromEntries(kinds.map((kind) => [kind, value])) as Partial<Record<SpecialKind, T>>
const others = ({ elements }: CombatParty, character: GenshinCharacter) => {
  const same = elements.filter((element) => element === character.element).length
  return { same: Math.max(0, same - 1), different: elements.length - same }
}
const shielded: OnWith = ({ members = [] }) => members.some(makesShield)
const healed: OnWith = ({ members = [] }) => members.some(healing)

// What the wearer and this party can set off
const reacts: OnWith = ({ elements }, { element }) => reactsWith(element, elements)
// Electro and Hydro reactions, which Crystallize isn't listed with
const reactsListed = (about: Element): OnWith => ({ elements }, { element }) => element !== 'Geo' && reactsAbout([about], element, elements)
const CRYSTALLIZES: Element[] = ['Pyro', 'Hydro', 'Electro', 'Cryo']
const crystallizes = ({ elements, reactions }: CombatParty) =>
  reactions.includes('lunarcrystallize') || (elements.includes('Geo') && elements.some((element) => CRYSTALLIZES.includes(element)))
// Anemo swirls; Stellar Swirl also comes from Cryo on an Anemo Polestar
const swirls: OnWith = ({ elements, reactions }, { element }) =>
  element === 'Anemo' ? reactsWith(element, elements) : element === 'Cryo' && reactions.includes('stellarswirl')
// Someone who unlocks a Stellar kind, and the elements it takes: Cryo with Electro, or a Swirl
const dealsStellar: OnWith = ({ elements, reactions }) =>
  (reactions.includes('stellarconduct') && elements.includes('Cryo') && elements.includes('Electro'))
  || (reactions.includes('stellarswirl') && elements.includes('Anemo') && reactsWith('Anemo', elements))
const onTheField = ({ onField }: CombatParty) => onField !== false
const offTheField = ({ onField }: CombatParty) => onField === false
const hasTeammates = ({ elements }: CombatParty) => elements.length > 1

const NATLAN = new Set(['Kachina', 'Mualani', 'Kinich', 'Xilonen', 'Chasca', 'Ororon', 'Citlali', 'Mavuika', 'Iansan', 'Varesa', 'Ifa'])
const LIYUE = new Set([
  'Keqing',
  'Qiqi',
  'Beidou',
  'Xiangling',
  'Ningguang',
  'Chongyun',
  'Xingqiu',
  'Zhongli',
  'Xinyan',
  'Ganyu',
  'Xiao',
  'HuTao',
  'Yanfei',
  'Shenhe',
  'YunJin',
  'Yelan',
  'Yaoyao',
  'Baizhu',
  'Xianyun',
  'Gaming',
  'LanYan',
  'Zibai',
])

// The Golden Majesty weapons: ATK per hit, twice as much behind a shield
const goldenMajesty = (id: string): CombatEffect[] => [
  perStack(`${id}-stacks`, 'Golden Majesty: ATK +4% per hit, up to 5', 5, { atkPct: 4 }),
  when(`${id}-shielded`, 'Golden Majesty: ATK +20% more behind a shield (the 5 stacks count twice)', 'Shielded', { atkPct: 20 }, shielded),
]
// "Press the Advantage": ATK for defeated enemies, which one boss doesn't give
const blackcliff = (id: string) => [perStack(id, 'Press the Advantage: ATK +12% per enemy defeated, up to 3', 3, { atkPct: 12 }, 0)]
// "Focus": gone on every CRIT, so a CRIT build holds one or two of the five (our estimate)
const royal = (id: string) => [
  perStack(id, 'Focus: CRIT Rate +8% per hit without a CRIT, up to 5 (1 counted)', 5, { critRate: 8 }, 1, { confidence: 'unverified' }),
]
const baneOf = (id: string, a: Element, b: Element, value: Value) => [
  when(id, `DMG up against enemies affected by ${a} or ${b}`, `${a} or ${b} on the enemy`, { allDmg: value }, has(a, b)),
]
// Watatsumi Wavewalker: Burst DMG +0.12% per Energy the party's Bursts cost, up to 40%
const wavewalker = (id: string): CombatEffect[] => [{
  id,
  label: 'Watatsumi Wavewalker: Burst DMG +0.12% per point of the party\'s Burst costs, up to 40% (280 when the party isn\'t known)',
  premod: ({ party, refinement }) => {
    const energy = party.members?.length ? party.members.reduce((sum, { id: member }) => sum + (BURST_ENERGY_COST[member] ?? 60), 0) : 280
    return { burstDmg: Math.min(at(40, refinement), energy * at(0.12, refinement)) }
  },
  confidence: 'sourced',
}]
const moonsignEm = (id: string) => [
  when(id, 'Elemental Mastery +60 after a reaction, +60 more at Ascendant Gleam', 'After a reaction', { elementalMastery: 60 }, reacts),
  byParty(
    `${id}-gleam`,
    'Ascendant Gleam: Elemental Mastery +60 more',
    ({ character, party, refinement }) => ({ elementalMastery: party.moonsign >= 2 && reacts(party, character) ? at(60, refinement) : 0 }),
  ),
]
const lithic = (id: string) => [byParty(id, 'Lithic Axiom: ATK +7% and CRIT Rate +3% per party member from Liyue', ({ character, party, refinement }) => {
  const n = (party.members ?? [character]).filter((member) => LIYUE.has(member.id)).length
  return { atkPct: n * (7 + (refinement - 1)), critRate: n * (3 + (refinement - 1)) }
})]
const symbols = (id: string) => [
  perStack(
    id,
    'Elemental Mastery +40 per Symbol used (from healing), up to 3',
    3,
    { elementalMastery: 40 },
    (character, party) => healing(character) || (party && healed(party, character)) ? 3 : 0,
  ),
]
const marks = (id: string) => [
  perStack(
    id,
    'ATK +3% and elemental DMG +7% per Mark used (from healing), up to 3',
    3,
    { atkPct: [3, 4, 5, 6, 7], ownElement: [7, 8.5, 10, 11.5, 13] },
    (character, party) => healing(character) || (party && healed(party, character)) ? 3 : 0,
  ),
]
const lunarOf = (id: string, name: string, usual: 'bloom' | 'electrocharged', kind: SpecialKind): CombatEffect[] => [{
  id,
  label: `${name}: ${usual === 'bloom' ? 'Bloom' : 'Electro-Charged'} DMG +48%, its Lunar kind +12% (+12% more at Ascendant Gleam)`,
  reactions: ({ party, refinement }) => ({ [usual]: at(48, refinement), [kind]: at(12, refinement) * (party.moonsign >= 2 ? 2 : 1) }),
  confidence: 'sourced',
}]

export const MORE_WEAPON_EFFECTS: Record<string, CombatEffect[]> = {
  // 5 star swords
  SummitShaper: goldenMajesty('summit-shaper'),
  SplendorOfTranquilWaters: [
    perStack('splendor-skill', 'Skill DMG +8% each time the wearer\'s HP changes, up to 3', 3, { skillDmg: 8 }, hpChanges(3)),
    perStack('splendor-hp', 'Max HP +14% each time others\' HP changes, up to 2', 2, { hpPct: 14 }, othersHpChange(2)),
  ],
  UrakuMisugiri: [
    byParty('uraku-misugiri', 'Normal Attack DMG +16% and Skill DMG +24%, twice that after Geo DMG from the party', ({ party, refinement }) => {
      const times = party.elements.includes('Geo') ? 2 : 1
      return { normalDmg: times * at(16, refinement), skillDmg: times * at(24, refinement) }
    }),
  ],
  Absolution: [
    perStack(
      'absolution',
      'DMG +16% each time a Bond of Life grows, up to 3',
      3,
      { allDmg: 16 },
      ({ id }) => (['Clorinde', 'Arlecchino'].includes(id) ? 3 : 0),
    ),
  ],
  Azurelight: [
    when('azurelight', 'ATK +24% after the Skill', 'After the Skill', { atkPct: 24 }),
    when('azurelight-no-energy', 'At 0 Energy: ATK +24% more and CRIT DMG +40%', 'At 0 Energy', { atkPct: 24, critDmg: 40 }, (_, { id }) => id === 'Skirk'),
  ],
  LightbearingMoonshard: [
    when('lightbearing-moonshard', 'Lunar-Crystallize DMG +64% after the Skill', 'After the Skill', {}, undefined, {
      reactions: ({ refinement }) => ({ lunarcrystallize: at(64, refinement) }),
    }),
  ],
  WhitelakeFrostfeather: [
    perStack('whitelake-frostfeather', 'ATK +8% per stack, up to 3; at 3, Stellar Glimmer CRIT DMG +50%', 3, { atkPct: 8 }, undefined, {
      specialCrit: (c) => (count(c) >= 3 ? each(STELLAR, { dmg: at([50, 65, 80, 95, 110], c.refinement) }) : {}),
    }),
  ],
  ExaiphanesBlade: [
    {
      ...when('exaiphanes-blade', 'On the Traveler: ATK +16%, and from R2 CRIT DMG +6% per element attuned (6 counted)', 'Active', {}),
      premod: ({ character, refinement }) =>
        character.id.startsWith('Traveler') ? { atkPct: at([16, 20, 24, 32, 40], refinement), critDmg: refinement >= 2 ? 36 : 0 } : {},
    },
  ],
  BeyondTheChrysalis: [
    when('beyond-the-chrysalis-devotion', 'Devotion: CRIT DMG +56%', 'Devotion', { critDmg: [56, 72, 88, 104, 120] }, onTheField),
    when('beyond-the-chrysalis-defiance', 'Defiance: Stellar Swirl DMG +36%', 'Defiance', {}, onTheField, {
      reactions: ({ refinement }) => ({ stellarswirl: at(36, refinement) }),
    }),
  ],

  // 5 star claymores
  SkywardPride: [always('skyward-pride', 'DMG +8% (its vacuum blades aren\'t counted)', { allDmg: 8 })],
  TheUnforged: goldenMajesty('the-unforged'),
  BeaconOfTheReedSea: [
    when('reed-sea-skill', 'ATK +20% after the Skill hits', 'After the Skill', { atkPct: 20 }),
    when('reed-sea-hit', 'ATK +20% after taking DMG', 'After taking DMG', { atkPct: 20 }, 'off'),
    when('reed-sea-hp', 'Max HP +32% without a shield', 'No shield', { hpPct: 32 }, (party, character) => !shielded(party, character)),
  ],
  Verdict: [
    perStack(
      'verdict',
      'Skill DMG +18% per Seal, from Crystallize shards or Lunar-Crystallize, up to 2',
      2,
      { skillDmg: 18 },
      (_, party) => party && (crystallizes(party) ? 2 : 0),
    ),
  ],
  FangOfTheMountainKing: [
    // The Skill gives 1 per hit, a Burning or Burgeon reaction 3
    perStack('fang-of-the-mountain-king', 'Skill and Burst DMG +10% per Canopy\'s Favor, up to 6 (3 counted without Burning or Burgeon)', 6, {
      skillDmg: 10,
      burstDmg: 10,
    }, (character, party) => party && !(has('Pyro')(party, character) && has('Dendro')(party, character)) ? 3 : 6),
  ],
  AThousandBlazingSuns: [
    {
      ...when(
        'thousand-blazing-suns',
        'CRIT DMG +20% and ATK +28% after the Skill or Burst, 75% more in Nightsoul\'s Blessing',
        'After the Skill or Burst',
        {},
      ),
      premod: ({ character, refinement }) => {
        const times = NIGHTSOUL.has(character.id) ? 1.75 : 1
        return { critDmg: times * at(20, refinement), atkPct: times * at(28, refinement) }
      },
    },
  ],
  GestOfTheMightyWolf: [
    {
      ...perStack(
        'gest-of-the-mighty-wolf',
        'DMG +7.5% per stack, up to 4; with 2 Hexerei members CRIT DMG +7.5% too',
        4,
        {},
        (_, party) => (party?.onField === false ? 0 : 4),
      ),
      premod: (c) => {
        const value = count(c) * at([7.5, 9.5, 11.5, 13.5, 15.5], c.refinement)
        return { allDmg: value, ...(c.hexerei >= 2 ? { critDmg: value } : {}) }
      },
    },
  ],
  ATeaspoonOfTranscendence: [
    always('teaspoon-atk', 'ATK +28%', { atkPct: 28 }),
    perStack('teaspoon-stellar', 'Stellar Glimmer DMG +16% per stack, up to 3', 3, {}, undefined, {
      reactions: (c) => each(STELLAR, count(c) * at(16, c.refinement)),
    }),
  ],

  // 5 star polearms
  StarsealedEdict: [
    when('starsealed-edict', 'Crystal Compounding: Elemental Mastery +48 after the Skill', 'After the Skill', { elementalMastery: 48 }),
    perStack(
      'starsealed-edict-stacks',
      'Law of Combustion: Elemental Mastery +24 and Stellar-Conduct CRIT DMG +12% per reaction in the party, up to 3',
      3,
      { elementalMastery: 24 },
      (_, party) => party && (party.elements.some((element) => reactsWith(element, party.elements)) ? 3 : 0),
      { specialCrit: (c) => ({ stellarconduct: { dmg: count(c) * at(12, c.refinement) } }) },
    ),
  ],
  VortexVanquisher: goldenMajesty('vortex-vanquisher'),
  StaffOfTheScarletSands: [
    {
      id: 'scarlet-sands',
      label: 'Heat Haze at Horizon\'s End: ATK +28% of Elemental Mastery per stack, up to 3 (the first 52% is on the stat screen)',
      toggle: { kind: 'stacks', label: 'Stacks', max: 3 },
      final: (s, c) => ({ atk: (s.elementalMastery ?? 0) * count(c) * at(28, c.refinement) / 100 }),
      confidence: 'sourced',
    },
  ],
  CrimsonMoonsSemblance: [
    {
      ...perStack(
        'crimson-moon',
        'DMG +12% with a Bond of Life, +24% more while it is at least 30% of Max HP',
        2,
        {},
        ({ id }) => (id === 'Arlecchino' ? 2 : 1),
      ),
      toggle: { kind: 'stacks', label: '1 with a Bond, 2 at 30%', max: 2, start: ({ id }) => (id === 'Arlecchino' ? 2 : 1) },
      premod: (c) => ({
        allDmg: [0, at([12, 16, 20, 24, 28], c.refinement), at([36, 48, 60, 72, 84], c.refinement)][count(c)] ?? 0,
      }),
    },
  ],
  LumidouceElegy: [
    perStack(
      'lumidouce-elegy',
      'DMG +18% per stack from Burning, up to 2',
      2,
      { allDmg: [18, 23, 28, 33, 38] },
      (character, party) => party && !(has('Pyro')(party, character) && has('Dendro')(party, character)) ? 0 : 2,
    ),
  ],
  SymphonistOfScents: [
    byParty('symphonist-off-field', 'ATK +12% more while off the field', ({ onField, refinement }) => (onField ? {} : { atkPct: at(12, refinement) })),
  ],
  FracturedHalo: [when('fractured-halo-atk', 'ATK +24% after the Skill or Burst', 'After the Skill or Burst', { atkPct: 24 })],
  BloodsoakedRuins: [
    when('bloodsoaked-ruins-lunar', 'Lunar-Charged DMG +36% after the Burst', 'After the Burst', {}, undefined, {
      reactions: ({ refinement }) => ({ lunarcharged: at([36, 48, 60, 72, 84], refinement) }),
    }),
    when('bloodsoaked-ruins-crit', 'CRIT DMG +28% after a Lunar-Charged reaction', 'After Lunar-Charged', { critDmg: 28 }, triggers('lunarcharged')),
  ],
  DisasterAndRemorse: [
    {
      ...when('disaster-and-remorse', 'Normal, Charged, Skill and Burst DMG +40% (75% more with 2 Hexerei members)', 'Both states active', {}, onTheField),
      premod: ({ refinement, hexerei }) => {
        const value = at(40, refinement) * (hexerei >= 2 ? 1.75 : 1)
        return { normalDmg: value, chargedDmg: value, skillDmg: value, burstDmg: value }
      },
    },
  ],

  // 5 star catalysts
  MemoryOfDust: goldenMajesty('memory-of-dust'),
  JadefallsSplendor: [{
    id: 'jadefalls-splendor',
    label: 'Own element DMG +0.3% per 1,000 Max HP, up to 12%, after the Burst or making a shield',
    toggle: { kind: 'switch', label: 'After the Burst' },
    final: (s, { character, refinement }) =>
      character.element
        ? {
          [ELEMENT_DMG_STAT[character.element]]: Math.min(at([12, 20, 28, 36, 44], refinement), (s.hp ?? 0) / 1000 * at([0.3, 0.5, 0.7, 0.9, 1.1], refinement)),
        }
        : {},
    confidence: 'sourced',
  }],
  EverlastingMoonglow: [{
    id: 'everlasting-moonglow',
    label: 'Normal Attack DMG raised by 1% of Max HP',
    hits: ({ refinement }) => [{ categories: ['normal'], addTerms: { hp: 1 + 0.5 * (refinement - 1) } }],
    confidence: 'sourced',
  }],
  AThousandFloatingDreams: [
    byParty('floating-dreams-own', 'Elemental Mastery +32 per teammate of the wearer\'s element, own element DMG +10% per other one', (c) => {
      const { same, different } = others(c.party, c.character)
      return { elementalMastery: same * at(32, c.refinement), ...amounts({ ownElement: [10, 14, 18, 22, 26] }, c, different) }
    }),
  ],
  TulaytullahsRemembrance: [
    when('tulaytullah', 'Normal Attack DMG up to +48% within a few seconds of the Skill', 'After the Skill', { normalDmg: 48 }, onTheField),
  ],
  CashflowSupervision: [
    perStack(
      'cashflow',
      'Normal Attack DMG +16%, Charged Attack and Stellar-Conduct DMG +14% each time HP changes, up to 3',
      3,
      { normalDmg: 16, chargedDmg: 14 },
      hpChanges(3),
      {
        reactions: (c) => ({ stellarconduct: count(c) * at(14, c.refinement) }),
      },
    ),
  ],
  TomeOfTheEternalFlow: [
    perStack('eternal-flow', 'Charged Attack DMG +14% each time HP changes, up to 3', 3, { chargedDmg: [14, 18, 22, 26, 30] }, hpChanges(3)),
  ],
  SurfsUp: [
    // Starts at 4, loses one per Normal Attack hit and gains one per Vaporize
    perStack('surfs-up', 'Normal Attack DMG +12% per Scorching Summer, up to 4 (3 counted, our estimate)', 4, { normalDmg: 12 }, 3, {
      confidence: 'unverified',
    }),
  ],
  SunnyMorningSleepIn: [
    when('sunny-morning-swirl', 'Elemental Mastery +120 after a Swirl', 'After a Swirl', { elementalMastery: 120 }, swirls),
    when('sunny-morning-skill', 'Elemental Mastery +96 after the Skill hits', 'After the Skill', { elementalMastery: 96 }),
    when('sunny-morning-burst', 'Elemental Mastery +32 after the Burst hits', 'After the Burst', { elementalMastery: 32 }),
  ],
  VividNotions: [{
    id: 'vivid-notions',
    label: 'Plunging Attack CRIT DMG +28% after a plunge, +40% after the Skill or Burst',
    toggle: { kind: 'switch', label: 'Both active' },
    hits: ({ refinement }) => [{ categories: ['plunging'], critDmg: at(68, refinement) }],
    confidence: 'sourced',
  }],
  NightweaversLookingGlass: [
    when(
      'nightweaver-prayer',
      'Elemental Mastery +60 after the Skill deals Hydro or Dendro DMG',
      'After the Skill',
      { elementalMastery: 60 },
      (_, { element }) => element === 'Hydro' || element === 'Dendro',
    ),
    when('nightweaver-verse', 'Elemental Mastery +60 after a Lunar-Bloom reaction', 'After Lunar-Bloom', { elementalMastery: 60 }, triggers('lunarbloom')),
  ],
  ReliquaryOfTruth: [
    {
      ...perStack('reliquary-of-truth', 'Elemental Mastery +80 after the Skill, CRIT DMG +24% after Lunar-Bloom; both 50% more together', 2, {}),
      toggle: {
        kind: 'stacks',
        label: '1 after the Skill, 2 both',
        max: 2,
        start: (character, party) => (party && !triggers('lunarbloom')(party, character) ? 1 : 2),
      },
      premod: (c) => (count(c) >= 2 ? { elementalMastery: at(120, c.refinement), critDmg: at(36, c.refinement) } : { elementalMastery: at(80, c.refinement) }),
    },
  ],
  NocturnesCurtainCall: [
    when(
      'nocturnes-curtain-call',
      'Max HP +14% and Lunar Reaction CRIT DMG +60% after a Lunar Reaction',
      'After a Lunar Reaction',
      { hpPct: [14, 16, 18, 20, 22] },
      triggers(...LUNAR),
      {
        specialCrit: ({ refinement }) => each(LUNAR, { dmg: at([60, 80, 100, 120, 140], refinement) }),
      },
    ),
  ],
  QuantumCatalyst: [
    always('quantum-catalyst', 'Energy Recharge +18%; Normal and Charged Attacks gain 6% of Elemental Mastery', { energyRecharge: 18 }, {
      hits: ({ refinement }) => [{ categories: ['normal', 'charged'], addTerms: { elementalMastery: at(6, refinement) } }],
    }),
    perStack('quantum-catalyst-em', 'Elemental Mastery +10 per stack, up to 5', 5, { elementalMastery: [10, 12, 14, 16, 18] }),
  ],

  // 5 star bows
  PolarStar: [
    always('polar-star', 'Skill and Burst DMG +12%', { skillDmg: 12, burstDmg: 12 }),
    {
      ...perStack('polar-star-atk', 'Ashen Nightstar: ATK +10/20/30/48% at 1 to 4 stacks (3 counted, our estimate)', 4, {}, 3, { confidence: 'unverified' }),
      premod: (c) => ({ atkPct: at([0, 10, 20, 30, 48][count(c)] ?? 0, c.refinement) }),
    },
  ],
  HuntersPath: [{
    id: 'hunters-path',
    label: 'Tireless Hunt: Charged Attacks gain 160% of Elemental Mastery (12 hits per proc)',
    toggle: { kind: 'switch', label: 'After a Charged Attack' },
    hits: ({ refinement }) => [{ categories: ['charged'], addTerms: { elementalMastery: at(160, refinement) } }],
    confidence: 'sourced',
  }],
  TheFirstGreatMagic: [
    always('first-great-magic', 'Charged Attack DMG +16%', { chargedDmg: 16 }),
    byParty(
      'first-great-magic-atk',
      'ATK +16/32/48% with 1/2/3 party members of the wearer\'s element, the wearer included',
      ({ character, party, refinement }) => ({
        atkPct: at(16 * Math.min(3, others(party, character).same + 1), refinement),
      }),
    ),
  ],
  SilvershowerHeartstrings: [
    {
      ...perStack('silvershower', 'Max HP +12/24/40% at 1/2/3 stacks (Skill, a Bond of Life, healing); at 3, Burst CRIT Rate +28%', 3, {}, (character) =>
        // Her droplets give her the Bond
        1 + (character.id === 'Sigewinne' ? 1 : 0) + (healing(character) ? 1 : 0)),
      premod: (c) => ({ hpPct: at([0, 12, 24, 40][count(c)] ?? 0, c.refinement) }),
      hits: (c) => (count(c) >= 3 ? [{ categories: ['burst'], critRate: at(28, c.refinement) }] : []),
    },
  ],
  AstralVulturesCrimsonPlumage: [
    when('astral-vultures-atk', 'ATK +24% after a Swirl', 'After a Swirl', { atkPct: 24 }, swirls),
    byParty('astral-vultures-dmg', 'Charged Attack DMG +20/48% and Burst DMG +10/24% with 1/2 members of another element', (c) => {
      const n = Math.min(2, others(c.party, c.character).different)
      return { chargedDmg: at([0, 20, 48][n], c.refinement), burstDmg: at([0, 10, 24][n], c.refinement) }
    }),
  ],
  TheDaybreakChronicles: [
    // Falls over time in combat and grows with hits
    perStack('daybreak-chronicles', 'Normal, Skill and Burst DMG up to +60% (30% counted, our estimate)', 6, { normalDmg: 10, skillDmg: 10, burstDmg: 10 }, 3, {
      confidence: 'unverified',
    }),
  ],

  // 4 star swords
  RoyalLongsword: royal('royal-longsword'),
  LionsRoar: baneOf('lions-roar', 'Pyro', 'Electro', [20, 24, 28, 32, 36]),
  PrototypeRancour: [perStack('prototype-rancour', 'ATK and DEF +4% per hit, up to 4', 4, { atkPct: 4, defPct: 4 })],
  IronSting: [perStack('iron-sting', 'DMG +6% per stack from elemental DMG, up to 2', 2, { allDmg: 6 })],
  BlackcliffLongsword: blackcliff('blackcliff-longsword'),
  TheBlackSword: [always('the-black-sword', 'Normal and Charged Attack DMG +20%', { normalDmg: 20, chargedDmg: 20 })],
  TheAlleyFlash: [when('the-alley-flash', 'DMG +12% until taking DMG', 'Not hit', { allDmg: 12 })],
  SwordOfDescension: [byParty('sword-of-descension', 'On the Traveler: ATK +66', ({ character }) => (character.id.startsWith('Traveler') ? { atk: 66 } : {}))],
  FesteringDesire: [always('festering-desire', 'Skill DMG +16% and Skill CRIT Rate +6%', { skillDmg: 16 }, {
    hits: ({ refinement }) => [{ categories: ['skill'], critRate: at(6, refinement) }],
  })],
  KagotsurubeIsshin: [{ ...when('kagotsurube-isshin', 'ATK +15% after its blade hits', 'After the blade', {}), premod: () => ({ atkPct: 15 }) }],
  ToukabouShigure: [when('toukabou-shigure', 'DMG +16% against the enemy with the Cursed Parasol', 'Parasol on the enemy', { allDmg: 16 })],
  WolfFang: [
    always('wolf-fang', 'Skill and Burst DMG +16%', { skillDmg: 16, burstDmg: 16 }),
    perStack('wolf-fang-crit', 'Skill and Burst CRIT Rate +2% per hit of theirs, up to 4', 4, {}, undefined, {
      hits: (c) => [{ categories: ['skill', 'burst'], critRate: count(c) * at(2, c.refinement) }],
    }),
  ],
  FinaleOfTheDeep: [
    when('finale-of-the-deep', 'ATK +12% after the Skill', 'After the Skill', { atkPct: 12 }),
    {
      id: 'finale-of-the-deep-bond',
      label: 'ATK up by 2.4% of the Bond of Life healed away (25% of Max HP), up to 150',
      toggle: { kind: 'switch', label: 'Bond healed away', onWith: healed },
      final: (s, { refinement }) => ({ atk: Math.min(at(150, refinement), (s.hp ?? 0) * 0.25 * at(2.4, refinement) / 100) }),
      confidence: 'sourced',
    },
  ],
  FleuveCendreFerryman: [
    always('fleuve-cendre', 'Skill CRIT Rate +8%', {}, { hits: ({ refinement }) => [{ categories: ['skill'], critRate: at(8, refinement) }] }),
    when('fleuve-cendre-er', 'Energy Recharge +16% after the Skill', 'After the Skill', { energyRecharge: 16 }),
  ],
  TheDockhandsAssistant: symbols('dockhands-assistant'),
  SturdyBone: [{
    id: 'sturdy-bone',
    label: 'Normal Attacks gain 16% of ATK after a sprint (18 hits)',
    toggle: { kind: 'switch', label: 'After a sprint' },
    hits: ({ refinement }) => [{ categories: ['normal'], addTerms: { atk: at(16, refinement) } }],
    confidence: 'sourced',
  }],
  FluteOfEzpitzal: [when('flute-of-ezpitzal', 'DEF +16% after the Skill', 'After the Skill', { defPct: 16 })],
  CalamityOfEshu: [
    when('calamity-of-eshu', 'Behind a shield: Normal and Charged Attack DMG +20% and CRIT Rate +8%', 'Shielded', { normalDmg: 20, chargedDmg: 20 }, shielded, {
      hits: ({ refinement }) => [{ categories: ['normal', 'charged'], critRate: at(8, refinement) }],
    }),
  ],
  SerenitysCall: [
    when('serenitys-call', 'Max HP +16% after a reaction', 'After a reaction', { hpPct: 16 }, reacts),
    byParty('serenitys-call-gleam', 'Ascendant Gleam: Max HP +16% more', ({ character, party, refinement }) => ({
      hpPct: party.moonsign >= 2 && reacts(party, character) ? at(16, refinement) : 0,
    })),
  ],
  MoonweaversDawn: [{
    id: 'moonweavers-dawn',
    label: 'Burst DMG +20%, +16% more when the Burst costs at most 60 Energy, +28% when at most 40',
    premod: ({ character, refinement }) => {
      const cost = BURST_ENERGY_COST[character.id] ?? 80
      return { burstDmg: at(20 + (cost <= 40 ? 28 : cost <= 60 ? 16 : 0), refinement) }
    },
    confidence: 'sourced',
  }],
  HereticsMoltenBlade: [
    {
      ...perStack('heretics-molten-blade', 'On the field: ATK +18%, +1% more per stack up to 18 (9 counted, our estimate)', 18, {}, 9, {
        confidence: 'unverified',
      }),
      premod: (c): Stats => (c.onField ? { atkPct: at(18 + count(c), c.refinement) } : {}),
    },
  ],
  Emberwell: [
    when('emberwell', 'ATK +16% after a reaction', 'After a reaction', { atkPct: 16 }, reacts),
    when('emberwell-stellar', 'Stellar Glimmer DMG +16% after dealing it', 'After Stellar Glimmer', {}, dealsStellar, {
      reactions: ({ refinement }) => each(STELLAR, at(16, refinement)),
    }),
  ],
  NewBough: [{
    ...perStack('new-bough', 'Per stack, up to 3: ATK +4% and Elemental Mastery +20, or ATK +6% and Stellar Glimmer DMG +8% in a Stellar team', 3, {}),
    premod: (c) => amounts(isStellar(c.party, c.character) ? { atkPct: 6 } : { atkPct: 4, elementalMastery: 20 }, c, count(c)),
    reactions: (c) => (isStellar(c.party, c.character) ? each(STELLAR, count(c) * at(8, c.refinement)) : {}),
  }],
  SilverLight: [perStack('silver-light', 'Elemental Mastery +52 per stack, up to 2', 2, { elementalMastery: 52 })],

  // 4 star claymores
  RoyalGreatsword: royal('royal-greatsword'),
  TheBell: [when('the-bell', 'DMG +12% behind a shield', 'Shielded', { allDmg: 12 }, shielded)],
  Rainslasher: baneOf('rainslasher', 'Hydro', 'Electro', [20, 24, 28, 32, 36]),
  Whiteblind: [perStack('whiteblind', 'ATK and DEF +6% per hit, up to 4', 4, { atkPct: 6, defPct: 6 })],
  BlackcliffSlasher: blackcliff('blackcliff-slasher'),
  SerpentSpine: [perStack('serpent-spine', 'DMG +6% per 4s on the field, up to 5, one lost when hit', 5, { allDmg: [6, 7, 8, 9, 10] })],
  LithicBlade: lithic('lithic-blade'),
  LuxuriousSeaLord: [always('luxurious-sea-lord', 'Burst DMG +12% (its tuna isn\'t counted)', { burstDmg: 12 })],
  KatsuragikiriNagamasa: [always('katsuragikiri-nagamasa', 'Skill DMG +6%', { skillDmg: 6 })],
  Akuoumaru: wavewalker('akuoumaru'),
  MailedFlower: [when('mailed-flower', 'ATK +12% and Elemental Mastery +48 after the Skill or a reaction', 'Active', { atkPct: 12, elementalMastery: 48 })],
  TalkingStick: [
    when('talking-stick-pyro', 'ATK +16% while affected by Pyro', 'Pyro on the wearer', { atkPct: 16 }, 'off'),
    when('talking-stick-other', 'Elemental DMG +12% while affected by Hydro, Cryo, Electro or Dendro', 'One of them on the wearer', { ownElement: 12 }, 'off'),
  ],
  TidalShadow: [when('tidal-shadow', 'ATK +24% after being healed', 'Healed', { atkPct: 24 }, healed)],
  UltimateOverlordsMegaMagicSword: [perStack('mega-magic-sword', 'ATK +1% per Melusine helped in Merusea Village, up to 12', 12, { atkPct: 1 })],
  PortablePowerSaw: symbols('portable-power-saw'),
  FruitfulHook: [
    always('fruitful-hook', 'Plunging Attack CRIT Rate +16%', {}, { hits: ({ refinement }) => [{ categories: ['plunging'], critRate: at(16, refinement) }] }),
    when('fruitful-hook-dmg', 'Normal, Charged and Plunging Attack DMG +16% after a plunge', 'After a plunge', {
      normalDmg: 16,
      chargedDmg: 16,
      plungingDmg: 16,
    }),
  ],
  EarthShaker: [
    when(
      'earth-shaker',
      'Skill DMG +16% after a Pyro reaction in the party',
      'After a Pyro reaction',
      { skillDmg: 16 },
      ({ elements }) => elements.includes('Pyro') && elements.some((element) => element !== 'Pyro'),
    ),
  ],
  FlameForgedInsight: [
    when(
      'flame-forged-insight',
      'Elemental Mastery +60 after Electro-Charged, Bloom, Crystallize or their Lunar kinds',
      'After one',
      { elementalMastery: 60 },
      (party) => crystallizes(party) || (party.elements.includes('Hydro') && party.elements.some((element) => element === 'Electro' || element === 'Dendro')),
    ),
  ],
  MasterKey: moonsignEm('master-key'),
  ForgedByTheGoldenMelody: [
    // One of the three at a time, 10s each in turn: a third of each
    when(
      'golden-melody',
      'Harmonic Movement: ATK +18%, Elemental Mastery +120, then Stellar Glimmer DMG +28% (a third of each counted)',
      'Movement',
      {
        atkPct: 6,
        elementalMastery: 40,
      },
      undefined,
      { reactions: ({ refinement }) => each(STELLAR, at(28 / 3, refinement)) },
    ),
    when(
      'golden-melody-contrapuntal',
      'Contrapuntal: the same again after a Stellar Glimmer reaction',
      'After Stellar Glimmer',
      {
        atkPct: 6,
        elementalMastery: 40,
      },
      dealsStellar,
      { reactions: ({ refinement }) => each(STELLAR, at(28 / 3, refinement)) },
    ),
  ],
  BladeOfAtonement: [
    when('blade-of-atonement', 'Elemental Mastery +64 after a reaction', 'After a reaction', { elementalMastery: 64 }, reacts),
    when('blade-of-atonement-stellar', 'ATK +16% after Stellar Glimmer DMG', 'After Stellar Glimmer', { atkPct: 16 }, dealsStellar),
  ],

  // 4 star polearms
  DragonsBane: baneOf('dragons-bane', 'Hydro', 'Pyro', [20, 24, 28, 32, 36]),
  PrototypeStarglitter: [perStack('prototype-starglitter', 'Normal and Charged Attack DMG +8% per Skill, up to 2', 2, { normalDmg: 8, chargedDmg: 8 }, 1)],
  BlackcliffPole: blackcliff('blackcliff-pole'),
  Deathmatch: [when('deathmatch', 'ATK +24% with one enemy nearby (ATK and DEF +16% with more)', 'One enemy', { atkPct: 24 })],
  LithicSpear: lithic('lithic-spear'),
  RoyalSpear: royal('royal-spear'),
  KitainCrossSpear: [always('kitain-cross-spear', 'Skill DMG +6%', { skillDmg: 6 })],
  WavebreakersFin: wavewalker('wavebreakers-fin'),
  MissiveWindspear: [
    when('missive-windspear', 'ATK +12% and Elemental Mastery +48 after a reaction', 'After a reaction', { atkPct: 12, elementalMastery: 48 }, reacts),
  ],
  BalladOfTheFjords: [
    byParty('ballad-of-the-fjords', 'Elemental Mastery +120 with 3 different elements in the party', ({ party, refinement }) => ({
      elementalMastery: new Set(party.elements).size >= 3 ? at(120, refinement) : 0,
    })),
  ],
  ProspectorsDrill: marks('prospectors-drill'),
  MountainBracingBolt: [
    always('mountain-bracing-bolt', 'Skill DMG +12%', { skillDmg: 12 }),
    when('mountain-bracing-bolt-team', 'Skill DMG +12% more after a teammate\'s Skill', 'After a teammate\'s Skill', { skillDmg: 12 }, hasTeammates),
  ],
  FootprintOfTheRainbow: [when('footprint-of-the-rainbow', 'DEF +16% after the Skill', 'After the Skill', { defPct: 16 })],
  TamayurateiNoOhanashi: [when('tamayuratei', 'ATK +20% after the Skill', 'After the Skill', { atkPct: 20 })],
  ProspectorsShovel: lunarOf('prospectors-shovel', 'Swift and Sure', 'electrocharged', 'lunarcharged'),
  SacrificersStaff: [perStack('sacrificers-staff', 'ATK +8% and Energy Recharge +6% per Skill hit, up to 3', 3, { atkPct: 8, energyRecharge: 6 })],
  Frostbreath: [
    when(
      'frostbreath',
      'ATK +20% after a Cryo or Hydro reaction',
      'After one',
      { atkPct: 20 },
      ({ elements }, { element }) => reactsAbout(['Cryo', 'Hydro'], element, elements),
    ),
  ],
  SongOfTheVigil: [when('song-of-the-vigil', 'ATK +20% after Stellar Glimmer DMG', 'After Stellar Glimmer', { atkPct: 20 }, dealsStellar)],

  // 4 star catalysts
  TheWidsith: [
    // One of ATK +60%, elemental DMG +48% and Elemental Mastery +240 at random, for 10s out of 30: a third of each
    when('the-widsith', 'Debut: one of ATK +60%, elemental DMG +48% or Elemental Mastery +240 (a third of each counted)', 'After taking the field', {
      atkPct: 20,
      ownElement: 16,
      elementalMastery: 80,
    }),
  ],
  RoyalGrimoire: royal('royal-grimoire'),
  SolarPearl: [
    when('solar-pearl-skill', 'Skill and Burst DMG +20% after Normal Attack hits', 'After Normal Attacks', { skillDmg: 20, burstDmg: 20 }),
    when('solar-pearl-normal', 'Normal Attack DMG +20% after Skill or Burst hits', 'After the Skill or Burst', { normalDmg: 20 }),
  ],
  MappaMare: [
    perStack('mappa-mare', 'Elemental DMG +8% per reaction, up to 2', 2, { ownElement: 8 }, (character, party) => party && (reacts(party, character) ? 2 : 0)),
  ],
  BlackcliffAgate: blackcliff('blackcliff-agate'),
  WineAndSong: [when('wine-and-song', 'ATK +20% after a sprint', 'After a sprint', { atkPct: 20 })],
  DodocoTales: [
    when('dodoco-tales-charged', 'Charged Attack DMG +16% after Normal Attack hits', 'After Normal Attacks', { chargedDmg: 16 }),
    when('dodoco-tales-atk', 'ATK +8% after Charged Attack hits', 'After Charged Attacks', { atkPct: 8 }),
  ],
  OathswornEye: [when('oathsworn-eye', 'Energy Recharge +24% after the Skill', 'After the Skill', { energyRecharge: 24 })],
  FruitOfFulfillment: [
    {
      ...perStack(
        'fruit-of-fulfillment',
        'Elemental Mastery +24 and ATK -5% per reaction, up to 5',
        5,
        {},
        (character, party) => party && (reacts(party, character) ? 5 : 0),
      ),
      premod: (c) => ({ elementalMastery: count(c) * at([24, 27, 30, 33, 36], c.refinement), atkPct: -5 * count(c) }),
    },
  ],
  SacrificialJade: [
    when('sacrificial-jade', 'Max HP +32% and Elemental Mastery +40 after 5s off the field, for up to 10s on it', 'Off the field before', {
      hpPct: 32,
      elementalMastery: 40,
    }, hasTeammates),
  ],
  FlowingPurity: [
    when('flowing-purity', 'Elemental DMG +8% after the Skill', 'After the Skill', { ownElement: 8 }),
    {
      id: 'flowing-purity-bond',
      label: 'Elemental DMG +2% per 1,000 of the Bond of Life healed away (24% of Max HP), up to 12%',
      toggle: { kind: 'switch', label: 'Bond healed away', onWith: healed },
      final: (s, { character, refinement }) =>
        character.element ? { [ELEMENT_DMG_STAT[character.element]]: Math.min(at(12, refinement), (s.hp ?? 0) * 0.24 / 1000 * at(2, refinement)) } : {},
      confidence: 'sourced',
    },
  ],
  BalladOfTheBoundlessBlue: [
    perStack('boundless-blue', 'Normal Attack DMG +8% and Charged Attack DMG +6% per hit of theirs, up to 3', 3, { normalDmg: 8, chargedDmg: 6 }),
  ],
  WaveridingWhirl: [{
    ...when('waveriding-whirl', 'Max HP +20% after the Skill, +12% per Hydro member up to 2', 'After the Skill', {}),
    premod: ({ party, refinement }) => ({ hpPct: at(20 + 12 * Math.min(2, party.elements.filter((element) => element === 'Hydro').length), refinement) }),
  }],
  RingOfYaxche: [{
    id: 'ring-of-yaxche',
    label: 'Normal Attack DMG +0.6% per 1,000 Max HP, up to 16%, after the Skill',
    toggle: { kind: 'switch', label: 'After the Skill' },
    final: (s, { refinement }) => ({ normalDmg: Math.min(at(16, refinement), (s.hp ?? 0) / 1000 * at([0.6, 0.7, 0.8, 0.9, 1], refinement)) }),
    confidence: 'sourced',
  }],
  EtherlightSpindlelute: [when('etherlight-spindlelute', 'Elemental Mastery +100 after the Skill', 'After the Skill', { elementalMastery: 100 })],
  BlackmarrowLantern: lunarOf('blackmarrow-lantern', 'Marrow of Malevolence', 'bloom', 'lunarbloom'),
  DawningFrost: [
    when('dawning-frost-charged', 'Elemental Mastery +72 after Charged Attack hits', 'After Charged Attacks', { elementalMastery: 72 }),
    when('dawning-frost-skill', 'Elemental Mastery +48 after Skill hits', 'After the Skill', { elementalMastery: 48 }),
  ],
  ClashOfKings: [when('clash-of-kings', 'ATK +20% and Elemental Mastery +100 after the Skill', 'After the Skill', { atkPct: 20, elementalMastery: 100 })],
  EchoesOfTheHeart: [
    when('echoes-of-the-heart', 'Elemental Mastery +60 after a reaction', 'After a reaction', { elementalMastery: 60 }, reacts),
    when('echoes-of-the-heart-stellar', 'Stellar Glimmer DMG +16% after dealing it', 'After Stellar Glimmer', {}, dealsStellar, {
      reactions: ({ refinement }) => each(STELLAR, at(16, refinement)),
    }),
  ],
  WintersHeavyHeart: [{
    id: 'winters-heavy-heart',
    label:
      'Elemental Mastery +24 per Cryo and ATK +4.8% per Electro member; in a Stellar team Elemental Mastery +20 and Stellar Glimmer DMG +6% for each of both',
    premod: ({ character, party, refinement }) => {
      const n = (element: Element) => party.elements.filter((one) => one === element).length
      return isStellar(party, character)
        ? { elementalMastery: (n('Cryo') + n('Electro')) * at(20, refinement) }
        : { elementalMastery: n('Cryo') * at(24, refinement), atkPct: n('Electro') * at(4.8, refinement) }
    },
    reactions: ({ character, party, refinement }) =>
      isStellar(party, character) ? each(STELLAR, party.elements.filter((one) => one === 'Cryo' || one === 'Electro').length * at(6, refinement)) : {},
    confidence: 'sourced',
  }],

  // 4 star bows
  TheStringless: [always('the-stringless', 'Skill and Burst DMG +24%', { skillDmg: 24, burstDmg: 24 })],
  RoyalBow: royal('royal-bow'),
  Rust: [byParty('rust', 'Normal Attack DMG +40%, Charged Attack DMG -10%', ({ refinement }) => ({ normalDmg: at(40, refinement), chargedDmg: -10 }))],
  PrototypeCrescent: [when('prototype-crescent', 'ATK +36% after a Charged Attack hits a weak point', 'After a weak point', { atkPct: 36 }, 'off')],
  CompoundBow: [perStack('compound-bow', 'ATK +4% per Normal or Charged Attack hit, up to 4', 4, { atkPct: 4 })],
  BlackcliffWarbow: blackcliff('blackcliff-warbow'),
  AlleyHunter: [
    // Grows by 2% a second off the field and falls by 4% a second on it
    perStack('alley-hunter', 'DMG +2% per second off the field, up to 10 stacks (5 counted, our estimate)', 10, { allDmg: 2 }, 5, { confidence: 'unverified' }),
  ],
  FadingTwilight: [when('fading-twilight', 'DMG +6, +10 or +14% in turn (10% counted)', 'Active', { allDmg: 10 })],
  MitternachtsWaltz: [
    when('mitternachts-waltz-skill', 'Skill DMG +20% after Normal Attack hits', 'After Normal Attacks', { skillDmg: 20 }),
    when('mitternachts-waltz-normal', 'Normal Attack DMG +20% after Skill hits', 'After the Skill', { normalDmg: 20 }),
  ],
  WindblumeOde: [when('windblume-ode', 'ATK +16% after the Skill', 'After the Skill', { atkPct: 16 })],
  Hamayumi: [
    always('hamayumi', 'Normal Attack DMG +16%, Charged Attack DMG +12%', { normalDmg: 16, chargedDmg: 12 }),
    when('hamayumi-full', 'Twice that at full Energy', 'At full Energy', { normalDmg: 16, chargedDmg: 12 }, 'off'),
  ],
  MouunsMoon: wavewalker('mouuns-moon'),
  KingsSquire: [
    when('kings-squire', 'Elemental Mastery +60 after the Skill or Burst', 'After the Skill', { elementalMastery: [60, 80, 100, 120, 140] }, onTheField),
  ],
  IbisPiercer: [perStack('ibis-piercer', 'Elemental Mastery +40 per Charged Attack hit, up to 2', 2, { elementalMastery: 40 })],
  ScionOfTheBlazingSun: [when('scion-of-the-blazing-sun', 'Charged Attack DMG +28% against the enemy its arrow hit', 'After the arrow', { chargedDmg: 28 })],
  SongOfStillness: [when('song-of-stillness', 'DMG +16% after being healed', 'Healed', { allDmg: 16 }, healed)],
  Cloudforged: [perStack('cloudforged', 'Elemental Mastery +40 each time Energy falls, up to 2', 2, { elementalMastery: 40 })],
  RangeGauge: marks('range-gauge'),
  FlowerWreathedFeathers: [
    perStack('flower-wreathed-feathers', 'Charged Attack DMG +6% per 0.5s of aiming, up to 6', 6, { chargedDmg: 6 }, 4, { confidence: 'unverified' }),
  ],
  ChainBreaker: [
    byParty('chain-breaker', 'ATK +4.8% per member from Natlan or of another element; Elemental Mastery +24 at 3', ({ character, party, refinement }) => {
      const n = (party.members ?? []).filter((member) => NATLAN.has(member.id) || member.element !== character.element).length
      return { atkPct: n * at(4.8, refinement), elementalMastery: n >= 3 ? at(24, refinement) : 0 }
    }),
  ],
  SnareHook: moonsignEm('snare-hook'),
  RainbowSerpentsRainBow: [
    when('rainbow-serpents-rain-bow', 'ATK +28% after hitting from off the field', 'After an off-field hit', { atkPct: 28 }, offTheField),
  ],
  JadeVista: [
    byParty(
      'jade-vista',
      'ATK +12% per member of another element, Elemental Mastery +64 per other member of the wearer\'s',
      ({ character, party, refinement }) => {
        const { same, different } = others(party, character)
        return { atkPct: different * at(12, refinement), elementalMastery: same * at(64, refinement) }
      },
    ),
  ],
  CovenantOfFrostAndSnow: [when('covenant-of-frost-and-snow', 'Elemental Mastery +120 after the Skill', 'Active', { elementalMastery: 120 })],

  // 3 star
  CoolSteel: baneOf('cool-steel', 'Hydro', 'Cryo', 12),
  HarbingerOfDawn: [when('harbinger-of-dawn', 'CRIT Rate +14% above 90% HP', 'Above 90% HP', { critRate: 14 })],
  DarkIronSword: [when('dark-iron-sword', 'ATK +20% after an Electro reaction', 'After an Electro reaction', { atkPct: 20 }, reactsListed('Electro'))],
  SkyriderSword: [when('skyrider-sword', 'ATK +12% after the Burst', 'After the Burst', { atkPct: 12 })],
  FerrousShadow: [when('ferrous-shadow', 'Charged Attack DMG +30% below 70% HP', 'Below 70% HP', { chargedDmg: [30, 35, 40, 45, 50] }, 'off')],
  BloodtaintedGreatsword: baneOf('bloodtainted-greatsword', 'Pyro', 'Electro', 12),
  SkyriderGreatsword: [perStack('skyrider-greatsword', 'ATK +6% per hit, up to 4', 4, { atkPct: [6, 7, 8, 9, 10] })],
  WhiteTassel: [always('white-tassel', 'Normal Attack DMG +24%', { normalDmg: 24 })],
  MagicGuide: baneOf('magic-guide', 'Hydro', 'Electro', 12),
  EmeraldOrb: [when('emerald-orb', 'ATK +20% after a Hydro reaction', 'After a Hydro reaction', { atkPct: 20 }, reactsListed('Hydro'))],
  RavenBow: baneOf('raven-bow', 'Hydro', 'Pyro', 12),
  Slingshot: [
    when('slingshot', 'Normal and Charged Attack DMG +36% hitting within 0.3s (-10% later, not counted)', 'Close by', {
      normalDmg: [36, 42, 48, 54, 60],
      chargedDmg: [36, 42, 48, 54, 60],
    }),
  ],
}

const PROC = 'deals its own Physical or elemental DMG now and then, which the rotation doesn\'t count'
const ENERGY = 'gives Energy or resets the Skill, which damage doesn\'t count'
const HEAL = 'only heals'
const SCREEN = 'its stat bonus is on the stat screen'
const WEAK_POINT = 'needs weak point hits or defeated enemies, which one boss doesn\'t give'

// Weapons whose passive adds nothing to the rotation damage, and why
export const WEAPONS_WITHOUT_EFFECTS: Record<string, string> = {
  ...Object.fromEntries([
    'AquilaFavonia',
    'SkywardBlade',
    'SkywardSpine',
    'SkywardHarp',
    'TheFlute',
    'SwordOfNarzissenkreuz',
    'PrototypeArchaic',
    'SnowTombedStarsilver',
    'CrescentPike',
    'DragonspineSpear',
    'EyeOfPerception',
    'Frostbearer',
    'AshGravenDrinkingHorn',
    'TheViridescentHunt',
    'EndOfTheLine',
    'SequenceOfSolitude',
    'FilletBlade',
    'DebateClub',
    'Halberd',
    'Messenger',
    'SkywardAtlas',
  ].map((id) => [id, PROC])),
  ...Object.fromEntries([
    'FavoniusSword',
    'FavoniusGreatsword',
    'FavoniusLance',
    'FavoniusCodex',
    'FavoniusWarbow',
    'SacrificialSword',
    'SacrificialGreatsword',
    'SacrificialFragments',
    'SacrificialBow',
    'AmenomaKageuchi',
    'DialoguesOfTheDesertSages',
    'RightfulReward',
  ].map((id) => [id, ENERGY])),
  ...Object.fromEntries(['PrototypeAmber', 'OtherworldlyStory', 'TravelersHandySword', 'WhiteIronGreatsword', 'RecurveBow'].map((id) => [id, HEAL])),
  ...Object.fromEntries(['PrimordialJadeCutter'].map((id) => [id, SCREEN])),
  ...Object.fromEntries(['BlackTassel', 'SharpshootersOath', 'TwinNephrite'].map((id) => [id, WEAK_POINT])),
  Predator: 'only works on PlayStation',
}

// What the page says it leaves out for this weapon: a proc that isn't counted, or a weapon newer than these lists
export function weaponLeftOut(weapon: { id: string, name: string } | undefined, known: (id: string) => boolean): string[] {
  if (!weapon) return []
  const reason = WEAPONS_WITHOUT_EFFECTS[weapon.id]
  if (reason) return [PROC, WEAK_POINT].includes(reason) ? [`${weapon.name}'s passive (${reason})`] : []
  return known(weapon.id) ? [] : [`${weapon.name}'s passive (no entry yet)`]
}
