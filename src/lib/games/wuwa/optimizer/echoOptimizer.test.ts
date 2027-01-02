import { resolveWuwaCombat } from 'lib/games/wuwa/damage/combatEffects'
import {
  DEFAULT_ENEMY,
  defaultRotation,
} from 'lib/games/wuwa/damage/damage'
import { SUBSTAT_TIERS } from 'lib/games/wuwa/echoStats'
import {
  costPatterns,
  countLoadouts,
  type EchoFilters,
  type EchoTarget,
  filterPool,
  mergeEchoOutcomes,
  optimizeEchoes,
  scoreStats,
  withFullSets,
} from 'lib/games/wuwa/optimizer/echoOptimizer'
import {
  type Bonus,
  computeWuwaStats,
  type ShownStat,
  type WuwaStats,
} from 'lib/games/wuwa/stats/computeStats'
import type {
  CharacterState,
  Cost,
  Echo,
  StatKey,
  SubstatKey,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const hsin: CharacterState = {
  charId: 'hsin',
  level: 90,
  sequence: 0,
  weaponId: 'blooming-jadehaven',
  weaponLevel: 90,
  refinement: 1,
  minorFortes: true,
  echoIds: ['echo-0', 'echo-1'],
}

const MAINS: Record<Cost, StatKey[]> = {
  4: ['critRate', 'critDmg', 'atkPct'],
  3: ['electroDmg', 'atkPct', 'energyRegen'],
  1: ['atkPct', 'hpPct'],
}
const SUBS: SubstatKey[] = ['critRate', 'critDmg', 'atkPct', 'energyRegen', 'atkFlat', 'skillDmg', 'hpPct', 'defFlat']
const SETS = ['heart-of-sworn-vigil', 'void-thunder', 'lingering-tunes', 'moonlit-clouds']
const DEFS = ['a', 'b', 'c']

// A small made-up inventory, the same every run
function inventory(counts: Record<Cost, number>): Echo[] {
  let seed = 11
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]
  let n = 0
  return ([4, 3, 1] as Cost[]).flatMap((cost) =>
    Array.from({ length: counts[cost] }, () => ({
      id: `echo-${n++}`,
      defId: `${cost}-${pick(DEFS)}`,
      cost,
      setId: pick(SETS),
      mainStat: pick(MAINS[cost]),
      level: 25,
      substats: SUBS.filter(() => random() < 0.6).slice(0, 5).map((stat) => ({ stat, value: pick(SUBSTAT_TIERS[stat]) })),
    }))
  )
}

// Every loadout with no room for another echo, scored the slow way
function bruteForce(
  echoes: Echo[],
  target: EchoTarget,
  minStats: Partial<Record<ShownStat, number>>,
  filters: EchoFilters,
  maxStats: Partial<Record<ShownStat, number>> = {},
  fullSetBonus?: Record<string, Bonus>,
  teamBonus: Bonus = {},
): number[] {
  // With a maximum, a loadout with room left can be the better one
  const anySize = Object.keys(maxStats).length > 0
  const scores: number[] = []
  const walk = (start: number, chosen: Echo[], cost: number) => {
    const roomLeft = chosen.length < 5 && echoes.some((e) => !chosen.includes(e) && cost + e.cost <= 12)
    if ((anySize || !roomLeft) && chosen.length > 0) {
      const distinct = (setId: string) => new Set(chosen.filter((e) => e.setId === setId).map((e) => e.defId)).size
      if (filters.fullSet && distinct(filters.fullSet) < 5) return
      if (filters.twoPieceSets.some((id) => distinct(id) < 2)) return
      const { stats } = computeWuwaStats(hsin, chosen, withFullSets(teamBonus, chosen, fullSetBonus))
      const fails = Object.entries(minStats).some(([stat, min]) => stats[stat as ShownStat] < min)
        || Object.entries(maxStats).some(([stat, max]) => stats[stat as ShownStat] > max)
      if (!fails) scores.push(scoreStats(stats, target))
    }
    for (let i = start; i < echoes.length; i++) {
      if (chosen.length < 5 && cost + echoes[i].cost <= 12) walk(i + 1, [...chosen, echoes[i]], cost + echoes[i].cost)
    }
  }
  walk(0, [], 0)
  return scores.sort((a, b) => b - a)
}

const noFilters: EchoFilters = { mainStats: {}, twoPieceSets: [], excludeEquippedByOthers: false }

describe('optimizeEchoes', () => {
  const echoes = inventory({ 4: 5, 3: 7, 1: 8 })
  const cases: [string, EchoTarget, Partial<Record<ShownStat, number>>, EchoFilters][] = [
    ['ATK', { kind: 'stat', stat: 'atk' }, {}, noFilters],
    ['Crit Value', { kind: 'critValue' }, {}, noFilters],
    ['average ATK hit with skill DMG and 120% Energy Regen', { kind: 'averageHit', stat: 'atk', bonus: 'skillDmg' }, { energyRegen: 120 }, noFilters],
    [
      'rotation damage with basic, heavy, skill and liberation hits',
      {
        kind: 'damage',
        setup: {
          charId: 'hsin',
          characterLevel: 90,
          rotation: {
            ...defaultRotation('hsin'),
            counts: { ...defaultRotation('hsin').counts, 'normal:Basic Attack - Answering Form Stage 1 DMG': 3, 'normal:Heavy Attack - Answering Form DMG': 2 },
            // An off-element Echo Skill (no element DMG Bonus) and DMG Amplified for Liberation hits
            echo: { id: 'nightmare-inferno-rider', counts: { '0': 1, '3': 1 } },
          },
          enemy: { ...DEFAULT_ENEMY, defIgnore: 18, resShred: 10 },
          element: 'electroDmg',
          amplify: { liberation: 30 },
        },
      },
      {},
      noFilters,
    ],
    ['Element DMG with 2+2 sets', { kind: 'stat', stat: 'elementDmg' }, {}, { ...noFilters, twoPieceSets: ['void-thunder', 'lingering-tunes'] }],
  ]

  for (const [name, target, minStats, filters] of cases) {
    it(`finds the same top 5 when split across workers: ${name}`, () => {
      const request = { character: hsin, characters: [hsin], echoes, filters, minStats, target, limit: 5 }
      const whole = optimizeEchoes(request)
      if (!whole.ok) throw new Error(whole.reason)
      for (const count of [3, 4]) {
        const parts = Array.from({ length: count }, (_, index) => optimizeEchoes({ ...request, partition: { index, count } }))
        const merged = mergeEchoOutcomes(parts, 5)
        if (!merged.ok) throw new Error(merged.reason)
        expect(merged.builds.map((b) => b.score)).toEqual(whole.builds.map((b) => expect.closeTo(b.score, 6)))
      }
    })
  }

  for (const [name, target, minStats, filters] of cases) {
    it(`finds the same top 5 as trying every loadout: ${name}`, () => {
      const outcome = optimizeEchoes({ character: hsin, characters: [hsin], echoes, filters, minStats, target, limit: 5 })
      if (!outcome.ok) throw new Error(outcome.reason)
      const expected = bruteForce(echoes, target, minStats, filters).slice(0, 5)
      if (target.kind === 'damage') expect(expected[0]).toBeGreaterThan(0)

      expect(outcome.truncated).toBe(false)
      expect(outcome.builds.map((b) => b.score)).toEqual(expected.map((score) => expect.closeTo(score, 6)))
      expect(outcome.builds.every((b) => b.echoes.reduce((sum, e) => sum + e.cost, 0) <= 12 && b.echoes.length <= 5)).toBe(true)
    })
  }

  // A maximum just under what the best loadout has, so it has to change the results
  const capCases: [string, EchoTarget, ShownStat][] = [
    ['Crit Value with a Crit Rate maximum', { kind: 'critValue' }, 'critRate'],
    ['ATK with an Energy Regen maximum', { kind: 'stat', stat: 'atk' }, 'energyRegen'],
  ]
  for (const [name, target, capped] of capCases) {
    it(`finds the same top 5 as trying every loadout: ${name}`, () => {
      const request = { character: hsin, characters: [hsin], echoes, filters: noFilters, minStats: {}, target }
      const free = optimizeEchoes({ ...request, limit: 1 })
      if (!free.ok) throw new Error(free.reason)
      const maxStats = { [capped]: free.builds[0].stats[capped] - 0.1 }
      const outcome = optimizeEchoes({ ...request, maxStats, limit: 5 })
      if (!outcome.ok) throw new Error(outcome.reason)
      const expected = bruteForce(echoes, target, {}, noFilters, maxStats).slice(0, 5)

      expect(expected.length).toBeGreaterThan(0)
      expect(outcome.truncated).toBe(false)
      expect(outcome.builds.map((b) => b.score)).toEqual(expected.map((score) => expect.closeTo(score, 6)))
      expect(outcome.builds.every((b) => b.stats[capped] <= maxStats[capped])).toBe(true)
    })
  }

  // Crit Rate past 100% as Crit DMG, single-line DEF ignore, extra hits and a share of Basic Attack DMG again
  for (const charId of ['augusta', 'rebecca', 'changli', 'jingran']) {
    it(`matches every loadout with ${charId}'s Sequences`, () => {
      const kit = resolveWuwaCombat(charId, 6, {})
      const target: EchoTarget = {
        kind: 'damage',
        setup: { ...kit, charId, characterLevel: 90, rotation: defaultRotation(charId), enemy: DEFAULT_ENEMY, baseAtk: 1000 },
      }
      const teamBonus: Bonus = { critRate: 75, basicDmg: 40 }
      const outcome = optimizeEchoes({ character: hsin, characters: [hsin], echoes, filters: noFilters, minStats: {}, target, limit: 5, teamBonus })
      if (!outcome.ok) throw new Error(outcome.reason)
      const expected = bruteForce(echoes, target, {}, noFilters, {}, undefined, teamBonus).slice(0, 5)
      expect(outcome.builds.map((b) => b.score / expected[0])).toEqual(expected.map((score) => expect.closeTo(score / expected[0], 9)))
    })
  }

  it('adds a full-set bonus only to loadouts completing the set with different echoes, and still matches every loadout', () => {
    const fullSetBonus = { 'void-thunder': { electroDmg: 30 }, 'heart-of-sworn-vigil': { critRate: 15, electroDmg: 22.5 } }
    const target: EchoTarget = { kind: 'stat', stat: 'elementDmg' }
    const outcome = optimizeEchoes({ character: hsin, characters: [hsin], echoes, filters: noFilters, minStats: {}, target, limit: 5, fullSetBonus })
    if (!outcome.ok) throw new Error(outcome.reason)
    const expected = bruteForce(echoes, target, {}, noFilters, {}, fullSetBonus).slice(0, 5)
    expect(outcome.builds.map((b) => b.score)).toEqual(expected.map((score) => expect.closeTo(score, 6)))

    // Five Void Thunder echoes, two of them the same echo: 4 different, so no full-set bonus
    const echo = (id: string, defId: string, cost: Cost): Echo => ({ id, defId, cost, setId: 'void-thunder', mainStat: 'atkPct', level: 25, substats: [] })
    const four = [echo('a', 'x', 4), echo('b', 'y', 3), echo('c', 'y', 3), echo('d', 'z', 1), echo('e', 'w', 1)]
    expect(withFullSets({ atkPct: 5 }, four, fullSetBonus)).toEqual({ atkPct: 5 })
    const five = [...four.slice(0, 2), echo('c', 'v', 3), ...four.slice(3)]
    expect(withFullSets({ atkPct: 5 }, five, fullSetBonus)).toEqual({ atkPct: 5, electroDmg: 30 })
  })

  it('counts Tune Break Boost from a full set', () => {
    const fullSetBonus = { 'void-thunder': { tuneBreakBoost: 60 } }
    const setup = { charId: 'luuk-herssen', characterLevel: 90, rotation: defaultRotation('luuk-herssen'), enemy: DEFAULT_ENEMY }
    const target: EchoTarget = { kind: 'damage', setup: { ...setup, tuneStrain: 3, amplifyPerBoost: [{ per: 0.5, max: 30 }] } }
    const outcome = optimizeEchoes({ character: hsin, characters: [hsin], echoes, filters: noFilters, minStats: {}, target, limit: 5, fullSetBonus })
    if (!outcome.ok) throw new Error(outcome.reason)
    const expected = bruteForce(echoes, target, {}, noFilters, {}, fullSetBonus).slice(0, 5)
    expected.forEach((score, i) => expect(outcome.builds[i].score).toBeCloseTo(score, 4))
  })

  it('counts loadouts the same as listing them', () => {
    const small = inventory({ 4: 3, 3: 4, 1: 4 })
    let listed = 0
    const walk = (start: number, chosen: Echo[], cost: number) => {
      const roomLeft = chosen.length < 5 && small.some((e) => !chosen.includes(e) && cost + e.cost <= 12)
      if (!roomLeft && chosen.length > 0) listed++
      for (let i = start; i < small.length; i++) {
        if (chosen.length < 5 && cost + small[i].cost <= 12) walk(i + 1, [...chosen, small[i]], cost + small[i].cost)
      }
    }
    walk(0, [], 0)
    expect(countLoadouts(small)).toBe(listed)
  })

  it('lists cost patterns with no room for another echo', () => {
    const patterns = costPatterns([9, 9, 9]).map((p) => p.join(''))
    expect(patterns).toEqual(expect.arrayContaining(['122', '211', '300', '040', '014', '005']))
    expect(patterns).not.toContain('120')
    // Without 1-cost echoes, 4-3-3 has no room left
    expect(costPatterns([9, 9, 0]).map((p) => p.join(''))).toContain('120')
  })

  it('compares with the current echoes and leaves out ones others wear', () => {
    const other: CharacterState = { ...hsin, charId: 'someone', echoIds: echoes.filter((e) => e.cost === 1).map((e) => e.id) }
    const request = { character: hsin, characters: [hsin, other], echoes, minStats: {}, target: { kind: 'critValue' } as const, limit: 3 }
    const outcome = optimizeEchoes({ ...request, filters: { ...noFilters, excludeEquippedByOthers: true } })
    if (!outcome.ok) throw new Error(outcome.reason)

    expect(outcome.current?.echoes.map((e) => e.id)).toEqual(['echo-0', 'echo-1'])
    expect(outcome.builds.every((b) => b.echoes.every((e) => e.cost !== 1))).toBe(true)
  })

  it('the priority filter leaves out only echoes worn by Resonators ranked above', () => {
    const above: CharacterState = { ...hsin, charId: 'above', echoIds: echoes.filter((e) => e.cost === 1).map((e) => e.id) }
    const below: CharacterState = { ...hsin, charId: 'below', echoIds: echoes.filter((e) => e.cost === 3).map((e) => e.id) }
    const pool = filterPool({ character: hsin, characters: [hsin, above, below], echoes, filters: { ...noFilters, excludeOwners: ['above'] } })
    expect(pool.some((e) => e.cost === 1)).toBe(false)
    expect(pool.some((e) => e.cost === 3)).toBe(true)
  })

  it('explains sets that cannot fit', () => {
    const outcome = optimizeEchoes({
      character: hsin,
      characters: [hsin],
      echoes,
      filters: { ...noFilters, fullSet: 'void-thunder', twoPieceSets: ['lingering-tunes'] },
      minStats: {},
      target: { kind: 'critValue' },
      limit: 3,
    })
    expect(outcome).toEqual({ ok: false, reason: 'Those sets need 7 echoes, a loadout holds 5' })
  })
})

describe('the main echo', () => {
  const setup = { charId: 'hsin', characterLevel: 90, rotation: defaultRotation('hsin'), enemy: DEFAULT_ENEMY, element: 'electroDmg' as const }
  const echo = (id: string, cost: Cost, change: Partial<Echo> = {}): Echo => ({
    id,
    defId: id,
    cost,
    setId: 'none',
    mainStat: 'atkPct',
    level: 25,
    substats: [],
    ...change,
  })
  const search = (echoes: Echo[], change: Partial<Parameters<typeof optimizeEchoes>[0]> = {}) => {
    const outcome = optimizeEchoes({
      character: { ...hsin, echoIds: [] },
      characters: [],
      echoes,
      filters: noFilters,
      minStats: {},
      target: { kind: 'damage', setup },
      limit: 3,
      ...change,
    })
    if (!outcome.ok) throw new Error(outcome.reason)
    return outcome
  }
  const gives = (stats: Bonus) => ({ stats, echoDmg: 0, coordinatedDmg: 0 })
  const rest = [echo('c', 3), echo('d', 3), echo('e', 1), echo('f', 1)]

  it('is the one that does the most, from any cost, and comes first', () => {
    const echoes = [echo('a', 4), ...rest]
    const plain = search(echoes)
    const better = search(echoes, { mainEchoes: { a: gives({ electroDmg: 5 }), d: gives({ electroDmg: 12 }) } })
    expect(better.builds[0].echoes.map((e) => e.id)).toEqual(['d', 'a', 'c', 'e', 'f'])
    // One main echo, not both
    expect(better.builds[0].stats.elementDmg - plain.builds[0].stats.elementDmg).toBeCloseTo(12)
  })

  it('never counts for a loadout without it', () => {
    // Worn now, and much weaker than the other 4-cost echo
    const weak = echo('weak', 4, { mainStat: 'defPct' })
    const outcome = search([weak, echo('strong', 4, { mainStat: 'critDmg' }), ...rest], {
      character: { ...hsin, echoIds: ['weak', 'c', 'd', 'e', 'f'] },
      // No room for both
      mainEchoes: { weak: gives({ electroDmg: 1 }) },
    })
    const without = outcome.builds.find((build) => !build.echoes.some((e) => e.id === 'weak'))!
    expect(without.stats.elementDmg).toBeCloseTo(outcome.current!.stats.elementDmg - 1)
  })

  it('stays the worn one among equally good ones', () => {
    const outcome = search([echo('a', 4), ...rest], { character: { ...hsin, echoIds: ['d', null, null, null, null] }, mainEchoes: {} })
    expect(outcome.builds[0].echoes[0].id).toBe('d')
  })
})

it('keeps the echo with more Energy Regen when only a set makes it count', () => {
  const echoes = Array.from({ length: 30 }, (_, i): Echo => ({
    id: `e${i}`,
    defId: `d${i % 5}`,
    cost: 1,
    setId: 'x',
    mainStat: 'atkPct',
    level: 25,
    // The one with the most comes last, after enough equals to drop it
    substats: i >= 25 ? [{ stat: 'energyRegen', value: 12.4 }] : [],
  }))
  const setId = 'vow-for-tomorrow'
  const outcome = optimizeEchoes({
    character: { ...hsin, echoIds: [] },
    characters: [],
    echoes: echoes.map((echo) => ({ ...echo, setId })),
    filters: noFilters,
    minStats: {},
    target: { kind: 'damage', setup: { charId: 'hsin', characterLevel: 90, rotation: defaultRotation('hsin'), enemy: DEFAULT_ENEMY, element: 'electroDmg' } },
    fullSetBonus: { [setId]: { dmgFromEr: 100 } },
    limit: 1,
  })
  expect(outcome.ok && outcome.builds[0].echoes.every((echo) => echo.substats.length === 1)).toBe(true)
})
