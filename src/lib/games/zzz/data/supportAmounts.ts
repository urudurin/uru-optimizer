import type { SkillLevels } from 'lib/games/zzz/data/skillLevels'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'

// Each support's main squad heal or shield, for the support score (shared/supportScore.ts), at their own skill levels.
// From the in-game text and numbers in genshin-optimizer (char_<Name>_gen.json, allStat_gen.json, MIT). A kit's heals or
// shields scale alike, so one stands for all.
// Not here, since no substat changes them: Astra Yao's, Sunna's and Pan Yinhu's heals (fixed HP, or a share of the healed
// agent's own) and Caesar's shield (it grows with Impact, only a slot 6 main stat, W-Engine or set stat). Shields and
// heals only for the agent themselves aren't here either

export type ZzzSupportAmount = {
  kind: 'heal' | 'shield',
  value: (stats: FinalStats, levels: SkillLevels, mindscape: number) => number,
}

export const SUPPORT_AMOUNTS: Record<string, ZzzSupportAmount> = {
  // Ben, Core Skill: percent of his DEF plus a fixed amount
  '1121': {
    kind: 'shield',
    value: (stats, { core }) => stats.def * [0.15, 0.175, 0.2, 0.225, 0.25, 0.275, 0.3][core] + [100, 220, 330, 460, 500, 525, 550][core],
  },
  // Seth, Core Skill: Shield of Firm Resolve, percent of his initial ATK up to 3,000; Mindscape 1 raises both by 30%
  '1271': {
    kind: 'shield',
    value: (stats, { core }, mindscape) => Math.min(3000, stats.atk * [0.4, 0.5, 0.6, 0.68, 0.72, 0.76, 0.8][core]) * (mindscape >= 1 ? 1.3 : 1),
  },
  // Zhao, Special Attack: percent of her Max HP per second, for 5s
  '1341': { kind: 'heal', value: (stats, { special }) => stats.hp * (1 + 0.06 * special) / 100 * 5 },
  // Lucia, Ultimate: Starlight Convergence, percent of her Max HP per second, for 8s
  '1451': { kind: 'heal', value: (stats, { chain }) => stats.hp * (1 + 0.05 * chain) / 100 * 8 },
  // Robin, EX Special Attack: Harmonic Shield, 8% of her initial Max HP (stacks up to 12%)
  '1661': { kind: 'shield', value: (stats) => stats.hp * 0.08 },
}
