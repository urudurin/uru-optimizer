import type { DamageLine } from 'lib/games/shared/damageBreakdown'
import { DEFAULT_ROTATIONS } from 'lib/games/wuwa/damage/defaultRotations'
import { characterName } from 'lib/games/wuwa/data/gameData'
import echoSkillData from 'lib/games/wuwa/data/generated/echoSkills.json'
import skillData from 'lib/games/wuwa/data/generated/skills.json'
import type { WuwaStats } from 'lib/games/wuwa/stats/computeStats'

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
// (DamageSetup.coordinatedDmg, from main echoes like Hecate). Personal, non-commercial use.

export type ScalingStat = 'atk' | 'hp' | 'def'
export type HitType = 'basic' | 'heavy' | 'skill' | 'liberation' | 'intro' | 'outro' | 'echo' | 'none'
export type Section = 'normal' | 'skill' | 'liberation' | 'intro' | 'forte' | 'outro'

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
const TYPE_BONUS: Partial<Record<HitType, keyof WuwaStats>> = {
  basic: 'basicDmg',
  heavy: 'heavyDmg',
  skill: 'skillDmg',
  liberation: 'libDmg',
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
}

export const DEFAULT_ENEMY: EnemySettings = { level: 100, res: 10, defIgnore: 0, resShred: 0, amplify: 0 }

export type Rotation = {
  // Times each damage line lands, by hit key
  counts: Record<string, number>,
  skillLevel: number,
  // The main echo whose Echo Skill is in the rotation, and how many times each of its hits lands (by hit index)
  echo?: { id: string, counts: Record<string, number> },
}

export type DamageSetup = {
  charId: string,
  characterLevel: number,
  rotation: Rotation,
  enemy: EnemySettings,
  // The Resonator's element DMG stat ('fusionDmg'...), so an echo of another element doesn't get it
  element?: string,
  // DMG Amplified from the kit (damage/combatEffects.ts), for every hit ('all') or one kind, in percent
  amplify?: Partial<Record<HitType | 'all', number>>,
  // DMG Bonus for one kind of hit that has no stat (Echo Skill DMG from the main echo), in percent
  typeBonus?: Partial<Record<HitType, number>>,
  // Raises the multiplier of some lines (Jinhsi's Intro +50%), by section or label start, as a fraction
  lineScale?: LineScale[],
  // Crit, DMG Bonus and multiplier points for some lines, and stats that grow with another one, from the kit
  lineBuffs?: LineBuff[],
  statsFromStats?: StatFromStat[],
  // Coordinated Attack DMG Bonus, in percent, for lines named Coordinated Attack
  coordinatedDmg?: number,
  // The Resonator's base ATK with the weapon's, for ATK% that only some lines get
  baseAtk?: number,
}

// A value worked out from the build's own stats: per x (stat - above), the stat counted up to upTo. per can differ by skill level (1-10).
// Counted continuously, although the game text says "for every 1%" or "for every 1,000"
export type FromStat = { stat: keyof WuwaStats, above?: number, upTo: number, per: number | number[] }

// What some lines get on their own (Lily's Eternal Bloom Crit from Energy Regen), by section or label start: Crit and DMG
// Bonus in percent, multiplier in points added to the line's multiplier, amplify in percent on top of the other DMG
// Amplified, atkPct in percent of the base ATK. Everything here only ever helps, so the search's
// upper bounds stay valid
export type LineBuff = {
  section?: Section,
  labelStart?: string,
  critRate?: number | FromStat,
  critDmg?: number | FromStat,
  dmgBonus?: number | FromStat,
  // A list is by skill level (1-10)
  multiplier?: number[] | FromStat,
  amplify?: number,
  atkPct?: number,
}

// ATK or element DMG Bonus that grows with another stat (Jingran's from Max HP), for the damage only
export type StatFromStat = FromStat & { to: 'atk' | 'elementDmg' }

function valueOf(value: number | number[] | FromStat | undefined, stats: WuwaStats, skillLevel: number): number {
  if (value === undefined || typeof value === 'number') return value ?? 0
  if (Array.isArray(value)) return value[levelIndex(skillLevel)] ?? 0
  const per = typeof value.per === 'number' ? value.per : value.per[levelIndex(skillLevel)] ?? 0
  const counted = Math.min(value.upTo - (value.above ?? 0), Math.max(0, stats[value.stat] - (value.above ?? 0)))
  return counted * per
}

export function isCoordinatedAttack(hit: { label: string }): boolean {
  // Baizhi's Remnant Entities "perform Coordinated Attacks", which their line's name doesn't say
  return hit.label.includes('Coordinated Attack') || hit.label.startsWith('Remnant Entities')
}

export type LineScale = { section?: Section, labelStart?: string, scale: number }

function lineScaleFor(hit: SkillHit, scales: LineScale[] | undefined): number {
  return (scales ?? []).reduce((scale, entry) => (reaches(entry, hit) ? scale + entry.scale : scale), 1)
}

function reaches(entry: { section?: Section, labelStart?: string }, hit: SkillHit): boolean {
  return (!entry.section || entry.section === hit.section) && (!entry.labelStart || hit.label.startsWith(entry.labelStart))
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

export function characterHits(charId: string): SkillHit[] {
  const hits = DATA[charId]?.hits ?? []
  const keys = hitKeys(hits)
  return hits.map((hit, i) => ({
    key: keys[i],
    label: hit.label,
    section: hit.section as Section,
    terms: hit.terms as [HitType, ScalingStat, number[]][],
  }))
}

// A line of the rotation table by its short name: the label without the ' DMG' or ' Damage' at its end
export function findHit(hits: SkillHit[], section: string, name: string): SkillHit | undefined {
  const names = [name, `${name} DMG`, `${name} Damage`]
  return hits.find((hit) => hit.section === section && names.includes(hit.label))
}

// The Resonator's entry in DEFAULT_ROTATIONS; every Resonance Skill and Liberation line once for one without an entry
export function defaultRotation(charId: string): Rotation {
  const counts: Record<string, number> = {}
  const hits = characterHits(charId)
  const spec = DEFAULT_ROTATIONS[charId]
  if (spec) {
    for (const [section, lines] of Object.entries(spec)) {
      for (const [name, count] of Object.entries(lines)) {
        const hit = findHit(hits, section, name)
        if (hit) counts[hit.key] = count
      }
    }
  } else {
    for (const hit of hits) if (hit.section === 'skill' || hit.section === 'liberation') counts[hit.key] = 1
  }
  return { counts, skillLevel: DEFAULT_SKILL_LEVEL }
}

function levelIndex(level: number): number {
  return Math.max(1, Math.min(MAX_SKILL_LEVEL, level)) - 1
}

// The line's multiplier at this level, all its parts together
export function hitMultiplier(hit: SkillHit, level: number): number {
  return hit.terms.reduce((sum, [, , values]) => sum + (values[levelIndex(level)] ?? 0), 0)
}

// What a line counts as and scales on, e.g. "Basic · ATK" or "Skill + Liberation · HP"
export function describeHit(hit: SkillHit): string {
  const types = [...new Set(hit.terms.map(([type]) => TYPE_LABELS[type]))].join(' + ')
  const stats = [...new Set(hit.terms.map(([, stat]) => stat.toUpperCase()))].join(' + ')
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
}

// count: how many times its lines land, for multiplier points; buffs: the line buffs all its lines get
// elemental: takes the element DMG Bonus; extra: DMG Bonus with no stat behind it; amplify: DMG Amplified, in percent
type Group = {
  bonus?: keyof WuwaStats,
  stat: ScalingStat,
  multiplier: number,
  elemental: boolean,
  extra: number,
  amplify: number,
  count: number,
  buffs: LineBuff[],
}
type Prepared = { groups: Group[], factor: number }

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
  const amplifyFor = (type: HitType) => enemy.amplify + (setup.amplify?.all ?? 0) + (setup.amplify?.[type] ?? 0)
  const groups = new Map<string, Group>()
  for (const hit of characterHits(setup.charId)) {
    const count = rotation.counts[hit.key] ?? 0
    if (count <= 0) continue
    const coordinated = isCoordinatedAttack(hit)
    const buffs = (setup.lineBuffs ?? []).filter((buff) => reaches(buff, hit))
    const buffKey = (setup.lineBuffs ?? []).map((buff) => (reaches(buff, hit) ? 1 : 0)).join('')
    for (const [i, [type, stat, values]] of hit.terms.entries()) {
      const key = `${type}:${stat}:${coordinated}:${buffKey}`
      const extra = (setup.typeBonus?.[type] ?? 0) + (coordinated ? setup.coordinatedDmg ?? 0 : 0)
      const group = groups.get(key) ?? { bonus: TYPE_BONUS[type], stat, multiplier: 0, elemental: true, extra, amplify: amplifyFor(type), count: 0, buffs }
      // Multiplier points go to a line once, not once per part
      if (i === 0) group.count += count
      group.multiplier += count * (values[levelIndex(rotation.skillLevel)] ?? 0) * lineScaleFor(hit, setup.lineScale)
      groups.set(key, group)
    }
  }
  if (rotation.echo) {
    for (const hit of echoSkillHits(rotation.echo.id)) {
      const count = rotation.echo.counts[hit.key] ?? 0
      if (count <= 0) continue
      const elemental = !hit.element || !setup.element || `${hit.element}Dmg` === setup.element
      const key = `echo:${hit.stat}:${elemental}`
      const group = groups.get(key)
        ?? { stat: hit.stat, multiplier: 0, elemental, extra: setup.typeBonus?.echo ?? 0, amplify: amplifyFor('echo'), count: 0, buffs: [] }
      group.multiplier += count * hit.multiplier
      groups.set(key, group)
    }
  }
  const own = 800 + 8 * setup.characterLevel
  const enemyDef = (8 * enemy.level + 792) * Math.max(0, 1 - enemy.defIgnore / 100)
  const factor = own / (own + enemyDef) * resMultiplier((enemy.res - enemy.resShred) / 100)
  const result = { groups: [...groups.values()], factor }
  prepared.set(setup, result)
  return result
}

export function rotationDamage(screenStats: WuwaStats, setup: DamageSetup): number {
  const { groups, factor } = prepare(setup)
  const level = setup.rotation.skillLevel
  let stats = screenStats
  if (setup.statsFromStats?.length) {
    stats = { ...screenStats }
    for (const entry of setup.statsFromStats) stats[entry.to] += valueOf(entry, screenStats, level)
  }
  let total = 0
  for (const group of groups) {
    let { multiplier, amplify } = group
    let scaling = stats[group.stat]
    let { critRate, critDmg } = stats
    let dmgBonus = (group.elemental ? stats.elementDmg : 0) + (group.bonus ? stats[group.bonus] : 0) + group.extra
    for (const buff of group.buffs) {
      critRate += valueOf(buff.critRate, stats, level)
      critDmg += valueOf(buff.critDmg, stats, level)
      dmgBonus += valueOf(buff.dmgBonus, stats, level)
      multiplier += group.count * valueOf(buff.multiplier, stats, level)
      amplify += buff.amplify ?? 0
      if (group.stat === 'atk') scaling += (setup.baseAtk ?? 0) * (buff.atkPct ?? 0) / 100
    }
    const crit = 1 + Math.min(Math.max(critRate, 0), 100) / 100 * (critDmg - 100) / 100
    total += multiplier / 100 * scaling * (1 + dmgBonus / 100) * (1 + amplify / 100) * crit
  }
  return total * factor
}

// What a line's skill section is called, for the Rotation card and the damage breakdown
export const SECTION_LABELS: Record<string, string> = {
  normal: 'Normal Attack',
  skill: 'Resonance Skill',
  liberation: 'Resonance Liberation',
  intro: 'Intro Skill',
  forte: 'Forte Circuit',
  outro: 'Outro Skill',
}

const ECHO_LINE = 'echo:'

// The rotation's counted lines, skill lines and the main echo's Echo Skill hits (keyed echo:<index>), for the damage
// breakdown (shared/damageBreakdown.ts)
export function rotationLines(charId: string, rotation: Rotation): DamageLine[] {
  const echo = rotation.echo
  return [
    ...characterHits(charId).map((hit) => ({
      key: hit.key,
      label: hit.label,
      group: SECTION_LABELS[hit.section] ?? hit.section,
      count: rotation.counts[hit.key] ?? 0,
    })),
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
    return { ...rotation, counts: {}, echo: { ...rotation.echo, counts: { [line.key.slice(ECHO_LINE.length)]: line.count } } }
  }
  return { ...rotation, counts: { [line.key]: line.count }, ...(rotation.echo ? { echo: { ...rotation.echo, counts: {} } } : {}) }
}
