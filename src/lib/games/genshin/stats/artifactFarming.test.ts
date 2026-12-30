import {
  maxRoll,
  SUBSTAT_STATS,
} from 'lib/games/genshin/goodKeys'
import {
  ARTIFACT_ODDS,
  farmingEstimate,
  MAIN_STAT_CHANCES,
  SUBSTAT_ODDS,
} from 'lib/games/genshin/stats/artifactFarming'
import type {
  Artifact,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import { chanceOfMore as chanceWith } from 'lib/games/shared/pieceOdds'
import { seededRandom } from 'lib/games/shared/sampleData'
import {
  describe,
  expect,
  it,
} from 'vitest'

const WEIGHTS = { critRate: 1, critDmg: 1, atkPct: 0.75, atk: 0.25, energyRecharge: 0.5 }

const chanceOfMore = (main: GenshinStatKey, weights: Record<string, number>, toBeat: number) => chanceWith(main, weights, toBeat, ARTIFACT_ODDS)!

const artifact = (rolls: Partial<Record<GenshinStatKey, number>>, change: Partial<Artifact> = {}): Artifact => ({
  id: 'a',
  slot: 'flower',
  setId: 'EmblemOfSeveredFate',
  setName: 'Emblem of Severed Fate',
  rarity: 5,
  level: 20,
  main: { stat: 'hp', value: 4780 },
  substats: Object.entries(rolls).map(([stat, units]) => ({
    stat: stat as GenshinStatKey,
    value: units * maxRoll(stat as GenshinStatKey),
    rolls: Math.ceil(units),
  })),
  ...change,
})
const daysOf = (piece: Artifact, weights: Record<string, number> = WEIGHTS) => {
  const estimate = farmingEstimate(piece, weights)
  return estimate?.kind === 'days' ? estimate.days : undefined
}

describe('Genshin farming days', () => {
  it('has main stat chances that add up to 100% and odds for every substat', () => {
    for (const chances of Object.values(MAIN_STAT_CHANCES)) {
      expect(Object.values(chances).reduce((sum, chance) => sum + chance, 0)).toBeCloseTo(100, 6)
    }
    expect(Object.keys(SUBSTAT_ODDS).sort()).toEqual([...SUBSTAT_STATS].sort())
  })

  it('works out a chance by hand', () => {
    // Only CRIT DMG counts: more than 0 is every flower with a CRIT DMG line. 3 of the 38 left after flat HP
    const chance = chanceOfMore('hp', { critDmg: 1 }, 0)
    expect(chance).toBeGreaterThan(4 * 3 / 38)
    expect(chance).toBeLessThan(4 * 3 / (38 - 18))
    // A perfect line: CRIT DMG there, every upgrade on it (4 or 5 of them), every roll the highest; one tenth less to beat
    expect(chanceOfMore('hp', { critDmg: 1 }, 5900)).toBeCloseTo(chance * 0.2 * (1 / 4) ** 5 * (1 / 4) ** 6, 12)
    expect(chanceOfMore('hp', { critDmg: 1 }, 6000)).toBe(0)
  })

  it('matches rolling artifacts one by one', () => {
    const random = seededRandom(7)
    const pool = SUBSTAT_STATS.filter((stat) => stat !== 'hp')
    const RUNS = 60_000
    const toBeat = 4000
    let better = 0
    for (let run = 0; run < RUNS; run++) {
      const left = [...pool]
      const lines: GenshinStatKey[] = []
      while (lines.length < 4) {
        let at = random() * left.reduce((sum, stat) => sum + SUBSTAT_ODDS[stat]!, 0)
        const i = left.findIndex((stat) => (at -= SUBSTAT_ODDS[stat]!) < 0)
        lines.push(...left.splice(i, 1))
      }
      const rolls = [...lines, ...Array.from({ length: random() < 0.2 ? 5 : 4 }, () => lines[Math.floor(random() * 4)])]
      const total = rolls.reduce((sum, stat) => sum + (7 + Math.floor(random() * 4)) * Math.round(((WEIGHTS as Record<string, number>)[stat] ?? 0) * 100), 0)
      if (total > toBeat) better++
    }
    const chance = chanceOfMore('hp', WEIGHTS, toBeat)
    expect(chance).toBeGreaterThan(0.05)
    expect(Math.abs(better / RUNS - chance)).toBeLessThan(4 * Math.sqrt(chance * (1 - chance) / RUNS))
  })

  it('takes longer for better artifacts and rarer main stats', () => {
    const poor = artifact({ def: 2, hpPct: 3, critRate: 1, elementalMastery: 2 })
    const good = artifact({ critRate: 3, critDmg: 3.5, atkPct: 1, def: 0.8 })
    expect(daysOf(poor)!).toBeLessThan(daysOf(good)!)
    // The right flower at all: 1 in 10, about 188 resin or a day. Beating the poor one is a bit rarer
    expect(daysOf(poor)!).toBeGreaterThan(200 / 1.065 / 180)

    const goblet = (stat: GenshinStatKey) => artifact({ critRate: 3, critDmg: 3.5, def: 0.8, hp: 1 }, { slot: 'goblet', main: { stat, value: 46.6 } })
    expect(daysOf(goblet('pyroDmg'))! / daysOf(goblet('hydroDmg'))!).toBeCloseTo(1, 9)
    expect(daysOf(goblet('pyroDmg'))!).toBeGreaterThan(daysOf(goblet('hpPct'))!)
  })

  it('reads the rolls back from rounded values', () => {
    const exact = artifact({ critRate: 2.7, critDmg: 2.4, atk: 0.7, elementalMastery: 0.8 })
    const shown = artifact({}, {
      substats: exact.substats.map((sub) => ({ ...sub, value: sub.stat.startsWith('crit') ? Math.round(sub.value * 10) / 10 : Math.round(sub.value) })),
    })
    expect(daysOf(shown)).toBe(daysOf(exact))
  })

  it('says when there is nothing to estimate', () => {
    const piece = artifact({ critRate: 1, critDmg: 1, atkPct: 1, def: 1 })
    expect(farmingEstimate({ ...piece, level: 16 }, WEIGHTS)).toBeUndefined()
    expect(farmingEstimate({ ...piece, rarity: 4 }, WEIGHTS)).toBeUndefined()
    expect(farmingEstimate(piece, {})).toBeUndefined()
    expect(farmingEstimate({ ...piece, setId: 'GladiatorsFinale' }, WEIGHTS)).toEqual({ kind: 'boss' })
    expect(farmingEstimate(artifact({ critRate: 6, critDmg: 1, atkPct: 1, energyRecharge: 1 }), WEIGHTS)).toEqual({ kind: 'best' })
  })
})
