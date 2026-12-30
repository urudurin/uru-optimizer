import { seededRandom } from 'lib/games/shared/sampleData'
import {
  maxRoll,
  SUBSTAT_KEYS,
  SUBSTAT_TIER_ODDS,
  SUBSTAT_TIERS,
} from 'lib/games/wuwa/echoStats'
import {
  chanceOfMore,
  echoEstimate,
} from 'lib/games/wuwa/stats/echoFarming'
import type {
  Echo,
  SubstatKey,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const WEIGHTS: Record<string, number> = { critRate: 1, critDmg: 1, atkPct: 0.75, atkFlat: 0.25, energyRegen: 0.5, libDmg: 0.5 }

const echo = (substats: [SubstatKey, number][], change: Partial<Echo> = {}): Echo => ({
  id: 'e',
  defId: 'd',
  setId: 'rejuvenating-glow',
  cost: 4,
  level: 25,
  mainStat: 'critRate',
  substats: substats.map(([stat, value]) => ({ stat, value })),
  ...change,
})

describe('WuWa echoes to level', () => {
  it('works out chances by hand', () => {
    // Both CRIT stats on one echo: 5 x 4 of 13 x 12 = 12.8%. Only a pair passes one maximum roll
    expect(chanceOfMore({ critRate: 1, critDmg: 1 }, 1000)).toBeCloseTo(20 / 156, 4)
    // Crit Rate at all: 5 of 13. Its highest roll: 3% of those
    expect(chanceOfMore({ critRate: 1 }, 0)).toBeCloseTo(5 / 13, 9)
    expect(chanceOfMore({ critRate: 1 }, 950)).toBeCloseTo(5 / 13 * 0.03, 6)
    expect(chanceOfMore({ critRate: 1 }, 1000)).toBe(0)
  })

  it('matches tuning echoes one by one', () => {
    const random = seededRandom(11)
    const RUNS = 60_000
    const toBeat = 2300
    let better = 0
    for (let run = 0; run < RUNS; run++) {
      const left = [...SUBSTAT_KEYS]
      let total = 0
      for (let line = 0; line < 5; line++) {
        const [stat] = left.splice(Math.floor(random() * left.length), 1)
        let at = random() * 100
        const tier = SUBSTAT_TIER_ODDS[stat].findIndex((chance) => (at -= chance) < 0)
        total += Math.round((WEIGHTS[stat] ?? 0) * SUBSTAT_TIERS[stat][Math.max(0, tier)] / maxRoll(stat) * 1000)
      }
      if (total > toBeat) better++
    }
    const chance = chanceOfMore(WEIGHTS, toBeat)
    expect(chance).toBeGreaterThan(0.01)
    expect(Math.abs(better / RUNS - chance)).toBeLessThan(4 * Math.sqrt(chance * (1 - chance) / RUNS))
  })

  it('takes more echoes to beat a better one', () => {
    const count = (piece: Echo) => {
      const estimate = echoEstimate(piece, WEIGHTS)
      return estimate?.kind === 'echoes' ? estimate.echoes : Number.NaN
    }
    const poor = echo([['critRate', 6.3], ['defFlat', 40], ['hpFlat', 320], ['defPct', 8.1], ['hpPct', 6.4]])
    const good = echo([['critRate', 8.1], ['critDmg', 17.4], ['atkPct', 8.6], ['energyRegen', 9.2], ['hpPct', 6.4]])
    expect(count(poor)).toBeGreaterThan(1)
    expect(count(good)).toBeGreaterThan(count(poor) * 5)
  })

  it('says when there is nothing to estimate', () => {
    const perfect: [SubstatKey, number][] = [['critRate', 10.5], ['critDmg', 21], ['atkPct', 11.6], ['energyRegen', 12.4], ['libDmg', 11.6]]
    expect(echoEstimate(echo(perfect), WEIGHTS)).toEqual({ kind: 'best' })
    expect(echoEstimate(echo(perfect, { level: 20 }), WEIGHTS)).toBeUndefined()
    expect(echoEstimate(echo(perfect.slice(0, 4)), WEIGHTS)).toBeUndefined()
    expect(echoEstimate(echo(perfect), {})).toBeUndefined()
  })
})
