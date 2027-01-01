import { compareValues } from 'lib/games/shared/ranking'
import { seededRandom } from 'lib/games/shared/sampleData'
import {
  DEFAULT_ENEMY,
  NO_DEBUFFS,
  rotationDamage,
} from 'lib/games/zzz/damage/damage'
import {
  MIYABI,
  SOLDIER_0_ANBY,
} from 'lib/games/zzz/data/agents'
import {
  HAILSTORM_SHRINE,
  SEVERED_INNOCENCE,
} from 'lib/games/zzz/data/wEngines'
import {
  FIXED_MAIN_STAT_BY_SLOT,
  MAIN_STATS_BY_SLOT,
} from 'lib/games/zzz/discStats'
import { parseZzzBuildsExport } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  countCombinations,
  filterPools,
  type MainStatSlot,
  mergeDiscOutcomes,
  optimizeAnySet,
  optimizeDiscs,
  type OptimizerOutcome,
  type OptimizerRequest,
} from 'lib/games/zzz/optimizer/discOptimizer'
import {
  computeStats,
  type FinalStats,
  statScreenConditions,
  toDisplayStats,
} from 'lib/games/zzz/stats/computeStats'
import exportFixture from 'lib/games/zzz/stats/fixtures/batch1Builds.json'
import {
  type Disc,
  ZzzStats,
} from 'lib/games/zzz/types'
import { sMainValue } from 'lib/games/zzz/ui/discKind'
import {
  describe,
  expect,
  it,
} from 'vitest'

// 18 real discs from three builds, 3 per slot, so every one of the 729 combinations can be checked by brute force
const { discs } = parseZzzBuildsExport(exportFixture)

function makeRequest(overrides: Partial<OptimizerRequest> = {}): OptimizerRequest {
  return {
    agent: SOLDIER_0_ANBY,
    wEngine: SEVERED_INNOCENCE,
    wEngineRefinement: 1,
    coreSkillLevel: 6,
    conditions: statScreenConditions(),
    discs,
    filters: { mainStats: {}, excludeEquippedByOthers: false },
    minStats: {},
    sortBy: 'critDmg',
    limit: 10,
    ...overrides,
  }
}

function allCombinations(pools: Disc[][]): Disc[][] {
  return pools.reduce<Disc[][]>((combos, pool) => combos.flatMap((combo) => pool.map((disc) => [...combo, disc])), [[]])
}

// Display values of every combination, computed the slow way through computeStats
function bruteForce(request: OptimizerRequest, keep: (discs: Disc[], stats: FinalStats) => boolean = () => true) {
  return allCombinations(filterPools(request))
    .map((combo) => {
      const result = computeStats({ ...request, discs: combo })
      return { combo, stats: result.stats, display: toDisplayStats(result.stats) }
    })
    .filter(({ combo, stats }) => keep(combo, stats))
    .sort((a, b) => b.stats[request.sortBy as keyof FinalStats] - a.stats[request.sortBy as keyof FinalStats])
}

function setCount(combo: Disc[], setId: string): number {
  return combo.filter((disc) => disc.setId === setId).length
}

describe('optimizeDiscs', () => {
  it('uses 3 discs per slot from the fixture', () => {
    expect(countCombinations(filterPools(makeRequest()))).toBe(729)
  })

  it('finds the same best values as checking every combination', () => {
    for (const sortBy of ['critDmg', 'critRate', 'atk', 'hp', 'anomalyProficiency'] as const) {
      const request = makeRequest({ sortBy })
      const outcome = optimizeDiscs(request)
      expect(outcome.ok).toBe(true)
      if (!outcome.ok) return

      const expected = bruteForce(request).slice(0, 10).map((r) => r.display[sortBy])
      expect(outcome.builds.map((b) => b.display[sortBy])).toEqual(expected)
    }
  })

  it('matches every combination with all 4-pieces on, Branch & Blade Song\'s Anomaly Mastery threshold included', () => {
    const inCombat = { ...statScreenConditions(), onField: true, inEtherVeil: true, veilTriggered: true, freezeOrShatter: true, quickAssist: false }
    for (const sortBy of ['critDmg', 'critRate', 'atk'] as const) {
      const request = makeRequest({ agent: MIYABI, wEngine: HAILSTORM_SHRINE, conditions: inCombat, sortBy })
      const outcome = optimizeDiscs(request)
      if (!outcome.ok) throw new Error(outcome.reason)

      const expected = bruteForce(request).slice(0, 10).map((r) => r.display[sortBy])
      expect(outcome.builds.map((b) => b.display[sortBy])).toEqual(expected)
    }
  })

  it('breaks ties with the thenBy stats in order', () => {
    const keys = ['critDmg', 'critRate', 'atk'] as const
    const request = makeRequest({ sortBy: 'critDmg', thenBy: ['critRate', 'atk'] })
    const outcome = optimizeDiscs(request)
    if (!outcome.ok) throw new Error(outcome.reason)

    const expected = bruteForce(request)
      .sort((a, b) => {
        for (const key of keys) if (a.stats[key] !== b.stats[key]) return b.stats[key] - a.stats[key]
        return 0
      })
      .slice(0, 10)
      .map((r) => keys.map((key) => r.display[key]))
    expect(outcome.builds.map((b) => keys.map((key) => b.display[key]))).toEqual(expected)
  })

  it('counts each build\'s own 4-piece effects on some hits when no set is picked', () => {
    const plain = {
      multiplier: 1000,
      anomalyMultiplier: 0,
      bonusMultiplier: 0,
      agentLevel: 60,
      enemy: DEFAULT_ENEMY,
      debuffs: NO_DEBUFFS,
    }
    const sets = [...new Set(discs.map((disc) => disc.setId))]
    const setVariants = Object.fromEntries(sets.map((set, i) => [set, { damage: { ...plain, bonusMultiplier: 150 * (i + 1) } }]))
    const request = makeRequest({ sortBy: 'damage', damage: plain, setVariants })
    const outcome = optimizeAnySet(request)
    if (!outcome.ok) throw new Error(outcome.reason)
    const expected = allCombinations(filterPools(request))
      .map((combo) => {
        const four = sets.find((set) => setCount(combo, set) >= 4)
        return rotationDamage(computeStats({ ...request, discs: combo }).stats, four ? setVariants[four].damage : plain)
      })
      .sort((a, b) => b - a)
      .slice(0, 10)
    expect(outcome.builds.map((build) => build.damage)).toEqual(expected.map((value) => expect.closeTo(value, 4)))
    expect(outcome.combinations).toBe(729)
  })

  it('ranks by rotation damage like computing it for every build', () => {
    // Standard hits plus an anomaly, so Anomaly Proficiency counts too, and kit bonuses to some hits
    const damage = {
      multiplier: 1000,
      anomalyMultiplier: 1200,
      bonusMultiplier: 300,
      agentLevel: 60,
      enemy: { ...DEFAULT_ENEMY, def: 900 },
      debuffs: { ...NO_DEBUFFS, defShred: 30 },
    }
    const request = makeRequest({ sortBy: 'damage', damage })
    const outcome = optimizeDiscs(request)
    if (!outcome.ok) throw new Error(outcome.reason)

    const expected = bruteForce(request).map((r) => rotationDamage(r.stats, damage)).sort((a, b) => b - a).slice(0, 10)
    expect(outcome.builds.map((b) => b.damage)).toEqual(expected.map((value) => expect.closeTo(value, 6)))
  })

  it('counts team buffs in the ranking and in the results shown', () => {
    const alone = optimizeDiscs(makeRequest({ sortBy: 'critDmg' }))
    const buffed = optimizeDiscs(
      makeRequest({ sortBy: 'critDmg', teamEffects: [{ stat: ZzzStats.CRIT_DMG, value: 25, source: 'Astra Yao', confidence: 'sourced' }] }),
    )
    if (!alone.ok || !buffed.ok) throw new Error('search failed')
    expect(buffed.builds.map((b) => b.display.critDmg)).toEqual(alone.builds.map((b) => b.display.critDmg + 25))
  })

  it('leaves out builds over a maximum stat', () => {
    const free = optimizeDiscs(makeRequest({ sortBy: 'critDmg' }))
    if (!free.ok) throw new Error(free.reason)
    const cap = free.builds[0].display.critRate - 0.1
    const request = makeRequest({ sortBy: 'critDmg', maxStats: { critRate: cap } })
    const outcome = optimizeDiscs(request)
    if (!outcome.ok) throw new Error(outcome.reason)

    const expected = bruteForce(request).filter((r) => r.stats.critRate <= cap).slice(0, 10).map((r) => r.display.critDmg)
    expect(outcome.builds.map((b) => b.display.critDmg)).toEqual(expected)
    expect(outcome.builds.every((b) => b.display.critRate <= cap)).toBe(true)
  })

  it('returns builds in slot order with stats identical to the calculator', () => {
    const request = makeRequest({
      conditions: { ...statScreenConditions(), onField: true, inEtherVeil: false, veilTriggered: false, freezeOrShatter: false, quickAssist: false },
    })
    const outcome = optimizeDiscs(request)
    if (!outcome.ok) throw new Error(outcome.reason)

    for (const build of outcome.builds) {
      expect(build.discs.map((d) => d.slot)).toEqual([1, 2, 3, 4, 5, 6])
      expect(build.display).toEqual(toDisplayStats(computeStats({ ...request, discs: build.discs }).stats))
    }
  })

  it('applies set bonuses the same way as the calculator, including conditional 4-pieces', () => {
    const request = makeRequest({
      sortBy: 'critRate',
      conditions: { ...statScreenConditions(), onField: true, inEtherVeil: true, veilTriggered: true, freezeOrShatter: false, quickAssist: false },
    })
    const outcome = optimizeDiscs(request)
    if (!outcome.ok) throw new Error(outcome.reason)

    // Anby's own build (Shadow Harmony 4pc + Woodpecker 2pc) is among the combinations
    expect(outcome.builds[0].display.critRate).toBe(bruteForce(request)[0].display.critRate)
  })

  it('only keeps builds with the required 4-piece and 2-piece sets', () => {
    const filters = { mainStats: {}, excludeEquippedByOthers: false, fourPieceSet: 'shadow-harmony', twoPieceSet: 'woodpecker-electro' }
    const request = makeRequest({ filters })
    const outcome = optimizeDiscs(request)
    if (!outcome.ok) throw new Error(outcome.reason)

    const expected = bruteForce(request, (combo) => setCount(combo, 'shadow-harmony') >= 4 && setCount(combo, 'woodpecker-electro') >= 2)
    expect(outcome.builds.length).toBeGreaterThan(0)
    for (const build of outcome.builds) {
      expect(setCount(build.discs, 'shadow-harmony')).toBeGreaterThanOrEqual(4)
      expect(setCount(build.discs, 'woodpecker-electro')).toBeGreaterThanOrEqual(2)
    }
    expect(outcome.builds[0].display.critDmg).toBe(expected[0].display.critDmg)
  })

  it('returns nothing when a required set has no discs', () => {
    const outcome = optimizeDiscs(makeRequest({ filters: { mainStats: {}, excludeEquippedByOthers: false, fourPieceSet: 'swing-jazz' } }))
    expect(outcome).toEqual({ ok: true, builds: [], combinations: 729, visited: 0, truncated: false })
  })

  it('filters main stats for slots 4 to 6', () => {
    const outcome = optimizeDiscs(makeRequest({ filters: { mainStats: { 4: ['CRIT Rate'], 6: ['ATK%'] }, excludeEquippedByOthers: false } }))
    if (!outcome.ok) throw new Error(outcome.reason)

    for (const build of outcome.builds) {
      expect(build.discs[3].main.stat).toBe('CRIT Rate')
      expect(build.discs[5].main.stat).toBe('ATK%')
    }
  })

  it('drops builds below the minimum stats', () => {
    const request = makeRequest({ sortBy: 'atk', minStats: { critRate: 60 } })
    const outcome = optimizeDiscs(request)
    if (!outcome.ok) throw new Error(outcome.reason)

    const expected = bruteForce(request, (_, stats) => stats.critRate >= 60)
    expect(outcome.builds.every((b) => b.display.critRate >= 60)).toBe(true)
    expect(outcome.builds[0].display.atk).toBe(expected[0].display.atk)
  })

  it('can leave out discs other agents are wearing', () => {
    // Anby's discs in the fixture have no owner, Miyabi's and Yixuan's do
    const request = makeRequest({ agent: MIYABI, wEngine: HAILSTORM_SHRINE, filters: { mainStats: {}, excludeEquippedByOthers: true } })
    const pools = filterPools(request)

    expect(pools.flat().every((disc) => !disc.equippedBy || disc.equippedBy === MIYABI.id)).toBe(true)
    expect(pools.flat().some((disc) => disc.equippedBy === MIYABI.id)).toBe(true)
  })

  it('explains empty slots', () => {
    expect(optimizeDiscs(makeRequest({ filters: { mainStats: { 5: ['Energy Regen'] }, excludeEquippedByOthers: false } }))).toEqual({
      ok: false,
      reason: 'No discs left for slot 5 with these filters',
    })
  })
})

// Made-up discs from sets whose bonuses matter, so every mix of 4-pieces, 2-pieces and free slots comes up
function randomDiscs(seed: number, perSlot: number, setIds: string[]): Disc[] {
  const random = seededRandom(seed)
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]
  const subs = [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG, ZzzStats.ATK_P, ZzzStats.ATK, ZzzStats.PEN, ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.HP_P]
  return ([1, 2, 3, 4, 5, 6] as const).flatMap((slot) =>
    Array.from({ length: perSlot }, (_, i): Disc => {
      const stat = slot <= 3 ? FIXED_MAIN_STAT_BY_SLOT[slot]! : pick(MAIN_STATS_BY_SLOT[slot as MainStatSlot])
      const setId = pick(setIds)
      return {
        id: `${slot}-${i}`,
        slot,
        setId,
        setName: setId,
        rarity: 'S',
        level: 15,
        main: { stat, value: sMainValue(stat, 15)! },
        substats: subs.filter((sub) => sub !== stat).sort(() => random() - 0.5).slice(0, 4).map((sub) => ({ stat: sub, rolls: 1 + Math.floor(random() * 4) })),
        locked: false,
      }
    })
  )
}

describe('optimizeDiscs against checking every combination, on random discs', () => {
  const conditions = { ...statScreenConditions(), onField: true, inEtherVeil: true, veilTriggered: true, freezeOrShatter: true, quickAssist: false }
  const damage = { multiplier: 1000, anomalyMultiplier: 800, agentLevel: 60, enemy: { ...DEFAULT_ENEMY, def: 900 }, debuffs: NO_DEBUFFS }
  const sets = ['branch-blade-song', 'woodpecker-electro', 'puffer-electro', 'swing-jazz', 'chaos-jazz']
  const cases: [string, Partial<OptimizerRequest>][] = [
    ['damage', { sortBy: 'damage', damage }],
    ['a stat with tie-breakers', { sortBy: 'critRate', thenBy: ['atk', 'critDmg'] }],
    ['a required 4-piece', { sortBy: 'damage', damage, filters: { mainStats: {}, excludeEquippedByOthers: false, fourPieceSet: 'woodpecker-electro' } }],
    ['a required 2-piece', { sortBy: 'damage', damage, filters: { mainStats: {}, excludeEquippedByOthers: false, twoPieceSet: 'branch-blade-song' } }],
    ['stat limits', { sortBy: 'damage', damage, minStats: { anomalyProficiency: 270 }, maxStats: { critRate: 60 } }],
    ['a threshold from a teammate', {
      sortBy: 'damage',
      damage,
      teamEffects: [
        { stat: ZzzStats.ATK_P, value: 40, source: 'Test', confidence: 'unverified', minStat: { stat: 'critRate', atLeast: 55 } },
        { stat: ZzzStats.CRIT_DMG, value: 0, source: 'Test', confidence: 'unverified', fromStat: { stat: 'anomalyProficiency', above: 250, per: 1, max: 60 } },
      ],
    }],
  ]

  for (const [name, overrides] of cases) {
    it(name, () => {
      for (const seed of [1, 2, 3]) {
        const request = makeRequest({ agent: MIYABI, wEngine: HAILSTORM_SHRINE, conditions, discs: randomDiscs(seed, 5, sets), limit: 5, ...overrides })
        const { fourPieceSet, twoPieceSet } = request.filters
        const keys = [request.sortBy, ...(request.thenBy ?? [])]
        const expected = allCombinations(filterPools(request))
          .filter((combo) => (!fourPieceSet || setCount(combo, fourPieceSet) >= 4) && (!twoPieceSet || setCount(combo, twoPieceSet) >= 2))
          .map((combo) => computeStats({ ...request, discs: combo }).stats)
          .filter((stats) =>
            Object.entries(request.minStats).every(([key, min]) => stats[key as keyof FinalStats] >= min)
            && Object.entries(request.maxStats ?? {}).every(([key, max]) => stats[key as keyof FinalStats] <= max)
          )
          .map((stats) => keys.map((key) => Math.round((key === 'damage' ? rotationDamage(stats, damage) : stats[key]) * 1e6) / 1e6))
          .sort((a, b) => compareValues(b, a))
          .slice(0, 5)
        const found = (outcome: OptimizerOutcome) => {
          if (!outcome.ok) throw new Error(outcome.reason)
          expect(outcome.truncated).toBe(false)
          return outcome.builds.map(({ discs: worn }) => {
            const { stats } = computeStats({ ...request, discs: worn })
            return keys.map((key) => expect.closeTo(key === 'damage' ? rotationDamage(stats, damage) : stats[key], 5))
          })
        }
        expect(expected).toEqual(found(optimizeDiscs(request)))
        // Split across workers
        const parts = [0, 1, 2].map((index) => optimizeDiscs({ ...request, partition: { index, count: 3 } }))
        expect(expected).toEqual(found(mergeDiscOutcomes(parts, request)))
      }
    }, 30_000)
  }
})
