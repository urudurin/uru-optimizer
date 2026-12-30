import type {
  AgentData,
  Confidence,
  Specialty,
} from 'lib/games/zzz/data/dataTypes'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'
import {
  type MainStatSlot,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'

// Our own build recommendations, kept in this file and edited by hand. Nothing here is fetched or copied from a guide
// site: each preset starts from the user's own build and general game knowledge, and is re-checked against the game on
// the review schedule below. Once damage math exists, the optimizer itself should replace most of this.

export type SetChoice = {
  // Set ids as produced by slugifySetName in the importer
  fourPiece: string,
  // Missing means any 2-piece
  twoPiece?: string,
}

export type BuildPreset = {
  // First is the default, the rest are alternatives the user can switch to
  sets: SetChoice[],
  // An empty list means any main stat
  mainStats: Record<MainStatSlot, ZzzStatsValues[]>,
  // What to look for in substats, best first. Shown as advice, not used by the search
  substatPriority: ZzzStatsValues[],
  rankBy: keyof FinalStats,
  // The optimizer starts on rankBy even with skill data: a buffer, whose own damage isn't the point
  buffer?: boolean,
  // Breaks ties in rankBy, compared in order
  thenBy: (keyof FinalStats)[],
  notes: string,
  // Where the preset came from, in plain words
  source: string,
  confidence: Confidence,
  // Last time someone checked this preset against the game, YYYY-MM-DD
  reviewed: string,
}

// How often presets should be looked at again, in days
export const REVIEW_INTERVAL_DAYS = 21

const CRIT_SUBS = [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG]

// Every 4-piece, 2-piece and main stat compared by our own rotation damage at benchmark substats, with the agent's own S-rank
// W-Engine and no squad (Dec 29 2026), leaving out sets whose condition the agent can't meet alone (Fanged Metal without
// Assault, Astral Voice, Hormone Punk's half uptime, Shining Aria's stunned enemy)
const OWN_SWEEP = 'Our own, from comparing sets and main stats with the damage calculator and the skill text'

export const PRESETS: Record<string, BuildPreset> = {
  // Miyabi
  '1091': {
    sets: [{ fourPiece: 'branch-blade-song', twoPiece: 'woodpecker-electro' }],
    mainStats: {
      4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.PEN_RATIO, ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P],
      6: [ZzzStats.ATK_P],
    },
    substatPriority: [...CRIT_SUBS, ZzzStats.ATK_P, ZzzStats.PEN, ZzzStats.ATK],
    rankBy: 'critDmg',
    thenBy: ['critRate', 'atk'],
    notes:
      'Branch & Blade Song\'s 4-piece (CRIT DMG +30 from 115 Anomaly Mastery, CRIT Rate +12 with Freeze or Shatter) only counts with the combat conditions on',
    source: 'Your own build, crit main stats from general knowledge',
    confidence: 'unverified',
    reviewed: '2026-10-25',
  },
  // Yixuan
  '1371': {
    sets: [{ fourPiece: 'yunkui-tales', twoPiece: 'woodpecker-electro' }],
    mainStats: {
      4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.HP_P],
      6: [ZzzStats.HP_P],
    },
    substatPriority: [...CRIT_SUBS, ZzzStats.HP_P, ZzzStats.PEN],
    rankBy: 'sheerForce',
    thenBy: ['critDmg', 'critRate'],
    notes: 'Rupture: Sheer Force replaces ATK, and her Sheer Force grows with max HP',
    source: 'Your own build',
    confidence: 'unverified',
    reviewed: '2026-10-25',
  },
  // Soldier 0 - Anby
  '1381': {
    sets: [{ fourPiece: 'shadow-harmony', twoPiece: 'woodpecker-electro' }],
    mainStats: {
      4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P, ZzzStats.PEN_RATIO],
      6: [ZzzStats.ATK_P],
    },
    substatPriority: [...CRIT_SUBS, ZzzStats.ATK_P, ZzzStats.PEN, ZzzStats.ATK],
    rankBy: 'critDmg',
    thenBy: ['critRate', 'atk'],
    notes: 'Shadow Harmony stacks from Aftershocks and Dash Attacks, turn on the combat condition to count them',
    source: 'Your own build',
    confidence: 'unverified',
    reviewed: '2026-10-25',
  },
  // Ye Shunguang
  '1431': {
    sets: [{ fourPiece: 'white-water-ballad', twoPiece: 'branch-blade-song' }],
    mainStats: {
      4: [ZzzStats.ATK_P, ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.ATK_P, ZzzStats.ELEMENT_DMG],
      6: [ZzzStats.ATK_P],
    },
    substatPriority: [...CRIT_SUBS, ZzzStats.ATK_P, ZzzStats.ATK],
    rankBy: 'critDmg',
    thenBy: ['atk', 'critRate'],
    notes: 'Her Core Skill and White Water Ballad give a lot of CRIT Rate in combat, so ATK% in slot 4 can beat a crit main stat',
    source: 'Your own build',
    confidence: 'unverified',
    reviewed: '2026-10-25',
  },
  // Robin: a buffer, so what her Core Skill scales on rather than damage
  '1661': {
    sets: [],
    mainStats: {
      4: [ZzzStats.HP_P],
      5: [ZzzStats.HP_P],
      6: [ZzzStats.HP_P, ZzzStats.ENERGY_REGEN],
    },
    substatPriority: [ZzzStats.HP_P, ZzzStats.HP],
    rankBy: 'hp',
    buffer: true,
    thenBy: ['energyRegen'],
    notes:
      'Guardian Aria gives the squad DEF from her Max HP on the stat screen, up to 26,000. HP past that only adds to her own Seismic Chorus, so go for Energy Regen then',
    source: 'Our own, from her in-game skill text',
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Kafka
  '1651': {
    sets: [{ fourPiece: 'feathered-fate', twoPiece: 'chaos-jazz' }, { fourPiece: 'chaos-jazz', twoPiece: 'feathered-fate' }],
    mainStats: {
      4: [ZzzStats.ANOMALY_PROFICIENCY],
      5: [ZzzStats.ELEMENT_DMG],
      6: [ZzzStats.ATK_P, ZzzStats.ANOMALY_MASTERY],
    },
    substatPriority: [ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK_P, ZzzStats.PEN],
    rankBy: 'anomalyProficiency',
    thenBy: ['atk'],
    notes:
      'Her Disorder grows with ATK and Anomaly Proficiency. Slot 6 ATK% is about 8% ahead for a fixed rotation, but Anomaly Mastery builds Shock faster, which the numbers don\'t count. Chaos Jazz\'s 4-piece is close behind',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Sunna: a buffer, so the ATK her Core Skill shares rather than damage
  '1491': {
    sets: [{ fourPiece: 'moonlight-lullaby', twoPiece: 'astral-voice' }, { fourPiece: 'astral-voice', twoPiece: 'moonlight-lullaby' }],
    mainStats: {
      4: [ZzzStats.ATK_P],
      5: [ZzzStats.ATK_P],
      6: [ZzzStats.ATK_P, ZzzStats.ENERGY_REGEN],
    },
    substatPriority: [ZzzStats.ATK_P, ZzzStats.ATK],
    rankBy: 'atk',
    buffer: true,
    thenBy: ['energyRegen'],
    notes:
      'She gives the squad 30% of her stat screen ATK, up to 3,500 ATK. Past that go for Energy Regen. Don\'t wear the 4-piece another support in the squad already has. Moonlight Lullaby needs an EX Special or Ultimate, Astral Voice a Quick Assist',
    source: 'Our own, from her skill text and the stat calculator',
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Sigrid
  '1591': {
    sets: [{ fourPiece: 'polar-metal', twoPiece: 'notes-from-the-chained' }, { fourPiece: 'woodpecker-electro', twoPiece: 'polar-metal' }],
    mainStats: {
      4: [ZzzStats.CRIT_DMG, ZzzStats.ATK_P, ZzzStats.CRIT_RATE],
      5: [ZzzStats.ELEMENT_DMG],
      6: [ZzzStats.ATK_P],
    },
    substatPriority: [ZzzStats.CRIT_DMG, ZzzStats.ATK_P, ZzzStats.CRIT_RATE],
    rankBy: 'critDmg',
    thenBy: ['atk', 'critRate'],
    notes:
      'Her Core Skill gives 66% CRIT Rate in Aerial Patrol Spear, about 85% before substats, so CRIT DMG or ATK% beats CRIT Rate in slot 4. Stop at 100% in combat',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Cissia
  '1521': {
    sets: [{ fourPiece: 'thunder-metal', twoPiece: 'dawns-bloom' }, { fourPiece: 'dawns-bloom', twoPiece: 'thunder-metal' }],
    mainStats: {
      4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P],
      6: [ZzzStats.ATK_P, ZzzStats.ENERGY_REGEN],
    },
    substatPriority: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG, ZzzStats.ATK_P],
    rankBy: 'critDmg',
    thenBy: ['critRate', 'atk'],
    notes:
      'Her two sets are within 1%: Thunder Metal needs a Shocked enemy, Dawn\'s Bloom an EX Special or Ultimate. Slot 6 Energy Regen costs her about 11% but raises the DEF her squad\'s Electric DMG ignores (most at 3.68)',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Promeia
  '1541': {
    sets: [{ fourPiece: 'notes-from-the-chained', twoPiece: 'phaethons-melody' }, { fourPiece: 'feathered-fate', twoPiece: 'phaethons-melody' }],
    mainStats: {
      4: [ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK_P],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P],
      6: [ZzzStats.ANOMALY_MASTERY],
    },
    substatPriority: [ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK_P, ZzzStats.PEN],
    rankBy: 'anomalyMastery',
    thenBy: ['anomalyProficiency', 'atk'],
    notes:
      'Anomaly Mastery above 150 raises her Anomaly Proficiency and the squad\'s Abloom DMG, so slot 6 is Anomaly Mastery. Notes From the Chained counts after a Freeze',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Starlight Billy
  '1531': {
    sets: [{ fourPiece: 'yunkui-tales', twoPiece: 'fanged-metal' }],
    mainStats: {
      4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.ELEMENT_DMG],
      6: [ZzzStats.HP_P],
    },
    substatPriority: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG, ZzzStats.HP_P],
    rankBy: 'sheerForce',
    thenBy: ['critDmg', 'critRate'],
    notes: 'His Sheer Force grows with max HP. Fanged Metal\'s 4-piece does about 4% more, but only while he or a squad member keeps causing Assault',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
}

type SpecialtyDefault = Pick<BuildPreset, 'mainStats' | 'substatPriority' | 'rankBy' | 'thenBy'>

// A starting point for agents without their own preset, from what each specialty generally needs. No set advice
const SPECIALTY_DEFAULTS: Record<Specialty, SpecialtyDefault> = {
  Attack: {
    mainStats: { 4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG], 5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P], 6: [ZzzStats.ATK_P] },
    substatPriority: [...CRIT_SUBS, ZzzStats.ATK_P, ZzzStats.PEN],
    rankBy: 'critDmg',
    thenBy: ['critRate', 'atk'],
  },
  Anomaly: {
    mainStats: {
      4: [ZzzStats.ANOMALY_PROFICIENCY],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P, ZzzStats.PEN_RATIO],
      6: [ZzzStats.ANOMALY_MASTERY, ZzzStats.ATK_P],
    },
    substatPriority: [ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK_P, ZzzStats.PEN],
    rankBy: 'anomalyProficiency',
    thenBy: ['atk', 'anomalyMastery'],
  },
  Stun: {
    mainStats: { 4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG], 5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P], 6: [ZzzStats.IMPACT] },
    substatPriority: [...CRIT_SUBS, ZzzStats.ATK_P],
    rankBy: 'impact',
    thenBy: ['critRate', 'atk'],
  },
  Support: {
    mainStats: { 4: [ZzzStats.ATK_P, ZzzStats.HP_P, ZzzStats.DEF_P], 5: [ZzzStats.ATK_P, ZzzStats.PEN_RATIO], 6: [ZzzStats.ENERGY_REGEN] },
    substatPriority: [ZzzStats.ATK_P, ZzzStats.PEN, ZzzStats.ANOMALY_PROFICIENCY],
    rankBy: 'energyRegen',
    thenBy: ['atk'],
  },
  Defense: {
    mainStats: { 4: [ZzzStats.DEF_P], 5: [ZzzStats.DEF_P], 6: [ZzzStats.DEF_P, ZzzStats.IMPACT] },
    substatPriority: [ZzzStats.DEF_P, ZzzStats.DEF, ...CRIT_SUBS],
    rankBy: 'def',
    thenBy: ['impact'],
  },
  Rupture: {
    mainStats: { 4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG], 5: [ZzzStats.ELEMENT_DMG, ZzzStats.HP_P], 6: [ZzzStats.HP_P] },
    substatPriority: [...CRIT_SUBS, ZzzStats.HP_P],
    rankBy: 'sheerForce',
    thenBy: ['critDmg', 'critRate'],
  },
  // Sharp damage scales on DEF and CRIT Rate (Laceration replaces CRIT DMG, which only helps through Claret's conversion)
  Armorer: {
    mainStats: { 4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG], 5: [ZzzStats.ELEMENT_DMG, ZzzStats.DEF_P], 6: [ZzzStats.DEF_P] },
    substatPriority: [ZzzStats.CRIT_RATE, ZzzStats.DEF_P, ZzzStats.CRIT_DMG],
    rankBy: 'critRate',
    thenBy: ['def'],
  },
}

const GENERIC_SOURCE = 'Generic default for the specialty'

// The agent's own preset, or a generic one for its specialty
export function getPreset(agent: AgentData): BuildPreset {
  const preset = PRESETS[agent.id]
  if (preset) return preset
  return {
    // Specialties newer than this list (Armorer) start from the Attack one
    ...(SPECIALTY_DEFAULTS[agent.specialty] ?? SPECIALTY_DEFAULTS.Attack),
    sets: [],
    notes: `No preset for ${agent.name} yet, this is a generic ${agent.specialty} starting point`,
    source: GENERIC_SOURCE,
    confidence: 'unverified',
    reviewed: '2026-10-25',
  }
}

// The metadata's main stats when they were picked for this agent (our preset or an imported one). A specialty's usual
// ones are only a starting point: they can't call a disc wrong or limit a benchmark
export function curatedMainStats(metadata: { source: string, parts: Record<string, string[]> }): Record<string, string[]> {
  return metadata.source === GENERIC_SOURCE ? {} : metadata.parts
}

// Whole days between the review date and today, or undefined when the date can't be read
export function daysSinceReview(preset: BuildPreset, today: Date): number | undefined {
  const reviewed = Date.parse(`${preset.reviewed}T00:00:00Z`)
  if (Number.isNaN(reviewed)) return undefined
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.floor((todayUtc - reviewed) / 86_400_000)
}

export function needsReview(preset: BuildPreset, today: Date): boolean {
  const days = daysSinceReview(preset, today)
  return days === undefined || days >= REVIEW_INTERVAL_DAYS
}
