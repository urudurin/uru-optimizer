import type { CombatSetup } from 'lib/games/genshin/damage/combatEffects'
import {
  mergeArtifactOutcomes,
  optimizeAnySet,
  optimizeArtifacts,
  type OptimizerFilters,
  type OptimizerTarget,
  scoreStats,
} from 'lib/games/genshin/optimizer/artifactOptimizer'
import {
  genshinDamageDefaults,
  genshinDamageSetup,
} from 'lib/games/genshin/optimizer/damageSetup'
import {
  computeGenshinStats,
  type TeamBuffTotals,
} from 'lib/games/genshin/stats/computeStats'
import {
  type Artifact,
  ARTIFACT_SLOTS,
  type ArtifactSlot,
  type GenshinCharacter,
  type GenshinStatKey,
} from 'lib/games/genshin/types'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'
import {
  describe,
  expect,
  it,
} from 'vitest'

const raiden: GenshinCharacter = {
  id: 'RaidenShogun',
  name: 'Raiden Shogun',
  level: 90,
  ascension: 6,
  constellation: 0,
  weapon: { id: 'EngulfingLightning', name: 'Engulfing Lightning', rarity: 5, level: 90, ascension: 6, refinement: 1 },
  artifactIds: {},
  stats: {},
  statsDate: '2026-10-26',
}

const MAINS: Record<ArtifactSlot, GenshinStatKey[]> = {
  flower: ['hp'],
  plume: ['atk'],
  sands: ['atkPct', 'energyRecharge', 'elementalMastery'],
  goblet: ['electroDmg', 'atkPct', 'hpPct'],
  circlet: ['critRate', 'critDmg', 'atkPct'],
}
const MAIN_VALUES: Partial<Record<GenshinStatKey, number>> = {
  hp: 4780,
  atk: 311,
  atkPct: 46.6,
  hpPct: 46.6,
  energyRecharge: 51.8,
  elementalMastery: 187,
  electroDmg: 46.6,
  critRate: 31.1,
  critDmg: 62.2,
}
const SUBS: GenshinStatKey[] = ['critRate', 'critDmg', 'atkPct', 'energyRecharge', 'atk', 'elementalMastery', 'hpPct', 'def']
const SETS = ['EmblemOfSeveredFate', 'GladiatorsFinale', 'NoblesseOblige', 'ThunderingFury']

// A small made-up inventory, the same every run
function inventory(perSlot: number): Artifact[] {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]
  return ARTIFACT_SLOTS.flatMap((slot) =>
    Array.from({ length: perSlot }, (_, i) => {
      const main = pick(MAINS[slot])
      const subs = SUBS.filter((s) => s !== main).sort(() => random() - 0.5).slice(0, 4)
      return {
        id: `${slot}-${i}`,
        slot,
        setId: pick(SETS),
        setName: 'set',
        rarity: 5,
        level: 20,
        main: { stat: main, value: MAIN_VALUES[main]! },
        substats: subs.map((stat) => ({ stat, value: Math.round(random() * 150) / 10, rolls: 1 })),
      }
    })
  )
}

// Every combination, scored the slow way
function bruteForce(
  artifacts: Artifact[],
  target: OptimizerTarget,
  minStats: Partial<Record<GenshinStatKey, number>>,
  filters: OptimizerFilters,
  teamBuffs?: TeamBuffTotals,
  maxStats: Partial<Record<GenshinStatKey, number>> = {},
  combat?: CombatSetup,
) {
  const pools = ARTIFACT_SLOTS.map((slot) => artifacts.filter((a) => a.slot === slot))
  const scores: number[] = []
  const walk = (depth: number, chosen: Artifact[]) => {
    if (depth === 5) {
      const count = (id: string) => chosen.filter((a) => a.setId === id).length
      if (filters.fourPieceSet && count(filters.fourPieceSet) < 4) return
      if (filters.twoPieceSets.some((id) => count(id) < 2)) return
      const { stats } = computeGenshinStats(raiden, chosen, {}, teamBuffs, combat)
      if (Object.entries(minStats).some(([stat, min]) => (stats[stat as GenshinStatKey] ?? 0) < min)) return
      if (Object.entries(maxStats).some(([stat, max]) => (stats[stat as GenshinStatKey] ?? 0) > max)) return
      scores.push(scoreStats(stats, target))
      return
    }
    for (const artifact of pools[depth]) walk(depth + 1, [...chosen, artifact])
  }
  walk(0, [])
  return scores.sort((a, b) => b - a)
}

const noFilters: OptimizerFilters = { mainStats: {}, twoPieceSets: [], excludeEquippedByOthers: false }

describe('optimizeArtifacts', () => {
  const artifacts = inventory(7)
  const cases: [string, OptimizerTarget, Partial<Record<GenshinStatKey, number>>, OptimizerFilters][] = [
    ['ATK', { kind: 'stat', stat: 'atk' }, {}, noFilters],
    ['Crit Value with 4-piece Emblem', { kind: 'critValue' }, {}, { ...noFilters, fourPieceSet: 'EmblemOfSeveredFate' }],
    ['average ATK hit with 250% ER', { kind: 'averageHit', stat: 'atk' }, { energyRecharge: 250 }, noFilters],
    ['Electro DMG with 2+2', { kind: 'stat', stat: 'electroDmg' }, {}, { ...noFilters, twoPieceSets: ['GladiatorsFinale', 'ThunderingFury'] }],
  ]

  for (const [name, target, minStats, filters] of cases) {
    it(`finds the same top 5 when split across workers: ${name}`, () => {
      const request = { character: raiden, artifacts, filters, minStats, target, limit: 5 }
      const whole = optimizeArtifacts(request)
      if (!whole.ok) throw new Error(whole.reason)
      for (const count of [3, 4]) {
        const parts = Array.from({ length: count }, (_, index) => optimizeArtifacts({ ...request, partition: { index, count } }))
        const merged = mergeArtifactOutcomes(parts, 5)
        if (!merged.ok) throw new Error(merged.reason)
        expect(merged.builds.map((b) => b.score)).toEqual(whole.builds.map((b) => expect.closeTo(b.score, 6)))
        expect(merged.visited).toBeGreaterThan(0)
      }
    })

    it(`finds the same top 5 as trying every combination: ${name}`, () => {
      const outcome = optimizeArtifacts({ character: raiden, artifacts, filters, minStats, target, limit: 5 })
      if (!outcome.ok) throw new Error(outcome.reason)
      const expected = bruteForce(artifacts, target, minStats, filters).slice(0, 5)

      expect(outcome.truncated).toBe(false)
      expect(outcome.builds.map((b) => b.score)).toEqual(expected.map((score) => expect.closeTo(score, 6)))
      expect(outcome.visited).toBeLessThan(7 ** 5)
    })
  }

  // A maximum just under what the best build has, so it has to change the results. The capped stat is part of the
  // target (CRIT Rate in Crit Value), only capped (Energy Recharge for ATK), or capped and a minimum (EM)
  const capCases: [string, OptimizerTarget, GenshinStatKey, Partial<Record<GenshinStatKey, number>>][] = [
    ['Crit Value with a CRIT Rate maximum', { kind: 'critValue' }, 'critRate', {}],
    ['ATK with an Energy Recharge maximum', { kind: 'stat', stat: 'atk' }, 'energyRecharge', {}],
    ['average ATK hit with a minimum and maximum Elemental Mastery', { kind: 'averageHit', stat: 'atk' }, 'elementalMastery', { elementalMastery: 20 }],
  ]
  for (const [name, target, capped, minStats] of capCases) {
    it(`finds the same top 5 as trying every combination: ${name}`, () => {
      const free = optimizeArtifacts({ character: raiden, artifacts, filters: noFilters, minStats, target, limit: 1 })
      if (!free.ok) throw new Error(free.reason)
      const maxStats = { [capped]: (free.builds[0].stats[capped] ?? 0) - 0.1 }
      const outcome = optimizeArtifacts({ character: raiden, artifacts, filters: noFilters, minStats, maxStats, target, limit: 5 })
      if (!outcome.ok) throw new Error(outcome.reason)
      const expected = bruteForce(artifacts, target, minStats, noFilters, undefined, maxStats).slice(0, 5)

      expect(expected.length).toBeGreaterThan(0)
      expect(outcome.truncated).toBe(false)
      expect(outcome.builds.map((b) => b.score)).toEqual(expected.map((score) => expect.closeTo(score, 6)))
      expect(outcome.builds.every((b) => (b.stats[capped] ?? 0) <= maxStats[capped])).toBe(true)
    })
  }

  it('finds the same top 5 with team buffs and DMG Bonus in the average hit', () => {
    const target: OptimizerTarget = { kind: 'averageHit', stat: 'atk', element: 'Electro' }
    const teamBuffs: TeamBuffTotals = { premod: { atkPct: 20, electroDmg: 30, allDmg: 15, energyRecharge: 20 }, total: { atk: 800 } }
    const outcome = optimizeArtifacts({ character: raiden, artifacts, filters: noFilters, minStats: {}, target, limit: 5, teamBuffs })
    if (!outcome.ok) throw new Error(outcome.reason)
    const expected = bruteForce(artifacts, target, {}, noFilters, teamBuffs).slice(0, 5)

    expect(outcome.builds.map((b) => b.score)).toEqual(expected.map((score) => expect.closeTo(score, 6)))
    expect(outcome.builds[0].stats.allDmg).toBe(15)
  })

  it('finds the same top 5 by rotation damage, with physical hits, a reaction and enemy shred', () => {
    const target: OptimizerTarget = {
      kind: 'damage',
      setup: {
        characterId: 'RaidenShogun',
        characterLevel: 90,
        element: 'Electro',
        rotation: {
          counts: { 'auto:1-Hit DMG': 3, 'skill:Skill DMG': 1, 'burst:Musou no Hitotachi Base DMG': 2 },
          infusion: false,
          reaction: 'none',
          reactionShare: 100,
        },
        talents: { auto: 9, skill: 9, burst: 9 },
        enemy: { level: 100, res: 10 },
        debuffs: { defShred: 15, resShred: { Electro: 40, all: 20 } },
      },
    }
    const teamBuffs: TeamBuffTotals = { premod: { atkPct: 20, physicalDmg: 25 }, total: {} }
    const outcome = optimizeArtifacts({ character: raiden, artifacts, filters: noFilters, minStats: {}, target, limit: 5, teamBuffs })
    if (!outcome.ok) throw new Error(outcome.reason)
    const expected = bruteForce(artifacts, target, {}, noFilters, teamBuffs).slice(0, 5)

    expect(expected[0]).toBeGreaterThan(0)
    expect(outcome.truncated).toBe(false)
    expect(outcome.builds.map((b) => b.score)).toEqual(expected.map((score) => expect.closeTo(score, 6)))
  })

  it('finds the same top 5 by rotation damage with combat effects: Emblem 4-piece, Noblesse 2-piece Burst DMG', () => {
    const target: OptimizerTarget = {
      kind: 'damage',
      setup: {
        characterId: 'RaidenShogun',
        characterLevel: 90,
        element: 'Electro',
        rotation: { counts: { 'skill:Skill DMG': 1, 'burst:Musou no Hitotachi Base DMG': 2 }, infusion: false, reaction: 'aggravate', reactionShare: 50 },
        talents: { auto: 9, skill: 9, burst: 9 },
        enemy: { level: 100, res: 10 },
        debuffs: { defShred: 0, resShred: {} },
        reactionBonus: { aggravate: 20 },
        // Hit-specific buffs: Resolve on the Burst, a Burst-only CRIT Rate, and a Skill bonus from Elemental Mastery
        hitBuffs: [
          { categories: ['burst'], addTerms: { atk: 400 }, critRate: 6 },
          { categories: ['skill'], fromEm: { over: 50, dmgPer: 0.1, dmgCap: 30, critPer: 0.03, critCap: 10 } },
        ],
      },
    }
    const combat: CombatSetup = { sets: ['EmblemOfSeveredFate'], settings: {} }
    const filters = { ...noFilters, fourPieceSet: 'EmblemOfSeveredFate' }
    const outcome = optimizeArtifacts({ character: raiden, artifacts, filters, minStats: {}, target, limit: 5, combat })
    if (!outcome.ok) throw new Error(outcome.reason)
    const expected = bruteForce(artifacts, target, {}, filters, undefined, {}, combat).slice(0, 5)

    expect(expected[0]).toBeGreaterThan(0)
    expect(outcome.truncated).toBe(false)
    expect(outcome.builds.map((b) => b.score)).toEqual(expected.map((score) => expect.closeTo(score, 6)))
    expect(outcome.builds[0].stats.burstDmg).toBeGreaterThan(0)
  })

  it('counts each build\'s own 4-piece effects when no set is picked', () => {
    const setup = (set?: string) => {
      const { damageSetup, combat, teamBuffs } = genshinDamageSetup(raiden, genshinDamageDefaults('RaidenShogun'), set, { characters: [raiden], artifacts })
      return { target: { kind: 'damage', setup: damageSetup } as OptimizerTarget, combat, teamBuffs }
    }
    const setVariants = Object.fromEntries(SETS.map((set) => [set, setup(set)]))
    const outcome = optimizeAnySet({ character: raiden, artifacts, filters: noFilters, minStats: {}, limit: 5, ...setup(), setVariants })
    if (!outcome.ok) throw new Error(outcome.reason)
    // Every combination with the setup for the set it completes
    const scores: number[] = []
    const walk = (depth: number, chosen: Artifact[]) => {
      if (depth === 5) {
        const own = setVariants[fourPieceSetsOf(chosen.map((a) => a.setId))[0]] ?? setup()
        scores.push(scoreStats(computeGenshinStats(raiden, chosen, {}, own.teamBuffs, own.combat).stats, own.target))
        return
      }
      for (const artifact of artifacts.filter((a) => a.slot === ARTIFACT_SLOTS[depth])) walk(depth + 1, [...chosen, artifact])
    }
    const plain = setup()
    walk(0, [])
    expect(outcome.truncated).toBe(false)
    expect(outcome.builds.map((b) => b.score)).toEqual(scores.sort((a, b) => b - a).slice(0, 5).map((score) => expect.closeTo(score, 4)))
    // At least one of them wins only because its 4-piece counts
    const without = optimizeArtifacts({ character: raiden, artifacts, filters: noFilters, minStats: {}, limit: 5, ...plain })
    expect(without.ok && without.builds[0].score).toBeLessThan(outcome.builds[0].score)
  })

  it('finds the same top 5 with DMG and bonuses that grow with a stat above a point, up to a cap', () => {
    const target: OptimizerTarget = {
      kind: 'damage',
      setup: {
        characterId: 'RaidenShogun',
        characterLevel: 90,
        element: 'Electro',
        rotation: {
          counts: { 'auto:1-Hit DMG': 2, 'skill:Skill DMG': 1, 'burst:Musou no Hitotachi Base DMG': 1, 'reaction:hyperbloom': 2 },
          infusion: false,
          reaction: 'none',
          reactionShare: 100,
        },
        talents: { auto: 9, skill: 9, burst: 9 },
        enemy: { level: 100, res: 10 },
        debuffs: { defShred: 0, resShred: {} },
        hitBuffs: [
          { categories: ['normal'], infuse: true, addFromStat: { stat: 'def', per: 0.5, over: 800, cap: 900 }, addHits: 1 },
          { categories: ['skill'], fromEm: { stat: 'hp', over: 0, dmgPer: 0.002, critDmgPer: 0.001, critDmgCap: 30 } },
          { categories: ['burst'], addFromStat: { stat: 'elementalMastery', per: 0.002, cap: 0.4, by: 'atk' } },
        ],
        reactionCrit: { hyperbloom: 20 },
        reactionBonusFromStat: [{ keys: ['hyperbloom'], stat: 'hp', per: 0.002, cap: 50 }],
      },
    }
    const outcome = optimizeArtifacts({ character: raiden, artifacts, filters: noFilters, minStats: {}, target, limit: 5 })
    if (!outcome.ok) throw new Error(outcome.reason)
    const expected = bruteForce(artifacts, target, {}, noFilters).slice(0, 5)
    expect(expected[0]).toBeGreaterThan(0)
    expect(outcome.truncated).toBe(false)
    expect(outcome.builds.map((b) => b.score)).toEqual(expected.map((score) => expect.closeTo(score, 6)))
  })

  it('respects main stat filters and leaves out artifacts others wear', () => {
    const worn = artifacts.map((a) => (a.slot === 'circlet' ? { ...a, equippedBy: 'Bennett' } : a))
    const filters: OptimizerFilters = { mainStats: { sands: ['energyRecharge'] }, twoPieceSets: [], excludeEquippedByOthers: true }
    const blocked = optimizeArtifacts({ character: raiden, artifacts: worn, filters, minStats: {}, target: { kind: 'critValue' }, limit: 3 })
    expect(blocked).toEqual({ ok: false, reason: 'No circlet left with these filters' })

    const outcome = optimizeArtifacts({ character: raiden, artifacts, filters, minStats: {}, target: { kind: 'critValue' }, limit: 3 })
    if (!outcome.ok) throw new Error(outcome.reason)
    expect(outcome.builds.every((b) => b.artifacts[2].main.stat === 'energyRecharge')).toBe(true)
  })

  it('explains impossible set choices', () => {
    const request = { character: raiden, artifacts, minStats: {}, target: { kind: 'critValue' } as const, limit: 3 }
    const four = optimizeArtifacts({ ...request, filters: { ...noFilters, fourPieceSet: 'NoblesseOblige', twoPieceSets: ['GladiatorsFinale'] } })
    expect(four).toMatchObject({ ok: false })
  })
})
