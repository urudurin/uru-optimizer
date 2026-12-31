import {
  agentHits,
  hitKey,
  type HitScoped,
  type Rotation,
  scopedValue,
  type SkillHit,
  skillLevelOf,
  stunnedCount,
} from 'lib/games/zzz/damage/damage'
import dazeData from 'lib/games/zzz/data/generated/daze.json'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'

// How much Daze a rotation builds up: Impact x the hit's Daze multiplier x Daze bonus. The multipliers are
// genshin-optimizer's (data/generated/daze.json). The formula and the enemy's limit come from community guides, not
// checked in game. What kits, W-Engines, sets and squadmates add is in damage/dazeEffects.ts and team/buffs.ts; bonuses add up
// (more can be typed in on the Rotation card).
// Not counted: the Daze of parries (Defensive Assists), Daze RES, and the enemy losing Daze over time.

const DAZE = (dazeData as unknown as { agents: Record<string, Record<string, number[][]>> }).agents

// Vivian's EX Specials from Awakened Potential 1, which genshin-optimizer doesn't have yet (ZztIsolation/zzz_calculator, MIT)
const EXTRA_DAZE: Record<string, number[][]> = {
  EXSpecialAttackFlutteringFrockPlunge: [[425.2, 19.4]],
  EXSpecialAttackNoblewomanTwirl: [[0, 19.4]],
  // Trigger's Mindscape 4 (in-game text)
  Disconnect: [[120, 0]],
}

// One boss' value (zzz.gachabase.net, Notorious Hunt boss 30034); others differ, so it's only a starting point
export const TYPICAL_DAZE_TO_STUN = 16647

// A hit's Daze in percent of Impact at the rotation's level, 0 for hits without any (Core Skill hits, Maim)
export function dazeMultiplier(agentId: string, hit: SkillHit, rotation: Pick<Rotation, 'skillLevel' | 'levels'>): number {
  const [base, growth] = (DAZE[agentId]?.[hit.skill] ?? EXTRA_DAZE[hit.skill])?.[hit.index] ?? [0, 0]
  return base + growth * (skillLevelOf(rotation, hit.category) - 1)
}

// A bonus or Impact that grows with a stat: per x (stat - above), at most max. initial: the stat screen's, out of combat
type FromStat = { stat: keyof FinalStats, above: number, per: number, max: number, initial?: boolean }

// What an effect adds. bonus: Daze in percent, by kind of hit, skill key, hit key, 'aftershock' or 'all'; impact: percent of the
// agent's base Impact, by the same keys
export type DazeEffect = {
  bonus?: HitScoped,
  fromStat?: (FromStat & { hits: string[] })[],
  impact?: HitScoped,
  impactFlat?: number,
  impactFromStat?: FromStat,
}

// One agent's Impact and Daze bonus (percent) for each hit
export type DazeSetup = { impact: number, impactOf: (hit: SkillHit) => number, bonusOf: (hit: SkillHit) => number }

const scoped = (values: HitScoped, hit: SkillHit) => (values.all ?? 0) + (hit.aftershock ? values.aftershock ?? 0 : 0) + scopedValue(values, hit)

// stats: in combat; initial: the stat screen's; typedIn: the Rotation card's own bonus
export function dazeSetup(effects: DazeEffect[], stats: FinalStats, initial: FinalStats, baseImpact: number, typedIn = 0): DazeSetup {
  const grown = ({ stat, above, per, max, initial: screen }: FromStat) => Math.min(max, per * Math.max(0, (screen ? initial : stats)[stat] - above))
  const flat = effects.reduce((sum, { impactFlat = 0, impactFromStat }) => sum + impactFlat + (impactFromStat ? grown(impactFromStat) : 0), 0)
  const all = effects.reduce((sum, { impact }) => sum + (impact?.all ?? 0), 0)
  return {
    impact: stats.impact + flat + baseImpact * all / 100,
    impactOf: (hit) => stats.impact + flat + baseImpact * effects.reduce((sum, { impact }) => sum + (impact ? scoped(impact, hit) : 0), 0) / 100,
    bonusOf: (hit) =>
      effects.reduce((sum, { bonus, fromStat = [] }) =>
        sum + (bonus ? scoped(bonus, hit) : 0)
        + fromStat.reduce((part, from) => part + scoped(Object.fromEntries(from.hits.map((key) => [key, grown(from)])), hit), 0), typedIn),
  }
}

// Without the agent's stats: their base Impact and what's typed in
export const plainDaze = (impact: number, typedIn = 0): DazeSetup => ({ impact, impactOf: () => impact, bonusOf: () => typedIn })

// The Daze of one hit
export function hitDaze(agentId: string, hit: SkillHit, rotation: Rotation, { impactOf, bonusOf }: Pick<DazeSetup, 'impactOf' | 'bonusOf'>): number {
  return impactOf(hit) * dazeMultiplier(agentId, hit, rotation) / 100 * (1 + bonusOf(hit) / 100)
}

// The whole rotation's: hits on an enemy that is stunned already build none
export function rotationDaze(agentId: string, rotation: Rotation, setup: Pick<DazeSetup, 'impactOf' | 'bonusOf'>): number {
  return agentHits(agentId).reduce((sum, hit) => {
    const count = (rotation.counts[hitKey(hit)] ?? 0) - stunnedCount(rotation, hitKey(hit))
    return sum + (count > 0 ? count * hitDaze(agentId, hit, rotation, setup) : 0)
  }, 0)
}
