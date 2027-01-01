import { resolveZzzCombat } from 'lib/games/zzz/damage/combatEffects'
import {
  NO_DAMAGE_W_ENGINES,
  W_ENGINE_EFFECTS,
  wEngineLeftOut,
} from 'lib/games/zzz/damage/gearEffects'
import { MIYABI } from 'lib/games/zzz/data/agents'
import type { WEngineData } from 'lib/games/zzz/data/dataTypes'
import { W_ENGINE_PASSIVES } from 'lib/games/zzz/data/wEnginePassives'
import {
  computeStats,
  metThresholds,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import { ZzzStats } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const engine = (id: string) => ({ id, name: id, passive: W_ENGINE_PASSIVES[id] ?? (() => []) }) as unknown as WEngineData
const combat = (wEngineId: string, specialty: string, settings = {}, refinement = 1) =>
  resolveZzzCombat('1091', 0, settings, { wEngineId, refinement, sets: [], specialty, element: 'Fire' })
const values = (id: string, refinement: number) => W_ENGINE_PASSIVES[id](refinement).map(({ stat, value }) => [stat, value])

describe('The smaller W-Engines\' passives', () => {
  it('give stats at each refinement', () => {
    expect(values('12010', 1)).toEqual([[ZzzStats.ANOMALY_MASTERY_FLAT, 25]])
    expect(values('13022', 5)).toEqual([[ZzzStats.CRIT_RATE, 12.8]])
    expect(values('13128', 1)).toEqual([[ZzzStats.ATK_P, 8], [ZzzStats.ANOMALY_PROFICIENCY, 40]])
    expect(values('13128', 5)).toEqual([[ZzzStats.ATK_P, 12.8], [ZzzStats.ANOMALY_PROFICIENCY, 64]])
  })

  it('Radiowave Journey: Sheer Force per stack, two to start with, Rupture agents only', () => {
    const added = (specialty: string) =>
      combat('13014', specialty).statEffects.filter((effect) => effect.source.startsWith('W-Engine')).map(({ stat, value }) => [stat, value])
    expect(added('Rupture')).toEqual([[ZzzStats.SHEER_FORCE_FLAT, 160]])
    expect(added('Attack')).toEqual([])
  })

  it('Bloodmarrow Coffer: DMG from CRIT Rate above 100%, up to its most', () => {
    const [effect] = combat('13021', 'Armorer').statEffects.filter((entry) => entry.source.startsWith('W-Engine'))
    const { stats } = computeStats({
      agent: MIYABI,
      wEngineRefinement: 1,
      coreSkillLevel: 6,
      discs: [],
      conditions: { ...statScreenConditions(), onField: true, inEtherVeil: false, veilTriggered: false, freezeOrShatter: false, quickAssist: false },
    })
    const dmgAt = (critRate: number) => metThresholds({ ...stats, critRate }, [effect])[0].value
    expect(dmgAt(90)).toBe(0)
    expect(dmgAt(110)).toBeCloseTo(4.8, 6)
    expect(dmgAt(200)).toBe(24)
  })

  it('Notes From the Chained: Anomaly Proficiency only for agents who trigger Abloom', () => {
    const ap = (agentId: string, element: string) =>
      resolveZzzCombat(agentId, 0, {}, {
        refinement: 1,
        sets: [{ setId: 'notes-from-the-chained', pieces: 4 }],
        specialty: 'Anomaly',
        element,
      }).statEffects.filter((effect) => effect.source.includes('Notes From the Chained')).map(({ stat, value }) => [stat, value])
    // Promeia, Vivian and Burnice (Tossing Method); Miyabi only Freezes, Jane neither
    expect(ap('1541', 'Ice')).toEqual([[ZzzStats.ANOMALY_PROFICIENCY, 48]])
    expect(ap('1331', 'Ether')).toEqual([[ZzzStats.ANOMALY_PROFICIENCY, 48]])
    expect(ap('1091', 'Ice')).toEqual([])
    expect(ap('1171', 'Fire')).toEqual([[ZzzStats.ANOMALY_PROFICIENCY, 48]])
    expect(ap('1261', 'Physical')).toEqual([])
  })

  it('are only called left out when that costs damage', () => {
    for (const id of Object.keys(NO_DAMAGE_W_ENGINES)) {
      expect(W_ENGINE_PASSIVES[id] ?? W_ENGINE_EFFECTS[id], id).toBeUndefined()
      expect(wEngineLeftOut(engine(id)), id).toEqual([])
    }
    for (const id of ['12010', '13014', '13021', '13022', '13112', '13128']) expect(wEngineLeftOut(engine(id)), id).toEqual([])
    expect(wEngineLeftOut(engine('99999'))).toEqual(['99999\'s passive'])
  })
})
