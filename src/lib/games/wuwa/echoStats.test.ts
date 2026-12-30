import {
  avgRollPct,
  isValidMainStat,
  mainStatValue,
  maxRoll,
  secondaryMainValue,
  SUBSTAT_KEYS,
  SUBSTAT_TIER_ODDS,
  SUBSTAT_TIERS,
  tierOf,
} from 'lib/games/wuwa/echoStats'
import {
  describe,
  expect,
  it,
} from 'vitest'

describe('main stats', () => {
  it('gives max values at +25', () => {
    expect(mainStatValue(4, 'critRate', 25)).toBe(22)
    expect(secondaryMainValue(3, 25)).toBe(100)
    expect(secondaryMainValue(1, 25)).toBe(2280)
  })

  it('starts at 20% of max at +0', () => {
    expect(mainStatValue(4, 'critRate', 0)).toBeCloseTo(4.4, 6)
  })

  it('only allows the main stats each cost can roll', () => {
    expect(isValidMainStat(4, 'critDmg')).toBe(true)
    expect(isValidMainStat(3, 'havocDmg')).toBe(true)
    expect(isValidMainStat(3, 'critRate')).toBe(false)
    expect(isValidMainStat(1, 'energyRegen')).toBe(false)
  })
})

describe('substat tiers', () => {
  it('has the known tier values', () => {
    expect(SUBSTAT_TIERS.critRate).toEqual([6.3, 6.9, 7.5, 8.1, 8.7, 9.3, 9.9, 10.5])
    expect(SUBSTAT_TIERS.atkFlat).toEqual([30, 40, 50, 60])
    expect(Object.keys(SUBSTAT_TIERS)).toHaveLength(13)
    expect(maxRoll('critDmg')).toBe(21)
  })

  it('finds the tier of a real roll value, tolerating float noise', () => {
    expect(tierOf('critRate', 9.9)).toBe(7)
    expect(tierOf('atkFlat', 50)).toBe(3)
    expect(tierOf('critRate', 9.900000001)).toBe(7)
  })

  it('rejects values that are not real rolls', () => {
    expect(tierOf('critRate', 9.0)).toBeUndefined()
  })

  it('has odds for every tier that add up to 100%', () => {
    for (const stat of SUBSTAT_KEYS) {
      expect(SUBSTAT_TIER_ODDS[stat]).toHaveLength(SUBSTAT_TIERS[stat].length)
      expect(SUBSTAT_TIER_ODDS[stat].reduce((sum, chance) => sum + chance, 0)).toBeCloseTo(100, 2)
    }
  })

  it('averages rolls by how often each tier comes up, as a fraction of the max roll', () => {
    // 6.9 x 70% + 8.7 x 24% + 10.2 x 6% = 7.53 of 10.5
    expect(avgRollPct('critRate')).toBeCloseTo(7.53 / 10.5, 5)
    expect(avgRollPct('critDmg')).toBeCloseTo(7.53 / 10.5, 5)
    expect(avgRollPct('atkPct')).toBeCloseTo(0.75611, 5)
    expect(avgRollPct('atkFlat')).toBeCloseTo(0.728155, 5)
  })
})
