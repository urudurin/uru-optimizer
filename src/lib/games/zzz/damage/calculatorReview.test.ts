import {
  KIT_EFFECTS,
  resolveZzzCombat,
  type ZzzCombatEffect,
  type ZzzCombatGear,
} from 'lib/games/zzz/damage/combatEffects'
import {
  agentHits,
  defaultRotation,
  hitKey,
  hitMultiplier,
} from 'lib/games/zzz/damage/damage'
import type { SquadAgent } from 'lib/games/zzz/data/additionalAbilities'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
import { W_ENGINE_PASSIVES } from 'lib/games/zzz/data/wEnginePassives'
import { W_ENGINE_TEAM_BUFFS } from 'lib/games/zzz/team/buffs'
import { ZzzStats } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// What the comparison with ZztIsolation/zzz_calculator found (Dec 31 2026), each checked against the in-game text

const kit = (id: string, mindscape = 0, potential = 0, gear?: ZzzCombatGear) =>
  resolveZzzCombat(id, mindscape, {}, gear, false, [], TOP_SKILL_LEVELS, potential)
const worn = (id: string, wEngineId: string, specialty: string, element: string, refinement = 1) =>
  kit(id, 0, 0, { wEngineId, refinement, sets: [], specialty, element })
const multiplier = (id: string, key: string) => hitMultiplier(agentHits(id).find((hit) => hitKey(hit) === key)!, 12)

// What an effect gives, without its name and toggle
const FIELDS = [
  'stats',
  'kinds',
  'skills',
  'resIgnore',
  'defIgnore',
  'kindDefIgnore',
  'kindResIgnore',
  'kindCritRate',
  'kindCritDmg',
  'dmgTaken',
  'sheerDmg',
  'sharpDmg',
  'anomalies',
  'stunBonus',
  'hitScale',
  'hitAdd',
] as const
const given = (effect: ZzzCombatEffect) =>
  JSON.stringify(FIELDS.flatMap((field) => {
    const value = (effect[field] as ((context: unknown) => unknown) | undefined)?.({
      mindscape: effect.minMindscape,
      potential: 6,
      setting: effect.toggle?.kind === 'stacks' ? effect.toggle.max : true,
      enemyStunned: false,
      levels: TOP_SKILL_LEVELS,
      core: 6,
    })
    return value ? [[field, value]] : []
  }))

describe('kits', () => {
  // Caesar's Mindscape 1 and Rina's 2 were in both combatEffects.ts and mindscapes.ts
  it('no Mindscape gives the same thing twice', () => {
    const twice = Object.entries(KIT_EFFECTS).flatMap(([id, effects]) => {
      const seen = new Set<string>()
      return effects.filter((effect) => effect.minMindscape).flatMap((effect) => {
        const what = given(effect)
        if (what === '[]') return []
        const key = `${effect.minMindscape} ${what}`
        const again = seen.has(key)
        seen.add(key)
        return again ? [`${id}: ${effect.label}`] : []
      })
    })
    expect(twice).toEqual([])
    expect(kit('1071', 1).resIgnore).toBe(15)
    // The 10 is her Additional Ability's
    expect(kit('1211', 2).statEffects.filter(({ stat }) => stat === ZzzStats.ELEMENT_DMG).map(({ value }) => value)).toEqual([10, 15])
  })

  it('Jane: ATK from Anomaly Proficiency, and Salchow Jump by Awakened Potential', () => {
    expect(kit('1261').statEffects).toContainEqual(
      expect.objectContaining({ stat: ZzzStats.ATK, fromStat: { stat: 'anomalyProficiency', above: 120, per: 2, max: 600 } }),
    )
    // The official wiki's 602.2% at level 12
    expect(multiplier('1261', 'BasicAttackSalchowJump:0') * kit('1261').hitScale['BasicAttackSalchowJump:0']).toBeCloseTo(602.2, 0)
    expect(kit('1261', 0, 1).hitScale).toEqual({})
  })

  it('Cissia: a Venomous Bite is 1,339%, an extra strike 401.7%', () => {
    const { counts } = defaultRotation('1521')
    const total = ['EXSpecialAttackVenomousBite:0', 'EXSpecialAttackVenomousBite:1'].reduce((sum, key) => sum + counts[key] * multiplier('1521', key), 0)
    expect(total).toBeCloseTo(2 * 1339 + 3 * 401.7, 0)
  })

  it('Yanagi, Miyabi, Banyue, Yidhari and Soldier 11', () => {
    expect(kit('1221').statEffects).toContainEqual(expect.objectContaining({ stat: ZzzStats.PEN_RATIO, value: 10 }))
    expect(kit('1221').statEffects.filter(({ stat }) => stat === ZzzStats.ELEMENT_DMG).map(({ value }) => value)).toEqual([10, 20])
    expect(kit('1091', 2).skillBonus.BasicAttackKazahana).toBe(30)
    expect(kit('1471', 1).kindSheerDmg.BasicAttackCrushingPeaks).toBe(10)
    expect(kit('1471', 0).kindSheerDmg).toEqual({})
    expect(kit('1051').skillBonus['BasicAttackCrushingStrike:3']).toBe(30)
    // Not with Lucia, who gives her the same
    const wellspring = (squad: SquadAgent[]) => resolveZzzCombat('1051', 0, {}, undefined, false, squad).statEffects.some(({ stat }) => stat === ZzzStats.HP_P)
    expect(wellspring([{ id: '1451', element: 'Ether', specialty: 'Support' }])).toBe(false)
    expect(wellspring([{ id: '1481', element: 'Physical', specialty: 'Stun' }])).toBe(true)
    expect(kit('1041', 2).kindBonus).toMatchObject({ basic: 36, dash: 36, dodgeCounter: 36 })
  })

  it('Caesar and Seth have their Counter Assists', () => {
    expect(multiplier('1071', 'CounterAssistBastionSuppression:0')).toBeCloseTo(1852.4, 1)
    expect(multiplier('1271', 'CounterAssistThunderclapSuppressor:0')).toBeCloseTo(1684.6, 1)
  })
})

describe('W-Engines', () => {
  it('ignore RES and DEF for the right hits', () => {
    expect(worn('1321', '14132', 'Attack', 'Fire').kindResIgnore).toEqual({ chain: 25, ult: 25 })
    expect(worn('1321', '14132', 'Attack', 'Fire', 5).kindResIgnore).toEqual({ chain: 40, ult: 40 })
    expect(worn('1461', '14146', 'Attack', 'Electric').kindDefIgnore).toEqual({ basic: 20, ult: 20 })
    expect(worn('1551', '14155', 'Attack', 'Ether').resIgnore).toBe(16)
    // Pyrois only
    const zhuYuan = worn('1241', '14155', 'Attack', 'Ether')
    expect(zhuYuan.resIgnore).toBe(0)
    expect(zhuYuan.applied.find(({ effect }) => effect.id === 'sol-exuvia')?.reason).toBe('Only for Pyrois')
  })

  it('raise the right DMG', () => {
    expect(worn('1541', '14154', 'Anomaly', 'Ice').anomalyBonus.abloom?.buff).toBe(35)
    expect(worn('1371', '14137', 'Rupture', 'Ether').kindSheerDmg).toEqual({ exSpecial: 20, ult: 20 })
    expect(worn('1241', '14124', 'Attack', 'Ether').kindBonus).toMatchObject({ basic: 35, dash: 35 })
    expect(W_ENGINE_PASSIVES['14102'](1).map(({ value }) => value)).toEqual([20])
    expect(W_ENGINE_PASSIVES['14102'](5).map(({ value }) => value)).toEqual([40])
    expect(W_ENGINE_TEAM_BUFFS['14139'].every(({ element }) => element === undefined)).toBe(true)
  })

  it('give Anomaly Mastery and Impact', () => {
    const flat = (id: string, stat: string) => W_ENGINE_PASSIVES[id](1).find((effect) => effect.stat === stat)?.value
    expect(flat('14140', ZzzStats.ANOMALY_MASTERY_FLAT)).toBe(60)
    expect(flat('14141', ZzzStats.ANOMALY_MASTERY_FLAT)).toBe(30)
    expect(flat('12005', ZzzStats.ANOMALY_MASTERY_FLAT)).toBe(10)
    expect(flat('14157', ZzzStats.IMPACT_FLAT)).toBe(30)
  })
})
