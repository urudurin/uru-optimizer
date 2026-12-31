// An agent's own skill levels. Pure data and maths, so damage/, team/ and the importers can all use it

// The skill categories of data/generated/skills.json that have a level of their own
export const SKILL_CATEGORIES = ['basic', 'dodge', 'assist', 'special', 'chain'] as const
export type SkillCategory = typeof SKILL_CATEGORIES[number]

export const SKILL_CATEGORY_LABELS: Record<SkillCategory, string> = {
  basic: 'Basic Attack',
  dodge: 'Dodge',
  assist: 'Assist',
  special: 'Special Attack',
  chain: 'Chain Attack',
}

// What imports and the Edit form give: 1-12, without the Mindscapes' extra levels
export type OwnSkillLevels = Record<SkillCategory, number>
// What the damage uses: with them (up to 16), plus the Core Skill (0 = not enhanced, 1-6 = A-F)
export type SkillLevels = OwnSkillLevels & { core: number }

export const MAX_OWN_SKILL_LEVEL = 12
export const MAX_SKILL_LEVEL = 16

export const TOP_SKILL_LEVELS: SkillLevels = { basic: 12, dodge: 12, assist: 12, special: 12, chain: 12, core: 6 }

type SkilledBuild = { skillLevels?: Partial<OwnSkillLevels>, coreSkillLevel?: number, mindscapeLevel: number }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(value)))

// A skill level a build doesn't have (saves from before they were read, agents nobody saved) counts as 12
export function ownSkillLevel(build: Pick<SkilledBuild, 'skillLevels'> | undefined, category: SkillCategory): number {
  return clamp(build?.skillLevels?.[category] ?? MAX_OWN_SKILL_LEVEL, 1, MAX_OWN_SKILL_LEVEL)
}

// Mindscape 3 and 5 each raise every skill but the Core Skill by 2 (Enka's API docs)
export function buildSkillLevels(build: SkilledBuild | undefined): SkillLevels {
  const mindscape = build?.mindscapeLevel ?? 0
  const extra = (mindscape >= 3 ? 2 : 0) + (mindscape >= 5 ? 2 : 0)
  const levels = { core: clamp(build?.coreSkillLevel ?? TOP_SKILL_LEVELS.core, 0, TOP_SKILL_LEVELS.core) } as SkillLevels
  for (const category of SKILL_CATEGORIES) levels[category] = ownSkillLevel(build, category) + extra
  return levels
}
