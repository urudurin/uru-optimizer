import {
  JANE_FLINCH_TICKS,
  lucyCheerOn,
  resolveZzzCombat,
  withExtraHits,
} from 'lib/games/zzz/damage/combatEffects'
import {
  agentHits,
  defaultRotation,
  hitMultiplier,
  rotationAnomaly,
  rotationDamage,
  rotationSkills,
} from 'lib/games/zzz/damage/damage'
import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
import {
  zzzDamageDefaults,
  zzzDamageSetup,
} from 'lib/games/zzz/optimizer/damageSetup'
import {
  computeStats,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import { AGENT_BUFFS } from 'lib/games/zzz/team/buffs'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

// Core Skills and Additional Abilities found missing on Dec 31 2026: Yixuan's lightning strike, Lucy's guard boars and
// Jane's longer Flinch
const YIXUAN = '1371'
const LUCY = '1151'
const JANE = '1261'

beforeAll(() => {
  AGENTS[LUCY] = { ...MIYABI, id: LUCY, name: 'Lucy', element: 'Fire', specialty: 'Support', coreSkillStats: [] } as typeof MIYABI
})
afterAll(() => {
  delete AGENTS[LUCY]
})

describe('Yixuan\'s lightning strike', () => {
  const countOf = (settings: Record<string, number>, rotation = defaultRotation(YIXUAN)) =>
    withExtraHits(rotation, resolveZzzCombat(YIXUAN, 0, settings).extraHits).counts['PerfectAssistLightning:0'] ?? 0

  it('is 225% of her Sheer Force, once per Perfect Assist', () => {
    const hit = agentHits(YIXUAN).find(({ skill }) => skill === 'PerfectAssistLightning')!
    expect(hitMultiplier(hit, 12)).toBe(225)
    expect(hit.kind).toBe('other')
    expect(countOf({})).toBe(1)
    expect(countOf({ 'yixuan-ability-lightning': 3 })).toBe(3)
    expect(countOf({ 'yixuan-ability-lightning': 0 })).toBe(0)
    expect(countOf({}, { counts: {}, skillLevel: 12 })).toBe(0)
  })

  it('doesn\'t get her Core Skill\'s 60%', () => {
    const { kindBonus, skillBonus } = resolveZzzCombat(YIXUAN, 0, {})
    const { bonusMultiplier } = rotationSkills(YIXUAN, { counts: { 'PerfectAssistLightning:0': 1 }, skillLevel: 12 }, kindBonus, skillBonus)
    expect(bonusMultiplier ?? 0).toBe(0)
  })
})

describe('Lucy\'s Cheer On!', () => {
  const { stats } = computeStats({ agent: MIYABI, coreSkillLevel: 6, wEngineRefinement: 1, discs: [], conditions: statScreenConditions() })
  const cheer = lucyCheerOn(12)
  // What a line gains from the boars' second share, with an initial ATK
  const gain = (key: string, initial: number, combatSettings: Record<string, boolean> = {}) => {
    const change = { rotation: { counts: { [key]: 1 }, skillLevel: 12 }, combatSettings }
    const { damageSetup } = zzzDamageSetup(AGENTS[LUCY], { ...zzzDamageDefaults(LUCY), ...change }, { wEngineId: '', refinement: 1 }, true, {
      builds: [],
      discs: [],
    })
    const own = Math.min(cheer.max, cheer.share * initial + cheer.flat)
    const screen = { ...stats, atk: initial + own }
    return { own, ratio: rotationDamage(screen, damageSetup) / rotationDamage(screen, { ...damageSetup, hitGroups: [] }) }
  }

  it('counts for her, and twice for her guard boars', () => {
    expect(resolveZzzCombat(LUCY, 0, {}).statEffects[0]).toMatchObject({ value: 88, fromStat: { max: 600 } })
    for (const initial of [1500, 3000]) {
      const { own, ratio } = gain('GuardBoarsToArms:0', initial)
      expect(ratio).toBeCloseTo((initial + 2 * own) / (initial + own), 6)
    }
    expect(gain('GuardBoarsToArms:0', 3000).own).toBe(600)
    expect(gain('UltimateWalkOffHomeRun:0', 1500).ratio).toBeCloseTo(1, 6)
    expect(gain('GuardBoarsToArms:0', 1500, { 'lucy-cheer-on': false }).ratio).toBeCloseTo(1, 6)
  })
})

describe('Jane\'s longer Flinch', () => {
  it('adds 5 ticks to Physical Disorder, for her and Physical Anomaly squadmates', () => {
    const disorder = { counts: { 'anomaly:disorder': 1 }, skillLevel: 12 }
    const multiplier = (settings: Record<string, boolean>) =>
      rotationAnomaly(JANE, 'Physical', disorder, [], resolveZzzCombat(JANE, 0, settings).anomalyBonus).anomalyMultiplier!
    expect(multiplier({}) - multiplier({ 'jane-core-flinch': false })).toBeCloseTo(37.5, 6)
    const [buff] = AGENT_BUFFS[JANE]
    expect(buff).toMatchObject({ id: 'jane-flinch', element: 'Physical' })
    expect(buff.anomalies!(JANE_FLINCH_TICKS, {} as never, [])).toEqual({ disorder: { add: 37.5 } })
  })
})
