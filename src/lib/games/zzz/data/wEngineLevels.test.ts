import {
  wEngineAtBuild,
  wEngineAtLevel,
} from 'lib/games/zzz/data/wEngineLevels'
import { HAILSTORM_SHRINE } from 'lib/games/zzz/data/wEngines'
import {
  describe,
  expect,
  it,
} from 'vitest'

describe('W-Engines at their own level', () => {
  it('works out base ATK and the advanced stat', () => {
    // 50 x (1 + 3.1363 + 0.8922) = 251.4, 9.6 x 1.3 = 12.48
    expect(wEngineAtLevel(HAILSTORM_SHRINE, 20, 1)).toMatchObject({ baseAtk: 251, subStat: { value: 12.4 } })
    // New: the store's own values
    expect(wEngineAtLevel(HAILSTORM_SHRINE, 0, 0)).toMatchObject({ baseAtk: 50, subStat: { value: 9.6 } })
    // Modified at the cap, not levelled yet: 50 x (1 + 3.1363 + 1.7844)
    expect(wEngineAtLevel(HAILSTORM_SHRINE, 20, 2)).toMatchObject({ baseAtk: 296, subStat: { value: 15.3 } })
  })

  it('leaves level 60, and builds that don\'t say, alone', () => {
    expect(wEngineAtLevel(HAILSTORM_SHRINE, 60, 5)).toBe(HAILSTORM_SHRINE)
    expect(wEngineAtBuild({ wEngineId: HAILSTORM_SHRINE.id })).toBe(HAILSTORM_SHRINE)
    expect(wEngineAtBuild({})).toBeUndefined()
  })
})
