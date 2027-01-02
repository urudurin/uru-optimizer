import { hasSkillData } from 'lib/games/wuwa/damage/damage'
import {
  CHARACTERS,
  ECHO_DEFINITIONS,
  fullPieces,
  setOptionFilters,
  setOptionPieces,
  SONATA_SETS,
} from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { RECOMMENDED_SETS } from 'lib/games/wuwa/data/recommendations'
import { wuwaBenchmarkVariants } from 'lib/games/wuwa/optimizer/analysis'
import {
  describe,
  expect,
  it,
} from 'vitest'

const COSTS = [4, 3, 3, 1, 1]

describe('recommended Sonata sets', () => {
  it('cover every Resonator with skill data, and only real Resonators and sets', () => {
    expect(Object.keys(CHARACTERS).filter((id) => hasSkillData(id) && !RECOMMENDED_SETS[id])).toEqual([])
    for (const [charId, options] of Object.entries(RECOMMENDED_SETS)) {
      expect(CHARACTERS[charId], charId).toBeDefined()
      expect(options.length, charId).toBeGreaterThan(0)
      for (const setId of options.flat()) expect(SONATA_SETS[setId], `${charId}: ${setId}`).toBeDefined()
    }
  })

  it('fit five echoes, with echoes of each set for the costs they take', () => {
    for (const [charId, options] of Object.entries(RECOMMENDED_SETS)) {
      for (const option of options) {
        const label = `${charId}: ${option.join(' + ')}`
        const counts = setOptionPieces(option, COSTS.length)
        expect(counts.reduce((sum, count) => sum + count, 0), label).toBe(COSTS.length)
        // At most one small set, the only one completed next to 2-pieces
        if (option.length > 1) expect(option.filter((setId) => fullPieces(setId) < 5).length, label).toBe(1)
        let index = 0
        option.forEach((setId, k) => {
          for (let n = 0; n < counts[k]; n++, index++) {
            expect(Object.values(ECHO_DEFINITIONS).some((def) => def.setIds.includes(setId) && def.cost === COSTS[index]), `${label}, cost ${COSTS[index]}`)
              .toBe(true)
          }
        })
      }
    }
  })

  it('reach the metadata and the benchmark, with the listed main stats', () => {
    const lucy = wuwaMetadata('lucy')
    expect(lucy.parts).toEqual({ 4: ['critRate', 'critDmg'], 3: ['spectroDmg', 'atkPct'], 1: ['atkPct'] })
    expect(lucy.simulation?.sets).toEqual(RECOMMENDED_SETS['lucy'])
    const first = wuwaBenchmarkVariants([], lucy)[0].map((echo) => echo.setId)
    expect(first).toEqual([
      'shadow-of-shattered-dreams',
      'rite-of-gilded-revelation',
      'rite-of-gilded-revelation',
      'pact-of-neonlight-leap',
      'pact-of-neonlight-leap',
    ])
  })

  it('become optimizer filters: the small set complete, the others as 2-pieces', () => {
    expect(setOptionFilters(['void-thunder'])).toEqual({ fullSet: 'void-thunder', twoPieceSets: [] })
    expect(setOptionFilters(['void-thunder', 'crown-of-valor'])).toEqual({ fullSet: 'crown-of-valor', twoPieceSets: ['void-thunder'] })
    expect(setOptionFilters(['shadow-of-shattered-dreams', 'void-thunder', 'lingering-tunes']))
      .toEqual({ fullSet: 'shadow-of-shattered-dreams', twoPieceSets: ['void-thunder', 'lingering-tunes'] })
  })
})
