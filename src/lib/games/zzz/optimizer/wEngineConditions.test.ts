import { resolveZzzCombat } from 'lib/games/zzz/damage/combatEffects'
import {
  AFTERSHOCK_HITS,
  DEFAULT_ENEMY,
  NO_DEBUFFS,
  rotationAnomaly,
  rotationDamage,
} from 'lib/games/zzz/damage/damage'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import {
  AFTERSHOCKS,
  ANOMALY_CRITS,
  REFRINGE,
  SHIELDS,
  SPENDS_HP,
  VEIL_OPENERS,
} from 'lib/games/zzz/data/triggers'
import { W_ENGINE_PASSIVES } from 'lib/games/zzz/data/wEnginePassives'
import {
  effectApplies,
  fightingConditions,
  type FinalStats,
} from 'lib/games/zzz/stats/computeStats'
import {
  describe,
  expect,
  it,
} from 'vitest'

// A W-Engine's passive only counts for a wearer who can set it off

const agent = (id: string, element: string, specialty: string) => ({ id, element, specialty }) as unknown as AgentData
// The notes in parentheses of the parts that count
function counted(wEngineId: string, id: string, element: string, mates: string[] = []) {
  const [{ specialty }] = W_ENGINE_PASSIVES[wEngineId](1)
  const wearer = agent(id, element, specialty ?? '')
  const conditions = fightingConditions([wearer, ...mates.map((mate) => ({ id: mate, element: 'Ice' }))])
  return W_ENGINE_PASSIVES[wEngineId](1).filter((effect) => effectApplies(effect, wearer, conditions)).map(({ value }) => value)
}

describe('W-Engine conditions', () => {
  it('the Aftershock list is the one of the damage model', () => {
    expect([...AFTERSHOCKS.agents].sort()).toEqual(Object.keys(AFTERSHOCK_HITS).sort())
  })

  it('go by the wearer\'s attribute', () => {
    for (const [engine, element] of [['14151', 'Ether'], ['14133', 'Ether'], ['13103', 'Ether'], ['14149', 'Physical'], ['14162', 'Wind'], ['14156', 'Wind']]) {
      expect(counted(engine, 'x', element).length, engine).toBeGreaterThan(counted(engine, 'x', 'Ice').length)
    }
    // Joyau Dore's squad Anomaly Proficiency reaches its wearer
    expect(counted('14156', 'x', 'Wind')).toEqual([70, 60])
  })

  it('go by the wearer\'s kit', () => {
    const gains = (engine: string, can: string, cannot: string, element: string) =>
      counted(engine, can, element).length - counted(engine, cannot, element).length
    expect(gains('13135', AFTERSHOCKS.agents[0], 'x', 'Physical')).toBe(1)
    expect(gains('14136', '1361', 'x', 'Electric')).toBe(1)
    expect(gains('14158', REFRINGE.agents[0], 'x', 'Lumiflux')).toBe(1)
    expect(gains('14105', SPENDS_HP.agents[0], 'x', 'Ice')).toBe(1)
    // Yixuan keeps her HP
    expect(gains('13144', '1441', '1371', 'Fire')).toBe(1)
    expect(gains('14134', VEIL_OPENERS.agents[0], 'x', 'Ether')).toBe(1)
    expect(gains('13010', SHIELDS.agents[0], 'x', 'Fire')).toBe(1)
  })

  it('Plume of Rebirth needs a squad member whose anomalies CRIT', () => {
    const fire = (id: string, mates: string[] = []) => counted('14164', id, 'Fire', mates).length
    expect(fire('x')).toBe(fire(ANOMALY_CRITS[1]) - 1)
    expect(fire('x', [ANOMALY_CRITS[0]])).toBe(fire(ANOMALY_CRITS[1]))
  })

  it('effects say who they are for', () => {
    const shred = (id: string) =>
      resolveZzzCombat(id, 0, {}, { wEngineId: '14130', refinement: 1, sets: [], specialty: 'Attack', element: 'Fire' })
        .applied.find(({ effect }) => effect.id === 'bellicose-blaze-aftershock')
    expect(shred('1301')).toMatchObject({ counted: true })
    expect(shred('1041')).toMatchObject({ counted: false, reason: 'Only for agents with Aftershocks' })
  })

  it('Timeweaver\'s Disorder bonus starts at 375 Anomaly Proficiency, per build', () => {
    const { anomalyBonus } = resolveZzzCombat('none', 0, {}, { wEngineId: '14122', refinement: 1, sets: [], specialty: 'Anomaly', element: 'Electric' })
    const rotation = { counts: { 'anomaly:disorder': 1 } } as unknown as Parameters<typeof rotationAnomaly>[2]
    const setup = { multiplier: 0, agentLevel: 60, enemy: DEFAULT_ENEMY, debuffs: NO_DEBUFFS }
    const damage = (anomalyProficiency: number, bonus = {}) =>
      rotationDamage({ atk: 3000, critRate: 0, critDmg: 0.5, pen: 0, penRatio: 0, elementDmg: 0, anomalyProficiency } as unknown as FinalStats, {
        ...setup,
        ...rotationAnomaly('none', 'Electric', rotation, [], bonus),
      })
    expect(damage(374)).toBeGreaterThan(0)
    expect(damage(374, anomalyBonus) / damage(374)).toBeCloseTo(1, 6)
    expect(damage(375, anomalyBonus) / damage(375)).toBeCloseTo(1.25, 6)
  })
})
