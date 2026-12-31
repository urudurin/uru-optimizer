import { benchmarkVariants } from 'lib/games/shared/benchmarkVariants'
import {
  benchmarkBuilds,
  damageScore,
  type DamageScoreInput,
  SET_MARGIN,
  simulateBuild,
  simulateRolls,
} from 'lib/games/shared/damageScore'
import { calculateScorePercent } from 'lib/scoring/scoreScales'
import {
  describe,
  expect,
  it,
} from 'vitest'

// A toy build: damage = atk x (1 + cr x cd), one useless stat, a roll is 1 of anything (0.8 on average)
function toyInput(actual: Record<string, number>, mains: string[] = []): DamageScoreInput {
  return {
    stats: ['atk', 'cr', 'cd', 'hp'],
    roll: (_stat, kind) => (kind === 'max' ? 1 : 0.8),
    actual,
    mains,
    score: (extra) => {
      const total = (stat: string) => (actual[stat] ?? 0) + (extra[stat] ?? 0)
      return (10 + total('atk')) * (1 + 0.05 * total('cr') * 0.1 * total('cd'))
    },
  }
}

const params = {
  benchmark: { goal: 20, free: 2, maxPerSub: 8, deductionPerMain: 2, pieceSubstats: 0 },
  perfect: { goal: 24, free: 0, maxPerSub: 10, deductionPerMain: 2, pieceSubstats: 0 },
}

describe('calculateScorePercent (HSR)', () => {
  it('maps baseline, benchmark and perfection to 0, 1 and 2', () => {
    expect(calculateScorePercent(10, 10, 20, 40)).toBe(0)
    expect(calculateScorePercent(15, 10, 20, 40)).toBe(0.5)
    expect(calculateScorePercent(20, 10, 20, 40)).toBe(1)
    expect(calculateScorePercent(30, 10, 20, 40)).toBe(1.5)
  })
})

describe('simulateBuild', () => {
  it('gives every substat its free rolls and places the rest where they add the most, within the caps', () => {
    const input = toyInput({})
    const damage = simulateBuild(input, params.benchmark, 'average')
    expect(damage).toBeGreaterThan(input.score({ atk: 1.6, cr: 1.6, cd: 1.6, hp: 1.6 }))
    // The 12 placed rolls all go to useful stats (hp keeps its 2 free ones), 18 in all, none over its cap of 8
    let best = 0
    for (let atk = 2; atk <= 8; atk++) {
      for (let cr = 2; cr <= 8; cr++) {
        const cd = 18 - atk - cr
        if (cd < 2 || cd > 8) continue
        best = Math.max(best, input.score({ atk: atk * 0.8, cr: cr * 0.8, cd: cd * 0.8, hp: 1.6 }))
      }
    }
    expect(damage).toBeCloseTo(best, 6)
  })

  it('takes rolls off a substat for each piece with it as the main stat', () => {
    const free = simulateBuild(toyInput({}), params.benchmark, 'average')
    const capped = simulateBuild(toyInput({}, ['cr', 'cr', 'cr']), params.benchmark, 'average')
    expect(capped).toBeLessThan(free)
  })
})

describe('real pieces', () => {
  it('needs enough different substats for every piece', () => {
    // Three pieces of two different substats: six slots. Alone, crits would take every roll they can
    const input = toyInput({}, ['x', 'x', 'x'])
    const rolls =
      simulateRolls({ ...input, score: (extra) => extra.cr ?? 0 }, { goal: 9, free: 0, maxPerSub: 18, deductionPerMain: 6, pieceSubstats: 2 }, 'max').rolls
    // 3 slots are filled by the wanted stat, the other 3 rolls have to go elsewhere
    expect(rolls.cr).toBe(6)
  })
})

describe('damageScore', () => {
  it('puts a benchmark-like build near 100% and an empty one at 0%', () => {
    const empty = damageScore(toyInput({}), params)!
    expect(empty.percent).toBeCloseTo(0, 0)
    const strong = damageScore(toyInput({ atk: 6, cr: 6, cd: 6, hp: 1.6 }), params)!
    expect(strong.percent).toBeGreaterThan(95)
    expect(strong.benchmark).toBeGreaterThan(strong.baseline)
    expect(strong.perfect).toBeGreaterThan(strong.benchmark)
    // The plain damage share, one decimal
    expect(strong.ofBenchmark).toBeCloseTo(Math.round((strong.damage / strong.benchmark) * 1000) / 10, 6)
    expect(empty.ofBenchmark).toBeLessThan(100)
  })

  it('reuses the result while the build and its setup are unchanged', () => {
    let calls = 0
    const input = toyInput({ atk: 4, cr: 3, cd: 5, hp: 2 })
    const counted = { ...input, score: (extra: Record<string, number>) => (calls++, input.score(extra)) }
    const first = damageScore(counted, params)
    const full = calls
    calls = 0
    expect(damageScore(counted, params)).toBe(first)
    // The damage and one probe per substat
    expect(calls).toBe(1 + input.stats.length)
    expect(full).toBeGreaterThan(calls)
  })

  it('is never below 0%, whatever the main stats', () => {
    const better: DamageScoreInput = { ...toyInput({}), score: (extra) => 2 * toyInput({}).score(extra) }
    expect(damageScore(toyInput({}), params, [better])).toMatchObject({ percent: 0, rating: '?' })
  })

  it('has no score without damage', () => {
    expect(damageScore({ ...toyInput({}), score: () => 0 }, params)).toBeUndefined()
  })
})

describe('benchmark variants (sets and mains the benchmark may have)', () => {
  it('compares the build with the best variant\'s benchmark and shows where its rolls went', () => {
    const build = toyInput({ atk: 4, cr: 4, cd: 4 })
    // A variant whose mains give +5 ATK on top: its benchmark is higher, so the same build grades lower against it
    const better: DamageScoreInput = { ...toyInput({ atk: 4, cr: 4, cd: 4 }, ['atk']), score: (extra) => build.score({ ...extra, atk: (extra.atk ?? 0) + 5 }) }
    const own = damageScore(build, params)!
    const withVariants = damageScore(build, params, [toyInput({ atk: 4, cr: 4, cd: 4 }, ['hp']), better])!
    expect(withVariants.damage).toBe(own.damage)
    expect(withVariants.benchmark).toBeGreaterThan(own.benchmark)
    expect(withVariants.percent).toBeLessThan(own.percent)
    expect(withVariants.benchmarkMains).toEqual(['atk'])

    const builds = benchmarkBuilds(build, params, [toyInput({ atk: 4, cr: 4, cd: 4 }, ['hp']), better])
    expect(builds.variant).toBe(1)
    expect(builds.benchmark.score).toBeCloseTo(withVariants.benchmark, 6)
    expect(builds.perfect.score).toBeCloseTo(withVariants.perfect, 6)
    expect(Object.values(builds.benchmark.rolls).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(params.benchmark.goal)
    expect(builds.baseline.rolls).toEqual({ atk: 0, cr: 0, cd: 0, hp: 0 })
  })

  it('keeps the first set option unless another one is clearly better', () => {
    const build = toyInput({ atk: 4, cr: 4, cd: 4 })
    // The same build with everything it does multiplied
    const option = (sets: string, times: number): DamageScoreInput => ({ ...build, sets, score: (extra) => build.score(extra) * times })
    const chosen = (variants: DamageScoreInput[], setMargin?: number) => benchmarkBuilds(build, { ...params, setMargin }, variants).variant
    const close = [option('first', 1), option('second', 1 + SET_MARGIN * 0.8)]
    expect(chosen(close)).toBe(1)
    expect(chosen(close, SET_MARGIN)).toBe(0)
    expect(chosen([option('first', 1), option('second', 1 + SET_MARGIN * 1.2)], SET_MARGIN)).toBe(1)
    // Of the same set, the best main stats, however close
    expect(chosen([option('first', 1), option('first', 1.01), option('second', 1.04)], SET_MARGIN)).toBe(1)
    // A set with more ways to build it doesn't crowd out the first one
    const many = Array.from({ length: 30 }, (_, i) => option('second', 1.02 + i / 10000))
    expect(chosen([option('first', 1), ...many], SET_MARGIN)).toBe(0)
  })

  it('tries every set option, the wearer\'s own sets and every main stat, never just the wearer\'s', () => {
    type Piece = { slot: string, main: string, set: string }
    const pieces: Piece[] = ['a', 'b', 'c', 'd', 'e'].map((slot) => ({ slot, main: 'x', set: 'own' }))
    const ops = {
      slotOf: (p: Piece) => p.slot,
      legalMains: (slot: string) => (slot === 'e' ? ['e1', 'e2'] : [`${slot}1`]),
      withMain: (p: Piece, stat: string) => (stat === 'bad' ? undefined : { ...p, main: stat }),
      withSet: (p: Piece, set: string) => ({ ...p, set }),
      setPattern: (option: string[]) => (option.length === 1 ? [4] : [2, 2]),
      fallbackSets: [['F']],
    }
    const show = (variant: Piece[]) => variant.map((p) => `${p.set}:${p.main}`).join(' ')
    // Nothing curated: legal mains, and the fallback set or the worn ones
    expect(benchmarkVariants(pieces, { parts: {} }, ops).map(show)).toEqual([
      'F:a1 F:b1 F:c1 F:d1 own:e1',
      'F:a1 F:b1 F:c1 F:d1 own:e2',
      'own:a1 own:b1 own:c1 own:d1 own:e1',
      'own:a1 own:b1 own:c1 own:d1 own:e2',
    ])
    const parts = { c: ['m1', 'bad'], d: ['m2', 'm3'], e: ['m4'] }
    const variants = benchmarkVariants(pieces, { parts: {}, simulation: { teammates: [], rotation: {}, sets: [['A'], ['B', 'C']], parts, substats: [] } }, ops)
    // Three set options (the last the worn sets) and two choices for slot d; a main stat the slot can't have is skipped
    expect(variants).toHaveLength(6)
    expect(show(variants[1])).toBe('A:a1 A:b1 A:m1 A:m3 own:m4')
    expect(show(variants[2])).toBe('B:a1 B:b1 C:m1 C:m2 own:m4')
  })

  it('gives pieces of the same slot different main stats too', () => {
    const pieces = ['3', '3'].map((slot) => ({ slot, main: 'x' }))
    const variants = benchmarkVariants(pieces, { parts: { 3: ['p', 'q'] } }, {
      slotOf: (p) => p.slot,
      legalMains: () => [],
      withMain: (p, stat) => ({ ...p, main: stat }),
      withSet: (p) => p,
      setPattern: () => [],
      fallbackSets: [],
    })
    expect(variants.map((v) => v.map((p) => p.main).join(''))).toEqual(['pp', 'pq', 'qq'])
  })
})
