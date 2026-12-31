// The stats a character wants, for the ones a stat list draws in colour: what the gear ratings give real weight to (the user's
// own weights included), and the main stat recommended first in each slot. Colouring the same stats for everyone made it look as
// if an Anomaly agent wants CRIT.

// PEN (0.25-0.3) and Energy Recharge at its usual 0.25 are nice to have, not what to build for
const REAL_WEIGHT = 0.4

export function wantedStats(weights: Record<string, number>, parts: Record<string, string[]>): Set<string> {
  return new Set([
    ...Object.keys(weights).filter((stat) => weights[stat] >= REAL_WEIGHT),
    ...Object.values(parts).flatMap((stats) => stats.slice(0, 1)),
  ])
}
