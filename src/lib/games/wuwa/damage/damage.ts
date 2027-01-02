import type { DamageLine } from 'lib/games/shared/damageBreakdown'
import {
  DEFAULT_ROTATIONS,
  type DefaultRotationSpec,
} from 'lib/games/wuwa/damage/defaultRotations'
import { OUTRO_HITS } from 'lib/games/wuwa/damage/outroHits'
import {
  annaInConcord,
  dealsEchoSkillDmg,
  isFlareTeam,
  isStrainTeam,
  usualMode,
} from 'lib/games/wuwa/damage/setTriggers'
import {
  baseTuneBreakBoost,
  countsAsStatus,
  DEFAULT_STATUS_LINES,
  defaultStacks,
  electroRageFactor,
  fixedBase,
  type FixedKind,
  fixedKindOfLine,
  fixedLines,
  flareLimit,
  isFixed,
  isStatus,
  STATUSES,
  type StatusKind,
  statusMultiplier,
  TUNE_BREAK_MULTIPLIER,
  TUNE_STRAIN_PER_POINT,
  type TuneClass,
} from 'lib/games/wuwa/damage/statusDamage'
import { characterName } from 'lib/games/wuwa/data/gameData'
import echoSkillData from 'lib/games/wuwa/data/generated/echoSkills.json'
import skillData from 'lib/games/wuwa/data/generated/skills.json'
import type {
  ShownStat,
  WuwaStats,
} from 'lib/games/wuwa/stats/computeStats'

// WuWa damage, from the game's damage formula as the community has worked it out. One hit is
//   (multiplier x scaling stat) x (1 + element DMG + the hit's type DMG) x CRIT (average) x DEF x RES x (1 + amplify)
// with
//   DEF = (800 + 8 x Resonator level) / (800 + 8 x Resonator level + enemy DEF x (1 - DEF ignore)),
//         enemy DEF = 8 x enemy level + 792
//   RES = 1 - res / 2 below 0, 1 - res below 80%, 1 / (1 + 5 res) above
// The hit's type (Basic Attack, Heavy Attack, Resonance Skill, Liberation...) is what the datamine says it counts as, so
// it takes that type's DMG bonus. Skill multipliers come from data/generated/skills.json
// (src/scripts/wuwa/extractSkills.mjs).
//
// Echo Skill hits (data/generated/echoSkills.json, src/scripts/wuwa/extractEchoSkills.mjs) count as Echo Skill DMG at the
// echo's highest rank, and only take the element DMG Bonus when the echo's element is the Resonator's.
// DMG Amplified adds up per hit: the enemy card's (for everything) plus the kit's, for everything or one kind of hit.
// A rotation is a count of each damage line. Lines sum per type and scaling stat, so the rotation's damage is, per
// group, the summed multipliers times the stat, times the rest. Coordinated Attacks (lines named "... Coordinated
// Attack ...": Verina's, Yuanwu's Thunder Wedge) keep their type and also take Coordinated Attack DMG Bonus
// (DamageSetup.coordinatedDmg, from main echoes like Hecate). Negative Status, Tune and Hack lines have a formula of their
// own (damage/statusDamage.ts). Personal, non-commercial use.

export type ScalingStat = 'atk' | 'hp' | 'def'
export type HitType = 'basic' | 'heavy' | 'skill' | 'liberation' | 'intro' | 'outro' | 'echo' | 'none' | FixedKind
// What DMG Amplified can reach: everything but the fixed lines, one kind, every Negative Status, or Coordinated Attacks
export type AmplifyKind = HitType | 'all' | 'status' | 'coordinated'
export type Section = 'normal' | 'skill' | 'liberation' | 'intro' | 'forte' | 'outro' | 'sequence'

export type SkillHit = {
  key: string,
  label: string,
  section: Section,
  // [counts as, scaling stat, percent at skill levels 1-10]
  terms: [HitType, ScalingStat, number[]][],
}

type SkillFile = { characters: Record<string, { hits: { label: string, section: string, terms: (string | number[])[][] }[] }> }
const DATA = (skillData as unknown as SkillFile).characters

export const MAX_SKILL_LEVEL = 10
export const DEFAULT_SKILL_LEVEL = 10

// The DMG bonus stat each type takes, on top of the element's
const TYPE_CRIT: Partial<Record<HitType, 'heavyCrit' | 'echoCrit'>> = { heavy: 'heavyCrit', echo: 'echoCrit' }
const TYPE_BONUS: Partial<Record<HitType, ShownStat | 'echoDmg' | 'outroDmg'>> = {
  echo: 'echoDmg',
  basic: 'basicDmg',
  heavy: 'heavyDmg',
  skill: 'skillDmg',
  liberation: 'libDmg',
  outro: 'outroDmg',
}

export type EnemySettings = {
  level: number,
  // Percent, for the Resonator's element
  res: number,
  // DEF ignore and RES shred from the team, set by hand
  defIgnore: number,
  resShred: number,
  // DMG Amplified from the team; the same for every build, so it only changes the numbers shown
  amplify: number,
  // The enemy's class, for Tune and Hack damage; an Overlord without one
  tuneClass?: TuneClass,
}

export const DEFAULT_ENEMY: EnemySettings = { level: 100, res: 10, defIgnore: 0, resShred: 0, amplify: 0 }

export type Rotation = {
  // Times each damage line lands, by hit key
  counts: Record<string, number>,
  skillLevel: number,
  // Energy Regen the build needs, typed in by hand (0: none); worked out from the rotation and team without it
  energyTarget?: number,
  // Stacks each Negative Status line hits with (its usual number without an entry)
  statusStacks?: Partial<Record<StatusKind, number>>,
  // Electro Rage each Electro Flare tick hits with
  electroRage?: number,
  // The main echo whose Echo Skill is in the rotation, and how many times each of its hits lands (by hit index)
  echo?: { id: string, counts: Record<string, number> },
  // Only this line, for the damage breakdown (singleLineRotation): keeps the kit's extra hits out of the other lines
  only?: string,
}

// A hit a Sequence adds that no line of the skill data has: percent at skill level 10, and how often it lands
// ofStatus: the multiplier is in percent of the status's own at the rotation's stacks (a status set off by a skill)
export type ExtraHit = { key: string, label: string, type: HitType, stat?: ScalingStat, multiplier: number, count: number, ofStatus?: boolean }

// More casts of a line the rotation has (Mortefi's extra Marcato), by section and label start; may be a fraction
export type ExtraCasts = LineScope & { casts: number }

// Which lines something reaches
// field: 'off' = only Coordinated Attacks, which go on while the Resonator is off the field; 'on' = everything else
export type LineScope = { section?: Section, labelStart?: string | string[], field?: 'on' | 'off' }

export type DamageSetup = {
  charId: string,
  characterLevel: number,
  rotation: Rotation,
  enemy: EnemySettings,
  // The Resonator's element DMG stat ('fusionDmg'...), so an echo of another element doesn't get it
  element?: string,
  // DMG Amplified from the kit (damage/combatEffects.ts), for every hit ('all') or one kind, in percent
  amplify?: Partial<Record<AmplifyKind, number>>,
  // Tune Break Boost on top of what the Resonator starts with, and the Tune Strain - Interfered stacks they respond to
  tuneBreakBoost?: number,
  tuneStrain?: number,
  // DMG Amplified that grows with Tune Break Boost (Luuk Herssen), in percent per point
  amplifyPerBoost?: { per: number, max: number }[],
  // DMG Bonus for one kind of hit that has no stat (Echo Skill DMG from the main echo), in percent
  typeBonus?: Partial<Record<HitType, number>>,
  // Raises the multiplier of some lines (Jinhsi's Intro +50%), by section or label start, as a fraction
  lineScale?: LineScale[],
  retype?: LineRetype[],
  // Crit, DMG Bonus and multiplier points for some lines, and stats that grow with another one, from the kit
  lineBuffs?: LineBuff[],
  statsFromStats?: StatFromStat[],
  extraHits?: ExtraHit[],
  extraCasts?: ExtraCasts[],
  // Coordinated Attack DMG Bonus, in percent, for lines named Coordinated Attack
  coordinatedDmg?: number,
  // Energy Regen the build needs for its Liberation every rotation (damage/energy.ts), for the DPS score only
  energyNeed?: number,
  // The Resonator's base ATK with the weapon's, for ATK% that only some lines get
  baseAtk?: number,
}

// A value worked out from the build's own stats: per x (stat - above), the stat counted up to upTo. per can differ by skill level (1-10).
// Counted continuously, although the game text says "for every 1%" or "for every 1,000"
export type FromStat = { stat: ShownStat, above?: number, upTo: number, per: number | number[] }

// What some lines get on their own (Lily's Eternal Bloom Crit from Energy Regen), by section or label start: Crit and DMG
// Bonus in percent, multiplier in points added to the line's multiplier, amplify in percent on top of the other DMG
// Amplified, atkPct in percent of the base ATK. Everything here only ever helps, so the search's
// upper bounds stay valid. Negative Status, Tune and Hack lines only take the DEF ignore, taken and amplify of a buff that names
// them, by type or label start
export type LineBuff = LineScope & {
  // Only the parts that count as one of these (Resonance Skill DMG from Hsin's S6), every part without it
  types?: HitType[],
  critRate?: number | FromStat,
  critDmg?: number | FromStat,
  dmgBonus?: number | FromStat,
  // A list is by skill level (1-10)
  multiplier?: number[] | FromStat,
  amplify?: number | FromStat,
  atkPct?: number | FromStat,
  // Flat ATK that grows with another stat (Brant's, in Aflame)
  atk?: FromStat,
  // Enemy DEF ignored by these lines, added to the enemy card's
  defIgnore?: number,
  // Enemy RES of the Resonator's element ignored by these lines, on top of the enemy card's RES shred
  resIgnore?: number,
  // "Targets take 40% more DMG from her": a multiplier of its own
  taken?: number,
}

// A stat that grows with another one (Jingran's ATK from Max HP, Augusta's Crit DMG from Crit Rate), for the damage only
export type StatFromStat = FromStat & { to: 'atk' | 'elementDmg' | 'critDmg' }

function valueOf(value: number | number[] | FromStat | undefined, stats: WuwaStats, skillLevel: number): number {
  if (value === undefined || typeof value === 'number') return value ?? 0
  if (Array.isArray(value)) return value[levelIndex(skillLevel)] ?? 0
  const per = typeof value.per === 'number' ? value.per : value.per[levelIndex(skillLevel)] ?? 0
  const counted = Math.min(value.upTo - (value.above ?? 0), Math.max(0, stats[value.stat] - (value.above ?? 0)))
  return counted * per
}

// Lines the skill text calls Coordinated Attacks although their name doesn't: Baizhi's Remnant Entities, Mortefi's Marcato,
// Yinlin's Judgment Strike, Zhezhi's Inklit Spirits, Cantarella's Dreamweavers and Hsin's Soaring Pillar
const COORDINATED_LINES = ['Remnant Entities', 'Marcato', 'Judgment Strike', 'Inklit Spirit', 'Diffusion', 'Soaring Pillar']

export function isCoordinatedAttack(hit: { label: string }): boolean {
  return hit.label.includes('Coordinated Attack') || COORDINATED_LINES.some((start) => hit.label.startsWith(start))
}

export type LineScale = LineScope & { scale: number }

// Lines that count as another kind of damage in one of the Resonator's modes (Lucilla's Liberation as Echo Skill DMG)
export type LineRetype = LineScope & { to: HitType }

function lineScaleFor(hit: SkillHit, scales: LineScale[] | undefined): number {
  return (scales ?? []).reduce((scale, entry) => (lineReaches(entry, hit) ? scale + entry.scale : scale), 1)
}

export function lineReaches(entry: LineScope, hit: SkillHit): boolean {
  const starts = typeof entry.labelStart === 'string' ? [entry.labelStart] : entry.labelStart
  return (!entry.section || entry.section === hit.section) && (!starts || starts.some((start) => hit.label.startsWith(start)))
    && (!entry.field || (entry.field === 'off') === isCoordinatedAttack(hit))
}

type EchoSkillFile = {
  echoes: Record<
    string,
    {
      name: string,
      description: string,
      values: string[],
      mainSlot?: Record<string, number>,
      // Main-slot bonuses for named Resonators only (Aemeath's Sigillum), by Resonator name
      mainSlotFor?: Record<string, Record<string, number>>,
      hits: { index: number, multiplier: number, stat: string, element: string | null }[],
    }
  >,
}
const ECHO_SKILLS = (echoSkillData as unknown as EchoSkillFile).echoes

export type EchoSkillHit = { key: string, index: number, multiplier: number, stat: ScalingStat, element: string | null }

// An echo's Echo Skill damage hits, keyed by their place in the skill text
export function echoSkillHits(echoId: string): EchoSkillHit[] {
  return (ECHO_SKILLS[echoId]?.hits ?? []).map((hit) => ({ ...hit, key: String(hit.index), stat: hit.stat as ScalingStat }))
}

// The echo's skill text with its numbers filled in, for showing what each hit is
export function echoSkillText(echoId: string): string {
  const echo = ECHO_SKILLS[echoId]
  if (!echo) return ''
  return echo.description.replace(/\{(\d+)\}/g, (token, i: string) => echo.values[Number(i)] ?? token)
}

// What an echo gives in the main slot (stats for the calculator, and Echo Skill and Coordinated Attack DMG Bonus for the
// damage), from the "equipped in the main slot gains..." sentence of its skill text, plus what it gives this Resonator
// by name ("When equipped in the main slot by Aemeath...")
export function mainEchoBonus(
  echoId: string | undefined,
  charId?: string,
): { stats: Partial<Record<string, number>>, echoDmg: number, coordinatedDmg: number } {
  const echo = echoId ? ECHO_SKILLS[echoId] : undefined
  const all: Record<string, number> = { ...echo?.mainSlot }
  for (const [stat, value] of Object.entries((charId && echo?.mainSlotFor?.[characterName(charId)]) || {})) all[stat] = (all[stat] ?? 0) + value
  const { echoDmg = 0, coordinatedDmg = 0, ...stats } = all
  return { stats, echoDmg, coordinatedDmg }
}

export function hasEchoSkill(echoId: string): boolean {
  return ECHO_SKILLS[echoId] !== undefined
}

export function hasSkillData(charId: string): boolean {
  return DATA[charId] !== undefined
}

// A hit's key: its section and name, with " #2" and so on when a name repeats, so saved rotations survive the data being
// regenerated (keys used to be the hit's position in the data file, "section:12")
function hitKeys(hits: { section: string, label: string }[]): string[] {
  const seen = new Map<string, number>()
  return hits.map((hit) => {
    const base = `${hit.section}:${hit.label}`
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n > 1 ? `${base} #${n}` : base
  })
}

// Saved rotation counts with old position keys ("section:12") turned into name keys; other keys stay as they are
export function migrateRotationCounts(id: string, counts: Record<string, number>): Record<string, number> {
  const hits = DATA[id]?.hits ?? []
  const keys = hitKeys(hits)
  return Object.fromEntries(
    Object.entries(counts).map(([key, count]) => {
      const old = /^(\w+):(\d+)$/.exec(key)
      const index = old ? Number(old[2]) : -1
      return [old && hits[index]?.section === old[1] ? keys[index] : key, count]
    }),
  )
}

// The Outro Skills' own damage (damage/outroHits.ts), as lines like the skill data's; the same at every skill level
function outroHits(charId: string): SkillHit[] {
  return (OUTRO_HITS[charId] ?? []).map(({ label, multiplier, type = 'outro' }) => ({
    key: `outro:${label}`,
    label,
    section: 'outro' as const,
    terms: [[type, 'atk', Array<number>(MAX_SKILL_LEVEL).fill(multiplier)] as SkillHit['terms'][number]],
  }))
}

export function characterHits(charId: string): SkillHit[] {
  const hits = DATA[charId]?.hits ?? []
  const keys = hitKeys(hits)
  return [
    ...hits.map((hit, i) => ({
      key: keys[i],
      label: hit.label,
      section: hit.section as Section,
      terms: (hit.terms as [HitType, ScalingStat, number[]][]).map((
        [type, stat, values],
      ): SkillHit['terms'][number] => [fixedKindOfLine(hit.label) ?? type, stat, values]),
    })),
    ...outroHits(charId),
  ]
}

// An extra hit as a skill line, so the kit's line buffs reach it too
function extraHitLine({ key, label, type, stat = 'atk', multiplier: percent, ofStatus }: ExtraHit, rotation: Rotation): SkillHit {
  const multiplier = ofStatus && isStatus(type) ? percent / 100 * statusMultiplier(type, statusStacksOf(rotation, type)) : percent
  return { key, label, section: 'sequence', terms: [[type, stat, Array<number>(MAX_SKILL_LEVEL).fill(multiplier)]] }
}

// A line of the rotation table by its short name: the label without the ' DMG' or ' Damage' at its end
export function findHit(hits: SkillHit[], section: string, name: string): SkillHit | undefined {
  const names = [name, `${name} DMG`, `${name} Damage`]
  return hits.find((hit) => hit.section === section && names.includes(hit.label))
}

// The Resonator's entry in DEFAULT_ROTATIONS; every Resonance Skill and Liberation line once for one without an entry
// Counts by hit key for a rotation written with short line names
export function rotationFrom(charId: string, spec: DefaultRotationSpec): Record<string, number> {
  const counts: Record<string, number> = {}
  const hits = characterHits(charId)
  for (const [section, lines] of Object.entries(spec)) {
    for (const [name, count] of Object.entries(lines)) {
      const hit = findHit(hits, section, name)
      if (hit) counts[hit.key] = count
    }
  }
  return counts
}

export function defaultRotation(charId: string, teammates: string[] = []): Rotation {
  const counts: Record<string, number> = {}
  const hits = characterHits(charId)
  const spec = DEFAULT_ROTATIONS[charId]
  if (spec) {
    Object.assign(counts, rotationFrom(charId, spec))
  } else {
    for (const hit of hits) if (hit.section === 'skill' || hit.section === 'liberation') counts[hit.key] = 1
  }
  if (charId === 'anna' && annaInConcord(teammates)) {
    delete counts[ANNA_RUPTURE_LINE]
    counts[ANNA_CONCORD_LINE] = CONCORD_STACKS
  }
  if (charId === 'hsin' && isFlareTeam([charId, ...teammates])) return { ...hsinFlareRotation(teammates), skillLevel: DEFAULT_SKILL_LEVEL }
  const statusStacks: Rotation['statusStacks'] = {}
  // Denia is in Resonance Mode - Tune Strain there, without Fusion Burst
  const statusLines = charId === 'denia' && isStrainTeam(teammates) ? {} : DEFAULT_STATUS_LINES[charId] ?? {}
  for (const [kind, line] of Object.entries(statusLines) as [StatusKind, { count: number, stacks: number }][]) {
    counts[`status:${kind}`] = line.count
    statusStacks[kind] = defaultStacks(kind, line.stacks, [charId, ...teammates])
  }
  if (charId === 'aemeath' && usualMode(charId, teammates) === 'fusion-burst') {
    for (const hit of hits) if (hit.label.startsWith('Tune Rupture Response')) delete counts[hit.key]
    Object.assign(counts, AEMEATH_BURST.counts)
    Object.assign(statusStacks, AEMEATH_BURST.statusStacks)
  }
  if (charId === 'lucilla' && teammates.some(dealsEchoSkillDmg)) {
    Object.assign(counts, LUCILLA_ECHO_CHAFE.counts)
    Object.assign(statusStacks, LUCILLA_ECHO_CHAFE.statusStacks)
  }
  return { counts, skillLevel: DEFAULT_SKILL_LEVEL, ...(Object.keys(statusStacks).length > 0 ? { statusStacks } : {}) }
}

// Aemeath in Resonance Mode - Fusion Burst: her attacks put about 11 stacks on the target, which goes off past 5
export const AEMEATH_BURST = { counts: { 'status:burst': 2 }, statusStacks: { burst: 10 } }

// Lucilla in Resonance Mode - Echo: only Clip It still inflicts Glacio Chafe
export const LUCILLA_ECHO_CHAFE = { counts: { 'status:chafe': 1 }, statusStacks: { chafe: 1 } }

// Resonance Mode - Tune Concord: a Tune Break puts 5 stacks of Tune Concord - Interfered on the target, and Anna responds once
// to each, instead of the one Tune Rupture Response
export const ANNA_RUPTURE_LINE = 'forte:Tune Rupture Response - Bloom of Voracity DMG'
export const ANNA_CONCORD_LINE = 'forte:Tune Concord Response - Bloom of Voracity DMG'
export const CONCORD_STACKS = 5

// Hsin in Resonance Mode - Electro Flare: no Manifold Unison, and a tick every few seconds with the stacks at the limit
export const hsinFlareRotation = (teammates: string[] = []): Pick<Rotation, 'counts' | 'statusStacks'> => ({
  counts: {
    ...rotationFrom('hsin', { ...DEFAULT_ROTATIONS.hsin, intro: { 'Intro Skill - Answering Form DMG in Resonance Mode - Electro Flare': 1 } }),
    'status:flare': 5,
  },
  statusStacks: { flare: flareLimit(teammates) },
})

export const statusStacksOf = (rotation: Rotation, kind: StatusKind) => rotation.statusStacks?.[kind] ?? STATUSES[kind].stacks

function levelIndex(level: number): number {
  return Math.max(1, Math.min(MAX_SKILL_LEVEL, level)) - 1
}

// The line's multiplier at this level, all its parts together
export function hitMultiplier(hit: SkillHit, level: number): number {
  return hit.terms.reduce((sum, [, , values]) => sum + (values[levelIndex(level)] ?? 0), 0)
}

// Whether a line's multiplier is of the fixed Tune base instead of a stat
export const isFixedLine = (hit: SkillHit) => hit.terms.some(([type]) => isFixed(type))

// What a line counts as and scales on, e.g. "Basic · ATK" or "Skill + Liberation · HP"
export function describeHit(hit: SkillHit): string {
  const types = [...new Set(hit.terms.map(([type]) => TYPE_LABELS[type]))].join(' + ')
  const stats = [...new Set(hit.terms.map(([type, stat]) => (isFixed(type) ? 'fixed base' : stat.toUpperCase())))].join(' + ')
  return `${types} · ${stats}`
}

const TYPE_LABELS: Record<HitType, string> = {
  basic: 'Basic',
  heavy: 'Heavy',
  skill: 'Skill',
  liberation: 'Liberation',
  intro: 'Intro',
  outro: 'Outro',
  echo: 'Echo Skill',
  none: 'Other',
  tune: 'Tune DMG',
  hack: 'Hack DMG',
  frazzle: 'Spectro Frazzle',
  erosion: 'Aero Erosion',
  burst: 'Fusion Burst',
  chafe: 'Glacio Chafe',
  flare: 'Electro Flare',
}

// count: how many times its lines land, for multiplier points; buffs: the line buffs all its lines get
// elemental: takes the element DMG Bonus; extra: DMG Bonus with no stat behind it; amplify: DMG Amplified, in percent
type Group = {
  bonus?: ShownStat | 'echoDmg' | 'outroDmg',
  // The Crit Rate a full set gives this kind of hit alone
  crit?: 'heavyCrit' | 'echoCrit',
  coordinated?: boolean,
  stat: ScalingStat,
  multiplier: number,
  elemental: boolean,
  extra: number,
  amplify: number,
  count: number,
  buffs: LineBuff[],
  // DEF ignore and extra damage taken of these lines alone, against the setup's factor
  scale: number,
}
// fixed: the lines no stat changes, before the setup's factor; total: a multiplier on the whole rotation (Tune Strain).
// What Tune Break Boost from a full set adds: fixedPerBoost to fixed, totalPerBoost to total (per point), amplifyFromBoost
// to every group (points from this many more)
type Prepared = {
  groups: Group[],
  factor: number,
  fixed: number,
  total: number,
  fixedPerBoost: number,
  totalPerBoost: number,
  amplifyFromBoost: (extra: number) => number,
}

function resMultiplier(res: number): number {
  if (res < 0) return 1 - res / 2
  if (res < 0.8) return 1 - res
  return 1 / (1 + 5 * res)
}

// Worked out once per setup, since every build of a search shares it
const prepared = new WeakMap<DamageSetup, Prepared>()

function prepare(setup: DamageSetup): Prepared {
  const cached = prepared.get(setup)
  if (cached) return cached
  const { rotation, enemy } = setup
  const boost = baseTuneBreakBoost(setup.charId) + (setup.tuneBreakBoost ?? 0)
  const boostAmplify = (points: number) => (setup.amplifyPerBoost ?? []).reduce((sum, { per, max }) => sum + Math.min(max, per * points), 0)
  const fromBoost = boostAmplify(boost)
  const amplifyFor = (type: HitType) => enemy.amplify + fromBoost + (setup.amplify?.all ?? 0) + (setup.amplify?.[type] ?? 0)
  const amplifyForStatus = (kind: StatusKind | undefined) => (kind ? (setup.amplify?.[kind] ?? 0) + (setup.amplify?.status ?? 0) : 0)
  const groups = new Map<string, Group>()
  // What these lines' own DEF ignore and extra damage taken add to the setup's factor
  const lineFactor = (buffs: LineBuff[]) => {
    const sum = (key: 'defIgnore' | 'resIgnore' | 'taken') => buffs.reduce((total, buff) => total + (buff[key] ?? 0), 0)
    const res = enemy.res - enemy.resShred
    return defFactor(enemy.defIgnore + sum('defIgnore')) / defFactor(enemy.defIgnore) * (1 + sum('taken') / 100)
      * resMultiplier((res - sum('resIgnore')) / 100) / resMultiplier(res / 100)
  }
  const own = 800 + 8 * setup.characterLevel
  const defFactor = (ignore: number) => own / (own + (8 * enemy.level + 792) * Math.max(0, 1 - ignore / 100))
  // A fixed line: multiplier in percent of the kind's base, counted for every hit
  let fixed = 0
  let fixedPerBoost = 0
  const addFixed = (kind: FixedKind, multiplier: number, hit?: SkillHit) => {
    const buffs = (setup.lineBuffs ?? []).filter((buff) =>
      buff.types ? buff.types.includes(kind) && (!hit || lineReaches(buff, hit)) : hit && buff.labelStart && lineReaches(buff, hit)
    )
    const scale = hit ? lineScaleFor(hit, setup.lineScale?.filter((entry) => entry.labelStart)) : 1
    const amplify = (isStatus(kind) ? amplifyForStatus(kind) : boost)
      + buffs.reduce((sum, buff) => sum + (typeof buff.amplify === 'number' ? buff.amplify : 0), 0)
    const plain = fixedBase(kind, setup.characterLevel, enemy.tuneClass) * multiplier / 100 * scale * lineFactor(buffs)
    fixed += plain * (1 + amplify / 100)
    if (!isStatus(kind)) fixedPerBoost += plain / 100
  }
  for (const line of fixedLines(setup.charId)) {
    const count = rotation.counts[line.key] ?? 0
    if (count <= 0) continue
    const multiplier = isStatus(line.kind) ? statusMultiplier(line.kind, statusStacksOf(rotation, line.kind)) : TUNE_BREAK_MULTIPLIER
    addFixed(line.kind, count * multiplier * (line.kind === 'flare' ? electroRageFactor(rotation.electroRage) : 1))
  }
  const extraHits = (setup.extraHits ?? []).filter((hit) => !rotation.only || rotation.only === hit.key)
  const lines = [
    ...characterHits(setup.charId).map((hit) => ({ hit, count: rotation.counts[hit.key] ?? 0 })),
    ...extraHits.map((extra) => ({ hit: extraHitLine(extra, rotation), count: extra.count })),
  ]
  for (const { hit, count: counted } of lines) {
    if (counted <= 0) continue
    const count = (setup.extraCasts ?? []).reduce((sum, entry) => (lineReaches(entry, hit) ? sum + entry.casts : sum), counted)
    const coordinated = isCoordinatedAttack(hit)
    const status = countsAsStatus(setup.charId, hit)
    const retyped = setup.retype?.find((entry) => lineReaches(entry, hit))?.to
    for (const [i, [ownType, stat, values]] of hit.terms.entries()) {
      const type = retyped && !isFixed(ownType) ? retyped : ownType
      if (isFixed(type)) {
        addFixed(type, count * (values[levelIndex(rotation.skillLevel)] ?? 0), hit)
        continue
      }
      const reached = (setup.lineBuffs ?? []).map((buff) => lineReaches(buff, hit) && (!buff.types || buff.types.includes(type)))
      const buffs = (setup.lineBuffs ?? []).filter((_, index) => reached[index])
      const buffKey = reached.map(Number).join('')
      const key = `${type}:${stat}:${coordinated}:${status ?? ''}:${buffKey}`
      const extra = (setup.typeBonus?.[type] ?? 0) + (coordinated ? setup.coordinatedDmg ?? 0 : 0)
      const group = groups.get(key)
        ?? {
          bonus: TYPE_BONUS[type],
          crit: TYPE_CRIT[type],
          coordinated,
          stat,
          multiplier: 0,
          elemental: true,
          extra,
          amplify: amplifyFor(type) + amplifyForStatus(status) + (coordinated ? setup.amplify?.coordinated ?? 0 : 0),
          count: 0,
          buffs,
          scale: lineFactor(buffs),
        }
      // Multiplier points go to a line once, not once per part
      if (i === 0) group.count += count
      group.multiplier += count * (values[levelIndex(rotation.skillLevel)] ?? 0) * lineScaleFor(hit, setup.lineScale)
      groups.set(key, group)
    }
  }
  if (rotation.echo) {
    // Buffs that name no lines reach the main echo's hits too, when they're for Echo Skill DMG or every kind
    const buffs = (setup.lineBuffs ?? []).filter((buff) =>
      !buff.section && !buff.labelStart && buff.field !== 'off' && (!buff.types || buff.types.includes('echo'))
    )
    for (const hit of echoSkillHits(rotation.echo.id)) {
      const count = rotation.echo.counts[hit.key] ?? 0
      if (count <= 0) continue
      const elemental = !hit.element || !setup.element || `${hit.element}Dmg` === setup.element
      const key = `echo:${hit.stat}:${elemental}`
      const group = groups.get(key)
        ?? {
          bonus: TYPE_BONUS.echo,
          crit: TYPE_CRIT.echo,
          stat: hit.stat,
          multiplier: 0,
          elemental,
          extra: setup.typeBonus?.echo ?? 0,
          amplify: amplifyFor('echo'),
          count: 0,
          buffs,
          scale: lineFactor(buffs),
        }
      group.multiplier += count * hit.multiplier
      groups.set(key, group)
    }
  }
  const factor = defFactor(enemy.defIgnore) * resMultiplier((enemy.res - enemy.resShred) / 100)
  const totalPerBoost = TUNE_STRAIN_PER_POINT / 100 * (setup.tuneStrain ?? 0)
  const result = {
    groups: [...groups.values()],
    factor,
    fixed,
    total: 1 + totalPerBoost * boost,
    fixedPerBoost,
    totalPerBoost,
    amplifyFromBoost: (extra: number) => boostAmplify(boost + extra) - fromBoost,
  }
  prepared.set(setup, result)
  return result
}

// 0.1% per 1% Energy Regen, up to 25%. cap: the 25, less what a teammate in the same set already gives
const ENERGY_CAP = 25
const fromEnergy = (energyRegen: number, cap = 0) => (cap > 0 ? Math.max(0, Math.min(ENERGY_CAP, energyRegen / 10) - (ENERGY_CAP - cap)) : 0)

export function rotationDamage(screenStats: WuwaStats, setup: DamageSetup): number {
  const { groups, factor, fixed, total: overall, fixedPerBoost, totalPerBoost, amplifyFromBoost } = prepare(setup)
  // Tune Break Boost of a full set this loadout completes
  const boost = screenStats.tuneBreakBoost ?? 0
  const boostAmplify = boost > 0 ? amplifyFromBoost(boost) : 0
  const level = setup.rotation.skillLevel
  let stats = screenStats
  if (setup.statsFromStats?.length) {
    stats = { ...screenStats }
    for (const entry of setup.statsFromStats) stats[entry.to] += valueOf(entry, screenStats, level)
  }
  if (stats.atkFromEr) stats = { ...stats, atk: stats.atk + (setup.baseAtk ?? 0) * fromEnergy(stats.energyRegen, stats.atkFromEr) / 100 }
  // Tidebreaking Courage, from 250% Energy Regen up, and Vow for Tomorrow
  const atFullEnergy = (stats.energyRegen >= 250 - 1e-6 ? stats.dmgAt250Er ?? 0 : 0) + fromEnergy(stats.energyRegen, stats.dmgFromEr)
  let total = fixed + fixedPerBoost * boost
  for (const group of groups) {
    let { multiplier } = group
    let amplify = group.amplify + boostAmplify
    let scaling = stats[group.stat]
    let { critRate, critDmg } = stats
    let dmgBonus = (group.elemental ? stats.elementDmg + atFullEnergy : 0) + (group.bonus ? stats[group.bonus] ?? 0 : 0) + group.extra
      + (group.coordinated ? stats.coordinatedDmg ?? 0 : 0)
    if (group.crit) critRate += stats[group.crit] ?? 0
    for (const buff of group.buffs) {
      critRate += valueOf(buff.critRate, stats, level)
      critDmg += valueOf(buff.critDmg, stats, level)
      dmgBonus += valueOf(buff.dmgBonus, stats, level)
      multiplier += group.count * valueOf(buff.multiplier, stats, level)
      amplify += valueOf(buff.amplify, stats, level)
      if (group.stat === 'atk') scaling += (setup.baseAtk ?? 0) * valueOf(buff.atkPct, stats, level) / 100 + valueOf(buff.atk, stats, level)
    }
    const crit = 1 + Math.min(Math.max(critRate, 0), 100) / 100 * (critDmg - 100) / 100
    total += multiplier / 100 * scaling * (1 + dmgBonus / 100) * (1 + amplify / 100) * crit * group.scale
  }
  return total * factor * (overall + totalPerBoost * boost)
}

// What a line's skill section is called, for the Rotation card and the damage breakdown
export const SECTION_LABELS: Record<string, string> = {
  normal: 'Normal Attack',
  skill: 'Resonance Skill',
  liberation: 'Resonance Liberation',
  intro: 'Intro Skill',
  forte: 'Forte Circuit',
  outro: 'Outro Skill',
  sequence: 'Sequence',
}

const ECHO_LINE = 'echo:'

// The rotation's counted lines, skill lines and the main echo's Echo Skill hits (keyed echo:<index>), for the damage
// breakdown (shared/damageBreakdown.ts)
export function rotationLines(charId: string, rotation: Rotation, extraHits: ExtraHit[] = []): DamageLine[] {
  const echo = rotation.echo
  return [
    ...extraHits.map(({ key, label, count }) => ({
      key,
      label,
      group: key.startsWith('kit:') ? 'Kit' : SECTION_LABELS.sequence,
      count,
    })),
    ...characterHits(charId).map((hit) => ({
      key: hit.key,
      label: hit.label,
      group: SECTION_LABELS[hit.section] ?? hit.section,
      count: rotation.counts[hit.key] ?? 0,
    })),
    ...fixedLines(charId).map(({ key, label, group }) => ({ key, label, group, count: rotation.counts[key] ?? 0 })),
    ...(echo
      ? echoSkillHits(echo.id).map((hit) => ({
        key: `${ECHO_LINE}${hit.key}`,
        label: `Echo Skill hit {${hit.index}}`,
        group: 'Echo Skill',
        count: echo.counts[hit.key] ?? 0,
      }))
      : []),
  ]
}

// The rotation with only one line in it
export function singleLineRotation(rotation: Rotation, line: DamageLine): Rotation {
  if (line.key.startsWith(ECHO_LINE) && rotation.echo) {
    return { ...rotation, only: line.key, counts: {}, echo: { ...rotation.echo, counts: { [line.key.slice(ECHO_LINE.length)]: line.count } } }
  }
  return { ...rotation, only: line.key, counts: { [line.key]: line.count }, ...(rotation.echo ? { echo: { ...rotation.echo, counts: {} } } : {}) }
}
