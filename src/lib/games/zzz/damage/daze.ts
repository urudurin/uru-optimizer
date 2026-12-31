import {
  agentHits,
  hitKey,
  type Rotation,
  type SkillHit,
  skillLevelOf,
  stunnedCount,
} from 'lib/games/zzz/damage/damage'
import dazeData from 'lib/games/zzz/data/generated/daze.json'

// How much Daze a rotation builds up: Impact x the hit's Daze multiplier x Daze bonus. The multipliers are
// genshin-optimizer's (data/generated/daze.json). The formula and the enemy's limit come from community guides, not
// checked in game. What kits, W-Engines and sets add to Daze isn't read from them: it's typed in on the Rotation card.
// Not counted: the Daze of parries (Defensive Assists), Daze RES, and the enemy losing Daze over time.

const DAZE = (dazeData as unknown as { agents: Record<string, Record<string, number[][]>> }).agents

// Vivian's EX Specials from Awakened Potential 1, which genshin-optimizer doesn't have yet (ZztIsolation/zzz_calculator, MIT)
const EXTRA_DAZE: Record<string, number[][]> = {
  EXSpecialAttackFlutteringFrockPlunge: [[425.2, 19.4]],
  EXSpecialAttackNoblewomanTwirl: [[0, 19.4]],
}

// One boss' value (zzz.gachabase.net, Notorious Hunt boss 30034); others differ, so it's only a starting point
export const TYPICAL_DAZE_TO_STUN = 16647

// A hit's Daze in percent of Impact at the rotation's level, 0 for hits without any (Core Skill hits, Maim)
export function dazeMultiplier(agentId: string, hit: SkillHit, rotation: Pick<Rotation, 'skillLevel' | 'levels'>): number {
  const [base, growth] = (DAZE[agentId]?.[hit.skill] ?? EXTRA_DAZE[hit.skill])?.[hit.index] ?? [0, 0]
  return base + growth * (skillLevelOf(rotation, hit.category) - 1)
}

// The Daze of one hit
export function hitDaze(agentId: string, hit: SkillHit, rotation: Rotation, impact: number, bonus = 0): number {
  return impact * dazeMultiplier(agentId, hit, rotation) / 100 * (1 + bonus / 100)
}

// The whole rotation's: hits on an enemy that is stunned already build none
export function rotationDaze(agentId: string, rotation: Rotation, impact: number, bonus = 0): number {
  return agentHits(agentId).reduce((sum, hit) => {
    const count = (rotation.counts[hitKey(hit)] ?? 0) - stunnedCount(rotation, hitKey(hit))
    return sum + (count > 0 ? count * hitDaze(agentId, hit, rotation, impact, bonus) : 0)
  }, 0)
}
