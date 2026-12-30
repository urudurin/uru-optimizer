// Energy Recharge / Energy Regen a build needs to have its Burst or Liberation back every rotation, after HSR's scoring
// breakpoints (lib/scoring/simScoringUtils.ts collectPenaltyRecords): a build below it scores as if it did less damage,
// and so do the DPS score's simulated builds, so the benchmark takes as much of the stat as it is worth.
// Where the numbers come from: genshin/damage/energy.ts and wuwa/damage/energy.ts, or the rotation's own energyTarget.

export type EnergyNeed = { stat: string, label: string, have: number, need: number }

// With 90% of the energy the Burst or Liberation is ready in 90% of the rotations, so the build loses 10% of what it
// deals. share: that part of the rotation's damage (HSR takes half of what's missing off everything, which would cost a
// character with a small Burst far more than the Burst is worth)
export function energyFactor(have: number, need: number | undefined, share: number): number {
  if (!need || need <= 0) return 1
  return 1 - Math.min(1, Math.max(0, share)) * (1 - Math.min(1, Math.max(0, have) / need))
}

// The part of the damage that is gone without some of the rotation's lines
export function damageShare<Setup extends { rotation: { counts: Record<string, number> } }>(
  setup: Setup,
  isPart: (key: string) => boolean,
  damage: (setup: Setup) => number,
): number {
  const counts = Object.fromEntries(Object.entries(setup.rotation.counts).filter(([key]) => !isPart(key)))
  const whole = damage(setup)
  return whole > 0 ? Math.min(1, Math.max(0, 1 - damage({ ...setup, rotation: { ...setup.rotation, counts } }) / whole)) : 0
}

// The energy each member of a team makes in a rotation, as this one's share
export type EnergyIncome = {
  cost: number,
  // Before the stat, which multiplies it
  scaled: number,
  // Restored by a skill as is, whatever the stat
  flat?: number,
}

// Needs above this are a sign of a team that shares its energy in a way the estimate doesn't know
const MAX_ESTIMATE = 220

// The need in percent, to the nearest 5; undefined when the 100% everyone has is enough
export function estimatedNeed({ cost, scaled, flat = 0 }: EnergyIncome): number | undefined {
  if (cost <= flat) return undefined
  const need = scaled > 0 ? Math.min(MAX_ESTIMATE, Math.round((cost - flat) / scaled * 20) * 5) : MAX_ESTIMATE
  return need > 100 ? need : undefined
}

// The rotation's own target when the user typed one (0: no need), otherwise the estimate
export function energyNeedOf(target: number | undefined, estimate: number | undefined): number | undefined {
  if (target === undefined) return estimate
  return target > 0 ? target : undefined
}
