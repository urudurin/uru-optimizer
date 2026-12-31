// Awakened Potential (levels 0-6): the agents who have one, and the level that counts. Level 1 changes their skills, levels 2-6 add the
// bonuses in damage/potentialEffects.ts (their own) and team/buffs.ts (the squad's). Every other agent has none
export const AWAKENED_AGENTS: ReadonlySet<string> = new Set([
  '1021',
  '1041',
  '1101',
  '1141',
  '1171',
  '1181',
  '1191',
  '1201',
  '1211',
  '1261',
  '1331',
  '1381',
  '1391',
])

export const MAX_POTENTIAL = 6

// The on/off switch among the kit toggles (combatSettings): off counts no Potential, on the build's level (the highest when the build
// has none), a number that level. Unset follows the build
export const POTENTIAL_SETTING = 'awakened-potential'

export function clampPotential(agentId: string, level: number | undefined): number {
  if (!AWAKENED_AGENTS.has(agentId) || level === undefined || !Number.isFinite(level)) return 0
  return Math.min(MAX_POTENTIAL, Math.max(0, Math.floor(level)))
}

export function countedPotential(agentId: string, saved: number | undefined, setting: boolean | number | undefined): number {
  const own = clampPotential(agentId, saved)
  if (setting === undefined) return own
  if (setting === false) return 0
  if (setting === true) return own || clampPotential(agentId, MAX_POTENTIAL)
  return clampPotential(agentId, setting)
}
