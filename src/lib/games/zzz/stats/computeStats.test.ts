import {
  SOLDIER_0_ANBY,
  YE_SHUNGUANG,
} from 'lib/games/zzz/data/agents'
import { CLOUDCLEAVE_RADIANCE } from 'lib/games/zzz/data/wEngines'
import {
  type ComputeInput,
  computeStats,
  conditionsUsed,
  defaultConditions,
  emptyTotals,
  finalizeStats,
  gearEffects,
  STAT_INDEX,
  statScreenConditions,
  toDisplayStats,
} from 'lib/games/zzz/stats/computeStats'
import {
  type Disc,
  type DiscSlot,
  type DiscSubstat,
  ZzzStats,
} from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

function disc(
  slot: DiscSlot,
  setId: string,
  setName: string,
  main: Disc['main'],
  substats: DiscSubstat[],
): Disc {
  return { id: `d${slot}`, slot, setId, setName, rarity: 'S', level: 15, main, substats, locked: false }
}

const WWB = ['white-water-ballad', 'White Water Ballad'] as const
const BBS = ['branch-blade-song', 'Branch & Blade Song'] as const

// The six discs of a real Ye Shunguang build, her max HP of 10564 on the in-game screen was read from this build
const YE_DISCS: Disc[] = [
  disc(1, ...WWB, { stat: 'HP', value: 2200 }, [
    { stat: 'CRIT Rate', rolls: 1 },
    { stat: 'HP%', rolls: 1 },
    { stat: 'ATK%', rolls: 3 },
    { stat: 'CRIT DMG', rolls: 4 },
  ]),
  disc(2, ...BBS, { stat: 'ATK', value: 316 }, [
    { stat: 'CRIT Rate', rolls: 2 },
    { stat: 'Anomaly Proficiency', rolls: 1 },
    { stat: 'CRIT DMG', rolls: 3 },
    { stat: 'ATK%', rolls: 2 },
  ]),
  disc(3, ...BBS, { stat: 'DEF', value: 184 }, [
    { stat: 'ATK%', rolls: 3 },
    { stat: 'CRIT DMG', rolls: 2 },
    { stat: 'CRIT Rate', rolls: 2 },
    { stat: 'HP%', rolls: 2 },
  ]),
  disc(4, ...WWB, { stat: 'ATK%', value: 30 }, [
    { stat: 'CRIT Rate', rolls: 1 },
    { stat: 'CRIT DMG', rolls: 3 },
    { stat: 'DEF', rolls: 3 },
    { stat: 'DEF%', rolls: 1 },
  ]),
  disc(5, ...WWB, { stat: 'ATK%', value: 30 }, [
    { stat: 'CRIT Rate', rolls: 2 },
    { stat: 'Anomaly Proficiency', rolls: 1 },
    { stat: 'CRIT DMG', rolls: 4 },
    { stat: 'ATK', rolls: 2 },
  ]),
  disc(6, ...WWB, { stat: 'ATK%', value: 30 }, [
    { stat: 'CRIT Rate', rolls: 3 },
    { stat: 'CRIT DMG', rolls: 2 },
    { stat: 'ATK', rolls: 1 },
    { stat: 'Anomaly Proficiency', rolls: 2 },
  ]),
]

function makeInput(overrides: Partial<ComputeInput> = {}): ComputeInput {
  return {
    agent: YE_SHUNGUANG,
    wEngine: CLOUDCLEAVE_RADIANCE,
    wEngineRefinement: 1,
    coreSkillLevel: 6,
    discs: YE_DISCS,
    conditions: { ...statScreenConditions(), onField: true, inEtherVeil: true, veilTriggered: true, freezeOrShatter: false, quickAssist: false },
    ...overrides,
  }
}

describe('computeStats for Ye Shunguang', () => {
  it('matches every value on the in-game stat screen (screenshot)', () => {
    const stats = toDisplayStats(computeStats(makeInput({ conditions: statScreenConditions() })).stats)

    expect(stats).toEqual({
      hp: 10564,
      atk: 3970,
      def: 864,
      impact: 83,
      anomalyMastery: 94,
      anomalyProficiency: 129,
      critRate: 45.8,
      critDmg: 200.4,
      penRatio: 0,
      pen: 0,
      energyRegen: 1.2,
      elementDmg: 10,
      sheerForce: 0,
    })
  })

  it('matches the max HP shown in game (10564)', () => {
    const result = computeStats(makeInput())

    expect(toDisplayStats(result.stats).hp).toBe(10564)
  })

  it('reproduces every value of the user export that is not double counted', () => {
    const result = computeStats(makeInput())
    const stats = toDisplayStats(result.stats)

    expect(stats.critRate).toBe(95.8)
    expect(stats.critDmg).toBe(225.4)
    expect(stats.anomalyProficiency).toBe(129)
    expect(stats.impact).toBe(83)
    expect(stats.anomalyMastery).toBe(94)
    expect(stats.energyRegen).toBe(1.2)
    expect(stats.pen).toBe(0)
    expect(stats.penRatio).toBe(0)
  })

  it('counts percent bonuses once for ATK and DEF', () => {
    const stats = toDisplayStats(computeStats(makeInput()).stats)

    // (938 + 743) x (1 + 114% discs + 10% set) + 373 flat. Not yet checked against the in-game screen
    expect(stats.atk).toBe(4138)
    expect(stats.def).toBe(864)
  })

  it('gives the Physical DMG bonus of the 2-piece to a Physical agent only', () => {
    // On the stat screen, so Cloudcleave Radiance's DMG after activating the Veil stays out
    const screen = statScreenConditions()
    expect(toDisplayStats(computeStats(makeInput({ conditions: screen })).stats).elementDmg).toBe(10)

    const fireAgent = { ...YE_SHUNGUANG, element: 'Fire' }
    expect(toDisplayStats(computeStats(makeInput({ agent: fireAgent, conditions: screen })).stats).elementDmg).toBe(0)
  })

  it('drops conditional effects when their condition is off', () => {
    const noVeil = toDisplayStats(computeStats(makeInput({ conditions: defaultConditions() })).stats)

    // 19.4 base + 26.4 discs + 30 Unity, no 4-piece CRIT Rate
    expect(noVeil.critRate).toBe(75.8)
    // 50 base + 86.4 discs + 48 engine + 16 set, no W-Engine passive
    expect(noVeil.critDmg).toBe(200.4)
    // Only the 114% from discs, no 10% from the 4-piece
    expect(noVeil.atk).toBe(3970)

    const offField = toDisplayStats(
      computeStats(makeInput({
        conditions: { ...statScreenConditions(), onField: false, inEtherVeil: true, veilTriggered: true, freezeOrShatter: false, quickAssist: false },
      })).stats,
    )
    expect(offField.critRate).toBe(65.8)
  })

  it('skips Attack-only effects for other specialties', () => {
    const stunAgent = { ...YE_SHUNGUANG, specialty: 'Stun' as const }
    const stats = toDisplayStats(computeStats(makeInput({ agent: stunAgent })).stats)

    // Only the in-Veil 10 remains, the 10 for activating and the ATK 10% are Attack-only
    expect(stats.critRate).toBe(85.8)
    expect(stats.atk).toBe(3970)
  })

  it('uses the refinement of the W-Engine passive', () => {
    const r5 = toDisplayStats(computeStats(makeInput({ wEngineRefinement: 5 })).stats)

    expect(r5.critDmg).toBe(240.4)
  })

  it('scales Unity with the Core Skill level', () => {
    const coreA = toDisplayStats(computeStats(makeInput({ coreSkillLevel: 1 })).stats)

    expect(coreA.critRate).toBe(83.3)
  })

  it('reports where each point came from', () => {
    const result = computeStats(makeInput())
    const atkPercent = result.contributions.filter((c) => c.stat === 'ATK%')

    expect(atkPercent.reduce((sum, c) => sum + c.value, 0)).toBe(124)
    expect(result.contributions.some((c) => c.source === 'Core Skill: Unity' && c.value === 30)).toBe(true)
    expect(result.warnings).toEqual([])
  })

  it('warns instead of silently ignoring unknown sets', () => {
    const unknownPair = [
      disc(1, 'mystery-set', 'Mystery Set', { stat: 'HP', value: 2200 }, []),
      disc(2, 'mystery-set', 'Mystery Set', { stat: 'ATK', value: 316 }, []),
    ]
    const unknown = computeStats(makeInput({ discs: unknownPair }))
    expect(unknown.warnings).toEqual(['No set data for "Mystery Set", its bonuses are left out'])
  })

  it('applies Branch & Blade Song\'s CRIT DMG only from 115 Anomaly Mastery', () => {
    const fourBbs = [1, 2, 3, 4].map((slot) => disc(slot as DiscSlot, ...BBS, { stat: 'HP', value: 1 }, []))
    const mastery = disc(6, ...WWB, { stat: 'Anomaly Mastery', value: 30 }, [])
    const inCombat = { ...statScreenConditions(), onField: true, inEtherVeil: false, veilTriggered: false, freezeOrShatter: true, quickAssist: false }
    const run = (discs: Disc[]) => computeStats(makeInput({ discs, conditions: inCombat }))
    const fourPieces = (result: ReturnType<typeof run>) => result.contributions.map((c) => c.source).filter((s) => s.includes('4pc'))

    const low = run(fourBbs)
    expect(low.stats.anomalyMastery).toBeLessThan(115)
    expect(fourPieces(low)).toEqual(['Branch & Blade Song 4pc (Freeze or Shatter)'])
    expect(low.warnings).toEqual([])

    const high = run([...fourBbs, mastery])
    expect(high.stats.anomalyMastery).toBeGreaterThanOrEqual(115)
    expect(fourPieces(high)).toEqual(['Branch & Blade Song 4pc (Freeze or Shatter)', 'Branch & Blade Song 4pc (Anomaly Mastery 115+)'])
    expect(high.stats.critDmg - low.stats.critDmg).toBeCloseTo(30)
  })

  it('warns about substats it has no roll value for', () => {
    const aRank: Disc = { ...disc(1, ...WWB, { stat: 'HP', value: 1 }, [{ stat: 'ATK%', rolls: 1 }]), rarity: 'A' }
    const result = computeStats(makeInput({ discs: [aRank] }))

    expect(result.warnings).toEqual(['Disc 1: no roll value known for A-rank ATK%, substat left out'])
  })
})

describe('the conditions that get a switch', () => {
  const used = (agent: typeof YE_SHUNGUANG, sets: { id: string, count: number }[], wEngine?: typeof CLOUDCLEAVE_RADIANCE) =>
    conditionsUsed(agent, gearEffects({ agent, wEngine, wEngineRefinement: 1, coreSkillLevel: 6 }, sets))

  it('are those of the kit, the W-Engine and the sets with enough pieces', () => {
    expect(used(SOLDIER_0_ANBY, [])).toEqual(['squadAbility'])
    expect(used(SOLDIER_0_ANBY, [{ id: 'thunder-metal', count: 4 }])).toEqual(['shocked', 'squadAbility'])
    expect(used(SOLDIER_0_ANBY, [{ id: 'thunder-metal', count: 2 }])).toEqual(['squadAbility'])
    expect(used(YE_SHUNGUANG, [{ id: 'white-water-ballad', count: 4 }], CLOUDCLEAVE_RADIANCE)).not.toContain('squadAbility')
  })

  it('cover every condition that changes this build\'s stats', () => {
    const shown = used(YE_SHUNGUANG, [{ id: 'white-water-ballad', count: 4 }, { id: 'branch-blade-song', count: 2 }], CLOUDCLEAVE_RADIANCE)
    const stats = (conditions: ComputeInput['conditions']) => computeStats(makeInput({ conditions })).stats
    const allOn = Object.fromEntries(Object.keys(statScreenConditions()).map((key) => [key, true])) as ComputeInput['conditions']
    for (const key of Object.keys(allOn) as (keyof typeof allOn)[]) {
      if (!shown.includes(key)) expect(stats({ ...allOn, [key]: false })).toEqual(stats(allOn))
    }
    expect(shown).toContain('inEtherVeil')
    expect(shown).not.toContain('burning')
  })
})

describe('toDisplayStats', () => {
  it('rounds down like the stat screen (Aria: Anomaly Mastery 151 x 1.68 = 253.68 shows as 253)', () => {
    const stats = toDisplayStats({ ...computeStats(makeInput()).stats, anomalyMastery: 253.68, critRate: 57.8, energyRegen: 2.808, hp: 10973.94 })
    expect([stats.anomalyMastery, stats.critRate, stats.energyRegen, stats.hp]).toEqual([253, 57.8, 2.8, 10974])
  })

  it.each([
    // Base HP (Enka's, rounded down), HP% and flat HP of a build, and its HP in game: the user's stat screens
    ['Aria', 7749, 6, 2760, 10974],
    ['Velina', 7788, 9, 2536, 11025],
    ['Nangong Yu', 8373, 3, 2312, 10937],
    ['Soldier 0 - Anby', 7673, 18, 2200, 11255],
    ['Trigger', 7923, 15, 2200, 11312],
    ['Orphie', 7788, 12, 2200, 10923],
    ['Pyrois', 7673, 6, 2200, 10334],
    ['Remielle', 7482, 21, 2312, 11366],
    ['Zhao', 9117, 118, 3432, 23308],
    ['Sunna', 8477, 6, 2312, 11298],
    ['Manato, level 20', 2648, 0, 0, 2648],
  ])('rounds HP up: %s', (_, base, percent, flat, shown) => {
    const totals = emptyTotals()
    totals[STAT_INDEX.get(ZzzStats.HP_P)!] = percent
    totals[STAT_INDEX.get(ZzzStats.HP)!] = flat
    expect(toDisplayStats(finalizeStats({ ...YE_SHUNGUANG, base: { ...YE_SHUNGUANG.base, hp: base } }, undefined, totals)).hp).toBe(shown)
  })
})
