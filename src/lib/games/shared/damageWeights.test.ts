import {
  betterScore,
  weightsFromDamage,
} from 'lib/games/shared/damageWeights'
import {
  describe,
  expect,
  it,
} from 'vitest'

const RULES = { crit: ['critRate', 'critDmg'], floors: ['energy'] }
// One roll of anything is 1; 20 CRIT Rate worn
const input = (score: (extra: Record<string, number>) => number) => ({
  stats: ['critRate', 'critDmg', 'mastery', 'energy'],
  roll: () => 1,
  actual: { critRate: 20 },
  mains: [],
  score,
})

describe('gear score weights from rotation damage', () => {
  it('averages a stat from none of it to the worn rolls plus two', () => {
    // Capped at 11 of the 20 worn: 11 rolls' worth over 22 rolls is half of an uncapped stat
    const weights = weightsFromDamage(input((x) => Math.min(11, 20 + (x.critRate ?? 0)) + (x.critDmg ?? 0)), { critRate: 1, critDmg: 1 }, RULES)
    expect(weights).toEqual({ critRate: 0.5, critDmg: 1, energy: 0 })
  })

  it('keeps the table for energy and for stats the setup does not count, but not for covered CRIT', () => {
    const table = { critRate: 1, critDmg: 1, mastery: 0.5, energy: 0.75 }
    expect(weightsFromDamage(input((x) => x.critDmg ?? 0), table, RULES)).toEqual({ critDmg: 1, mastery: 0.5, energy: 0.75 })
  })

  it('keeps the whole table when the setup misses the best stat, or nothing adds damage', () => {
    const anomaly = { mastery: 1, critDmg: 0.4, energy: 1.25 }
    expect(weightsFromDamage(input((x) => x.critDmg ?? 0), anomaly, RULES)).toBe(anomaly)
    const table = { critDmg: 1 }
    expect(weightsFromDamage(input(() => 5), table, RULES)).toBe(table)
  })

  it('clean-up takes the better score', () => {
    const low = { percent: 10, rating: 'F' }
    const high = { percent: 60, rating: 'SS' }
    expect(betterScore(low, high)).toBe(high)
    expect(betterScore(high, low)).toBe(high)
    expect(betterScore(low, undefined)).toBe(low)
  })
})
