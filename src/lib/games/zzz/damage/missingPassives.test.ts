import {
  JANE_FLINCH_TICKS,
  lucyCheerOn,
  resolveZzzCombat,
  withExtraHits,
} from 'lib/games/zzz/damage/combatEffects'
import {
  addAnomalyBonuses,
  agentHits,
  defaultRotation,
  hitMultiplier,
  rotationAnomaly,
  rotationDamage,
  rotationSkills,
} from 'lib/games/zzz/damage/damage'
import { dazeMultiplier } from 'lib/games/zzz/damage/daze'
import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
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
    expect(buff.anomalies!(JANE_FLINCH_TICKS, {} as never, [])).toEqual({ disorder: { add: 37.5, secondsLonger: 5 } })
  })

  it('keeps Alice\'s 18% per second up when Disorder comes late, up to 180%', () => {
    // What Alice's Disorder multiplier gains from Jane, over the 37.5% of the 5 ticks
    const gain = (disorderAfter: number) => {
      const multiplier = (jane: boolean) => {
        const bonus = addAnomalyBonuses({}, resolveZzzCombat('1401', 0, {}).anomalyBonus)
        if (jane) addAnomalyBonuses(bonus, AGENT_BUFFS[JANE][0].anomalies!(JANE_FLINCH_TICKS, {} as never, []))
        return rotationAnomaly('1401', 'Physical', { counts: { 'anomaly:disorder': 1 }, skillLevel: 12, disorderAfter }, [], bonus).anomalyMultiplier!
      }
      return multiplier(true) - multiplier(false) - 37.5
    }
    expect(gain(0)).toBeCloseTo(0, 6)
    expect(gain(3)).toBeCloseTo(18 * 3, 6)
    expect(gain(8)).toBeCloseTo(18 * 5, 6)
  })
})

describe('Vivian\'s EX Specials from Awakened Potential', () => {
  const PLUNGE = 'EXSpecialAttackFlutteringFrockPlunge'
  const TWIRL = 'EXSpecialAttackNoblewomanTwirl'
  const kit = (potential: number, settings = {}, mindscape = 0) =>
    resolveZzzCombat('1331', mindscape, settings, undefined, false, [], TOP_SKILL_LEVELS, [], potential)
  const counts = (potential: number, settings = {}) => {
    const { counts } = withExtraHits(defaultRotation('1331'), kit(potential, settings).extraHits)
    return [counts[`${PLUNGE}:0`], counts[`${TWIRL}:0`]]
  }

  it('count once each from level 1, and never without it', () => {
    expect(counts(0)).toEqual([undefined, undefined])
    expect(counts(1)).toEqual([1, 1])
    expect(counts(6, { 'vivian-plunge-potential': 2, 'vivian-twirl-potential': 0 })).toEqual([2, undefined])
  })

  it('have the game\'s multipliers and Daze, as EX Specials', () => {
    const [plunge, twirl] = [PLUNGE, TWIRL].map((key) => agentHits('1331').find(({ skill }) => skill === key)!)
    expect([hitMultiplier(plunge, 12), hitMultiplier(twirl, 12)].map((value) => Number(value.toFixed(1)))).toEqual([1057.5, 440])
    expect([plunge, twirl].map((hit) => Number(dazeMultiplier('1331', hit, { skillLevel: 12 }).toFixed(1)))).toEqual([638.6, 213.4])
    expect([plunge.kind, twirl.kind]).toEqual(['exSpecial', 'exSpecial'])
    expect(kit(1, {}, 4).kindCritRate[PLUNGE]).toBe(100)
  })
})

describe('Dialyn\'s Aftertone', () => {
  const hits = (mindscape: number, settings = {}, rotation = defaultRotation('1481')) =>
    withExtraHits(rotation, resolveZzzCombat('1481', mindscape, settings).extraHits).counts['Aftertone:0']

  it('hits 12 times at Mindscape 6, for 480% as EX Special DMG', () => {
    const hit = agentHits('1481').find(({ skill }) => skill === 'Aftertone')!
    expect([hitMultiplier(hit, 1), hitMultiplier(hit, 16), hit.kind]).toEqual([480, 480, 'exSpecial'])
    expect([hits(4), hits(6), hits(6, { 'dialyn-m6-more': 5 })]).toEqual([undefined, 12, 5])
    // Only after she can hand someone an Ultimate
    expect(hits(6, {}, { counts: { 'EXSpecialAttackRock:0': 3 }, skillLevel: 12 })).toBeUndefined()
  })
})
