import type { SupportAmount } from 'lib/games/shared/supportScore'

// Each support's main heal at skill level 10, for the support score (shared/supportScore.ts), from the community
// datamine (Arikatsu/WutheringWaves_Data 4.0: damage.json entries that heal, RateLv and CureBaseValue). A kit's heals
// scale alike, so one stands for all. Not here: Taoqi, who only heals herself. Personal, non-commercial use.

const heal = (stat: 'hp' | 'atk' | 'def', percent: number, flat: number): SupportAmount<'hp' | 'atk' | 'def'>[] => [{ kind: 'heal', stat, percent, flat }]

export const SUPPORT_AMOUNTS: Record<string, SupportAmount<'hp' | 'atk' | 'def'>[]> = {
  'verina': heal('atk', 29.75, 1188),
  'baizhi': heal('hp', 5.77, 1144),
  // Heavy Attack - Twin Mountains
  'buling': heal('atk', 135.2, 716),
  'youhu': heal('atk', 81.9, 1767),
  'the-shorekeeper': heal('hp', 5.97, 1313),
  'mornye': heal('def', 113.4, 427),
  'suisui': heal('hp', 5.7, 1045),
  'lily': heal('hp', 3.53, 1758),
  // Omega Storm
  'rover-aero': heal('atk', 77, 2090),
  'lucielle': heal('hp', 9.41, 1724),
}
