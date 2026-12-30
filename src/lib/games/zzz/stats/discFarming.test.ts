import { chanceOfMore } from 'lib/games/shared/pieceOdds'
import { MAIN_STATS_BY_SLOT } from 'lib/games/zzz/discStats'
import {
  DISC_ODDS,
  discEstimate,
  mainStatChance,
} from 'lib/games/zzz/stats/discFarming'
import {
  type Disc,
  type DiscSlot,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const { CRIT_RATE, CRIT_DMG, ATK_P, HP, DEF, PEN, ELEMENT_DMG, PEN_RATIO } = ZzzStats
const WEIGHTS = { [CRIT_RATE]: 1, [CRIT_DMG]: 1, [ATK_P]: 0.75 }

const disc = (rolls: Partial<Record<ZzzStatsValues, number>>, change: Partial<Disc> = {}): Disc => ({
  id: 'd',
  slot: 1,
  setId: 'WoodpeckerElectro',
  setName: 'Woodpecker Electro',
  rarity: 'S',
  level: 15,
  locked: false,
  main: { stat: HP, value: 2200 },
  substats: Object.entries(rolls).map(([stat, count]) => ({ stat: stat as ZzzStatsValues, rolls: count })),
  ...change,
})

describe('ZZZ farming days', () => {
  it('has main stat chances that add up to 1, each attribute on its own', () => {
    for (const slot of [4, 5, 6] as const) {
      const sum = MAIN_STATS_BY_SLOT[slot].reduce(
        (total, stat) => total + mainStatChance({ slot, main: { stat, value: 0 } }) * (stat === ELEMENT_DMG ? 6 : 1),
        0,
      )
      expect(sum).toBeCloseTo(1, 9)
    }
    expect(mainStatChance({ slot: 5, main: { stat: ELEMENT_DMG, value: 30 } })).toBeCloseTo(0.1, 9)
    expect(mainStatChance({ slot: 1, main: { stat: HP, value: 2200 } })).toBe(1)
  })

  it('works out chances by hand', () => {
    // One stat wanted, 4 of the 9 left on slot 1. Its first roll alone doesn't beat 1; one more of 4 (78%) or 5 upgrades does
    expect(chanceOfMore(HP, { [CRIT_DMG]: 1 }, 0, DISC_ODDS)).toBeCloseTo(4 / 9, 9)
    expect(chanceOfMore(HP, { [CRIT_DMG]: 1 }, 1000, DISC_ODDS)).toBeCloseTo(4 / 9 * (0.78 * (1 - 0.75 ** 4) + 0.22 * (1 - 0.75 ** 5)), 9)
    expect(chanceOfMore(HP, { [CRIT_DMG]: 1 }, 5000, DISC_ODDS)).toBeCloseTo(4 / 9 * 0.22 * 0.25 ** 5, 12)
  })

  it('turns the chance into battery and days', () => {
    // Any CRIT DMG at all beats none: 1/2 set, 1/6 slot, 4/9 substats, 2 discs per 60 battery, 240 a day
    const estimate = discEstimate(disc({ [DEF]: 3, [PEN]: 5 }), { [CRIT_DMG]: 1 })
    expect(estimate).toMatchObject({ kind: 'days' })
    expect(estimate?.kind === 'days' && estimate.battery).toBeCloseTo(30 * 12 * 9 / 4, 6)
    expect(estimate?.kind === 'days' && estimate.days).toBeCloseTo(3.375, 6)
  })

  it('takes longer for better discs and rarer main stats', () => {
    const days = (piece: Disc) => {
      const estimate = discEstimate(piece, WEIGHTS)
      return estimate?.kind === 'days' ? estimate.days : Number.NaN
    }
    const rolls = { [CRIT_RATE]: 2, [CRIT_DMG]: 3, [DEF]: 2, [PEN]: 1 }
    expect(days(disc(rolls))).toBeGreaterThan(days(disc({ [CRIT_RATE]: 1, [CRIT_DMG]: 1, [DEF]: 4, [PEN]: 2 })))
    const inSlot = (slot: DiscSlot, stat: ZzzStatsValues) => disc(rolls, { slot, main: { stat, value: 1 } })
    // 10 main stats against 1, and a tenth substat in the way of the 2 or 3 it needs: 5/4 to 10/7 as rare again
    const rarer = days(inSlot(5, PEN_RATIO)) / days(inSlot(2, ZzzStats.ATK))
    expect(rarer).toBeGreaterThan(12.5)
    expect(rarer).toBeLessThan(14.3)
  })

  it('says when there is nothing to estimate', () => {
    const piece = disc({ [CRIT_RATE]: 1, [CRIT_DMG]: 5, [ATK_P]: 1, [DEF]: 2 })
    expect(discEstimate(piece, WEIGHTS)?.kind).toBe('days')
    expect(discEstimate(disc({ [CRIT_RATE]: 1, [CRIT_DMG]: 6, [ATK_P]: 1, [PEN]: 1 }), { [CRIT_DMG]: 1 })).toEqual({ kind: 'best' })
    expect(discEstimate({ ...piece, level: 12 }, WEIGHTS)).toBeUndefined()
    expect(discEstimate({ ...piece, rarity: 'A' }, WEIGHTS)).toBeUndefined()
    expect(discEstimate(piece, {})).toBeUndefined()
  })
})
