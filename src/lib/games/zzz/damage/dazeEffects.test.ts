import { resolveZzzCombat } from 'lib/games/zzz/damage/combatEffects'
import {
  agentHits,
  hitKey,
} from 'lib/games/zzz/damage/damage'
import {
  dazeSetup,
  plainDaze,
  rotationDaze,
} from 'lib/games/zzz/damage/daze'
import {
  DAZE_KIT_EFFECTS,
  DAZE_SET_EFFECTS,
  DAZE_W_ENGINE_EFFECTS,
} from 'lib/games/zzz/damage/dazeEffects'
import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
import { SETS } from 'lib/games/zzz/data/sets'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
import {
  zzzDamageDefaults,
  zzzDamageSetup,
} from 'lib/games/zzz/optimizer/damageSetup'
import {
  computeStats,
  type FinalStats,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import {
  AGENT_BUFFS,
  W_ENGINE_TEAM_BUFFS,
} from 'lib/games/zzz/team/buffs'
import {
  describe,
  expect,
  it,
} from 'vitest'

const { stats } = computeStats({ agent: MIYABI, coreSkillLevel: 6, wEngineRefinement: 1, discs: [], conditions: statScreenConditions() })
const at = (change: Partial<FinalStats>): FinalStats => ({ ...stats, impact: 100, critRate: 5, ...change })

type Options = {
  mindscape?: number,
  potential?: number,
  settings?: Record<string, boolean | number>,
  engine?: string,
  set?: [string, 2 | 4],
  specialty?: string,
  element?: string,
  core?: number,
}
const kit = (id: string, { mindscape = 0, potential = 0, settings = {}, engine, set, specialty = 'Stun', element = 'Fire', core = 6 }: Options = {}) =>
  resolveZzzCombat(
    id,
    mindscape,
    settings,
    { wEngineId: engine, refinement: 1, sets: set ? [{ setId: set[0], pieces: set[1] }] : [], specialty, element },
    false,
    [],
    { ...TOP_SKILL_LEVELS, core },
    [],
    potential,
  )
const setupOf = (id: string, options: Options = {}, combat: Partial<FinalStats> = {}, initial = combat) =>
  dazeSetup(kit(id, options).daze, at(combat), at(initial), 90)
const hitOf = (id: string, key: string) => agentHits(id).find((hit) => hitKey(hit) === key)!
const bonus = (id: string, key: string, options: Options = {}, combat: Partial<FinalStats> = {}, initial = combat) =>
  setupOf(id, options, combat, initial).bonusOf(hitOf(id, key))

describe('Daze effects', () => {
  it('only name hits, W-Engines and sets that exist', () => {
    const kinds = ['all', 'aftershock', 'basic', 'dash', 'dodgeCounter', 'special', 'exSpecial', 'chain', 'ult', 'quickAssist']
    for (const [id, effects] of Object.entries(DAZE_KIT_EFFECTS)) {
      const keys = new Set([...kinds, ...agentHits(id).flatMap((hit) => [hit.skill, hitKey(hit)])])
      for (const effect of effects) {
        const context = { mindscape: 6, potential: 6, setting: 1, enemyStunned: false, levels: TOP_SKILL_LEVELS, core: 6 }
        const { bonus = {}, impact = {}, fromStat = [], impactFlat, impactFromStat } = effect.daze!(context)
        const named = [...Object.keys(bonus), ...Object.keys(impact), ...fromStat.flatMap(({ hits }) => hits)]
        expect(named.filter((key) => !keys.has(key)), effect.id).toEqual([])
        expect(named.length > 0 || impactFlat || impactFromStat, effect.id).toBeTruthy()
        // Nothing here may change damage
        expect(Object.keys(effect).filter((key) => ['stats', 'kinds', 'skills', 'extraHits', 'stunBonus'].includes(key)), effect.id).toEqual([])
        if (effect.follows) expect(kit(id, { mindscape: 6, potential: 6 }).applied.some((a) => a.effect.id === effect.follows), effect.id).toBe(true)
      }
    }
    for (const id of Object.keys(DAZE_SET_EFFECTS)) expect(SETS[id], id).toBeDefined()
  })

  it('add up on the hits they name', () => {
    expect(bonus('1011', 'EXSpecialAttackLightningBolt:0')).toBe(64)
    expect(bonus('1011', 'EXSpecialAttackLightningBolt:0', { core: 0, mindscape: 2 })).toBe(42)
    expect(bonus('1011', 'ChainAttackElectroEngine:0')).toBe(0)
    expect(bonus('1141', 'BasicAttackMoonHunter:10')).toBe(80)
    expect(bonus('1141', 'BasicAttackMoonHunter:8')).toBe(0)
    expect(bonus('1101', 'BasicAttackSmashNBash:5', { potential: 1 })).toBe(60 + 40)
    expect(bonus('1511', 'BasicAttackAdorableExplosiveImpact:0', { mindscape: 6 })).toBe(20 + 20 + 50)
    expect(dazeSetup([], at({}), at({}), 90, 15).bonusOf(hitOf('1011', 'ChainAttackElectroEngine:0'))).toBe(15)
  })

  it('go by the stat screen or the fight, as the text says', () => {
    // Norma's initial CRIT Rate; Trigger's in combat
    expect(bonus('1571', 'UltimateDoctrineOfSuperiorFirepower:0', {}, { critRate: 95 }, { critRate: 70 })).toBeCloseTo(16, 6)
    expect(bonus('1571', 'UltimateDoctrineOfSuperiorFirepower:0', {}, { critRate: 120 })).toBe(40)
    const shot = agentHits('1361').find((hit) => hit.aftershock)!
    expect(setupOf('1361', {}, { critRate: 80 }, { critRate: 20 }).bonusOf(shot)).toBeCloseTo(60, 6)
    expect(setupOf('1361', {}, { critRate: 100 }).bonusOf(shot)).toBe(75)
    expect(setupOf('1481', {}, { critRate: 95 }, { critRate: 80 }).impact).toBeCloseTo(100 + 60, 6)
    expect(setupOf('1621', {}, { energyRegen: 2.2 }).impact).toBeCloseTo(140, 6)
    expect(setupOf('1391').impact).toBe(150)
    // Percent of the base Impact, here 90
    expect(setupOf('1161').impact).toBeCloseTo(100 + 18, 6)
  })

  it('share a toggle with the damage effect they come with', () => {
    const key = 'BasicAttackEnchantedMoonlitBlossoms:0'
    expect(bonus('1251', key)).toBe(12.5 + 20)
    expect(bonus('1251', key, { settings: { 'qingyi-flash-connect': 10, 'qingyi-ability': false } })).toBe(5)
    const restrained = (settings = {}) => bonus('1011', 'BasicAttackTurboVolt:0', { engine: '14114', settings })
    expect([restrained(), restrained({ 'the-restrained-basic': 2 })]).toEqual([30, 12])
  })

  it('count a W-Engine for its specialty and attribute, and a set with enough pieces', () => {
    const ult = 'UltimateOverdriveEngine:0'
    expect(bonus('1011', ult, { engine: '14139' })).toBe(28)
    expect(bonus('1011', ult, { engine: '14139', specialty: 'Attack' })).toBe(0)
    expect(bonus('1011', ult, { engine: '14148' })).toBe(0)
    expect(bonus('1011', ult, { engine: '14148', element: 'Physical' })).toBe(27)
    expect(bonus('1011', 'BasicAttackTurboVolt:0', { set: ['shockstar-disco', 2] })).toBe(0)
    expect(bonus('1011', 'BasicAttackTurboVolt:0', { set: ['shockstar-disco', 4] })).toBe(20)
    expect(bonus('1011', ult, { set: ['king-of-the-summit', 2] })).toBe(6)
    for (const [id, effects] of Object.entries(DAZE_W_ENGINE_EFFECTS)) expect(effects(1)[0].label, id).not.toContain('{}')
  })

  it('come from squadmates too', () => {
    expect(W_ENGINE_TEAM_BUFFS['14107'].map(({ stat }) => stat)).toContain('daze')
    expect(W_ENGINE_TEAM_BUFFS['12004'].map(({ stat }) => stat)).toEqual(['dazeImpact'])
    expect(AGENT_BUFFS['1311'].find(({ stat }) => stat === 'daze')).toMatchObject({ dazeHits: ['quickAssist'] })
  })

  it('count the hits the kit adds, but not the ones that build no Daze', () => {
    const dazeOf = (id: string, name: string, mindscape: number, potential: number) => {
      AGENTS[id] ??= { ...MIYABI, id, name, element: 'Ether', specialty: 'Anomaly', coreSkillStats: [] } as typeof MIYABI
      const builds = [{ agentId: id, mindscapeLevel: mindscape, potential }] as never
      return zzzDamageSetup(AGENTS[id], zzzDamageDefaults(id), { wEngineId: '', refinement: 1 }, true, { builds, discs: [] })
    }
    const total = (potential: number) => rotationDaze('1331', dazeOf('1331', 'Vivian', 0, potential).daze.rotation, plainDaze(100))
    // Vivian's Plunge and Twirl
    expect(total(1) - total(0)).toBeCloseTo(638.6 + 213.4, 1)
    // Cissia's Corrode Bones from Mindscapes 4 and 6 deal damage only
    const cissia = dazeOf('1521', 'Cissia', 6, 0)
    const usual = cissia.daze.rotation.counts['CorrodeBone:0'] ?? 0
    expect(cissia.fullRotation.counts['CorrodeBone:0']).toBe(usual + 10)
  })
})
