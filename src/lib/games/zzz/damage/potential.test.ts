import { AFTERSHOCK_HITS } from 'lib/games/zzz/damage/damage'
import {
  AWAKENED_AGENTS,
  countedPotential,
} from 'lib/games/zzz/data/awakenedPotential'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'
import {
  AGENT_BUFFS,
  type SquadMember,
} from 'lib/games/zzz/team/buffs'
import { ZzzStats } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'
import {
  KIT_EFFECTS,
  resolveZzzCombat,
} from './combatEffects'

const kitAt = (id: string, potential: number, settings = {}) => resolveZzzCombat(id, 0, settings, undefined, false, [], TOP_SKILL_LEVELS, [], potential)
const added = (id: string, potential: number, stat: string, settings = {}) =>
  kitAt(id, potential, settings).statEffects
    .filter((e) => e.stat === stat && e.source.includes('Awakened Potential')).reduce((sum, e) => sum + e.value, 0)

describe('Awakened Potential', () => {
  it('follows the saved level, the switch and a picked level, for agents who have one', () => {
    expect(countedPotential('1021', undefined, undefined)).toBe(0)
    expect(countedPotential('1021', 4, undefined)).toBe(4)
    expect(countedPotential('1021', 4, false)).toBe(0)
    expect(countedPotential('1021', 4, true)).toBe(4)
    expect(countedPotential('1021', 0, true)).toBe(6)
    expect(countedPotential('1021', 4, 2)).toBe(2)
    expect(countedPotential('1021', 99, undefined)).toBe(6)
    expect(countedPotential('1391', 6, true)).toBe(0)
  })

  it('counts nothing at level 0', () => {
    for (const id of AWAKENED_AGENTS) {
      const counted = kitAt(id, 0).applied.filter((a) => a.counted && a.effect.minPotential)
      expect(counted, id).toEqual([])
    }
  })

  it('has a damage effect for everyone but Lycaon, on from level 2', () => {
    for (const id of AWAKENED_AGENTS) {
      const effects = (KIT_EFFECTS[id] ?? []).filter((effect) => effect.minPotential)
      expect(effects.length > 0, id).toBe(id !== '1141')
    }
  })

  it('gives each level its own value', () => {
    expect([2, 6].map((level) => added('1021', level, ZzzStats.CRIT_DMG))).toEqual([20, 60])
    expect([2, 6].map((level) => added('1041', level, ZzzStats.CRIT_DMG))).toEqual([16, 48])
    expect(added('1021', 6, ZzzStats.CRIT_DMG, { 'nekomata-potential': false })).toBe(0)
    expect(added('1101', 1, ZzzStats.ELEMENT_DMG)).toBe(35)
    expect(added('1101', 1, ZzzStats.CRIT_DMG)).toBe(0)
    expect(kitAt('1261', 6).anomalyBonus.assault?.critDmg).toBe(80)
    expect(kitAt('1331', 6).anomalyBonus.abloom?.buff).toBe(65)
    // 25% from the Additional Ability becomes 50%
    expect(AFTERSHOCK_HITS['1381']).toBeDefined()
    expect(kitAt('1381', 6).kindBonus.aftershock).toBe(50)
  })

  it('Ellen ignores Ice RES only at 10 stacks', () => {
    expect(added('1191', 6, ZzzStats.CRIT_DMG)).toBeCloseTo(48)
    expect(kitAt('1191', 6).resIgnore).toBe(10)
    expect(kitAt('1191', 6, { 'ellen-potential': 9 }).resIgnore).toBe(0)
  })

  it('gives the squad its part at the giver\'s level', () => {
    const member = (agentId: string, specialty: string, potential = 0): SquadMember => ({
      agentId,
      name: agentId,
      element: 'Fire',
      specialty,
      mindscape: 0,
      levels: TOP_SKILL_LEVELS,
      potential,
    })
    const value = (id: string, buff: string, potential: number, specialty: string, penRatio = 0) => {
      const giver = member(id, 'Stun', potential)
      const receiver = member('x', specialty)
      return AGENT_BUFFS[id].find((b) => b.id === buff)!
        .value({ giver, receiver, squad: [receiver, giver], refinement: 1, setting: true, giverStats: { penRatio } as FinalStats })
    }
    expect(value('1101', 'koleda-potential-crit-dmg', 6, 'Attack')).toBe(35)
    expect(value('1101', 'koleda-potential-crit-dmg', 6, 'Armorer')).toBe(0)
    expect(value('1101', 'koleda-potential-laceration', 6, 'Armorer')).toBe(12)
    expect(value('1101', 'koleda-potential-dmg', 0, 'Attack')).toBe(0)
    expect(value('1211', 'rina-potential-atk', 6, 'Attack', 48.4)).toBeCloseTo(400)
    expect(value('1211', 'rina-potential-atk', 6, 'Attack', 90)).toBe(576)
    expect(value('1211', 'rina-potential-atk', 0, 'Attack', 90)).toBe(0)
    expect(value('1331', 'vivian-potential-disorder', 2, 'Anomaly')).toBe(15)
  })
})
