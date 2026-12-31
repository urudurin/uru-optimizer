import { splitDamage } from 'lib/games/shared/damageBreakdown'
import {
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/zzz/damage/damage'
import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
import {
  HAILSTORM_SHRINE,
  W_ENGINES,
} from 'lib/games/zzz/data/wEngines'
import {
  zzzDamageDefaults,
  type ZzzDamageSettings,
  zzzDamageSetup,
  type ZzzSetupGear,
} from 'lib/games/zzz/optimizer/damageSetup'
import { zzzSquadMate } from 'lib/games/zzz/optimizer/squadMate'
import {
  defaultZzzBuild,
  zzzRoster,
} from 'lib/games/zzz/state/roster'
import {
  computeStats,
  type FinalStats,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

// Additional DMG that goes by another stat than the agent's skills: Dialyn's and Big Cylinder's
const DIALYN = '1481'
const ATTACKER = 'test-attack'
const RUPTURE = 'test-rupture'
const SUPPORT = 'test-support'
const BEN = '1121'
const ADDED = { [DIALYN]: 'Stun', [ATTACKER]: 'Attack', [RUPTURE]: 'Rupture', [SUPPORT]: 'Support', [BEN]: 'Defense' }

beforeAll(() => {
  for (const [id, specialty] of Object.entries(ADDED)) {
    AGENTS[id] = { ...MIYABI, id, name: id, element: 'Physical', specialty, coreSkillStats: [], sheerForce: { fromAtk: 0.3, fromHp: 0.1 } } as typeof MIYABI
  }
})
afterAll(() => {
  for (const id of Object.keys(ADDED)) delete AGENTS[id]
})

const GEAR: ZzzSetupGear = { wEngineId: '', refinement: 1 }
// Saved agents wear Hailstorm Shrine and no discs
const roster = (ids: string[]) => ({
  builds: zzzRoster(ids.map((id) => ({ ...defaultZzzBuild(AGENTS[id]), wEngineId: HAILSTORM_SHRINE.id }))),
  discs: [],
})
const setupOf = (id: string, change: Partial<ZzzDamageSettings> = {}, saved: string[] = [], gear = GEAR, byDamage = true) =>
  zzzDamageSetup(AGENTS[id], { ...zzzDamageDefaults(id), ...change }, gear, byDamage, roster(saved))
const statsOf = (): FinalStats => computeStats({ agent: MIYABI, coreSkillLevel: 6, wEngineRefinement: 1, discs: [], conditions: statScreenConditions() }).stats

describe('Dialyn\'s additional DMG', () => {
  const line = (change: Partial<ZzzDamageSettings> = {}, saved: string[] = []) =>
    setupOf(DIALYN, change, saved).extraLines.find(({ key }) => key === 'own:dialyn-additional')

  it('goes by the Attack agent\'s ATK or the Rupture agent\'s Sheer Force in combat', () => {
    expect(W_ENGINES[HAILSTORM_SHRINE.id]).toBeDefined()
    for (const [id, stat, percent] of [[ATTACKER, 'atk', 3.2], [RUPTURE, 'sheerForce', 4]] as const) {
      const change = { teammates: [SUPPORT, id] }
      const saved = [ATTACKER, RUPTURE, SUPPORT]
      const mate = zzzSquadMate(id, DIALYN, { ...zzzDamageDefaults(DIALYN), ...change }, GEAR, roster(saved))!
      expect(mate.stats[stat]).toBeGreaterThan(0)
      // Once each for Rock, Scissors and Paper
      expect(line(change, saved)).toMatchObject({ count: 3, multiplier: 300, critDmg: 50 })
      expect(line(change, saved)!.base).toBeCloseTo(mate.stats[stat] * percent, 6)
    }
  })

  it('needs such a squadmate, uses round numbers without a squad, and can be turned off', () => {
    expect(line({ teammates: [SUPPORT] }, [SUPPORT])).toBeUndefined()
    expect(line()!.base).toBe(3200 * 3.2)
    expect(line({ teammates: [ATTACKER] })!.base).toBe(3200 * 3.2)
    expect(line({ combatSettings: { 'dialyn-additional': false } })).toBeUndefined()
    expect(line({ rotation: { counts: { 'EXSpecialAttackGetLost:0': 1 }, skillLevel: 12 } })).toBeUndefined()
    expect(line({ rotation: { counts: { 'EXSpecialAttackRock:0': 2 }, skillLevel: 12 } })!.count).toBe(2)
    expect(setupOf(DIALYN, {}, [], GEAR, false).extraLines).toEqual([])
  })

  it('is one line of the damage breakdown, and the lines add up', () => {
    const own = setupOf(DIALYN)
    const stats = statsOf()
    const parts = splitDamage(
      rotationLines(DIALYN, 'Physical', own.fullRotation, own.teamElements, own.extraLines),
      (part) => rotationDamage(stats, own.setupFor(singleLineRotation(own.fullRotation, part))),
    )
    expect(parts.reduce((sum, part) => sum + part.damage, 0)).toBeCloseTo(rotationDamage(stats, own.damageSetup), 3)
    expect(parts.find((part) => part.key === 'own:dialyn-additional')!.damage).toBeGreaterThan(0)
  })
})

describe('Big Cylinder', () => {
  const gear = (refinement: number): ZzzSetupGear => ({ wEngineId: '13112', refinement })
  const line = (id: string, refinement = 1, combatSettings = {}) =>
    setupOf(id, { combatSettings }, [], gear(refinement)).extraLines.find(({ key }) => key === 'own:big-cylinder')

  it('hits for 600-960% of DEF, twice by default, for Defense agents only', () => {
    expect(line(BEN)).toMatchObject({ count: 2, multiplier: 1200, base: 'def', critRate: 100, group: 'W-Engine' })
    expect(line(BEN, 5, { 'big-cylinder': 4 })).toMatchObject({ count: 4, multiplier: 3840 })
    expect(line(BEN, 1, { 'big-cylinder': 0 })).toBeUndefined()
    expect(line(DIALYN)).toBeUndefined()
  })

  it('always CRITs and grows with DEF, not ATK', () => {
    const { damageSetup } = setupOf(BEN, { rotation: { counts: {}, skillLevel: 12 } }, [], gear(1))
    const stats = { ...statsOf(), critRate: 5, critDmg: 50, elementDmg: 0, def: 1000, pen: 0, penRatio: 0 }
    // DEF 1,000 x 1,200% x CRIT 1.5 x 794 / (794 + 953)
    expect(rotationDamage(stats, damageSetup)).toBeCloseTo(18000 * 794 / (794 + 953), 3)
    expect(rotationDamage({ ...stats, atk: stats.atk * 2 }, damageSetup)).toBeCloseTo(rotationDamage(stats, damageSetup), 6)
    expect(rotationDamage({ ...stats, def: 2000 }, damageSetup)).toBeCloseTo(2 * rotationDamage(stats, damageSetup), 6)
  })
})
