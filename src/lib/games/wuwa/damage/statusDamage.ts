import { isFlareTeam } from 'lib/games/wuwa/damage/setTriggers'

// Damage that doesn't start from a Resonator's ATK, HP or DEF: Negative Statuses (Spectro Frazzle, Aero Erosion, Fusion
// Burst, Glacio Chafe / Glacio Bite, Electro Flare), Tune damage (Tune Break, Tune Rupture and Tune Concord Responses) and
// Hack damage. One hit is
//   fixed base x multiplier x DEF x RES x (1 + that status's own DMG Amplified)            for a status
//   Tune base x multiplier x DEF x RES x (1 + Tune Break Boost / 100)                      for Tune and Hack
// so no ATK, DMG Bonus or CRIT, and plain DMG Amplified doesn't reach it. Echoes don't change it either: it raises the
// rotation damage by the same amount for every loadout.
//
// Sources (Dec 29 2026): the status base by level is the datamine's (Arikatsu/WutheringWaves_Data, branch 4.0,
// BinData/AbnormalDamage/abnormaldamageconfig.json); the game's own skill table calls the response lines "x% Tune AMP". The
// multipliers per stack and the Tune bases are from shenglanT25/wuwa-simulator-vue (MIT), which matched them to in-game
// screenshots; the Frazzle curve is also in the datamine (Zani's 1507 rows, 30% to 249.51% for 1 to 10 stacks). Not checked in
// our own screenshots yet. Assumed: enemy DEF ignore and RES shred work here as for other damage, and below level 90 the Tune
// base falls like the status base. Havoc Bane deals no damage, it lowers DEF: havocBaneLimit below. Personal, non-commercial use.

export type StatusKind = 'frazzle' | 'erosion' | 'burst' | 'chafe' | 'flare'
export type FixedKind = StatusKind | 'tune' | 'hack'

const STATUS_BASE = [
  11,
  11,
  12,
  12,
  13,
  14,
  14,
  15,
  15,
  16,
  17,
  17,
  18,
  19,
  20,
  20,
  21,
  22,
  23,
  24,
  27,
  31,
  35,
  38,
  42,
  45,
  49,
  53,
  56,
  60,
  63,
  65,
  68,
  70,
  73,
  75,
  78,
  80,
  83,
  85,
  99,
  114,
  128,
  143,
  157,
  172,
  186,
  200,
  215,
  229,
  245,
  259,
  275,
  290,
  305,
  320,
  335,
  350,
  365,
  380,
  443,
  505,
  568,
  630,
  693,
  755,
  818,
  880,
  943,
  1005,
  1105,
  1205,
  1305,
  1405,
  1505,
  1605,
  1705,
  1805,
  1905,
  2005,
  2171,
  2338,
  2505,
  2672,
  2839,
  3006,
  3173,
  3340,
  3507,
  3674,
  3715,
  3755,
  3796,
  3837,
  3878,
  3919,
  3959,
  4000,
  4041,
  4082,
]

const statusBase = (level: number) => STATUS_BASE[Math.max(1, Math.min(STATUS_BASE.length, Math.round(level))) - 1]

// The Tune base at level 90, by enemy class
export type TuneClass = 'common' | 'elite' | 'overlord'
export const DEFAULT_TUNE_CLASS: TuneClass = 'overlord'
const TUNE_BASE: Record<TuneClass, number> = { common: 716, elite: 2149, overlord: 10027 }

export const isStatus = (kind: string): kind is StatusKind => kind in STATUSES
export const isFixed = (kind: string): kind is FixedKind => kind === 'tune' || kind === 'hack' || isStatus(kind)

// What 100% of a kind's multiplier is worth
export function fixedBase(kind: FixedKind, level: number, tuneClass: TuneClass = DEFAULT_TUNE_CLASS): number {
  return isStatus(kind) ? statusBase(level) : TUNE_BASE[tuneClass] * statusBase(level) / statusBase(90)
}

type Status = { label: string, stacks: number, multiplier: (stacks: number) => number }

// stacks: what a status line starts at. multiplier: percent of the base at n stacks
export const STATUSES: Record<StatusKind, Status> = {
  frazzle: { label: 'Spectro Frazzle, per tick', stacks: 10, multiplier: (n) => 24.39 * n + 5.61 },
  erosion: { label: 'Aero Erosion, per tick', stacks: 3, multiplier: (n) => (n < 2 ? 45 : 112.5 * (n - 1)) },
  // Explodes at the most stacks the target can have
  burst: { label: 'Fusion Burst, per explosion', stacks: 10, multiplier: (n) => 10.32 * n * n - 45.7 * n },
  // Hits each time a stack is applied. Glacio Bite counts the most stacks the target can have instead of those on it
  chafe: { label: 'Glacio Chafe, per application', stacks: 5, multiplier: (n) => (n <= 10 ? 19.92 * n + 4.58 : 67.92 * n - 475.43) },
  flare: { label: 'Electro Flare, per tick', stacks: 10, multiplier: (n) => 15.87 * n + 3.67 },
}

// "Electro Rage increases the DMG dealt by the next Electro Flare trigger", 10% a stack
export const electroRageFactor = (stacks = 0) => 1 + 0.1 * Math.max(0, stacks)

export const statusMultiplier = (kind: StatusKind, stacks: number) => (stacks > 0 ? Math.max(0, STATUSES[kind].multiplier(stacks)) : 0)

// The statuses each Resonator puts on enemies with damage of its own (Zani sets off the ones others put there)
const INFLICTS: Record<string, StatusKind[]> = {
  'rover-spectro': ['frazzle'],
  'phoebe': ['frazzle'],
  'zani': ['frazzle'],
  'ciaccona': ['erosion', 'frazzle'],
  'rover-aero': ['erosion'],
  'cartethyia': ['erosion'],
  'aemeath': ['burst'],
  'denia': ['burst'],
  'buling': ['flare'],
  'rover-electro': ['flare'],
  'hsin': ['flare'],
  'lucilla': ['chafe'],
  'hiyuki': ['chafe'],
  'suisui': ['chafe'],
}

export type FixedLine = { key: string, label: string, kind: FixedKind, group: string }

export const TUNE_BREAK_KEY = 'tune:break'
// "Tune Break" itself, 1,600% of the Tune base
export const TUNE_BREAK_MULTIPLIER = 1600

// The rotation lines the skill data has no entry for: the Resonator's statuses, and Tune Break, which everyone can cast
export function fixedLines(charId: string): FixedLine[] {
  return [
    ...(INFLICTS[charId] ?? []).map((kind) => ({
      key: `status:${kind}`,
      label: charId === 'hiyuki' ? 'Glacio Bite, per stack applied' : STATUSES[kind].label,
      kind,
      group: 'Negative Status',
    })),
    { key: TUNE_BREAK_KEY, label: 'Tune Break', kind: 'tune' as const, group: 'Tune Break' },
  ]
}

// Skill lines that deal Tune or Hack damage, by how their label starts
export function fixedKindOfLine(label: string): FixedKind | undefined {
  if (label.startsWith('Tune Rupture Response') || label.startsWith('Tune Concord Response')) return 'tune'
  if (label.startsWith('Hack Response') || label.startsWith('Spoofing Program: Cripple Movement')) return 'hack'
  return undefined
}

// Skill lines that are ordinary ATK or HP damage but also count as a status's, so that status's DMG Amplified reaches them
const COUNTS_AS: Record<string, { section?: string, labelStart: string, kind: StatusKind }[]> = {
  zani: [
    ...['Targeted Action', 'Forcible Riposte', 'Heavy Slash - '].map((labelStart) => ({ labelStart, kind: 'frazzle' as const })),
    // "This DMG is considered Spectro Frazzle DMG"
    { section: 'outro', labelStart: 'Beacon For the Future', kind: 'frazzle' },
  ],
  cartethyia: [{ section: 'normal', labelStart: 'Mid-air Attack', kind: 'erosion' }],
}

export function countsAsStatus(charId: string, hit: { section: string, label: string }): StatusKind | undefined {
  return COUNTS_AS[charId]?.find((entry) => (!entry.section || entry.section === hit.section) && hit.label.startsWith(entry.labelStart))?.kind
}

// Whether a status's DMG Amplified does anything for this Resonator
export function dealsStatus(charId: string, kind?: StatusKind): boolean {
  const kinds = [...(INFLICTS[charId] ?? []), ...(COUNTS_AS[charId] ?? []).map((entry) => entry.kind)]
  return kind ? kinds.includes(kind) : kinds.length > 0
}

// Tune Break Boost every Resonator who responds to Tune or Hack states starts with (datamine baseproperty.json
// WeaknessMastery 10)
const STARTS_WITH_BOOST = new Set(['lynae', 'mornye', 'luuk-herssen', 'aemeath', 'denia', 'rebecca', 'lucy', 'qingxiao', 'lucielle', 'anna'])

export const baseTuneBreakBoost = (charId: string) => (STARTS_WITH_BOOST.has(charId) ? 10 : 0)

// "For each stack of Tune Strain - Interfered on the target, each point of Tune Break Boost increases total DMG by 0.12%"
export const TUNE_STRAIN_PER_POINT = 0.12

// Rover: Aero's Outro (Storm's Echo) raises the most Aero Erosion stacks a target can have from 3 to 6: "increase the maximum
// stack of Aero Erosion the target can receive by 3". Chisa's (Resonant Thread of Closure) does the same for every Negative
// Status, and so does Suisui's (Ceaseless Landscape); none of them stack, so together they are counted as one. The other
// statuses' stacks stay as they are: set them by hand
const EROSION_LIMIT = 3
const EROSION_LIMIT_RAISED = 6
export const erosionLimit = (team: string[]) => ['rover-aero', 'chisa', 'suisui'].some((id) => team.includes(id)) ? EROSION_LIMIT_RAISED : EROSION_LIMIT

// "Havoc Bane stacks up to 3 times by default. Each stack reduces the target's DEF by 2%" (the game's own term text). Chisa's
// Outro raises the limit by 3; Suisui's text leaves Havoc Bane out
export const HAVOC_BANE_DEF = 2
export const havocBaneLimit = (team: string[]) => (team.includes('chisa') ? 6 : 3)

// "Electro Flare and Electro Rage stack up to 10 times by default"; Chisa and Suisui each add 3, 16 at most
export const flareLimit = (team: string[]) => 10 + 3 * ['chisa', 'suisui'].filter((id) => team.includes(id)).length

// A status line's stacks in a default rotation, for the whole team: the 3 more Rover: Aero allows are kept up too (our own
// estimate). Electro Flare stays at its limit for Buling, and for everyone while Hsin stops it from running down
export function defaultStacks(kind: StatusKind, stacks: number, team: string[]): number {
  if (kind === 'erosion') return stacks + erosionLimit(team) - EROSION_LIMIT
  if (kind === 'flare' && (stacks >= 10 || isFlareTeam(team))) return flareLimit(team)
  // Hiyuki keeps Glacio Chafe at its limit, which Chisa and Suisui raise like Electro Flare's
  if (kind === 'chafe' && stacks >= 10) return flareLimit(team)
  return stacks
}

// Status lines in the default rotations: how often they hit and at how many stacks. Our own estimates, unverified, reviewed
// 2026-12-29, for the Resonator alone in the mode their default rotation is in. Not here (add them by hand): Phoebe
// (Absolution), Hsin (Unison), Aemeath (Tune Rupture), Rover: Aero and Zani, who need a teammate's statuses
export const DEFAULT_STATUS_LINES: Record<string, Partial<Record<StatusKind, { count: number, stacks: number }>>> = {
  // 6 stacks from the Skill and 2 with Shimmer, which stops them running down; a tick every 3s
  'rover-spectro': { frazzle: { count: 8, stacks: 8 } },
  'ciaccona': { erosion: { count: 8, stacks: 3 } },
  // A tick every 3s, twice as often in Manifest, and four set off by Fleurdelys, each of which costs a stack
  'cartethyia': { erosion: { count: 15, stacks: 2 } },
  // About 26 stacks in 30s, most of them from the Erosion Field
  'denia': { burst: { count: 2, stacks: 10 } },
  // 2 stacks every 2s from the Array; a tick every 5s halves them
  'buling': { flare: { count: 5, stacks: 10 } },
  // Overshock's 10 stacks, halved by each tick (10 + 5 + 2 + 1)
  'rover-electro': { flare: { count: 3, stacks: 6 } },
  // Clip It, Spotlight and three Oblivions
  'lucilla': { chafe: { count: 6, stacks: 3 } },
  // Every attack of her default rotation that applies it: Inward Vision 4 stacks, each Iai 3
  'hiyuki': { chafe: { count: 23, stacks: 10 } },
  'suisui': { chafe: { count: 7, stacks: 4 } },
}
