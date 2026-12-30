import {
  benchmarkRating,
  gearPotential,
  idealUnits,
  ratingFor,
  scoreBuild,
  scoreGear,
  weightsFromPriority,
  weightsFromUpgrades,
} from 'lib/games/shared/gearScore'
import {
  describe,
  expect,
  it,
} from 'vitest'

const rules = { substats: 4, upgrades: 5, substatCanMatchMain: false }
const crit = { critRate: 1, critDmg: 1, atkPct: 0.5, atk: 0.2 }

describe('gear score', () => {
  it('grades like HSR, 5% a grade', () => {
    expect([0, 4.9, 5, 44.9, 45, 79.9, 80, 85, 99].map(ratingFor)).toEqual(['?', 'F', 'F+', 'A', 'A+', 'SSS+', 'WTF', 'WTF+', 'WTF+'])
  })

  it('compares the substats with the best piece for the character', () => {
    // Best: the 4 wanted substats once each, then 5 upgrades on a crit stat
    expect(idealUnits(crit, 'hp', rules)).toBeCloseTo(1 + 1 + 0.5 + 0.2 + 5)
    // Without the main stat as a substat
    expect(idealUnits(crit, 'critRate', rules)).toBeCloseTo(1 + 0.5 + 0.2 + 5)

    const perfect = scoreGear(
      [{ stat: 'critRate', units: 6 }, { stat: 'critDmg', units: 1 }, { stat: 'atkPct', units: 1 }, { stat: 'atk', units: 1 }],
      'hp',
      crit,
      rules,
    )
    expect(perfect).toEqual({ percent: 100, rating: 'WTF+' })
    const half = scoreGear([{ stat: 'critRate', units: 3 }, { stat: 'critDmg', units: 0.85 }, { stat: 'def', units: 4 }], 'hp', crit, rules)
    expect(half?.percent).toBe(50)
    expect(half?.rating).toBe('S')
    expect(scoreGear([], 'hp', {}, rules)).toBeUndefined()
  })

  it('rates a whole build on the HSR benchmark scale: 100% at the benchmark, 200% perfect', () => {
    const piece = (percent: number) => ({ percent, rating: ratingFor(percent) })
    // HSR's own example: Himeko's relics score 66.2, 63.4, 48.8, 68.6, 65.9, 61.0 and HSR shows 100.8% · SS
    expect(scoreBuild([66.2, 63.4, 48.8, 68.6, 65.9, 61.0].map(piece), 6)).toEqual({ percent: 100.8, rating: 'SS' })
    expect(scoreBuild([piece(100), piece(100)], 2)).toEqual({ percent: 200, rating: 'WTF+' })
    // Below the benchmark it scales from 0; an empty slot counts as 0
    expect(scoreBuild([piece(62), undefined], 2)).toEqual({ percent: 50, rating: 'D' })
    expect(scoreBuild([undefined], 5)).toBeUndefined()
    expect([139.9, 113, 99.9, 39].map(benchmarkRating)).toEqual(['WTF', 'SSS', 'S+', '?'])
    // Unfinished: no grade
    expect(scoreBuild([piece(62)], 2)).toEqual({ percent: 50, rating: '?' })
  })

  it('makes weights from build-analysis gains or a priority list', () => {
    const upgrades = [
      { stat: 'critRate', label: '', roll: 1, gain: 50, percent: 0 },
      { stat: 'atkPct', label: '', roll: 1, gain: 25, percent: 0 },
      { stat: 'def', label: '', roll: 1, gain: 1, percent: 0 },
    ]
    expect(weightsFromUpgrades(upgrades)).toEqual({ critRate: 1, atkPct: 0.5, def: 0 })
    expect(weightsFromPriority(['CRIT Rate', 'CRIT DMG', 'ATK%'])).toEqual({ 'CRIT Rate': 1, 'CRIT DMG': 0.8, 'ATK%': 0.6 })
  })
})

describe('gearPotential', () => {
  const rules = { substats: 4, upgrades: 5, substatCanMatchMain: false }
  const weights = { critRate: 1, critDmg: 1, atkPct: 0.5, hp: 0 }
  const pool = ['critRate', 'critDmg', 'atkPct', 'hp']
  // ideal: 1 + 1 + 0.5 + 0 + 5 x 1 = 7.5 units

  it('is the score itself once nothing is left to level', () => {
    const subs = [{ stat: 'critRate', units: 3 }, { stat: 'critDmg', units: 2 }, { stat: 'atkPct', units: 1 }, { stat: 'hp', units: 3 }]
    const now = scoreGear(subs, 'atk', weights, rules)!.percent
    expect(gearPotential(subs, 'atk', weights, rules, { newSubstats: 0, upgrades: 0, pool, averageRoll: () => 0.85 })).toEqual({ avg: now, max: now })
  })

  it('best case takes the most wanted new substat and max rolls on the best substat; average spreads average rolls', () => {
    const subs = [{ stat: 'atkPct', units: 1 }, { stat: 'hp', units: 1 }, { stat: 'critDmg', units: 1 }]
    const potential = gearPotential(subs, 'atk', weights, rules, { newSubstats: 1, upgrades: 4, pool, averageRoll: () => 0.5 })!
    // max: 0.5 + 0 + 1 + critRate 1 + 4 x 1 = 6.5 of 7.5
    expect(potential.max).toBeCloseTo(86.6, 1)
    // avg: 1.5 now + critRate 0.5 x 1 + 4 x (0.5 x 0.5 + 0 + 0.5 x 1 + 0.5 x 1) / 4 = 1.5 + 0.5 + 1.25 = 3.25 of 7.5
    expect(potential.avg).toBeCloseTo(43.3, 1)
  })
})
