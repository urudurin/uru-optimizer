import {
  resolveZzzCombat,
  withExtraHits,
} from 'lib/games/zzz/damage/combatEffects'
import {
  agentHits,
  defaultRotation,
  hitKey,
} from 'lib/games/zzz/damage/damage'
import { MIYABI } from 'lib/games/zzz/data/agents'
import { agentFromEnka } from 'lib/games/zzz/data/enkaGameData'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
import {
  computeStats,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import {
  AGENT_BUFFS,
  type SquadMember,
  type ZzzBuffContext,
} from 'lib/games/zzz/team/buffs'
import { ZzzStats } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// What the second check of 19 agents against their in-game text found (Jan 1 2027)

const kit = (id: string, mindscape = 0, stunned = false) => resolveZzzCombat(id, mindscape, {}, undefined, stunned)
const more = (id: string, from: number, to: number, stunned = false) => {
  const [low, high] = [kit(id, from, stunned), kit(id, to, stunned)]
  return (kind: string) => ((high.kindBonus as Record<string, number>)[kind] ?? 0) - ((low.kindBonus as Record<string, number>)[kind] ?? 0)
}
const statSum = (id: string, mindscape: number, stat: string) =>
  kit(id, mindscape).statEffects.filter((effect) => effect.stat === stat).reduce((sum, { value }) => sum + value, 0)

describe('The 19 agents, checked a second time', () => {
  it('Lycaon M6 goes up to 5 charged hits', () => {
    expect(statSum('1141', 6, ZzzStats.ELEMENT_DMG) - statSum('1141', 5, ZzzStats.ELEMENT_DMG)).toBe(50)
  })

  it('Anby M6 is for Basic and Dash Attacks, M2 for Thunderbolt on a stunned enemy', () => {
    const m6 = more('1011', 5, 6)
    expect([m6('basic'), m6('dash'), m6('exSpecial')]).toEqual([45, 45, 0])
    expect(more('1011', 0, 2, true)('basic')).toBe(0)
    expect(kit('1011', 2, true).skillBonus.BasicAttackThunderbolt).toBe(30)
    expect(kit('1011', 2).skillBonus.BasicAttackThunderbolt ?? 0).toBe(0)
  })

  it('Piper M2 is for her smashes only', () => {
    expect(statSum('1281', 2, ZzzStats.ELEMENT_DMG)).toBe(statSum('1281', 0, ZzzStats.ELEMENT_DMG))
    const { skillBonus: skills } = kit('1281', 2)
    expect([skills.SpecialAttackOneTrillionTons, skills.EXSpecialAttackReallyHeavy, skills.UltimateHoldOnTight]).toEqual([40, 40, 40])
  })

  it('Hugo M6: his EX Special gets the Totalize bonuses on an enemy that isn\'t stunned, his Ultimate doesn\'t', () => {
    const [m2, m6, stunned] = [kit('1291', 2), kit('1291', 6), kit('1291', 6, true)]
    expect(m2.kindBonus.exSpecial ?? 0).toBe(0)
    expect([m6.kindBonus.exSpecial, m6.kindBonus.ult]).toEqual([100, 0])
    expect([m6.kindCritRate.exSpecial, m6.kindCritDmg.exSpecial, m6.kindDefIgnore.exSpecial]).toEqual([12, 30, 15])
    expect([m6.kindCritRate.ult, m6.kindCritDmg.ult, m6.kindDefIgnore.ult]).toEqual([0, 0, 0])
    expect([stunned.kindBonus.exSpecial, stunned.kindBonus.ult]).toEqual([100, 100])
  })

  it('Seth has his own shield\'s Anomaly Proficiency', () => {
    expect(statSum('1271', 0, ZzzStats.ANOMALY_PROFICIENCY)).toBe(100)
  })

  it('Corin M6 counts on every chainsaw detonation', () => {
    const { hitAdd } = kit('1061', 6)
    const hits = agentHits('1061').map(hitKey)
    expect(Object.keys(hitAdd)).toHaveLength(5)
    for (const [key, points] of Object.entries(hitAdd)) {
      expect(hits, key).toContain(key)
      expect(points, key).toBe(60)
    }
  })

  it('Pulchra M6 repeats Nightmare Shadow twice more', () => {
    const shadow = 'SpecialAttackRendingClawNightmareShadow:0'
    const usual = defaultRotation('1351')
    const count = (mindscape: number) => withExtraHits(usual, kit('1351', mindscape).extraHits).counts[shadow]
    expect(count(6) - count(5)).toBe(2)
  })

  const member = (agentId: string, specialty: string, mindscape = 0): SquadMember => ({
    agentId,
    name: agentId,
    element: 'Fire',
    specialty,
    mindscape,
    levels: TOP_SKILL_LEVELS,
  })
  const giverStats = computeStats({ agent: MIYABI, wEngineRefinement: 1, coreSkillLevel: 6, discs: [], conditions: statScreenConditions() }).stats

  it('Dialyn M2 gives the squad 15% DMG without an Attack or Rupture agent', () => {
    const dmg = (mindscape: number, specialty: string) => {
      const [giver, receiver] = [member('1481', 'Stun', mindscape), member('1171', specialty)]
      const context: ZzzBuffContext = { giver, giverStats, receiver, squad: [receiver, giver], refinement: 1, setting: true }
      return AGENT_BUFFS['1481'].filter((buff) => buff.stat === ZzzStats.ELEMENT_DMG && !buff.blockedBy?.(context))
        .reduce((sum, buff) => sum + buff.value(context), 0)
    }
    expect([dmg(0, 'Anomaly'), dmg(2, 'Anomaly'), dmg(0, 'Attack'), dmg(2, 'Attack')]).toEqual([0, 15, 40, 55])
  })

  it('Norma turns her squad\'s Sheer Force into ATK, up to 1,200, and has none of her own', () => {
    const entry = {
      ProfessionType: 'Stun',
      ElementTypes: ['Fire'],
      BaseProps: { 11101: 600, 12101: 120, 13101: 50 },
      GrowthProps: {},
      PromotionProps: [],
    } as unknown as Parameters<typeof agentFromEnka>[1]
    const norma = agentFromEnka('1571', entry, 'Norma')
    const atk = (sheerForce: number) =>
      computeStats({
        agent: norma,
        wEngineRefinement: 1,
        coreSkillLevel: 6,
        discs: [],
        conditions: statScreenConditions(),
        teamEffects: [
          ...kit('1571').statEffects.filter(({ stat }) => stat === ZzzStats.ATK),
          { stat: ZzzStats.SHEER_FORCE_FLAT, value: sheerForce, source: 'Squad', confidence: 'sourced' },
        ],
      }).stats
    expect(atk(0).sheerForce).toBe(0)
    expect(atk(600).atk - atk(0).atk).toBeCloseTo(750)
    expect(atk(1440).atk - atk(0).atk).toBeCloseTo(1200)
  })
})
