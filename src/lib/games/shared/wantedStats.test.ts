// @vitest-environment jsdom
import type { GenshinCharacter } from 'lib/games/genshin/types'
import { genshinStatRows } from 'lib/games/genshin/ui/characterStats'
import type { StatListRow } from 'lib/games/shared/ui/Showcase'
import { wantedStats } from 'lib/games/shared/wantedStats'
import { wuwaStatRows } from 'lib/games/wuwa/ui/resonatorStats'
import { zzzStatRows } from 'lib/games/zzz/ui/agentStats'
import {
  describe,
  expect,
  it,
} from 'vitest'

// A stat screen with 1 in every stat
const ONES = new Proxy({}, { get: () => 1 }) as never
const coloured = (rows: StatListRow[]) => rows.filter((row) => row.highlight).map((row) => row.key).sort()

describe('the stats drawn in colour', () => {
  it('takes stats with real weight and the first main stat of each slot', () => {
    expect([...wantedStats({ a: 1, b: 0.4, c: 0.3 }, { 1: ['d', 'e'], 2: [] })]).toEqual(['a', 'b', 'd'])
  })

  it('ZZZ: no CRIT for an Anomaly agent, except Miyabi', () => {
    const zzz = (id: string, specialty: 'Anomaly' | 'Attack' | 'Stun') => coloured(zzzStatRows(ONES, { id, specialty } as never))
    expect(zzz('1651', 'Anomaly')).toEqual(['anomalyProficiency', 'atk', 'elementDmg', 'energyRegen'])
    expect(zzz('1401', 'Anomaly')).toEqual(['anomalyMastery', 'anomalyProficiency', 'atk', 'elementDmg'])
    expect(zzz('1091', 'Anomaly')).toEqual(expect.arrayContaining(['atk', 'critDmg', 'critRate']))
  })

  it('ZZZ: Rupture and Armorer agents have no Energy Regen', () => {
    const keys = (agent: object) => zzzStatRows(ONES, agent as never).map((row) => row.key)
    const rupture = keys({ id: '1371', specialty: 'Rupture', autoRefill: 2 })
    expect(rupture).toEqual(expect.arrayContaining(['sheerForce', 'autoRefill']))
    expect(rupture).not.toContain('energyRegen')
    expect(rupture).not.toContain('penRatio')
    const armorer = keys({ id: '1601', specialty: 'Armorer', autoRefill: 1.5, lacerationDmg: 150 })
    expect(armorer).toEqual(expect.arrayContaining(['penRatio', 'lacerationDmg', 'autoRefill']))
    expect(armorer).not.toContain('energyRegen')
    expect(keys({ id: '1091', specialty: 'Anomaly' })).toEqual(expect.arrayContaining(['penRatio', 'energyRegen']))
  })

  it('Genshin: HP and no ATK for Neuvillette, no CRIT for a Swirl support', () => {
    const genshin = (id: string, element: string) =>
      coloured(genshinStatRows({ id, element, stats: {} } as GenshinCharacter, { hp: 1, hydroDmg: 1, anemoDmg: 1 }))
    expect(genshin('Neuvillette', 'Hydro')).toEqual(expect.arrayContaining(['critDmg', 'critRate', 'hp', 'hydroDmg']))
    expect(genshin('Neuvillette', 'Hydro')).not.toContain('atk')
    expect(genshin('Furina', 'Hydro')).toEqual(expect.arrayContaining(['hp', 'hydroDmg']))
    expect(genshin('KaedeharaKazuha', 'Anemo')).toContain('elementalMastery')
    expect(genshin('KaedeharaKazuha', 'Anemo')).not.toContain('critRate')
  })

  it('WuWa: HP, Energy Regen and healing for a healer, CRIT for a damage dealer', () => {
    const wuwa = (charId: string, element: 'spectro' | 'fusion') => {
      const character = { charId, level: 90 } as never
      return coloured(wuwaStatRows(ONES, character, `${element}Dmg` as never))
    }
    expect(wuwa('the-shorekeeper', 'spectro')).toEqual(expect.arrayContaining(['er', 'heal', 'hp']))
    expect(wuwa('the-shorekeeper', 'spectro')).not.toContain('atk')
    expect(wuwa('changli', 'fusion')).toEqual(expect.arrayContaining(['atk', 'cd', 'cr']))
  })
})
