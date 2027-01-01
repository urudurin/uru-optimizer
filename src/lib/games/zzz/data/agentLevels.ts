import type {
  AgentBaseStats,
  AgentData,
  StatEffect,
} from 'lib/games/zzz/data/dataTypes'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import { ZzzStats } from 'lib/games/zzz/types'

// Agents at their real level and Core Skill. AGENTS has everyone at level 60 with Core Skill F; Enka's store entries
// (data/enkaGameData.ts registers them) have the base stats for every level, promotion and Core Skill level.

export type AvatarEntry = {
  Name?: string,
  ProfessionType?: string,
  ElementTypes?: string[],
  BaseProps?: Record<string, number>,
  GrowthProps?: Record<string, number>,
  PromotionProps?: Record<string, number>[],
  CoreEnhancementProps?: Record<string, number>[],
}

export const MAX_AGENT_LEVEL = 60
// 0 = not enhanced yet, 1-6 = A-F
export const MAX_CORE_SKILL = 6
export const CORE_SKILL_NAMES = ['None', 'A', 'B', 'C', 'D', 'E', 'F']

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(value)))

// Promotions done (0-5). Each raises the level cap by 10, so an agent exactly at a cap (level 50) may or may not have the
// next one: imports say which, otherwise it isn't counted
export function promotionOf(level: number, known?: number): number {
  const least = clamp(Math.ceil(level / 10) - 1, 0, 5)
  return known === undefined ? least : clamp(known, least, clamp(Math.floor(level / 10), least, 5))
}

// Base Total = BaseProps + Growth x (level - 1) / 10000 + Promotion + Core Enhancement, rounded down as Enka advises,
// except HP: the game keeps its fraction (10 of the user's stat screens, Oct 30 2026, match only that way)
export function agentBaseStats(entry: AvatarEntry, level = MAX_AGENT_LEVEL, coreSkill = MAX_CORE_SKILL, promotion = promotionOf(level)): AgentBaseStats {
  const promoted = entry.PromotionProps?.[promotion] ?? {}
  const core = entry.CoreEnhancementProps?.[coreSkill] ?? {}
  const total = (id: string) => (entry.BaseProps?.[id] ?? 0) + ((entry.GrowthProps?.[id] ?? 0) * (level - 1)) / 10000 + (promoted[id] ?? 0) + (core[id] ?? 0)
  return {
    hp: total('11101'),
    atk: Math.floor(total('12101')),
    def: Math.floor(total('13101')),
    impact: Math.floor(total('12201')),
    critRate: total('20101') / 100,
    critDmg: total('21101') / 100,
    anomalyMastery: Math.floor(total('31401')),
    anomalyProficiency: Math.floor(total('31201')),
    penRatio: total('23101') / 100,
    energyRegen: total('30501') / 100,
  }
}

// Core Skill bonuses that are a percentage, by Core Skill level: HP for Zhao, Manato and Robin (18%), ATK for Sunna (21%).
// Everyone else's are flat and part of the base stats above. The HP is rounded down by itself: only then does the user's
// Robin come out at the 26,018 HP of their stat screen (Dec 31 2026)
export function corePercentEffects(entry: AvatarEntry, level = MAX_AGENT_LEVEL, promotion = promotionOf(level)): Record<number, StatEffect[]> {
  const hp = agentBaseStats(entry, level, 0, promotion).hp
  return Object.fromEntries(CORE_SKILL_NAMES.map((name, core) => {
    const props = entry.CoreEnhancementProps?.[core] ?? {}
    const effect = (stat: StatEffect['stat'], value: number): StatEffect => ({ stat, value, source: `Core Skill ${name}`, confidence: 'sourced' })
    return [core, [
      // Hundredths of a percent
      ...(props['11102'] ? [effect(ZzzStats.HP, Math.floor(hp * props['11102'] / 10000))] : []),
      ...(props['12102'] ? [effect(ZzzStats.ATK_P, props['12102'] / 100)] : []),
      ...(props['13102'] ? [effect(ZzzStats.DEF_P, props['13102'] / 100)] : []),
    ]]
  }))
}

// What's read of each part of an entry: the ids in agentBaseStats and corePercentEffects, and in BaseProps also Laceration
// DMG and the Adrenaline and Sharpness gained over time (data/enkaGameData.ts agentFromEnka)
const BASE_STAT_IDS = ['11101', '12101', '13101', '12201', '20101', '21101', '31401', '31201', '23101', '30501']
const READ_BASE = new Set([...BASE_STAT_IDS, '21301', '32001', '32401'])
const READ_LEVELS = new Set(BASE_STAT_IDS)
const READ_CORE = new Set([...BASE_STAT_IDS, '11102', '12102', '13102'])

// Enka property ids this agent has a value for that nothing reads
export function unreadAvatarStats(entry: AvatarEntry): string[] {
  const unread = (read: Set<string>, parts: (Record<string, number> | undefined)[]) =>
    parts.flatMap((props) => Object.entries(props ?? {}).filter(([id, value]) => value && !read.has(id)).map(([id]) => id))
  return [
    ...new Set([
      ...unread(READ_BASE, [entry.BaseProps]),
      ...unread(READ_LEVELS, [entry.GrowthProps, ...(entry.PromotionProps ?? [])]),
      ...unread(READ_CORE, entry.CoreEnhancementProps ?? []),
    ]),
  ]
}

const AVATARS = new Map<string, AvatarEntry>()

export function registerAvatar(id: string, entry: AvatarEntry) {
  AVATARS.set(id, entry)
}

type LevelledBuild = Pick<ImportedBuild, 'level' | 'coreSkillLevel' | 'promotion'>

// Builds saved before Core Skill was read from imports, and agents nobody saved, count as Core Skill F
export function buildCoreSkill(build: Pick<ImportedBuild, 'coreSkillLevel'> | undefined): number {
  return clamp(build?.coreSkillLevel ?? MAX_CORE_SKILL, 0, MAX_CORE_SKILL)
}

// The agent with a build's level and Core Skill in the base stats. Hand-written agents were fitted to stat screens at
// level 60, so theirs are those plus the difference Enka gives between the two. Level 60 with Core Skill F, or an agent
// Enka's data hasn't loaded for, is the agent as it is (its level says which)
export function agentAtBuild(agent: AgentData, build: LevelledBuild | undefined): AgentData {
  const entry = AVATARS.get(agent.id)
  if (!build || !entry) return agent
  const level = clamp(build.level, 1, MAX_AGENT_LEVEL)
  const core = buildCoreSkill(build)
  if (level === agent.level && core === MAX_CORE_SKILL) return agent
  const top = agentBaseStats(entry)
  const real = agentBaseStats(entry, level, core, promotionOf(level, build.promotion))
  const base = { ...agent.base }
  for (const key of Object.keys(base) as (keyof AgentBaseStats)[]) {
    if (real[key] !== top[key]) base[key] = agent.base[key] === top[key] ? real[key] : agent.base[key] + real[key] - top[key]
  }
  // The HP of a percentage depends on the level
  const percent = corePercentEffects(entry, level, promotionOf(level, build.promotion))
  return { ...agent, level, base, ...(percent[MAX_CORE_SKILL].length > 0 ? { coreEffects: percent } : {}) }
}
