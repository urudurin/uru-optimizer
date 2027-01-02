import {
  KIT_EFFECTS,
  resolveZzzCombat,
} from 'lib/games/zzz/damage/combatEffects'
import {
  rotationAnomaly,
} from 'lib/games/zzz/damage/damage'
import type { SquadAgent } from 'lib/games/zzz/data/additionalAbilities'
import { AGENT_BUFFS } from 'lib/games/zzz/team/buffs'
import { ZzzStats } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Squad buffs that reach the agent who gives them too: in their own kit as well as in team/buffs.ts

const kit = (id: string, mindscape = 0, squad: SquadAgent[] = []) => resolveZzzCombat(id, mindscape, {}, undefined, false, squad)
const stat = (id: string, name: string, mindscape = 0) => kit(id, mindscape).statEffects.filter((effect) => effect.stat === name)

describe('Squad buffs on their giver', () => {
  it('Nicole: DEF -40%, Ether DMG and Mindscape 6', () => {
    expect(kit('1031').defIgnore).toBe(40)
    expect(stat('1031', ZzzStats.ELEMENT_DMG).map(({ value }) => value)).toEqual([25])
    expect(stat('1031', ZzzStats.CRIT_RATE, 6).map(({ value }) => value)).toEqual([15])
  })

  it('Yuzuha: Tanuki Wish, and anomalies from her Anomaly Mastery up to the cap', () => {
    expect(stat('1411', ZzzStats.ATK)[0].fromStat).toMatchObject({ per: 0.4, max: 1200 })
    expect([0, 2].map((mindscape) => stat('1411', ZzzStats.ELEMENT_DMG, mindscape)[0].value)).toEqual([15, 30])
    expect(kit('1411', 1).resIgnore).toBe(10)
    const rotation = { counts: { 'anomaly:assault': 1 }, skillLevel: 12 } as Parameters<typeof rotationAnomaly>[2]
    const perAm = rotationAnomaly('1411', 'Physical', rotation, [], kit('1411').anomalyBonus).anomalyPerAm
    expect(perAm).toMatchObject({ above: 100, upTo: 100 })
    expect(kit('1411', 6).anomalyBonus.disorder?.add).toBe(210)
  })

  it('Zhao, Soukaku, Pan Yinhu, Rina, Astra Yao', () => {
    expect(stat('1341', ZzzStats.ATK)[0].value).toBe(1000)
    expect(stat('1341', ZzzStats.ELEMENT_DMG)[0]).toMatchObject({ value: 10, fromStat: { above: 15000, max: 40 } })
    expect([0, 1].map((mindscape) => kit('1341', mindscape).resIgnore)).toEqual([0, 15])
    expect(stat('1131', ZzzStats.ATK)[0].fromStat).toMatchObject({ per: 0.4, max: 1000 })
    expect([0, 1].map((mindscape) => kit('1421', mindscape).dmgTaken)).toEqual([20, 30])
    expect(kit('1211').anomalyBonus.shock?.add).toBeGreaterThan(0)
    expect(kit('1311', 1).resIgnore).toBe(18)
    expect([0, 2].map((mindscape) => stat('1311', ZzzStats.ATK, mindscape)[0].fromStat?.max)).toEqual([1200, 1600])
  })

  it('Ether Veil: Wellspring counts once, from a teammate when one opens it', () => {
    const lucia = { id: '1451', element: 'Ether', specialty: 'Support' } as SquadAgent
    const hp = (squad: SquadAgent[]) => kit('1341', 0, squad).statEffects.filter((effect) => effect.stat === ZzzStats.HP_P).length
    expect([hp([]), hp([lucia])]).toEqual([1, 0])
  })

  it('Every agent with a squad buff on the enemy\'s DEF, RES or DMG taken has it in their own kit', () => {
    // For someone else only: Seed's partner has hers in her kit by another name, Lycaon's is for the other attributes
    const missing = Object.entries(AGENT_BUFFS).filter(([id, buffs]) => {
      const own = KIT_EFFECTS[id] ?? []
      return buffs.some(({ stat: key }) => key === 'defShred' || key === 'resShred' || key === 'dmgTaken')
        && !own.some((effect) =>
          effect.defIgnore || effect.resIgnore || effect.dmgTaken || effect.defIgnoreFromStat || effect.anomalies || effect.kindResIgnore
        )
    })
    expect(missing.map(([id]) => id)).toEqual([])
  })
})
