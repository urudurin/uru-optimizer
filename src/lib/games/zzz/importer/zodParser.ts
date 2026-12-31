import {
  keepSavedIds,
  listNames,
  nameIndex,
  nameKey,
} from 'lib/games/shared/scanImport'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { clampPotential } from 'lib/games/zzz/data/awakenedPotential'
import { SETS } from 'lib/games/zzz/data/sets'
import { SKILL_CATEGORIES } from 'lib/games/zzz/data/skillLevels'
import { W_ENGINES } from 'lib/games/zzz/data/wEngines'
import {
  FIXED_MAIN_STAT_BY_SLOT,
  MAIN_STATS_BY_SLOT,
} from 'lib/games/zzz/discStats'
import type {
  ImportedBuild,
  ParsedZzzExport,
  ParseWarning,
} from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  type Disc,
  type DiscRarity,
  type DiscSlot,
  type DiscSubstat,
  type MainStatSlot,
  MAX_DISC_LEVEL,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'
import { sMainValue } from 'lib/games/zzz/ui/discKind'

// Reads a ZOD file (Zenless Optimizer's "Zenless Open Data" format, version 1), which scanners and packet capture tools
// write: { format: 'ZOD', version, source, characters[], discs[], wengines[] } with names as keys (PhaethonsMelody,
// Soldier0Anby) and disc stats like crit_dmg_. The whole inventory, with every agent's W-Engine and discs. Checked on the
// user's own export (Dec 29 2026: 1,236 discs, 53 agents). AGENTS and W_ENGINES must be loaded first (data/enkaGameData.ts).
// Never throws: anything it can't use is skipped with a warning.

const STATS: Record<string, ZzzStatsValues> = {
  hp: ZzzStats.HP,
  hp_: ZzzStats.HP_P,
  atk: ZzzStats.ATK,
  atk_: ZzzStats.ATK_P,
  def: ZzzStats.DEF,
  def_: ZzzStats.DEF_P,
  crit_: ZzzStats.CRIT_RATE,
  crit_dmg_: ZzzStats.CRIT_DMG,
  anomProf: ZzzStats.ANOMALY_PROFICIENCY,
  anomMas_: ZzzStats.ANOMALY_MASTERY,
  impact_: ZzzStats.IMPACT,
  enerRegen_: ZzzStats.ENERGY_REGEN,
  pen: ZzzStats.PEN,
  pen_: ZzzStats.PEN_RATIO,
}

const ELEMENTS: Record<string, string> = {
  physical_dmg_: 'Physical',
  fire_dmg_: 'Fire',
  ice_dmg_: 'Ice',
  electric_dmg_: 'Electric',
  ether_dmg_: 'Ether',
  wind_dmg_: 'Wind',
}

const FLAT_MAINS = new Set<ZzzStatsValues>([ZzzStats.HP, ZzzStats.ATK, ZzzStats.DEF, ZzzStats.ANOMALY_PROFICIENCY])
// A and B-rank main stats: this share of an S-rank's at +0, growing this much of it per level (Enka's docs, like
// importer/enkaParser.ts)
const LOWER_RANKS: Record<Exclude<DiscRarity, 'S'>, { share: number, growth: number }> = {
  A: { share: 2 / 3, growth: 0.25 },
  B: { share: 1 / 3, growth: 0.3 },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) ? value : undefined)
const records = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : [])

export function isZodFile(input: unknown): input is Record<string, unknown> {
  return isRecord(input) && input.format === 'ZOD'
}

function mainValue(rarity: DiscRarity, stat: ZzzStatsValues, level: number): number | undefined {
  if (rarity === 'S') return sMainValue(stat, level)
  const start = sMainValue(stat, 0)
  if (start === undefined) return undefined
  const { share, growth } = LOWER_RANKS[rarity]
  const flat = FLAT_MAINS.has(stat)
  const value = (flat ? Math.round(start * share) : start * share) * (1 + growth * level)
  return flat ? Math.floor(value) : Math.round(value * 10) / 10
}

// What makes two discs the same one. The main stat's value follows from the rest
function discContent(disc: Disc): string {
  const subs = disc.substats.map((s) => `${s.stat}:${s.rolls}`).sort()
  return [disc.slot, disc.setId, disc.rarity, disc.level, disc.main.stat, ...subs].join('|')
}

export type ParsedZod = ParsedZzzExport & { source?: string }

export function parseZod(input: unknown, saved: { discs: Disc[], builds: ImportedBuild[] }): ParsedZod {
  const warnings: ParseWarning[] = []
  if (!isZodFile(input)) return { discs: [], builds: [], warnings: [{ code: 'INVALID_INPUT', message: 'This isn\'t a ZOD file' }] }
  if (input.version !== 1) {
    warnings.push({ code: 'UNKNOWN_VERSION', message: `Expected ZOD version 1, got ${JSON.stringify(input.version)}. Imported anyway, check a few discs` })
  }

  const agentIds = nameIndex(AGENTS)
  const engineIds = nameIndex(W_ENGINES)
  const setIds = nameIndex(SETS)
  const unknown = { agents: new Set<string>(), engines: new Set<string>(), sets: new Set<string>() }
  const agentOf = (key: string) => {
    const id = agentIds.get(nameKey(key))
    if (!id && key) unknown.agents.add(key)
    return id
  }

  let malformed = 0
  let badSubstats = 0
  const seen = new Set<string>()
  const parsed: Disc[] = []
  for (const raw of records(input.discs)) {
    const id = `zod-${String(raw.uid ?? raw.id ?? parsed.length)}`
    const slot = Number(raw.slotKey) as DiscSlot
    const level = whole(raw.level)
    const rarity = raw.rarity as DiscRarity
    const element = ELEMENTS[text(raw.mainStatKey)]
    const stat = element ? ZzzStats.ELEMENT_DMG : STATS[text(raw.mainStatKey)]
    const allowed = FIXED_MAIN_STAT_BY_SLOT[slot] ? [FIXED_MAIN_STAT_BY_SLOT[slot]] : MAIN_STATS_BY_SLOT[slot as MainStatSlot]
    const known = level !== undefined && level >= 0 && level <= MAX_DISC_LEVEL && ['S', 'A', 'B'].includes(rarity)
    if (!known || !stat || !allowed?.includes(stat) || seen.has(id)) {
      malformed++
      continue
    }
    const value = mainValue(rarity, stat, level)
    const setId = setIds.get(nameKey(text(raw.setKey)))
    if (!setId || value === undefined) {
      if (setId) malformed++
      else unknown.sets.add(text(raw.setKey) || '(no name)')
      continue
    }
    seen.add(id)

    const substats: DiscSubstat[] = []
    for (const sub of records(raw.substats)) {
      // Substats a disc hasn't unlocked yet are listed with an empty key
      if (sub.key === '') continue
      const subStat = STATS[text(sub.key)]
      const rolls = whole(sub.upgrades)
      if (subStat && rolls !== undefined && rolls >= 1) substats.push({ stat: subStat, rolls })
      else badSubstats++
    }
    const owner = agentOf(text(raw.location))
    parsed.push({
      id,
      slot,
      setId,
      setName: SETS[setId].name,
      rarity,
      level,
      main: { stat, value, ...(element ? { element } : {}) },
      substats,
      locked: raw.lock === true,
      ...(owner ? { equippedBy: owner } : {}),
    })
  }
  const discs = keepSavedIds(parsed, saved.discs, discContent)

  const worn = new Map<string, Partial<Record<DiscSlot, string>>>()
  for (const disc of discs) {
    if (disc.equippedBy) worn.set(disc.equippedBy, { ...worn.get(disc.equippedBy), [disc.slot]: disc.id })
  }

  const wEngines = records(input.wengines)
  const builds: ImportedBuild[] = []
  for (const raw of records(input.characters)) {
    const key = text(raw.key)
    const agentId = agentOf(key)
    if (!agentId || builds.some((b) => b.agentId === agentId)) continue
    const agent = AGENTS[agentId]
    // The W-Engine is on the agent in some files, only in the W-Engine list in others
    const listed = wEngines.find((engine) => key && engine.location === key)
    const engineKey = text(raw.wengineKey) || text(listed?.key)
    const wEngineId = engineIds.get(nameKey(engineKey))
    if (engineKey && !wEngineId) unknown.engines.add(engineKey)
    // Levels are only in the list
    const levelled = wEngineId && listed && engineIds.get(nameKey(text(listed.key))) === wEngineId ? listed : undefined
    const wEngineLevel = whole(levelled?.level)
    const wEngineModification = whole(levelled?.modification)
    const level = whole(raw.level) ?? agent.level
    const core = whole(raw.core)
    const promotion = whole(raw.promotion)
    // The levels an agent has without Mindscape 3 and 5 (the user's file never goes over 12)
    const skillLevels = Object.fromEntries(SKILL_CATEGORIES.flatMap((category) => {
      const skill = whole(raw[category])
      return skill ? [[category, skill]] : []
    }))
    const savedBuild = saved.builds.find((b) => b.agentId === agentId)
    // A 0 leaves a level set by hand alone: we haven't seen an export with any other number yet
    const potential = clampPotential(agentId, whole(raw.potential) || savedBuild?.potential)
    builds.push({
      // Refresh the agent's saved build instead of adding a second one
      id: savedBuild?.id ?? `zod-${agentId}`,
      agentId,
      name: agent.name,
      element: agent.element,
      specialty: agent.specialty,
      level,
      ...(core !== undefined ? { coreSkillLevel: core } : {}),
      ...(Object.keys(skillLevels).length > 0 ? { skillLevels } : {}),
      ...(promotion !== undefined ? { promotion } : {}),
      mindscapeLevel: whole(raw.mindscape) ?? 0,
      ...(potential > 0 ? { potential } : {}),
      ...(wEngineId ? { wEngineId } : {}),
      wEngineRefinement: whole(raw.wenginePhase) ?? whole(listed?.phase) ?? 1,
      ...(wEngineLevel !== undefined ? { wEngineLevel } : {}),
      ...(wEngineModification !== undefined ? { wEngineModification } : {}),
      discIds: worn.get(agentId) ?? {},
    })
  }

  const warn = (code: ParseWarning['code'], message: string) => warnings.push({ code, message })
  if (malformed > 0) warn('MALFORMED_DISC', `${malformed} discs couldn't be read, skipped`)
  if (badSubstats > 0) warn('INVALID_SUBSTAT', `${badSubstats} substats couldn't be read, skipped`)
  if (unknown.sets.size > 0) warn('MALFORMED_DISC', `Disc sets this app doesn't know yet, their discs are skipped: ${listNames(unknown.sets)}`)
  if (unknown.agents.size > 0) warn('MALFORMED_BUILD', `Agents this app doesn't know yet, skipped: ${listNames(unknown.agents)}`)
  if (unknown.engines.size > 0) warn('MALFORMED_BUILD', `W-Engines this app doesn't know yet, left empty: ${listNames(unknown.engines)}`)
  const lowRank = discs.filter((disc) => disc.rarity !== 'S' && disc.substats.length > 0).length
  if (lowRank > 0) warn('INVALID_SUBSTAT', `${lowRank} A and B-rank discs: their substats aren't counted, the roll values aren't known yet`)

  return { discs, builds, warnings, ...(text(input.source) ? { source: text(input.source) } : {}) }
}
