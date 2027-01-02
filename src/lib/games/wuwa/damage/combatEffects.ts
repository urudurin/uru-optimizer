import type {
  AmplifyKind,
  ExtraCasts,
  ExtraHit,
  FromStat,
  HitType,
  LineBuff,
  LineRetype,
  LineScale,
  LineScope,
  StatFromStat,
} from 'lib/games/wuwa/damage/damage'
import { SEQUENCE_EFFECTS } from 'lib/games/wuwa/damage/sequences'
import {
  answersTuneRupture,
  answersUnison,
  bloodthirstPerRotation,
  dealsEchoSkillDmg,
  differentEchoSkills,
  hasCoordinatedAttacks,
  inflictsElectroFlare,
  inflictsGlacioChafe,
  inflictsHavocBane,
  inflictsSpectroFrazzle,
  isFlareTeam,
  isInConcord,
  isStrainTeam,
  NOT_TRIGGERED,
  offTuneRate,
  ownUnisonBoonStacks,
  shiftsTuneRupture,
  shiftsTuneStrain,
  strainLimit,
  unisonBoonStacks,
  usualMode,
} from 'lib/games/wuwa/damage/setTriggers'
import {
  erosionLimit,
  HAVOC_BANE_DEF,
  havocBaneLimit,
} from 'lib/games/wuwa/damage/statusDamage'
import { STATUS_KITS } from 'lib/games/wuwa/damage/statusKits'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import type { Bonus } from 'lib/games/wuwa/stats/computeStats'

// What a Resonator's own kit does in combat (Inherent Skills, Forte states), on top of the stat screen: the buffs that
// make the rotation damage line up with the game. Read by hand from the datamine's skill text (Arikatsu/WutheringWaves_Data,
// BinData/skill/skill.json SkillDescribe + SkillDetailNum with the English MultiText), each entry quoting its skill.
// Each effect gives
//   - bonus: stat bonuses (ATK%, element DMG, Crit DMG...) for the stat calculator, like a team bonus
//   - amplify: DMG Amplified for every hit ('all') or one kind (Liberation DMG Amplified...)
//   - defIgnore / resShred: DEF ignored and RES ignored, added to the enemy card's
// Only the optimizer counts them, and only when ranking by rotation damage. The Resonators in the user's save and the
// common damage dealers. Personal, non-commercial use.

// Stacks start at the max, or at start where a team doesn't usually get that far
export type WuwaEffectToggle = { kind: 'switch', label: string } | { kind: 'stacks', label: string, max: number, start?: number }

export type WuwaCombatContext = { sequence: number, setting: boolean | number }

export type WuwaCombatEffect = {
  id: string,
  label: string,
  toggle?: WuwaEffectToggle,
  // Starts off: the effect belongs to a mode or state the Resonator isn't usually in
  offByDefault?: boolean,
  // Does something at 0 stacks too (Glory's own 3%)
  worksAtZero?: boolean,
  minSequence?: number,
  bonus?: (context: WuwaCombatContext) => Bonus,
  amplify?: (context: WuwaCombatContext) => Partial<Record<AmplifyKind, number>>,
  defIgnore?: number | ((context: WuwaCombatContext) => number),
  resShred?: (context: WuwaCombatContext) => number,
  // Raises some lines' multipliers (Jinhsi's Intro, Suoming's Unfurled Canopy)
  lineScale?: (context: WuwaCombatContext) => LineScale[],
  // Lines that count as another kind of damage while it's on
  retype?: LineRetype[],
  // Crit, DMG Bonus, DMG Amplified, ATK% or multiplier points for some lines only, fixed or from the build's stats
  lineBuffs?: (context: WuwaCombatContext) => LineBuff[],
  // ATK or element DMG Bonus that grows with another stat of the build
  statsFromStats?: StatFromStat[],
  // Hits the skill data has no line for, and more casts of lines it has
  extraHits?: (context: WuwaCombatContext) => ExtraHit[],
  extraCasts?: (context: WuwaCombatContext) => ExtraCasts[],
  // Tune Break Boost, Tune Strain - Interfered stacks responded to, and DMG Amplified per point of the boost
  tuneBreakBoost?: (context: WuwaCombatContext) => number,
  tuneStrain?: (context: WuwaCombatContext) => number,
  amplifyPerBoost?: (context: WuwaCombatContext) => { per: number, max: number },
  confidence: 'confirmed' | 'sourced' | 'unverified',
}

const stacks = (setting: boolean | number) => (typeof setting === 'number' ? setting : 0)

// The attacks Yangyang: Xuanling's Forte Circuit gives Crit DMG
const XUANLING_PLUME_LINES = [
  'Heavy Attack - Azure Sword Stance',
  'Heavy Attack - Feather Sword Stance',
  'Mid-air Attack - Feather Sword Stance: Feather Fall',
  'Basic Attack - Havoc in Bloom',
  'Dodge Counter - Havoc in Bloom',
]

// "For every 1% of <her> Energy Regen exceeding 100%, this skill gains an additional 0.5% Crit. Rate (up to 80%) and 1%
// Crit. DMG (up to 160%)": Mornye's Liberation, Lily's Eternal Bloom and Heavy Attack finishers. Full at 260%
const ER_CRIT: LineBuff = {
  critRate: { stat: 'energyRegen', above: 100, upTo: 260, per: 0.5 },
  critDmg: { stat: 'energyRegen', above: 100, upTo: 260, per: 1 },
}

// An Outro Skill that Amplifies the whole team's DMG for 30s, whoever casts it included: it lasts until they are back. Outros
// for "other Resonators" or "the incoming Resonator" aren't here
const ownOutro = (charId: string, name: string, percent: number): WuwaCombatEffect => ({
  id: `${charId}-own-outro`,
  label: `${name} (Outro): all DMG Amplified ${percent}% for 30s, for the whole team`,
  toggle: { kind: 'switch', label: 'After their Outro' },
  amplify: () => ({ all: percent }),
  confidence: 'sourced',
})

const perThousandHp = (points: number[]): FromStat => ({ stat: 'hp', above: 25000, upTo: 50000, per: points.map((p) => p / 1000) })

// "Bonus DMG Multiplier per Ring of Chainsaw", by skill level
const CHISA_RING_POINTS = [1.3, 1.42, 1.52, 1.67, 1.78, 1.89, 2.07, 2.24, 2.4, 2.59]

// Denia's Normal Attacks in Breakdown Form
const DENIA_BREAKDOWN_LINES = ['Basic Attack', 'Heavy Attack', 'Mid-air Attack', 'Mid-air Heavy Attack', 'Dodge Counter'].map((attack) =>
  `${attack} - Breakdown Form`
)

// Galbrena's attacks in Demon Hypostasis
const GALBRENA_DEMON_LINES = [
  'Basic Attack - Seraphic Execution',
  'Heavy Attack - Flamewing Verdict',
  'Mid-air Attack - Hellsent Barrage',
  'Dodge Counter - Purgatory Scourge',
]

// What her Oathbound Hunt names: every skill of hers
const GALBRENA_SECTIONS = ['normal', 'skill', 'forte', 'liberation', 'intro', 'outro'] as const
// Encore's attacks in Cosmos Rave
// (the fourth hit of Cosmos: Frolicking is only called "Stage 4 DMG" in the skill data)
const ENCORE_RAVE_LINES: LineScope[] = [
  { labelStart: ['Cosmos: ', 'Cosmos Rampage', 'Cosmos Rupture'] },
  { section: 'liberation', labelStart: 'Stage 4' },
]

// By Resonator id
export const KIT_EFFECTS: Record<string, WuwaCombatEffect[]> = {
  'hsin': [
    {
      id: 'hsin-tides-atk',
      label: 'Tides of Succession: ATK +50% for 8s after Intro Skill - Manifold Unison (Resonance Mode - Unison)',
      toggle: { kind: 'switch', label: 'Unison, after Manifold Unison' },
      bonus: () => ({ atkPct: 50 }),
      confidence: 'sourced',
    },
    {
      id: 'hsin-tides-electro',
      label: 'Tides of Succession: Electro DMG +25% per Resonator inflicting Electro Flare, herself included, up to 2 (Resonance Mode - Electro Flare)',
      toggle: { kind: 'stacks', label: 'Electro Flare stacks', max: 2 },
      offByDefault: true,
      bonus: ({ setting }) => ({ electroDmg: 25 * stacks(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'hsin-tides-rover',
      label: 'Tides of Succession: Electro DMG +20% for 30s after Rover: Electro\'s Intro Skill (Resonance Mode - Electro Flare)',
      toggle: { kind: 'switch', label: 'Rover: Electro came in' },
      offByDefault: true,
      bonus: () => ({ electroDmg: 20 }),
      confidence: 'sourced',
    },
  ],
  'suoming': [
    {
      id: 'suoming-covenant',
      label: 'Rain-Soaked Covenant: Electro DMG +50% for 15s after her Intro Skill',
      toggle: { kind: 'switch', label: 'After her Intro' },
      bonus: () => ({ electroDmg: 50 }),
      confidence: 'sourced',
    },
    {
      id: 'suoming-seal-master',
      label: 'Sunken Seal, Forged Lock: Seal Master: Crit DMG +100% and Basic Attack - Unfurled Canopy (and Whirling Thunder) DMG Multipliers +100% for 12s',
      toggle: { kind: 'switch', label: 'Seal Master' },
      offByDefault: true,
      bonus: () => ({ critDmg: 100 }),
      lineScale: () => [{ labelStart: 'Basic Attack - Unfurled Canopy', scale: 1 }],
      confidence: 'sourced',
    },
  ],
  'the-shorekeeper': [{
    id: 'shorekeeper-gravitation',
    label: 'Self Gravitation: Energy Regen +10% while the on-field Resonator is in a Stellarealm',
    toggle: { kind: 'switch', label: 'In a Stellarealm' },
    bonus: () => ({ energyRegen: 10 }),
    confidence: 'sourced',
  }, {
    // "This attack is guaranteed to be a Critical Hit"
    id: 'shorekeeper-discernment',
    label: 'Discernment always crits',
    lineBuffs: () => [{ labelStart: 'Discernment', critRate: 100 }],
    confidence: 'sourced',
  }, {
    // "all party members": hers too. Discernment ends the Stellarealm until Sequence 1, so only that hit lands in a full one
    id: 'shorekeeper-own-stellarealm',
    label:
      'End Loop: Crit DMG from her Energy Regen (25% at 250%) for Discernment; from Sequence 1 the Stellarealm stays, so for everything, with Crit Rate (12.5% at 250%)',
    toggle: { kind: 'switch', label: 'In the Supernal Stellarealm' },
    lineBuffs: ({ sequence }) => {
      const critDmg: FromStat = { stat: 'energyRegen', upTo: 250, per: 0.1 }
      return sequence >= 1 ? [{ critDmg, critRate: { stat: 'energyRegen', upTo: 250, per: 0.05 } }] : [{ labelStart: 'Discernment', critDmg }]
    },
    confidence: 'sourced',
  }, ownOutro('the-shorekeeper', 'Binary Butterfly', 15)],
  'jinhsi': [
    {
      id: 'jinhsi-radiant-surge',
      label: 'Radiant Surge: Spectro DMG +20%',
      bonus: () => ({ spectroDmg: 20 }),
      confidence: 'sourced',
    },
    {
      id: 'jinhsi-converged-flash',
      label: 'Converged Flash: Intro Skill Loong\'s Halo DMG Multiplier +50%',
      lineScale: () => [{ section: 'intro', scale: 0.5 }],
      confidence: 'sourced',
    },
    {
      id: 'jinhsi-incandescence',
      label: 'Incandescence: Stella Glamor DMG Multiplier up per point consumed (up to 50, from the team\'s hits)',
      toggle: { kind: 'stacks', label: 'Incandescence', max: 50 },
      // "Additional multiplier per Incandescence", by skill level
      lineBuffs: ({ setting }) => [{
        labelStart: 'Illuminous Epiphany: Stella Glamor',
        multiplier: [22.4, 24.24, 26.08, 28.65, 30.49, 32.6, 35.54, 38.48, 41.42, 44.54].map((points) => points * stacks(setting)),
      }],
      confidence: 'sourced',
    },
  ],
  'changli': [
    {
      id: 'changli-strategist',
      label: 'Secret Strategist: Fusion DMG +5% per Enflamement stack when casting True Sight - Conquest or Charge',
      toggle: { kind: 'stacks', label: 'Enflamement stacks', max: 4 },
      bonus: ({ setting }) => ({ fusionDmg: 5 * stacks(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'changli-sweeping-force',
      label: 'Sweeping Force: Fusion DMG +20% and 15% DEF ignored after Heavy Attack Flaming Sacrifice or her Liberation',
      toggle: { kind: 'switch', label: 'After Flaming Sacrifice or Liberation' },
      bonus: () => ({ fusionDmg: 20 }),
      defIgnore: 15,
      confidence: 'sourced',
    },
    {
      id: 'changli-fiery-feather',
      label: 'Fiery Feather: ATK +25% for the Flaming Sacrifice after her Liberation (half of them)',
      toggle: { kind: 'switch', label: 'After her Liberation' },
      // One Flaming Sacrifice in two comes right after a Liberation (our estimate), so half of the 25% on each
      lineBuffs: () => [{ labelStart: 'Flaming Sacrifice', atkPct: 12.5 }],
      confidence: 'unverified',
    },
  ],
  'camellya': [
    {
      id: 'camellya-seedbed-epiphyte',
      label: 'Seedbed and Epiphyte: Havoc DMG +15% and Basic Attack DMG +15%; Heavy Attack Pruning counts as Basic Attack DMG',
      bonus: () => ({ havocDmg: 15, basicDmg: 15 }),
      retype: [{ section: 'normal', labelStart: 'Heavy Attack', to: 'basic' }],
      confidence: 'sourced',
    },
    {
      id: 'camellya-sweet-dream',
      label:
        'Sweet Dream (Budding Mode): Vining Waltz, Blazing Waltz, Vining Ronde, Atonement, Crimson Blossom and Floral Ravage DMG Multipliers +50%. Her Normal Attacks get it too, but count here as the lead-in to Ephemeral',
      toggle: { kind: 'switch', label: 'In Budding Mode' },
      lineScale: () => [{ section: 'skill', scale: 0.5 }],
      confidence: 'sourced',
    },
    {
      id: 'camellya-crimson-buds',
      label: 'Crimson Buds: Sweet Dream +5% more per bud Ephemeral consumes, up to 10',
      toggle: { kind: 'stacks', label: 'Crimson Buds', max: 10 },
      lineScale: ({ setting }) => [{ section: 'skill', scale: 0.05 * stacks(setting) }],
      confidence: 'sourced',
    },
  ],
  'zani': [
    {
      id: 'zani-quick-response',
      label: 'Quick Response: Spectro DMG +12% for 14s after her Intro Skill',
      toggle: { kind: 'switch', label: 'After her Intro' },
      bonus: () => ({ spectroDmg: 12 }),
      confidence: 'sourced',
    },
    {
      id: 'zani-beacon',
      label: 'Beacon For the Future (Outro): 10% more DMG per Heliacal Ember it removes (our estimate: 10)',
      toggle: { kind: 'stacks', label: 'Heliacal Ember', max: 60, start: 10 },
      lineScale: ({ setting }) => [{ section: 'outro', scale: 0.1 * stacks(setting) }],
      confidence: 'sourced',
    },
    {
      id: 'zani-blaze',
      label: 'Scorching Light: Heavy Slash - Nightfall DMG Multiplier up per Blaze it consumes, up to 40',
      toggle: { kind: 'stacks', label: 'Blaze per Nightfall', max: 40 },
      // "Additional Multiplier Per Blaze", by skill level
      lineBuffs: ({ setting }) => [{
        labelStart: 'Heavy Slash - Nightfall',
        multiplier: [5, 5.41, 5.82, 6.4, 6.81, 7.28, 7.94, 8.59, 9.25, 9.95].map((points) => points * stacks(setting)),
      }],
      confidence: 'sourced',
    },
  ],
  'phoebe': [
    {
      id: 'phoebe-revelation',
      label: 'Revelation: Spectro DMG +12% in Absolution or Confession',
      toggle: { kind: 'switch', label: 'Absolution or Confession' },
      bonus: () => ({ spectroDmg: 12 }),
      confidence: 'sourced',
    },
    {
      id: 'phoebe-absolution-liberation',
      label: 'Absolution Enhancement: Dawn of Enlightenment and Outro Skill DMG Multipliers +255%',
      toggle: { kind: 'switch', label: 'In Absolution' },
      lineScale: () => [{ section: 'liberation', scale: 2.55 }, { section: 'outro', scale: 2.55 }],
      confidence: 'sourced',
    },
    {
      id: 'phoebe-absolution-starflash',
      label: 'Absolution Enhancement: Heavy Attack: Starflash DMG Amplified 256% on targets with Spectro Frazzle',
      toggle: { kind: 'switch', label: 'In Absolution, target has Spectro Frazzle' },
      lineBuffs: () => [{ labelStart: 'Heavy Attack: Starflash', amplify: 256 }],
      confidence: 'sourced',
    },
  ],
  'jiyan': [
    {
      id: 'jiyan-heavenly-balance',
      label: 'Heavenly Balance: ATK +10% for 15s after his Intro Skill',
      toggle: { kind: 'switch', label: 'After his Intro' },
      bonus: () => ({ atkPct: 10 }),
      confidence: 'sourced',
    },
    {
      id: 'jiyan-tempest-taming',
      label: 'Tempest Taming: Crit DMG +12% for 8s after his attacks hit',
      toggle: { kind: 'switch', label: 'After hitting' },
      bonus: () => ({ critDmg: 12 }),
      confidence: 'sourced',
    },
    {
      id: 'jiyan-qingloong-at-war',
      label: 'Qingloong at War: Windqueller DMG +20%, for 30 Resolve or in Qingloong Mode',
      toggle: { kind: 'switch', label: '30 Resolve or Qingloong Mode' },
      lineBuffs: () => [{ section: 'skill', dmgBonus: 20 }],
      confidence: 'sourced',
    },
  ],
  'cartethyia': [
    {
      id: 'cartethyia-imprint',
      label: 'Wind\'s Indelible Imprint: targets with Aero Erosion take 30% more DMG from her, +10% per stack above 3 (up to 6)',
      toggle: { kind: 'stacks', label: 'Aero Erosion stacks', max: 6 },
      amplify: ({ setting }) => {
        const n = stacks(setting)
        return { all: n === 0 ? 0 : 30 + 10 * Math.max(0, Math.min(3, n - 3)) }
      },
      confidence: 'sourced',
    },
    {
      id: 'cartethyia-howling-squall',
      label: 'Blade of Howling Squall: DMG Amplified 20% per Aero Erosion stack it removes, up to 5',
      toggle: { kind: 'stacks', label: 'Stacks removed', max: 5 },
      lineBuffs: ({ setting }) => [{ labelStart: 'Blade of Howling Squall', amplify: 20 * stacks(setting) }],
      confidence: 'sourced',
    },
  ],
  'encore': [{
    id: 'encore-woolies',
    label: 'Woolies Cheer Dance: Fusion DMG +10% for 10s after Flaming Woolies or Cosmos - Rampage',
    toggle: { kind: 'switch', label: 'After her Resonance Skill' },
    bonus: () => ({ fusionDmg: 10 }),
    confidence: 'sourced',
  }, {
    id: 'encore-angry-cosmos',
    label: 'Angry Cosmos: DMG +10% in Cosmos Rave above 70% HP',
    toggle: { kind: 'switch', label: 'Above 70% HP' },
    lineBuffs: () => ENCORE_RAVE_LINES.map((scope) => ({ ...scope, dmgBonus: 10 })),
    confidence: 'sourced',
  }],
  'calcharo': [{
    id: 'calcharo-bloodshed',
    label: 'Bloodshed Awaken: Resonance Liberation DMG +10% for 15s after Heavy Attack Mercy',
    toggle: { kind: 'switch', label: 'After Mercy' },
    bonus: () => ({ libDmg: 10 }),
    confidence: 'sourced',
  }],
  'yinlin': [
    {
      id: 'yinlin-pain-immersion',
      label: 'Pain Immersion: Crit Rate +15% for 5s after Magnetic Roar',
      toggle: { kind: 'switch', label: 'After Magnetic Roar' },
      bonus: () => ({ critRate: 15 }),
      confidence: 'sourced',
    },
    {
      id: 'yinlin-deadly-focus',
      label: 'Deadly Focus: Lightning Execution DMG +10% on a target with Sinner\'s Mark, then ATK +10% for 4s',
      toggle: { kind: 'switch', label: 'After Lightning Execution' },
      bonus: () => ({ atkPct: 10 }),
      lineBuffs: () => [{ labelStart: 'Lightning Execution', dmgBonus: 10 }],
      confidence: 'sourced',
    },
  ],
  'xiangli-yao': [{
    id: 'xiangli-yao-knowing',
    label: 'Knowing: Electro DMG +5% per Resonance Skill cast, up to 4',
    toggle: { kind: 'stacks', label: 'Stacks', max: 4 },
    bonus: ({ setting }) => ({ electroDmg: 5 * stacks(setting) }),
    confidence: 'sourced',
  }],
  'zhezhi': [{
    id: 'zhezhi-calligrapher',
    label: 'Calligrapher\'s Touch: ATK +6% per Stroke of Genius or Creation\'s Zenith, up to 3',
    toggle: { kind: 'stacks', label: 'Stacks', max: 3 },
    bonus: ({ setting }) => ({ atkPct: 6 * stacks(setting) }),
    confidence: 'sourced',
  }, {
    id: 'zhezhi-creations-zenith',
    label: 'Creation\'s Zenith: Basic Attack DMG +18% for 27s',
    toggle: { kind: 'switch', label: 'After Creation\'s Zenith' },
    bonus: () => ({ basicDmg: 18 }),
    confidence: 'sourced',
  }],
  'roccia': [{
    id: 'roccia-commedia',
    label: 'Commedia Improvviso!: ATK +10 per 1% Crit Rate above 50%, up to 200, for 30s',
    toggle: { kind: 'switch', label: 'After her Liberation' },
    statsFromStats: [{ to: 'atk', stat: 'critRate', above: 50, upTo: 70, per: 10 }],
    confidence: 'sourced',
  }, {
    id: 'roccia-immersive',
    label: 'Immersive Performance: ATK +20% for 12s after her Resonance Skill or Heavy Attack',
    toggle: { kind: 'switch', label: 'After Skill or Heavy Attack' },
    bonus: () => ({ atkPct: 20 }),
    confidence: 'sourced',
  }],
  'brant': [{
    id: 'brant-trial',
    label: 'Trial by Fire and Tide: Fusion DMG +15%',
    bonus: () => ({ fusionDmg: 15 }),
    confidence: 'sourced',
  }, {
    id: 'brant-theatrical-moment',
    label: 'Theatrical Moment: ATK +12 per 1% Energy Regen above 150%, up to 1,560 (280%)',
    statsFromStats: [{ to: 'atk', stat: 'energyRegen', above: 150, upTo: 280, per: 12 }],
    confidence: 'sourced',
  }, {
    // Aflame starts once the Liberation has hit and ends after Returned from Ashes, so the Liberation and Intro stay at 12
    id: 'brant-my-moment',
    label: '"My" Moment: in Aflame, ATK +20 per 1% instead of 12, up to 2,600 (not on his Intro and Liberation)',
    toggle: { kind: 'switch', label: 'In Aflame, after his Liberation' },
    lineBuffs: () => (['normal', 'skill', 'forte'] as const).map((section) => ({ section, atk: { stat: 'energyRegen', above: 150, upTo: 280, per: 8 } })),
    confidence: 'sourced',
  }],
  'cantarella': [{
    id: 'cantarella-poison',
    label: '"Poison": Havoc DMG +6% per Echo Skill cast, up to 2',
    toggle: { kind: 'stacks', label: 'Stacks', max: 2 },
    bonus: ({ setting }) => ({ havocDmg: 6 * stacks(setting) }),
    confidence: 'sourced',
  }],
  'phrolova': [
    {
      id: 'phrolova-octet',
      label: 'Octet: Crit DMG +2.5% per Aftersound stack up to 24, then +1% per new stack, up to +100% more',
      // The 24 she holds and about 10 gained past them before Scarlet Coda clears it all (our estimate)
      toggle: { kind: 'stacks', label: 'Aftersound gained since the last Scarlet Coda', max: 124, start: 34 },
      bonus: ({ setting }) => ({ critDmg: 2.5 * Math.min(24, stacks(setting)) + Math.max(0, stacks(setting) - 24) }),
      confidence: 'sourced',
    },
    {
      id: 'phrolova-aftersound',
      label: 'Aftersound: Scarlet Coda DMG Multiplier up per stack, up to 24 (75% more per stack at Sequence 2)',
      toggle: { kind: 'stacks', label: 'Aftersound stacks', max: 24 },
      // "DMG Multiplier Increase per Aftersound", by skill level
      lineBuffs: ({ sequence, setting }) => [{
        labelStart: 'Scarlet Coda',
        multiplier: [41.53, 44.9, 48.36, 53.13, 56.5, 60.38, 65.88, 71.32, 76.75, 82.55].map((points) => points * stacks(setting) * (sequence >= 2 ? 1.75 : 1)),
      }],
      confidence: 'sourced',
    },
    {
      id: 'phrolova-maestro',
      label: 'Maestro: ATK +120% while Hecate fights (Hecate\'s attacks)',
      toggle: { kind: 'switch', label: 'In Maestro' },
      lineBuffs: () => [{ labelStart: 'Basic Attack - Hecate', atkPct: 120 }, { labelStart: 'Enhanced Attack - Hecate', atkPct: 120 }],
      confidence: 'sourced',
    },
  ],
  'galbrena': [
    {
      id: 'galbrena-burning-drive',
      label: 'Burning Drive: ATK +20% for 4s after her Intro, Seraphic Execution Stage 4, Encroach, Ascent of Malice or Ravage; +90% at Sequence 2',
      toggle: { kind: 'switch', label: 'After those skills' },
      // S2: "Burning Drive grants 350% more ATK Bonus"
      bonus: ({ sequence }) => ({ atkPct: sequence >= 2 ? 90 : 20 }),
      confidence: 'sourced',
    },
    {
      id: 'galbrena-fated-end',
      label: 'Oathbound Hunt: DMG Amplified 5% per Fated End stack on the target, up to 4 (not the main echo\'s)',
      toggle: { kind: 'stacks', label: 'Fated End stacks', max: 4 },
      // By the skill it comes from, so her own hits that count as Echo Skill DMG get it too; the main echo's don't
      lineBuffs: ({ setting }) => GALBRENA_SECTIONS.map((section) => ({ section, amplify: 5 * stacks(setting) })),
      confidence: 'sourced',
    },
    {
      id: 'galbrena-hellfire',
      label: 'Hellfire Absolution: Seraphic Execution, Flamewing Verdict and Hellsent Barrage DMG Multipliers +85% for 14s in Demon Hypostasis',
      toggle: { kind: 'switch', label: 'After her Liberation' },
      lineScale: () => GALBRENA_DEMON_LINES.map((labelStart) => ({ labelStart, scale: 0.85 })),
      confidence: 'sourced',
    },
    {
      id: 'galbrena-afterflame',
      label:
        'Afterflame: Seraphic Execution, Flamewing Verdict, Hellsent Barrage and Ravage DMG +1.5% per point (8 per different Echo Skill the team casts, so 24 for a team of three)',
      toggle: { kind: 'stacks', label: 'Afterflame', max: 40, start: 24 },
      lineBuffs: ({ setting }) => [...GALBRENA_DEMON_LINES, 'Resonance Skill - Ravage'].map((labelStart) => ({ labelStart, dmgBonus: 1.5 * stacks(setting) })),
      confidence: 'sourced',
    },
  ],
  'chisa': [
    {
      id: 'chisa-thread-of-bane',
      label: 'Thread of Bane: ignores 18% DEF of targets with Unseen Snare',
      toggle: { kind: 'switch', label: 'Target has Unseen Snare' },
      defIgnore: 18,
      confidence: 'sourced',
    },
    {
      id: 'chisa-all-ends-here',
      label: 'All Ends Here: Havoc DMG +20% for 12s after her Intro Skill or Resonance Liberation',
      toggle: { kind: 'switch', label: 'After Intro or Liberation' },
      bonus: () => ({ havocDmg: 20 }),
      confidence: 'sourced',
    },
    {
      id: 'chisa-ring-of-chainsaw',
      label: 'Ring of Chainsaw: Sawring - Eradication DMG Multiplier up per point the attacks before it consumed',
      toggle: { kind: 'stacks', label: 'Points consumed', max: 100 },
      lineBuffs: ({ setting }) => [{ labelStart: 'Sawring - Eradication', multiplier: CHISA_RING_POINTS.map((points) => points * stacks(setting)) }],
      confidence: 'sourced',
    },
    {
      id: 'chisa-woven-myriad',
      label:
        'Woven Myriad - Convergence: Sawring - Blitz, Chainsaw Mode - Dodge Counter and Sawring - Eradication DMG Multipliers +120%, and so is the Ring of Chainsaw bonus (counted at 100 points)',
      toggle: { kind: 'switch', label: 'After her Liberation' },
      lineScale: () => [{ labelStart: 'Sawring - Blitz', scale: 1.2 }, { labelStart: 'Chainsaw Mode - Dodge Counter', scale: 1.2 }, {
        labelStart: 'Sawring - Eradication',
        scale: 1.2,
      }],
      lineBuffs: () => [{ labelStart: 'Sawring - Eradication', multiplier: CHISA_RING_POINTS.map((points) => points * 100 * 1.2) }],
      confidence: 'sourced',
    },
  ],
  'lingyang': [{
    id: 'lingyang-lions-vigor',
    label: 'Lion\'s Vigor: Glacio DMG +50% after his Liberation',
    toggle: { kind: 'switch', label: 'After his Liberation' },
    bonus: () => ({ glacioDmg: 50 }),
    confidence: 'sourced',
  }, {
    id: 'lingyang-lions-pride',
    label: 'Lion\'s Pride: Intro Skill Lion Awakens DMG +50%',
    lineScale: () => [{ section: 'intro', scale: 0.5 }],
    confidence: 'sourced',
  }, {
    // "will deal an additional Glacio DMG, equal to 150% of Mountain Roamer DMG, considered as Resonance Skill DMG", as
    // Mountain Roamer itself is
    id: 'lingyang-diligent-practice',
    label: 'Diligent Practice: Mountain Roamer deals 150% of its DMG again within 3s after a Basic Attack in Striding Lion',
    toggle: { kind: 'switch', label: 'After each Basic Attack' },
    lineScale: () => [{ labelStart: 'Mountain Roamer', scale: 1.5 }],
    confidence: 'sourced',
  }],
  'qiuyuan': [{
    // Straw Cape (Sequence 3) ends it and keeps the next one from starting, so it starts off there (kitStarts)
    id: 'qiuyuan-quietude',
    label: 'Quietude Within: To Teach, To Save and To Sacrifice DMG +50% for 10s in Inksplash of Mind (not after Straw Cape)',
    toggle: { kind: 'switch', label: 'In Inksplash of Mind' },
    lineBuffs: () => [{ labelStart: 'Thus Spoke the Blade: To', dmgBonus: 50 }],
    confidence: 'sourced',
  }, {
    id: 'qiuyuan-sundering-strike',
    label: 'Sundering Strike: Crit DMG +2% per 1% Crit Rate above 50%, up to 30%, for 30s',
    toggle: { kind: 'switch', label: 'After his Liberation' },
    statsFromStats: [{ to: 'critDmg', stat: 'critRate', above: 50, upTo: 65, per: 2 }],
    confidence: 'sourced',
  }, {
    id: 'qiuyuan-bamboos-shade',
    label: 'Bamboo\'s Shade: Echo Skill DMG +30% for 30s',
    toggle: { kind: 'switch', label: 'In Bamboo\'s Shade' },
    bonus: () => ({ echoDmg: 30 }),
    confidence: 'sourced',
  }, {
    id: 'qiuyuan-flowing-panacea',
    label: 'Drink Away Woes Age-Old: ATK +10% for 20s from Flowing Panacea',
    toggle: { kind: 'switch', label: 'Flowing Panacea' },
    bonus: () => ({ atkPct: 10 }),
    confidence: 'sourced',
  }],
  'rebecca': [{
    id: 'rebecca-opening',
    label: 'Left an Opening!: ATK +20% for 30s after her Liberation, for the whole team',
    toggle: { kind: 'switch', label: 'After her Liberation' },
    bonus: () => ({ atkPct: 20 }),
    confidence: 'sourced',
  }, {
    id: 'rebecca-girl',
    label: 'A Girl Gets What She Wants!: Crit DMG +30% and 15% DEF ignored, Huntress and Guts at once, for 12s with 120 Hot Hand',
    toggle: { kind: 'switch', label: 'With 120 Hot Hand' },
    bonus: () => ({ critDmg: 30 }),
    defIgnore: 15,
    confidence: 'sourced',
  }, {
    id: 'rebecca-tag',
    label: 'Tag, You\'re It!: ATK +10% per stack, up to 2',
    toggle: { kind: 'stacks', label: 'Stacks', max: 2 },
    bonus: ({ setting }) => ({ atkPct: 10 * stacks(setting) }),
    confidence: 'sourced',
  }],
  'aemeath': [
    {
      id: 'aemeath-between-the-stars',
      label: 'Between the Stars: Crit DMG +20% per Resonator inflicting Tune Rupture, up to 3 (Resonance Mode - Tune Rupture); replaced at Sequence 3',
      toggle: { kind: 'stacks', label: 'Stacks (herself included)', max: 3, start: 1 },
      bonus: ({ sequence, setting }) => ({ critDmg: sequence >= 3 ? 0 : 20 * stacks(setting) }),
      // "With 3 stacks, Heavenfall Edict: Finale DMG is Amplified by 25%"
      lineBuffs: ({ sequence, setting }) => sequence < 3 && stacks(setting) >= 3 ? [{ labelStart: 'Heavenfall Edict: Finale', amplify: 25 }] : [],
      confidence: 'sourced',
    },
    {
      id: 'aemeath-before-all-sounds',
      label: 'Before All Sounds: Heavy Attacks DMG Amplified 200% in Instant Response',
      toggle: { kind: 'switch', label: 'In Instant Response' },
      lineBuffs: () => [{ labelStart: 'Heavy Attack - Aemeath', amplify: 200 }, { labelStart: 'Heavy Attack - Mech', amplify: 200 }],
      confidence: 'sourced',
    },
  ],
  'yangyang-xuanling': [{
    id: 'xuanling-bated-breath',
    label: 'Bated Breath / Streaming Storm: Crit DMG +160% for her full-Plume Heavy Attack, Feather Fall and Havoc in Bloom, once every 25s',
    toggle: { kind: 'switch', label: 'One full-Plume cycle per 25s' },
    lineBuffs: () => XUANLING_PLUME_LINES.map((labelStart) => ({ labelStart, critDmg: 160 })),
    confidence: 'sourced',
  }, {
    id: 'xuanling-feathered-oath',
    label: 'Feathered Oath: Crit DMG +25% per stack for the same attacks, a stack per Havoc Bane the team inflicts',
    toggle: { kind: 'stacks', label: 'Feathered Oath stacks', max: 6 },
    lineBuffs: ({ setting }) => XUANLING_PLUME_LINES.map((labelStart) => ({ labelStart, critDmg: 25 * stacks(setting) })),
    confidence: 'sourced',
  }, {
    id: 'xuanling-unbroken-vow',
    label: 'Unbroken Vow: her DMG Amplified 10% per Havoc Bane stack up to 3 (30%), 12% per stack from 4 to 6 (36%)',
    toggle: { kind: 'stacks', label: 'Havoc Bane stacks', max: 6 },
    amplify: ({ setting }) => {
      const n = stacks(setting)
      return { all: n === 0 ? 0 : n <= 3 ? 10 * n : Math.min(36, 12 * n) }
    },
    confidence: 'sourced',
  }],
  'lupa': [
    {
      // Its number is the same as Mid-air Attack Stage 3's, so the skill data has it as Basic Attack DMG
      id: 'lupa-firestrike',
      label: 'Mid-air Attack - Firestrike counts as Heavy Attack DMG',
      retype: [{ labelStart: 'Mid-air Attack - Firestrike', to: 'heavy' }],
      confidence: 'sourced',
    },
    {
      id: 'lupa-wildfire-banner',
      label: 'Wildfire Banner: ATK +12% for 8s after Feral Fang, her Heavy Attacks, Liberation or Dance With the Wolf',
      toggle: { kind: 'switch', label: 'After one of those' },
      bonus: () => ({ atkPct: 12 }),
      confidence: 'sourced',
    },
    {
      id: 'lupa-pack-hunt',
      label: 'Pack Hunt: ATK +6% per stack, up to 18%, for 35s after her Liberation',
      toggle: { kind: 'stacks', label: 'Pack Hunt', max: 3 },
      bonus: ({ setting }) => ({ atkPct: 6 * stacks(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'lupa-pack-hunt-fusion',
      label: 'Pack Hunt: Fusion DMG +10% against Overlord and Calamity targets (2: +20% with 3 Fusion Resonators)',
      toggle: { kind: 'stacks', label: '1, or 2 with 3 Fusion Resonators', max: 2 },
      bonus: ({ setting }) => ({ fusionDmg: 10 * stacks(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'lupa-glory',
      label: 'Glory: Fusion RES ignored 3% +3% per other Fusion Resonator (9% max), and 6% more with 3 Fusion Resonators; always 15% at Sequence 3',
      toggle: { kind: 'stacks', label: 'Other Fusion Resonators', max: 2 },
      worksAtZero: true,
      resShred: ({ sequence, setting }) => (sequence >= 3 ? 15 : [3, 6, 15][stacks(setting)] ?? 0),
      confidence: 'sourced',
    },
    {
      id: 'lupa-marked',
      label: 'Shewolf\'s Hunt: Feral Fang DMG Multiplier +50% on the marked target',
      toggle: { kind: 'switch', label: 'Target marked' },
      lineScale: () => [{ labelStart: 'Feral Fang', scale: 0.5 }],
      confidence: 'sourced',
    },
  ],
  // Inherent Skills and Forte buffs of the Resonators that had no kit yet (datamine 3.7 skill text, Oct 31 2026). "<Skill>
  // DMG is increased" for a named skill raises its lines like Lingyang's; for a whole attack type it is that type's DMG Bonus
  'yangyang': [{
    id: 'yangyang-lazuline-mercy',
    label: 'Lazuline Mercy: Aero DMG +8% for 8s after her Intro Skill',
    toggle: { kind: 'switch', label: 'After her Intro' },
    bonus: () => ({ aeroDmg: 8 }),
    confidence: 'sourced',
  }],
  'chixia': [
    {
      id: 'chixia-scorching-magazine',
      label: 'Scorching Magazine: Resonance Skill Boom Boom DMG +50%',
      lineScale: () => [{ labelStart: 'Boom Boom', scale: 0.5 }],
      confidence: 'sourced',
    },
    {
      id: 'chixia-numbingly-spicy',
      label: 'Numbingly Spicy!: ATK +1% per Thermobaric Bullet hit during DAKA DAKA!, up to 30',
      toggle: { kind: 'stacks', label: 'Bullet hits', max: 30 },
      bonus: ({ setting }) => ({ atkPct: stacks(setting) }),
      confidence: 'sourced',
    },
  ],
  'rover-spectro': [
    {
      id: 'rover-spectro-reticence',
      label: 'Reticence: Basic Attack Resonating Echoes DMG +60%',
      lineScale: () => [{ labelStart: 'Resonating Echoes', scale: 0.6 }],
      confidence: 'sourced',
    },
    {
      id: 'rover-spectro-silent-listener',
      label: 'Silent Listener: ATK +15% for 5s after Heavy Attack Resonance',
      toggle: { kind: 'switch', label: 'After Heavy Attack Resonance' },
      bonus: () => ({ atkPct: 15 }),
      confidence: 'sourced',
    },
  ],
  'sanhua': [
    {
      id: 'sanhua-condensation',
      label: 'Condensation: Resonance Skill DMG +20% for 8s after her Intro Skill',
      toggle: { kind: 'switch', label: 'After her Intro' },
      lineScale: () => [{ section: 'skill', scale: 0.2 }],
      confidence: 'sourced',
    },
    {
      id: 'sanhua-avalanche',
      label: 'Avalanche: Forte Circuit Ice Burst DMG +20% for 8s after Basic Attack 5',
      toggle: { kind: 'switch', label: 'After Basic Attack 5' },
      lineScale: () => [
        { labelStart: 'Glacier Burst', scale: 0.2 },
        { labelStart: 'Ice Prism Burst', scale: 0.2 },
        { labelStart: 'Ice Thorn Burst', scale: 0.2 },
      ],
      confidence: 'sourced',
    },
  ],
  'taoqi': [{
    id: 'taoqi-steadfast-protection',
    label: 'Steadfast Protection: DEF +15% while Resonance Skill Rocksteady Shield lasts',
    toggle: { kind: 'switch', label: 'Rocksteady Shield up' },
    bonus: () => ({ defPct: 15 }),
    confidence: 'sourced',
  }],
  'danjin': [
    // The default rotation goes into Crimson Erosion from her Basic Attacks
    {
      id: 'danjin-crimson-light',
      label: 'Crimson Light: Crimson Erosion DMG +20% after Dodge Counter: Ruby Shades',
      toggle: { kind: 'switch', label: 'From a Dodge Counter' },
      offByDefault: true,
      lineScale: () => [{ labelStart: 'Crimson Erosion', scale: 0.2 }],
      confidence: 'sourced',
    },
    {
      id: 'danjin-incinerating-will',
      label: 'Incinerating Will: her DMG to targets marked with Incinerating Will +20%',
      toggle: { kind: 'switch', label: 'Target marked' },
      amplify: () => ({ all: 20 }),
      confidence: 'sourced',
    },
    {
      id: 'danjin-overflow',
      label: 'Overflow: Heavy Attack DMG +30% for 5s after Resonance Skill Sanguine Pulse',
      toggle: { kind: 'switch', label: 'After Sanguine Pulse' },
      bonus: () => ({ heavyDmg: 30 }),
      confidence: 'sourced',
    },
  ],
  'mortefi': [
    {
      id: 'mortefi-harmonic-control',
      label: 'Harmonic Control: Fury Fugue DMG +25% for 8s after Resonance Skill Passionate Variation',
      toggle: { kind: 'switch', label: 'After Passionate Variation' },
      lineScale: () => [{ labelStart: 'Fury Fugue', scale: 0.25 }],
      confidence: 'sourced',
    },
    {
      id: 'mortefi-rhythmic-vibrato',
      label: 'Rhythmic Vibrato: each Marcato hit raises the next one\'s DMG 1.5%, up to 50 stacks during his Liberation',
      toggle: { kind: 'stacks', label: 'Average Marcato stacks', max: 50 },
      lineScale: ({ setting }) => [{ labelStart: 'Marcato', scale: 0.015 * stacks(setting) }],
      confidence: 'sourced',
    },
  ],
  'yuanwu': [{
    id: 'yuanwu-thunderous-determination',
    label: 'Thunderous Determination: Resonance Skill Thunder Uprising DMG Multiplier +40%',
    lineScale: () => [{ labelStart: 'Thunder Uprising', scale: 0.4 }],
    confidence: 'sourced',
  }],
  'rover-havoc': [{
    id: 'rover-havoc-metamorph',
    label: 'Metamorph: Havoc DMG +20% in the Dark Surge state',
    toggle: { kind: 'switch', label: 'Dark Surge' },
    bonus: () => ({ havocDmg: 20 }),
    confidence: 'sourced',
  }],
  'jianxin': [{
    id: 'jianxin-formless-release',
    label: 'Formless Release: Resonance Liberation Purification Force Field DMG +20%',
    lineScale: () => [{ section: 'liberation', scale: 0.2 }],
    confidence: 'sourced',
  }],
  'lumi': [
    {
      id: 'lumi-pathfinding',
      label: 'Pathfinding: Electro DMG +10% in Red Light Mode',
      toggle: { kind: 'switch', label: 'Red Light Mode' },
      bonus: () => ({ electroDmg: 10 }),
      confidence: 'sourced',
    },
    {
      id: 'lumi-expediting',
      label: 'Expediting: ATK +10% for 5s after Energized Pounce or Energized Rebound',
      toggle: { kind: 'switch', label: 'After Energized Pounce or Rebound' },
      bonus: () => ({ atkPct: 10 }),
      confidence: 'sourced',
    },
  ],
  'youhu': [{
    id: 'youhu-rare-find',
    label: 'Rare Find: Glacio DMG +15% for 14s after her Intro Skill',
    toggle: { kind: 'switch', label: 'After her Intro' },
    bonus: () => ({ glacioDmg: 15 }),
    confidence: 'sourced',
  }, {
    id: 'youhu-poetic-essence',
    label: 'Poetic Essence: DMG +70% with a pair of Auspices (1), +175% with three or four identical ones (2); doubled at Sequence 2',
    toggle: { kind: 'stacks', label: 'Auspices (0-2)', max: 2 },
    offByDefault: true,
    lineBuffs: ({ sequence, setting }) => [{ labelStart: 'Poetic Essence', dmgBonus: ([0, 70, 175][stacks(setting)] ?? 0) * (sequence >= 2 ? 2 : 1) }],
    confidence: 'sourced',
  }],
  'carlotta': [
    {
      id: 'carlotta-deconstruction',
      label: 'Deconstruction (Era of New Wave, Ars Gratia Artis): her DMG ignores 18% of the target\'s DEF',
      toggle: { kind: 'switch', label: 'Target has Deconstruction' },
      defIgnore: 18,
      confidence: 'sourced',
    },
    {
      id: 'carlotta-final-bow',
      label: 'Final Bow: Era of New Wave, Death Knell and Fatal Finale DMG Multipliers +80%',
      toggle: { kind: 'switch', label: 'Final Bow' },
      lineScale: () => [{ section: 'liberation', scale: 0.8 }],
      confidence: 'sourced',
    },
  ],
  'rover-aero': [{
    id: 'rover-aero-sand-in-the-storm',
    label: 'Sand in the Storm: ATK +20% for 10s after Intro Skill Relentless Squall',
    toggle: { kind: 'switch', label: 'After the Intro' },
    bonus: () => ({ atkPct: 20 }),
    confidence: 'sourced',
  }],
  'ciaccona': [
    {
      id: 'ciaccona-winds-of-rinascita',
      label: 'Winds of Rinascita: Heavy Attack - Quadruple Downbeat DMG +30%',
      lineScale: () => [{ labelStart: 'Quadruple Downbeat', scale: 0.3 }],
      confidence: 'sourced',
    },
    {
      id: 'ciaccona-solo-concert',
      label: 'Solo Concert: Aero DMG +24% for nearby Resonators, herself included',
      toggle: { kind: 'switch', label: 'Solo Concert' },
      bonus: () => ({ aeroDmg: 24 }),
      confidence: 'sourced',
    },
  ],
  'iuno': [{
    id: 'iuno-wan-light',
    label: 'Blessing of the Wan Light: all DMG Amplified 4% per stack, up to 10 (5 from her Intro Skill or Liberation)',
    toggle: { kind: 'stacks', label: 'Stacks', max: 10 },
    amplify: ({ setting }) => ({ all: 4 * stacks(setting) }),
    confidence: 'sourced',
  }],
  'lynae': [
    {
      id: 'lynae-adaptive-optics',
      label: 'Adaptive Optics: Spectro DMG +25% for 9s after her Intro Skill',
      toggle: { kind: 'switch', label: 'After her Intro' },
      bonus: () => ({ spectroDmg: 25 }),
      confidence: 'sourced',
    },
    {
      id: 'lynae-prismatic-overblast',
      label: 'Prismatic Overblast: DMG dealt by nearby Resonators +24% for 30s after her Liberation, herself included',
      toggle: { kind: 'switch', label: 'After her Liberation' },
      amplify: () => ({ all: 24 }),
      confidence: 'sourced',
    },
  ],
  'luuk-herssen': [
    {
      id: 'luuk-herssen-uncaused-diagnosis',
      label: 'Uncaused Diagnosis: ATK +25% for 20s after a teammate inflicts Tune Strain - Shifting or deals Tune Break DMG',
      toggle: { kind: 'switch', label: 'After Tune Strain - Shifting or Tune Break' },
      bonus: () => ({ atkPct: 25 }),
      confidence: 'sourced',
    },
    {
      id: 'luuk-herssen-aureate-judge',
      label: 'Aureate Judge: Aureole of Execution, Gavel of Earthshaker and Ichor Deposit DMG Multipliers +110% (3 casts with full Ichor Flow)',
      toggle: { kind: 'switch', label: 'Full Ichor Flow' },
      lineScale: () => [{ labelStart: 'Aureole of Execution', scale: 1.1 }, { labelStart: 'Gavel of Earthshaker', scale: 1.1 }, {
        labelStart: 'Ichor Deposit',
        scale: 1.1,
      }],
      confidence: 'sourced',
    },
    {
      id: 'luuk-herssen-endnotes',
      label: 'Endnotes on the Endgame: Rewritten in Winter\'s Margins DMG Multiplier +25% per Aureole of Execution cast, up to 3',
      toggle: { kind: 'stacks', label: 'Stacks', max: 3 },
      lineScale: ({ setting }) => [{ section: 'liberation', scale: 0.25 * stacks(setting) }],
      confidence: 'sourced',
    },
  ],
  'sigrika': [
    {
      id: 'sigrika-blessing-of-runes',
      label: 'True Names Aligned: Blessing of Runes, Aero and Echo Skill DMG +3% per stack (up to 6, one per different Echo Skill cast), +30% more at 6',
      toggle: { kind: 'stacks', label: 'Blessing of Runes', max: 6 },
      bonus: ({ setting }) => ({ aeroDmg: 3 * stacks(setting) + (stacks(setting) >= 6 ? 30 : 0) }),
      lineBuffs: ({ setting }) => [{ types: ['echo'], dmgBonus: 3 * stacks(setting) + (stacks(setting) >= 6 ? 30 : 0) }],
      confidence: 'sourced',
    },
    {
      id: 'sigrika-energy-regen',
      label: 'True Names Aligned: Echo Skill DMG +2% per 1% Energy Regen above 125%, up to 50%',
      lineBuffs: () => [{ types: ['echo'], dmgBonus: { stat: 'energyRegen', above: 125, upTo: 150, per: 2 } }],
      confidence: 'sourced',
    },
    {
      id: 'sigrika-soliskin-vitality',
      label: 'Soliskin Vitality: Runic Outburst, Chain Whip and Soliskin DMG Multipliers +50% for 30 points each (10 per different Echo Skill the team casts)',
      toggle: { kind: 'stacks', label: 'Casts with 30 points (of 2)', max: 2 },
      // The rotation's two casts on average. It used to be a switch, so a saved one is both casts
      lineScale: ({ setting }) => [{ labelStart: 'Runic', scale: 0.25 * (setting === true ? 2 : stacks(setting)) }],
      confidence: 'sourced',
    },
    {
      id: 'sigrika-innate-gift',
      label: 'Innate Gift stack: Learn My True Name DMG Amplified 30% per stack, up to 2; the Runic attacks that build the stacks get half on average',
      toggle: { kind: 'stacks', label: 'Stacks', max: 2 },
      lineBuffs: ({ setting }) => [
        { labelStart: 'Forte Circuit - Learn My True Name', amplify: 30 * stacks(setting) },
        { labelStart: 'Runic', amplify: 7.5 * stacks(setting) },
      ],
      confidence: 'sourced',
    },
  ],
  'denia': [
    {
      id: 'denia-breakdown-form',
      label: 'Entropy Shift: Breakdown Form: ATK +30%',
      toggle: { kind: 'switch', label: 'Breakdown Form' },
      bonus: () => ({ atkPct: 30 }),
      confidence: 'sourced',
    },
    {
      id: 'denia-etched-colors',
      label: 'Etched Colors: Fusion DMG +30% for the team in an Entropy Shift state (Resonance Mode - Fusion Burst)',
      toggle: { kind: 'switch', label: 'Fusion Burst mode, Entropy Shift' },
      bonus: () => ({ fusionDmg: 30 }),
      confidence: 'sourced',
    },
    {
      id: 'denia-dark-core',
      label: 'Dark Core: Banish - Breakdown Form Stage 2 DMG Multiplier +150% per Dark Core consumed, up to 3',
      toggle: { kind: 'stacks', label: 'Dark Cores', max: 3 },
      lineScale: ({ setting }) => [{ labelStart: 'Banish - Breakdown Form Stage 2', scale: 1.5 * stacks(setting) }],
      confidence: 'sourced',
    },
    {
      id: 'denia-void-particle',
      label: 'Void Particle: Normal Attacks in Breakdown Form count as Resonance Liberation DMG, DMG Multiplier +50%',
      toggle: { kind: 'switch', label: 'Holding Void Particle' },
      lineScale: () => DENIA_BREAKDOWN_LINES.map((labelStart) => ({ labelStart, scale: 0.5 })),
      retype: [{ labelStart: DENIA_BREAKDOWN_LINES, to: 'liberation' }],
      confidence: 'sourced',
    },
  ],
  'lucilla': [
    {
      id: 'lucilla-clear-as-day',
      label: 'Clear As Day: Basic Attack DMG +30% for 10s after her Liberation',
      toggle: { kind: 'switch', label: 'After her Liberation' },
      bonus: () => ({ basicDmg: 30 }),
      confidence: 'sourced',
    },
    {
      id: 'lucilla-slow-motion',
      label: 'Slow Motion: Glacio RES -8% for 30s after Resonance Skill - Spotlight (Resonance Mode - Glacio Chafe)',
      toggle: { kind: 'switch', label: 'Glacio Chafe mode, after Spotlight' },
      resShred: () => 8,
      confidence: 'sourced',
    },
    // Resonance Mode - Echo: "the DMG dealt is considered Echo Skill DMG" for Clear As Day, Letting It Go and Oblivion
    {
      id: 'lucilla-echo-mode',
      label: 'Resonance Mode - Echo: Clear As Day, Letting It Go and Oblivion count as Echo Skill DMG; Echo Skill DMG +30% for 10s after her Liberation',
      toggle: { kind: 'switch', label: 'Echo mode' },
      offByDefault: true,
      retype: [{ labelStart: ['Clear As Day', 'Letting It Go', 'Oblivion'], to: 'echo' }],
      bonus: () => ({ echoDmg: 30 }),
      confidence: 'sourced',
    },
    {
      id: 'lucilla-slow-motion-echo',
      label: 'Slow Motion: Echo Skill DMG +25% for 30s after Resonance Skill - Spotlight (Resonance Mode - Echo)',
      toggle: { kind: 'switch', label: 'Echo mode, after Spotlight' },
      offByDefault: true,
      bonus: () => ({ echoDmg: 25 }),
      confidence: 'sourced',
    },
    // 1 from Clear As Day and 1 per Photo, with Inherent Skill Film Roll / Zoom's higher limit
    {
      id: 'lucilla-zoom',
      label: 'Zoom: Echo Skill Crit DMG +10% per stack, up to 4 (Resonance Mode - Echo)',
      toggle: { kind: 'stacks', label: 'Zoom stacks', max: 4 },
      offByDefault: true,
      lineBuffs: ({ setting }) => [{ types: ['echo'], critDmg: 10 * stacks(setting) }],
      confidence: 'sourced',
    },
  ],
  'lucy': [
    {
      id: 'lucy-depths-of-blackwall',
      label: 'Depths of Blackwall: Spectro DMG +65% for 8s after Resonance Skill - Deadlock',
      toggle: { kind: 'switch', label: 'After Deadlock' },
      bonus: () => ({ spectroDmg: 65 }),
      confidence: 'sourced',
    },
    {
      id: 'lucy-spoofing-programs',
      label: 'Spoofing Programs: Cyberware Malfunction, targets take 5% more DMG; Breach Protocol, their DEF -5%',
      toggle: { kind: 'switch', label: 'Both marked (8 of her 24 RAM)' },
      lineBuffs: () => [{ taken: 5 }],
      defIgnore: 5,
      confidence: 'sourced',
    },
    {
      id: 'lucy-network-backdoor',
      label: 'Function Cracking: Network Backdoor, all DMG Amplified 10% per stack (2 stacks: 25%) after a Botnet-marked boss is defeated',
      toggle: { kind: 'stacks', label: 'Network Backdoor stacks', max: 2 },
      offByDefault: true,
      amplify: ({ setting }) => ({ all: [0, 10, 25][stacks(setting)] ?? 0 }),
      confidence: 'sourced',
    },
    {
      id: 'lucy-sql',
      label: 'SQL: Heavy Attack - Multithreading DMG Multiplier +270%',
      toggle: { kind: 'switch', label: 'SQL consumed' },
      lineScale: () => [{ labelStart: 'Heavy Attack - Multithreading', scale: 2.7 }],
      confidence: 'sourced',
    },
  ],
  'hiyuki': [{
    id: 'hiyuki-fine-snow',
    label: 'Fine Snow: Crit DMG +40% with 1+ Snow Rust (a teammate applied Glacio Chafe or Havoc Bane)',
    toggle: { kind: 'switch', label: 'Snow Rust' },
    bonus: () => ({ critDmg: 40 }),
    confidence: 'sourced',
  }, {
    id: 'hiyuki-snowforged-blade',
    label: 'Snowforged Blade: Foreclaiming: Blade Liberation multiplier up per point consumed',
    toggle: { kind: 'stacks', label: 'Snowforged Blade points', max: 3, start: 1 },
    // "Total Foreclaiming: Blade Liberation DMG Increase per Snowforged Blade", by skill level
    lineBuffs: ({ setting }) => [{
      labelStart: 'Foreclaiming: Blade Liberation',
      multiplier: [400, 432.8, 465.6, 511.52, 544.32, 582.04, 634.52, 687, 739.48, 795.24].map((points) => points * stacks(setting)),
    }],
    confidence: 'sourced',
  }],
  'rover-electro': [
    {
      id: 'rover-electro-regression',
      label: 'Regression: Resonance Skill DMG +20% for 20s after holding Resonance Skill Overshock',
      toggle: { kind: 'switch', label: 'After a held Overshock' },
      bonus: () => ({ skillDmg: 20 }),
      confidence: 'sourced',
    },
    {
      id: 'rover-electro-myriad-omens',
      label: 'Myriad Omens\' Mandate: team ATK +10% for 20s after a tapped Overshock clears Electric Surge',
      toggle: { kind: 'switch', label: 'After a tapped Overshock' },
      offByDefault: true,
      bonus: () => ({ atkPct: 10 }),
      confidence: 'sourced',
    },
  ],
  'qingxiao': [{
    id: 'qingxiao-to-know-to-banish',
    label:
      'To Know, To Banish: Stringblade, Ephemeral Transcendence and Billows Beneath Heaven deal 2% more DMG per Mindlock stack, +5% more per stack for the first 7; Mindlock itself Amplifies them as much again. Up to 15 stacks, 25 from Sequence 2',
    toggle: { kind: 'stacks', label: 'Mindlock stacks', max: 25, start: 7 },
    lineBuffs: ({ setting, sequence }) => {
      const count = Math.min(sequence >= 2 ? 25 : 15, stacks(setting))
      const amplify = 2 * count + 5 * Math.min(7, count)
      return [
        { labelStart: 'Heavy Attack - Stringblade', amplify, dmgBonus: amplify },
        { labelStart: 'Basic Attack - Ephemeral Transcendence', amplify, dmgBonus: amplify },
        { labelStart: 'Dodge Counter - Ephemeral Transcendence', amplify, dmgBonus: amplify },
        { labelStart: 'Heaven\'s Reckoning', amplify, dmgBonus: amplify },
        { section: 'liberation', amplify, dmgBonus: amplify },
      ]
    },
    confidence: 'sourced',
  }, {
    id: 'qingxiao-ephemeral-transcendence',
    label: 'Ephemeral Transcendence: Basic Attack and Dodge Counter DMG Multipliers +100% until Heaven\'s Reckoning is ready',
    toggle: { kind: 'switch', label: 'Before Heaven\'s Reckoning' },
    lineScale: () => [{ labelStart: 'Basic Attack - Ephemeral', scale: 1 }, { labelStart: 'Dodge Counter - Ephemeral', scale: 1 }],
    confidence: 'sourced',
  }, {
    id: 'qingxiao-heavens-clarity',
    label: 'Heaven\'s Clarity: Heaven\'s Reckoning DMG Multiplier +100% after Heavy Attack - Stringblade',
    toggle: { kind: 'switch', label: 'Heaven\'s Clarity' },
    lineScale: () => [{ labelStart: 'Heaven\'s Reckoning', scale: 1 }],
    confidence: 'sourced',
  }],
  // Datamine 4.0 skill text (Dec 29 2026)
  'anna': [
    {
      id: 'anna-abloom',
      label: 'Abloom: Basic Attack DMG +40% for 8s after her Resonance Liberation (in Eclipse Phantom, or on entering it within 8s)',
      toggle: { kind: 'switch', label: 'After her Liberation' },
      bonus: () => ({ basicDmg: 40 }),
      confidence: 'sourced',
    },
    {
      id: 'anna-bloodthirst',
      label: 'Bloodthirst: Voracity: Eclipse DMG +2% per stack it consumes, up to 100',
      toggle: { kind: 'stacks', label: 'Bloodthirst stacks', max: 100 },
      lineBuffs: ({ setting }) => [{ labelStart: 'Resonance Skill - Voracity: Eclipse', dmgBonus: 2 * stacks(setting) }],
      confidence: 'sourced',
    },
  ],
  'lucielle': [{
    id: 'lucielle-reel-in',
    label: 'Reel in the Big One: her Liberation\'s Crit Rate +0.5% (up to 80%) and Spectro DMG +0.75% (up to 120%) per 1% Energy Regen above 100%',
    lineBuffs: () => [{
      section: 'liberation',
      critRate: { stat: 'energyRegen', above: 100, upTo: 260, per: 0.5 },
      dmgBonus: { stat: 'energyRegen', above: 100, upTo: 260, per: 0.75 },
    }],
    confidence: 'sourced',
  }, {
    // Sequence 1: her Liberation gives both to everyone, herself included. Before that only in a Tune Concord team (kitStarts)
    id: 'lucielle-heartforge',
    label: 'Heartforge - Synchrony and Pursuit: ATK from her Energy Regen, up to 20% each at 260%',
    toggle: { kind: 'stacks', label: 'How many of the two', max: 2 },
    lineBuffs: ({ setting }) => [{ atkPct: { stat: 'energyRegen', above: 100, upTo: 260, per: 0.125 * stacks(setting) } }],
    confidence: 'sourced',
  }, ownOutro('lucielle', 'Justice Calls', 25)],
  'lily': [{
    id: 'lily-er-crit',
    label: 'Eternal Bloom, Fairytale\'s Finale and Phantasm\'s End: Crit Rate +0.5% (up to 80%) and Crit DMG +1% (up to 160%) per 1% Energy Regen above 100%',
    lineBuffs: () =>
      ['Intro Skill - Eternal Bloom', 'Heavy Attack - Fairytale\'s Finale', 'Heavy Attack - Phantasm\'s End'].map((labelStart) => ({ labelStart, ...ER_CRIT })),
    confidence: 'sourced',
  }, ownOutro('lily', 'Blooming Fragrance', 25)],
  'mornye': [
    {
      id: 'mornye-critical-protocol',
      label: 'Critical Protocol: her Liberation\'s Crit Rate +0.5% (up to 80%) and Crit DMG +1% (up to 160%) per 1% Energy Regen above 100%',
      lineBuffs: () => [{ section: 'liberation', ...ER_CRIT }],
      confidence: 'sourced',
    },
    {
      id: 'mornye-blueprint',
      label: 'Blueprint: Energy Regen +10%',
      bonus: () => ({ energyRegen: 10 }),
      confidence: 'sourced',
    },
    {
      id: 'mornye-high-syntony-field',
      label: 'High Syntony Field: DEF +20% for 25s after her Liberation (its own hit lands before the field)',
      toggle: { kind: 'switch', label: 'In the High Syntony Field' },
      offByDefault: true,
      bonus: () => ({ defPct: 20 }),
      confidence: 'sourced',
    },
    {
      // Her own share of team/buffs.ts interfered-marker-uptime, with the same estimate
      id: 'mornye-interfered-marker',
      label: 'Interfered Marker: DMG from her Energy Regen (40% at 260%), 8s after a Tune Break (counted as DMG Amplified)',
      toggle: { kind: 'stacks', label: 'Uptime (%, our estimate)', max: 100, start: 40 },
      lineBuffs: ({ setting, sequence }) => {
        const uptime = Math.min(100, stacks(setting) * (sequence >= 1 ? 2.5 : 1)) / 100
        return [{ amplify: { stat: 'energyRegen', above: 100, upTo: 260, per: 0.25 * uptime } }]
      },
      confidence: 'unverified',
    },
    ownOutro('mornye', 'Recursion', 25),
  ],
  'suisui': [{
    id: 'suisui-sky-over-water',
    label: 'Sky Over Water: Awakening Spring and Tinkling Jade Crit Rate +80% and Glacio DMG +240%, once every 25s',
    toggle: { kind: 'switch', label: 'Once every 25s' },
    lineBuffs: () => [{ labelStart: 'Awakening Spring', critRate: 80, dmgBonus: 240 }, { section: 'intro', critRate: 80, dmgBonus: 240 }],
    confidence: 'sourced',
  }, ownOutro('suisui', 'Rippling Waters', 25)],
  // The last five without a kit (datamine 4.0 skill text, Dec 29 2026). Heals and shields aren't counted
  'verina': [{
    id: 'verina-gift-of-nature',
    label: 'Gift of Nature: ATK +20% for the team, herself included, for 20s after Starflower Blooms, her Liberation or her Outro',
    toggle: { kind: 'switch', label: 'After Starflower Blooms or Liberation' },
    bonus: () => ({ atkPct: 20 }),
    confidence: 'sourced',
  }, ownOutro('verina', 'Blossom', 15)],
  'baizhi': [{
    id: 'baizhi-euphonia',
    label: 'Harmonic Range: ATK +15% for 20s after picking up Euphonia (her Resonance Skill\'s field)',
    toggle: { kind: 'switch', label: 'Picks up Euphonia' },
    bonus: () => ({ atkPct: 15 }),
    confidence: 'sourced',
  }],
  'aalto': [
    {
      id: 'aalto-gate-of-quandary',
      label: 'Gate of Quandary: ATK +10% for bullets that pass through it (Normal Attacks and Mist Bullets), for 10s after his Liberation',
      toggle: { kind: 'switch', label: 'Shooting through the Gate' },
      lineBuffs: () => [{ section: 'normal', atkPct: 10 }, { section: 'skill', atkPct: 10 }, { section: 'forte', atkPct: 10 }],
      confidence: 'sourced',
    },
    {
      id: 'aalto-perfect-performance',
      label: 'Perfect Performance: Heavy Attack always crits, once every 30s (counts for every aimed shot in the rotation)',
      toggle: { kind: 'switch', label: 'Once every 30s' },
      lineBuffs: () => [{ labelStart: 'Aimed Shot', critRate: 100 }, { labelStart: 'Fully Charged Aimed Shot', critRate: 100 }],
      confidence: 'sourced',
    },
  ],
  'augusta': [{
    id: 'augusta-crown-of-wills',
    label: 'Crown of Wills: Electro DMG +15%, until Everbright Protector ends',
    toggle: { kind: 'switch', label: 'Has Crown of Wills' },
    bonus: () => ({ electroDmg: 15 }),
    confidence: 'sourced',
  }],
  'buling': [{
    id: 'buling-thunder-spell',
    label: 'Thunder Spell: Resonance Skill DMG +10% (Yin and Yang) or +25% (Heaven, Earth, Mind) for the team, herself included',
    toggle: { kind: 'stacks', label: 'Intro Skills cast in her Array', max: 2 },
    bonus: ({ setting }) => ({ skillDmg: [0, 10, 25][stacks(setting)] ?? 0 }),
    confidence: 'sourced',
  }, ownOutro('buling', 'Exorcism Spell', 15)],
  'jingran': [
    {
      id: 'jingran-nether-to-light',
      label: 'Nether to Light: Fusion DMG +1.5% per 1,000 Max HP, up to 75% (50,000 HP)',
      statsFromStats: [{ to: 'elementDmg', stat: 'hp', upTo: 50000, per: 0.0015 }],
      confidence: 'sourced',
    },
    {
      id: 'jingran-fortune-in-disguise',
      label: 'Fortune in Disguise: Fusion DMG +0.05% per 1,000 Max HP for each stack, up to 2.5% each (half of the 50 stacks counted, our estimate)',
      // 25 stacks x 0.05% per 1,000 HP
      toggle: { kind: 'switch', label: '25 stacks on average' },
      statsFromStats: [{ to: 'elementDmg', stat: 'hp', upTo: 50000, per: 25 * 0.05 / 1000 }],
      confidence: 'unverified',
    },
    {
      id: 'jingran-yang-changes',
      label: 'Yang Changes, Yin Unites: ATK +36 per 1,000 Max HP, up to 1,800 (50,000 HP)',
      statsFromStats: [{ to: 'atk', stat: 'hp', upTo: 50000, per: 0.036 }],
      confidence: 'sourced',
    },
    {
      id: 'jingran-fire-of-life',
      label: 'Fire of Life: Soul Raid and Stardome Meander multipliers grow per 1,000 Max HP from 25,000 to 50,000 (4 casts per Liberation)',
      toggle: { kind: 'switch', label: 'In Yinghuo, with Fire of Life' },
      // "DMG Increase per 1,000 Max HP" lines of the skill table, every part added up, by skill level
      lineBuffs: () => [
        { labelStart: 'Heavy Attack - Soul Raid', multiplier: perThousandHp([10.64, 11.51, 12.39, 13.6, 14.46, 15.46, 16.85, 18.23, 19.64, 21.1]) },
        { labelStart: 'Heavy Attack - Stardome Meander', multiplier: perThousandHp([10.89, 11.79, 12.68, 13.94, 14.84, 15.85, 17.28, 18.7, 20.14, 21.65]) },
      ],
      confidence: 'sourced',
    },
  ],
}

export type WuwaAppliedEffect = { effect: WuwaCombatEffect, setting: boolean | number, counted: boolean, reason?: string }

export type WuwaResolvedCombat = {
  applied: WuwaAppliedEffect[],
  bonus: Bonus,
  amplify: Partial<Record<AmplifyKind, number>>,
  defIgnore: number,
  resShred: number,
  lineScale: LineScale[],
  retype: LineRetype[],
  lineBuffs: LineBuff[],
  statsFromStats: StatFromStat[],
  extraHits: ExtraHit[],
  extraCasts: ExtraCasts[],
  tuneBreakBoost: number,
  tuneStrain: number,
  amplifyPerBoost: { per: number, max: number }[],
}

export function defaultEffectSetting(effect: WuwaCombatEffect): boolean | number {
  if (effect.offByDefault) return effect.toggle?.kind === 'stacks' ? 0 : false
  return effect.toggle?.kind === 'stacks' ? effect.toggle.start ?? effect.toggle.max : true
}

// Havoc Bane on the target, for whoever hits it, while anyone in the team inflicts it. Counted once however many do. Kept at
// the most stacks, our own estimate: Chisa adds one every 2s, Yangyang: Xuanling fills it up herself
const HAVOC_BANE: WuwaCombatEffect = {
  id: 'havoc-bane',
  label: 'Havoc Bane on the target: DEF -2% per stack (3 stacks, 6 with Chisa), for the whole team',
  toggle: { kind: 'stacks', label: 'Havoc Bane stacks', max: 6 },
  defIgnore: ({ setting }) => HAVOC_BANE_DEF * stacks(setting),
  confidence: 'sourced',
}

// Her Sequence 3 raises the limit like Chisa's Outro
const baneLimit = (charId: string, sequence: number, teammates: string[]) =>
  charId === 'yangyang-xuanling' && sequence >= 3 ? 6 : havocBaneLimit([charId, ...teammates])

// Hsin's toggles in Resonance Mode - Electro Flare. Heart of Thunder: about 20 of her own stacks a rotation go over the limit,
// Rover: Electro's Overshock adds 10 and Buling's Array about 20 (our own estimates)
export const hsinFlareSettings = (teammates: string[]): Record<string, boolean | number> => ({
  'hsin-tides-atk': false,
  'hsin-tides-electro': Math.min(2, 1 + teammates.filter((id) => id !== 'hsin' && inflictsElectroFlare(id)).length),
  'hsin-tides-rover': teammates.includes('rover-electro'),
  'hsin-heart-of-thunder': 20 + (teammates.includes('rover-electro') ? 10 : 0) + (teammates.includes('buling') ? 20 : 0),
  'hsin-s1-2': 0,
  'hsin-s3-2': false,
  'hsin-s3-3': 0,
  'hsin-s3-flare': true,
  'hsin-unison-boon': 0,
})

// Aemeath's toggles in Resonance Mode - Fusion Burst
export const AEMEATH_BURST_SETTINGS = {
  'aemeath-between-the-stars': 0,
  'aemeath-rupturous-trail': 0,
  'aemeath-stardust-tune': false,
  'aemeath-between-the-stars-burst': 1,
  'aemeath-fusion-trail': 10,
}

// Lucilla's toggles in Resonance Mode - Echo. Zoom fills up as the Photos are used, so 3 stacks on average
export const LUCILLA_ECHO_SETTINGS: Record<string, boolean | number> = {
  'lucilla-clear-as-day': false,
  'lucilla-slow-motion': false,
  'lucilla-echo-mode': true,
  'lucilla-slow-motion-echo': true,
  'lucilla-zoom': 3,
  'lucilla-s2': true,
  'lucilla-montage-chafe': false,
  'lucilla-montage-chafe-s2': false,
}

// What a team changes about how a Resonator's effects start. Without teammates picked they start as in a full team.
// Cartethyia's stacks go as far as the target's Aero Erosion limit, which some teammates raise. The damage she adds per stack
// starts at the stacks her default rotation keeps up, the ones her Liberation removes at the most it can
function kitStarts(charId: string, sequence: number, teammates: string[]): Record<string, boolean | number> {
  const team = [charId, ...teammates]
  const bane: Record<string, number> = team.some(inflictsHavocBane) ? { 'havoc-bane': baneLimit(charId, sequence, teammates) } : {}
  // Fine Snow: a stack per Resonator who applies Glacio Chafe or Havoc Bane, herself included, and one more from Sequence 3
  if (charId === 'hiyuki') {
    const rust = team.filter((id) => inflictsGlacioChafe(id) || inflictsHavocBane(id)).length
    return { ...bane, 'hiyuki-snow-rust': Math.min(3, rust + (sequence >= 3 ? 1 : 0)) }
  }
  // She plays Resonance Mode - Echo for Resonators who deal that damage, as her team buffs do
  if (charId === 'lucilla' && teammates.some(dealsEchoSkillDmg)) return { ...bane, ...LUCILLA_ECHO_SETTINGS }
  // A stack per Resonator who inflicts or deals Tune Rupture, and 10 Rupturous Trail per response (three each a rotation, up to 30:
  // our estimate). Fusion Burst mode has its own
  if (charId === 'aemeath' && teammates.length > 0) {
    const rupture = team.filter((id) => shiftsTuneRupture(id, team) || answersTuneRupture(id)).length
    return { ...bane, 'aemeath-between-the-stars': Math.min(3, rupture), 'aemeath-rupturous-trail': Math.min(30, 10 * rupture) }
  }
  // 8 Afterflame per different Echo Skill, also for the Sequences that grow with it
  if (charId === 'galbrena' && teammates.length > 0) {
    const afterflame = Math.min(40, 8 * differentEchoSkills(team))
    return { ...bane, 'galbrena-afterflame': afterflame, 'galbrena-s1': afterflame, 'galbrena-s6-2': afterflame }
  }
  // A Blessing of Runes per different Echo Skill, and 10 Soliskin Vitality: every 30 boost one of her two Runic casts and give
  // an Innate Gift stack
  if (charId === 'sigrika' && teammates.length > 0) {
    const casts = differentEchoSkills(team)
    const boosted = Math.min(2, Math.floor(casts / 3))
    return { ...bane, 'sigrika-blessing-of-runes': Math.min(6, casts), 'sigrika-soliskin-vitality': boosted, 'sigrika-innate-gift': boosted }
  }
  // Pack Hunt's second 10% needs three Fusion Resonators, and Glory counts the others
  if (charId === 'lupa' && teammates.length > 0) {
    const fusion = Math.min(2, teammates.filter((id) => id !== charId && CHARACTER_INFO[id]?.element === 'fusionDmg').length)
    return { ...bane, 'lupa-pack-hunt-fusion': fusion >= 2 ? 2 : 1, 'lupa-glory': fusion }
  }
  // Without a teammate's Spectro Frazzle she has one Ember of her own and the Blaze of Rekindle and Targeted Action, about 60
  // for three Nightfalls (70 more at Sequence 6): our own estimate
  if (charId === 'zani' && teammates.length > 0 && !teammates.some(inflictsSpectroFrazzle)) {
    const blaze = sequence >= 6 ? 40 : 20
    return { ...bane, 'zani-beacon': 1, 'zani-blaze': blaze, 'zani-s3': 3 * blaze, 'zani-s6-2': blaze }
  }
  // Coordinated Attacks give most of the 50; without them about 30 a rotation, 22 from her own hits (our own estimate)
  if (charId === 'jinhsi' && teammates.length > 0 && !teammates.some(hasCoordinatedAttacks)) {
    return { ...bane, 'jinhsi-incandescence': 30, 'jinhsi-s6-2': 30 }
  }
  // Her Forte needs the stacks on the target, so it goes as far as they do
  // Sequence 2 raises the limit, and Stringblade gives 6 instead of 3: as many as her Sequence 3 and 6 entries count
  if (charId === 'qingxiao' && sequence >= 2) {
    return { ...bane, 'qingxiao-to-know-to-banish': 13, ...(isStrainTeam(team) ? { 'qingxiao-tune-strain': strainLimit(team) } : {}) }
  }
  if (charId === 'qiuyuan' && sequence >= 3) return { ...bane, 'qiuyuan-quietude': false }
  if (charId === 'lucielle' && sequence < 1) {
    return { ...bane, 'lucielle-heartforge': team.some((id) => isInConcord(id, team)) ? (isInConcord(charId, team) ? 2 : 1) : 0 }
  }
  // Until Sequence 1 the marker needs a Tune Rupture or Tune Strain target
  if (charId === 'mornye' && sequence < 1 && teammates.length > 0 && !team.some((id) => shiftsTuneRupture(id, team) || shiftsTuneStrain(id))) {
    return { ...bane, 'mornye-interfered-marker': 0 }
  }
  if (charId === 'yangyang-xuanling') return { ...bane, 'xuanling-unbroken-vow': bane['havoc-bane'] }
  if (charId === 'hsin' && isFlareTeam(team)) return { ...bane, ...hsinFlareSettings(teammates) }
  if (charId === 'hsin') {
    const boon = unisonBoonStacks(teammates.length > 0 ? team : ['hsin', 'suoming'], sequence)
    return { ...bane, 'hsin-s1-2': boon, 'hsin-s3-3': boon }
  }
  if (charId === 'anna') {
    // Her Sequence 3 gives 20 more. What she holds after one rotation, not the most she can (our own estimate)
    const thirst = Math.min(100, bloodthirstPerRotation(teammates) + (sequence >= 3 ? 20 : 0))
    return { ...bane, 'anna-bloodthirst': thirst, 'anna-s6-2': thirst }
  }
  if (isStrainTeam(team)) {
    return {
      ...bane,
      [`${charId}-tune-strain`]: strainLimit(team),
      // Denia is in Resonance Mode - Tune Strain then
      'denia-etched-colors': false,
      'denia-tune-boost': true,
      'denia-tune-rate': Math.min(40, 0.8 * (offTuneRate(team) - 100)),
      'denia-s6-burst': false,
    }
  }
  if (charId === 'aemeath' && usualMode(charId, teammates) === 'fusion-burst') return { ...bane, ...AEMEATH_BURST_SETTINGS }
  // Resonance Mode - Fusion Burst otherwise, as the Rotation card's button sets it
  if (charId === 'denia') return { ...bane, 'denia-s2': true, 'denia-s2-2': 2 }
  if (charId !== 'cartethyia') return bane
  const limit = erosionLimit(teammates)
  return { ...bane, 'cartethyia-imprint': limit > 3 ? limit - 1 : limit, 'cartethyia-howling-squall': Math.min(5, limit) }
}

export function resolveWuwaCombat(
  charId: string,
  sequence: number,
  settings: Record<string, boolean | number>,
  teammates: string[] = [],
): WuwaResolvedCombat {
  return resolveEffects(
    [
      ...(KIT_EFFECTS[charId] ?? []),
      ...(STATUS_KITS[charId] ?? []),
      ...(SEQUENCE_EFFECTS[charId] ?? []),
      ...([charId, ...teammates].some(inflictsHavocBane) ? [HAVOC_BANE] : []),
    ],
    sequence,
    settings,
    {
      ...(answersUnison(charId) ? { [`${charId}-unison-boon`]: ownUnisonBoonStacks(charId, teammates, charId === 'hsin' ? sequence : 0) } : {}),
      ...kitStarts(charId, sequence, teammates),
    },
  )
}

// Full-set (5-piece, or 3 / 1 for the smaller sets) Sonata effects for the wearer, from the datamine's 3.7
// phantomfetter text (EffectDescription with its parameters, Oct 31 2026). Only stat bonuses for the wearer are
// modelled: effects that buff the team or the incoming Resonator are in team/buffs.ts SET_TEAM_BUFFS; those that add hits
// (Midnight Veil) are left out. Like the kits, conditions start met unless the effect
// is situational (offByDefault) or the wearer's kit can't trigger it (damage/setTriggers.ts). They count per loadout only
// when its set is complete (different echoes), and only when ranking by rotation damage
const stackOf = (setting: boolean | number) => stacks(setting)
export const SET_FULL_EFFECTS: Record<string, WuwaCombatEffect[]> = {
  'reel-of-spliced-memories': [{
    id: 'set-reel-of-spliced-memories',
    label: 'Reel of Spliced Memories 5pc: Tune Break Boost +20 for 30s after inflicting Tune Rupture or Tune Strain - Shifting',
    toggle: { kind: 'switch', label: 'After Tune Rupture or Tune Strain' },
    bonus: () => ({ tuneBreakBoost: 20 }),
    confidence: 'sourced',
  }],
  'freezing-frost': [{
    id: 'set-freezing-frost',
    label: 'Freezing Frost 5pc: Glacio DMG +10% per stack after Basic or Heavy Attacks, up to 3',
    toggle: { kind: 'stacks', label: 'Stacks', max: 3 },
    bonus: ({ setting }) => ({ glacioDmg: 10 * stackOf(setting) }),
    confidence: 'sourced',
  }],
  'molten-rift': [{
    id: 'set-molten-rift',
    label: 'Molten Rift 5pc: Fusion DMG +30% for 15s after Resonance Skill',
    toggle: { kind: 'switch', label: 'After Resonance Skill' },
    bonus: () => ({ fusionDmg: 30 }),
    confidence: 'sourced',
  }],
  'void-thunder': [{
    id: 'set-void-thunder',
    label: 'Void Thunder 5pc: Electro DMG +15% per stack after Heavy Attack or Resonance Skill, up to 2',
    toggle: { kind: 'stacks', label: 'Stacks', max: 2 },
    bonus: ({ setting }) => ({ electroDmg: 15 * stackOf(setting) }),
    confidence: 'sourced',
  }],
  'sierra-gale': [{
    id: 'set-sierra-gale',
    label: 'Sierra Gale 5pc: Aero DMG +30% for 15s after Intro Skill',
    toggle: { kind: 'switch', label: 'After Intro' },
    bonus: () => ({ aeroDmg: 30 }),
    confidence: 'sourced',
  }],
  'celestial-light': [{
    id: 'set-celestial-light',
    label: 'Celestial Light 5pc: Spectro DMG +30% for 15s after Intro Skill',
    toggle: { kind: 'switch', label: 'After Intro' },
    bonus: () => ({ spectroDmg: 30 }),
    confidence: 'sourced',
  }],
  'havoc-eclipse': [{
    id: 'set-havoc-eclipse',
    label: 'Havoc Eclipse 5pc: Havoc DMG +7.5% per stack after Basic or Heavy Attacks, up to 4',
    toggle: { kind: 'stacks', label: 'Stacks', max: 4 },
    bonus: ({ setting }) => ({ havocDmg: 7.5 * stackOf(setting) }),
    confidence: 'sourced',
  }],
  'rejuvenating-glow': [{
    id: 'set-rejuvenating-glow',
    label: 'Rejuvenating Glow 5pc: party ATK +15% for 30s after healing',
    toggle: { kind: 'switch', label: 'After healing' },
    bonus: () => ({ atkPct: 15 }),
    confidence: 'sourced',
  }],
  'lingering-tunes': [{
    id: 'set-lingering-tunes',
    label: 'Lingering Tunes 5pc: ATK +5% every 1.5s on the field, up to 4 stacks',
    toggle: { kind: 'stacks', label: 'Stacks', max: 4 },
    bonus: ({ setting }) => ({ atkPct: 5 * stackOf(setting) }),
    confidence: 'sourced',
  }, {
    id: 'set-lingering-tunes-outro',
    label: 'Lingering Tunes 5pc: Outro Skill DMG +60%',
    bonus: () => ({ outroDmg: 60 }),
    confidence: 'sourced',
  }],
  'frosty-resolve': [
    {
      id: 'set-frosty-resolve-glacio',
      label: 'Frosty Resolve 5pc: Glacio DMG +22.5% for 15s after Resonance Skill',
      toggle: { kind: 'switch', label: 'After Resonance Skill' },
      bonus: () => ({ glacioDmg: 22.5 }),
      confidence: 'sourced',
    },
    {
      id: 'set-frosty-resolve-skill',
      label: 'Frosty Resolve 5pc: Resonance Skill DMG +18% per stack for 5s after Resonance Liberation, up to 2',
      toggle: { kind: 'stacks', label: 'Stacks', max: 2 },
      bonus: ({ setting }) => ({ skillDmg: 18 * stackOf(setting) }),
      confidence: 'sourced',
    },
  ],
  'eternal-radiance': [
    {
      id: 'set-eternal-radiance-crit',
      label: 'Eternal Radiance 5pc: Crit Rate +20% for 15s after inflicting Spectro Frazzle',
      toggle: { kind: 'switch', label: 'After Spectro Frazzle' },
      bonus: () => ({ critRate: 20 }),
      confidence: 'sourced',
    },
    {
      id: 'set-eternal-radiance-spectro',
      label: 'Eternal Radiance 5pc: Spectro DMG +15% for 15s after hitting a target with 10 Spectro Frazzle stacks',
      toggle: { kind: 'switch', label: '10 Frazzle stacks' },
      bonus: () => ({ spectroDmg: 15 }),
      confidence: 'sourced',
    },
  ],
  'empyrean-anthem': [{
    id: 'set-empyrean-anthem-coordinated',
    label: 'Empyrean Anthem 5pc: Coordinated Attack DMG +80% (the active Resonator\'s ATK is a team buff)',
    bonus: () => ({ coordinatedDmg: 80 }),
    confidence: 'sourced',
  }],
  'tidebreaking-courage': [
    {
      id: 'set-tidebreaking-courage-atk',
      label: 'Tidebreaking Courage 5pc: ATK +15%',
      bonus: () => ({ atkPct: 15 }),
      confidence: 'sourced',
    },
    {
      id: 'set-tidebreaking-courage-dmg',
      label: 'Tidebreaking Courage 5pc: every Attribute DMG +30%, once the build has 250% Energy Regen',
      bonus: () => ({ dmgAt250Er: 30 }),
      confidence: 'sourced',
    },
  ],
  'gusts-of-welkin': [{
    id: 'set-gusts-of-welkin',
    label: 'Gusts of Welkin 5pc: Aero DMG +30% for the triggering Resonator (15% team + 15%) for 20s after inflicting Aero Erosion',
    toggle: { kind: 'switch', label: 'After Aero Erosion' },
    bonus: () => ({ aeroDmg: 30 }),
    confidence: 'sourced',
  }],
  'windward-pilgrimage': [{
    id: 'set-windward-pilgrimage',
    label: 'Windward Pilgrimage 5pc: Crit Rate +10% and Aero DMG +30% for 10s after hitting a target with Aero Erosion',
    toggle: { kind: 'switch', label: 'Target has Aero Erosion' },
    bonus: () => ({ critRate: 10, aeroDmg: 30 }),
    confidence: 'sourced',
  }],
  'flaming-clawprint': [{
    id: 'set-flaming-clawprint',
    label: 'Flaming Clawprint 5pc: Fusion DMG +15% and Resonance Liberation DMG +20% for 35s after Resonance Liberation',
    toggle: { kind: 'switch', label: 'After Liberation' },
    bonus: () => ({ fusionDmg: 15, libDmg: 20 }),
    confidence: 'sourced',
  }],
  'dream-of-the-lost': [{
    id: 'set-dream-of-the-lost',
    label: 'Dream of the Lost 3pc: Crit Rate +20% and Echo Skill DMG +35% at 0 Resonance Energy',
    toggle: { kind: 'switch', label: '0 Resonance Energy' },
    bonus: () => ({ critRate: 20, echoDmg: 35 }),
    confidence: 'sourced',
  }],
  'crown-of-valor': [{
    id: 'set-crown-of-valor',
    label: 'Crown of Valor 3pc: ATK +6% and Crit DMG +4% per stack for 4s after gaining a Shield, up to 5',
    toggle: { kind: 'stacks', label: 'Stacks', max: 5 },
    bonus: ({ setting }) => ({ atkPct: 6 * stackOf(setting), critDmg: 4 * stackOf(setting) }),
    confidence: 'sourced',
  }],
  'law-of-harmony': [{
    id: 'set-law-of-harmony',
    label: 'Law of Harmony 3pc: Heavy Attack DMG +30% for 4s after Echo Skill',
    toggle: { kind: 'switch', label: 'After Echo Skill' },
    bonus: () => ({ heavyDmg: 30 }),
    confidence: 'sourced',
  }, {
    // One stack to start with, the main echo's, like the team's (team/buffs.ts)
    id: 'set-law-of-harmony-echo',
    label: 'Law of Harmony 3pc: Echo Skill DMG +4% per different Echo Skill cast, up to 4 (their teammates get it too)',
    toggle: { kind: 'stacks', label: 'Different Echo Skills', max: 4, start: 1 },
    bonus: ({ setting }) => ({ echoDmg: 4 * stackOf(setting) }),
    confidence: 'sourced',
  }],
  'flamewings-shadow': [{
    id: 'set-flamewings-shadow',
    label: 'Flamewing\'s Shadow 3pc: Heavy Attack and Echo Skill Crit Rate +20% and Fusion DMG +16% while dealing both',
    toggle: { kind: 'switch', label: 'Both effects up' },
    bonus: () => ({ fusionDmg: 16, heavyCrit: 20, echoCrit: 20 }),
    confidence: 'sourced',
  }],
  'thread-of-severed-fate': [{
    id: 'set-thread-of-severed-fate',
    label: 'Thread of Severed Fate 3pc: ATK +20% and Resonance Liberation DMG +30% for 5s after inflicting Havoc Bane',
    toggle: { kind: 'switch', label: 'After Havoc Bane' },
    bonus: () => ({ atkPct: 20, libDmg: 30 }),
    confidence: 'sourced',
  }],
  'halo-of-starry-radiance': [{
    id: 'set-halo-of-starry-radiance',
    label: 'Halo of Starry Radiance 5pc: team ATK +0.2% per 1% Off-Tune Buildup Rate for 4s after healing, up to 25%',
    toggle: { kind: 'stacks', label: 'Off-Tune Buildup Rate, %', max: 125 },
    bonus: ({ setting }) => ({ atkPct: 0.2 * (setting === true ? 125 : Math.min(125, stackOf(setting))) }),
    confidence: 'sourced',
  }],
  'rite-of-gilded-revelation': [
    {
      id: 'set-rite-of-gilded-revelation-spectro',
      label: 'Rite of Gilded Revelation 5pc: Spectro DMG +10% per stack for 5s after Basic Attack DMG, up to 3',
      toggle: { kind: 'stacks', label: 'Stacks', max: 3 },
      bonus: ({ setting }) => ({ spectroDmg: 10 * stackOf(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'set-rite-of-gilded-revelation-basic',
      label: 'Rite of Gilded Revelation 5pc: Basic Attack DMG +40% after Resonance Liberation with 3 stacks',
      toggle: { kind: 'switch', label: 'Liberation at 3 stacks' },
      bonus: () => ({ basicDmg: 40 }),
      confidence: 'sourced',
    },
  ],
  'trailblazing-star': [{
    id: 'set-trailblazing-star',
    label: 'Trailblazing Star 5pc: Crit Rate +20% and Fusion DMG +20% for 8s after inflicting Fusion Burst or Tune Rupture - Shifting',
    toggle: { kind: 'switch', label: 'After Fusion Burst or Tune Rupture' },
    bonus: () => ({ critRate: 20, fusionDmg: 20 }),
    confidence: 'sourced',
  }],
  'chromatic-foam': [{
    id: 'set-chromatic-foam',
    label: 'Chromatic Foam 5pc: Fusion DMG +10% for 15s after inflicting Fusion Burst (the incoming Resonator\'s 25% isn\'t counted)',
    toggle: { kind: 'switch', label: 'After Fusion Burst' },
    bonus: () => ({ fusionDmg: 10 }),
    confidence: 'sourced',
  }],
  'sound-of-true-name': [{
    id: 'set-sound-of-true-name',
    label: 'Sound of True Name 5pc: Aero DMG +15% for 5s and Echo Skill Crit Rate +20% after Echo Skill DMG',
    toggle: { kind: 'switch', label: 'After Echo Skill DMG' },
    bonus: () => ({ aeroDmg: 15, echoCrit: 20 }),
    confidence: 'sourced',
  }],
  'wishes-of-quiet-snowfall': [
    {
      id: 'set-wishes-of-quiet-snowfall-glacio',
      label: 'Wishes of Quiet Snowfall 5pc: Glacio DMG +10% for 15s after inflicting Glacio Chafe',
      toggle: { kind: 'switch', label: 'After Glacio Chafe' },
      bonus: () => ({ glacioDmg: 10 }),
      confidence: 'sourced',
    },
    {
      id: 'set-wishes-of-quiet-snowfall-crit',
      label:
        'Wishes of Quiet Snowfall 5pc: Snowfall: Crit Rate +25% after Resonance Liberation DMG (or the incoming Resonator\'s Glacio DMG +25% from an Outro, not counted)',
      toggle: { kind: 'switch', label: 'Snowfall used on Liberation' },
      bonus: () => ({ critRate: 25 }),
      confidence: 'sourced',
    },
  ],
  'shadow-of-shattered-dreams': [{
    id: 'set-shadow-of-shattered-dreams',
    label: 'Shadow of Shattered Dreams 1pc: Basic and Heavy Attack DMG +35% for 15s after inflicting Hack - Shifting',
    toggle: { kind: 'switch', label: 'After Hack - Shifting' },
    bonus: () => ({ basicDmg: 35, heavyDmg: 35 }),
    confidence: 'sourced',
  }],
  'song-of-feathered-trace': [
    {
      id: 'set-song-of-feathered-trace-xuanling',
      label: 'Song of Feathered Trace 5pc: Xuanling\'s Feather, Crit Rate +20% and Heavy Attack DMG +35% for 15s after inflicting Havoc Bane',
      toggle: { kind: 'switch', label: 'After Havoc Bane' },
      bonus: () => ({ critRate: 20, heavyDmg: 35 }),
      confidence: 'sourced',
    },
    {
      id: 'set-song-of-feathered-trace-chongming',
      label:
        'Song of Feathered Trace 5pc: Chongming\'s Feather, team ATK +0.1% per 1% Energy Regen for 10s after inflicting Glacio Chafe, up to 25%, from the build\'s Energy Regen',
      toggle: { kind: 'switch', label: 'After Glacio Chafe' },
      bonus: () => ({ atkFromEr: 25 }),
      confidence: 'sourced',
    },
  ],
  'heart-of-evils-purge': [{
    id: 'set-heart-of-evils-purge',
    label: 'Heart of Evil\'s Purge 5pc: Crit DMG +20% and Aero DMG +30% for 15s after inflicting Tune Strain - Shifting',
    toggle: { kind: 'switch', label: 'After Tune Strain - Shifting' },
    bonus: () => ({ critDmg: 20, aeroDmg: 30 }),
    confidence: 'sourced',
  }],
  'lamp-of-nether-road': [{
    id: 'set-lamp-of-nether-road',
    label: 'Lamp of Nether Road 5pc: Crit Rate +5% per stack for 5s after gaining a Shield, up to 4; Fusion DMG +15% at 4',
    toggle: { kind: 'stacks', label: 'Stacks', max: 4 },
    bonus: ({ setting }) => ({ critRate: 5 * stackOf(setting), ...(stackOf(setting) >= 4 ? { fusionDmg: 15 } : {}) }),
    confidence: 'sourced',
  }],
  'heart-of-sworn-vigil': [{
    id: 'set-heart-of-sworn-vigil',
    label: 'Heart of Sworn Vigil 5pc: Crit Rate +15% and Electro DMG +22.5% for 30s after inflicting Electro Flare or getting Unison',
    toggle: { kind: 'switch', label: 'After Electro Flare or Unison' },
    bonus: () => ({ critRate: 15, electroDmg: 22.5 }),
    confidence: 'sourced',
  }],
  'flash-of-electric-reflection': [{
    id: 'set-flash-of-electric-reflection',
    label: 'Flash of Electric Reflection 5pc: Electro DMG +10% for 15s after inflicting Electro Flare (the incoming Resonator\'s 25% isn\'t counted)',
    toggle: { kind: 'switch', label: 'After Electro Flare' },
    bonus: () => ({ electroDmg: 10 }),
    confidence: 'sourced',
  }],
  'flower-of-tinged-yearning': [{
    id: 'set-flower-of-tinged-yearning',
    label: 'Flower of Tinged Yearning 5pc: team ATK +10% for 30s after healing, +15% more with Unison',
    toggle: { kind: 'stacks', label: '1 after healing, 2 with Unison', max: 2 },
    bonus: ({ setting }) => ({ atkPct: stackOf(setting) >= 2 ? 25 : stackOf(setting) >= 1 ? 10 : 0 }),
    confidence: 'sourced',
  }],
  // Vow for Tomorrow's 5pc also helps its wearer, but it is a healer's set: see team/buffs.ts SET_TEAM_BUFFS
  'vow-for-tomorrow': [{
    id: 'set-vow-for-tomorrow',
    label: 'Vow for Tomorrow 5pc: element DMG +0.1% per 1% Energy Regen for 30s with Dusk and Dawn, up to 25%, from the build\'s Energy Regen',
    toggle: { kind: 'switch', label: 'Dusk and Dawn' },
    bonus: () => ({ dmgFromEr: 25 }),
    confidence: 'sourced',
  }],
}

export type WuwaResolvedSets = {
  // The effects of the sets asked for (shown on the card)
  applied: WuwaAppliedEffect[],
  // Every set's full-set bonus with these settings, for the search to add to loadouts that complete the set
  bonusBySet: Record<string, Bonus>,
}

// starts: effects that start other than their usual way for this Resonator (damage/setTriggers.ts setEffectStarts)
// shared: what a teammate's copy of a set already gives (WuwaTeamResult.sharedSets), taken off that set's own bonus
export function resolveWuwaSetEffects(
  shownSets: string[],
  sequence: number,
  settings: Record<string, boolean | number>,
  shared: Record<string, Bonus> = {},
  starts: Record<string, boolean | number> = {},
): WuwaResolvedSets {
  const bonusBySet: Record<string, Bonus> = {}
  for (const [setId, effects] of Object.entries(SET_FULL_EFFECTS)) {
    const bonus = resolveEffects(effects, sequence, settings, starts).bonus
    for (const [stat, value] of Object.entries(shared[setId] ?? {}) as [keyof Bonus, number][]) {
      if (bonus[stat]) bonus[stat] = Math.max(0, bonus[stat] - value)
      const fromEr = stat === 'atkPct' ? 'atkFromEr' : 'dmgFromEr'
      if (bonus[fromEr]) bonus[fromEr] = Math.max(0, bonus[fromEr] - value)
    }
    if (Object.values(bonus).some((value) => value)) bonusBySet[setId] = bonus
  }
  const applied = shownSets.flatMap((setId) => resolveEffects(SET_FULL_EFFECTS[setId] ?? [], sequence, settings, starts).applied)
  return { applied, bonusBySet }
}

export function resolveEffects(
  effects: WuwaCombatEffect[],
  sequence: number,
  settings: Record<string, boolean | number>,
  starts: Record<string, boolean | number> = {},
): WuwaResolvedCombat {
  const resolved: WuwaResolvedCombat = {
    applied: [],
    bonus: {},
    amplify: {},
    defIgnore: 0,
    resShred: 0,
    lineScale: [],
    retype: [],
    lineBuffs: [],
    statsFromStats: [],
    extraHits: [],
    extraCasts: [],
    tuneBreakBoost: 0,
    tuneStrain: 0,
    amplifyPerBoost: [],
  }
  for (const effect of effects) {
    const start = starts[effect.id] === false && effect.toggle?.kind === 'stacks' ? 0 : starts[effect.id]
    const setting = settings[effect.id] ?? start ?? defaultEffectSetting(effect)
    if ((effect.minSequence ?? 0) > sequence) {
      resolved.applied.push({ effect, setting, counted: false, reason: `Needs Sequence ${effect.minSequence}` })
      continue
    }
    const counted = setting !== false && (setting !== 0 || Boolean(effect.worksAtZero))
    resolved.applied.push({
      effect,
      setting,
      counted,
      reason: counted ? undefined : settings[effect.id] === undefined && starts[effect.id] === false ? NOT_TRIGGERED : 'Turned off',
    })
    if (!counted) continue
    const context = { sequence, setting }
    for (const [stat, value] of Object.entries(effect.bonus?.(context) ?? {}) as [keyof Bonus, number][]) {
      resolved.bonus[stat] = (resolved.bonus[stat] ?? 0) + value
    }
    for (const [kind, value] of Object.entries(effect.amplify?.(context) ?? {}) as [AmplifyKind, number][]) {
      resolved.amplify[kind] = (resolved.amplify[kind] ?? 0) + value
    }
    resolved.defIgnore += typeof effect.defIgnore === 'function' ? effect.defIgnore(context) : effect.defIgnore ?? 0
    resolved.resShred += effect.resShred?.(context) ?? 0
    resolved.lineScale.push(...(effect.lineScale?.(context) ?? []))
    resolved.retype.push(...(effect.retype ?? []))
    resolved.lineBuffs.push(...(effect.lineBuffs?.(context) ?? []))
    resolved.statsFromStats.push(...(effect.statsFromStats ?? []))
    resolved.extraHits.push(...(effect.extraHits?.(context) ?? []))
    resolved.tuneBreakBoost += effect.tuneBreakBoost?.(context) ?? 0
    resolved.tuneStrain += effect.tuneStrain?.(context) ?? 0
    if (effect.amplifyPerBoost) resolved.amplifyPerBoost.push(effect.amplifyPerBoost(context))
    resolved.extraCasts.push(...(effect.extraCasts?.(context) ?? []))
  }
  return resolved
}
