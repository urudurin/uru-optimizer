import { resolveZzzCombat } from 'lib/games/zzz/damage/combatEffects'
import {
  defaultRotation,
  rotationDamage,
  rotationSkills,
} from 'lib/games/zzz/damage/damage'
import {
  type DamageSetup,
  DEFAULT_ENEMY,
  NO_DEBUFFS,
} from 'lib/games/zzz/damage/damage'
import { MIYABI } from 'lib/games/zzz/data/agents'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
import {
  computeStats,
  type FinalStats,
} from 'lib/games/zzz/stats/computeStats'
import {
  AGENT_BUFFS,
  type SquadMember,
  type ZzzBuffContext,
} from 'lib/games/zzz/team/buffs'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Kit effects found missing in the Dec 30 2026 review: who gets each squad buff, and hand-worked numbers for the new hits

const member = (agentId: string, element: string, specialty: string, more: Partial<SquadMember> = {}): SquadMember => ({
  agentId,
  name: agentId,
  element,
  specialty,
  mindscape: 0,
  levels: TOP_SKILL_LEVELS,
  ...more,
})
const DIALYN = member('1481', 'Physical', 'Stun')
const LYCAON = member('1141', 'Ice', 'Stun', { faction: 'VictoriaHousekeepingCo' })
const ORPHIE = member('1301', 'Fire', 'Attack')
const YANAGI = member('1221', 'Electric', 'Anomaly')
const PHOENIX = member('1641', 'Fire', 'Anomaly')
const SUNBRINGER = member('1601', 'Fire', 'Armorer')
const SEED = member('1461', 'Electric', 'Attack')
const MIYABI_MEMBER = member('1091', 'Ice', 'Anomaly')
const ASTRA = member('1311', 'Ether', 'Support')

const STATS = computeStats({ agent: MIYABI, wEngineRefinement: 1, coreSkillLevel: 6, discs: [] } as unknown as Parameters<typeof computeStats>[0]).stats

const buffOf = (giver: SquadMember, id: string) => AGENT_BUFFS[giver.agentId].find((buff) => buff.id === id)!
const context = (giver: SquadMember, receiver: SquadMember, third: SquadMember, giverStats: Partial<FinalStats> = {}): ZzzBuffContext => ({
  giver,
  giverStats: { ...STATS, ...giverStats },
  receiver,
  squad: [receiver, giver, third],
  refinement: 1,
  setting: true,
})

describe('squad buffs', () => {
  it('Dialyn\'s DMG +40% needs an Attack or Rupture agent', () => {
    const buff = buffOf(DIALYN, 'dialyn-dmg')
    expect(buff.value(context(DIALYN, SEED, ASTRA))).toBe(40)
    expect(buff.value(context(DIALYN, SUNBRINGER, ASTRA))).toBe(0)
    expect(buff.blockedBy!(context(DIALYN, SUNBRINGER, ASTRA))).toBe('Needs an Attack or Rupture agent')
    expect(buff.value(context(DIALYN, SUNBRINGER, SEED))).toBe(40)
  })

  it('Lycaon helps every attribute, Ice through its RES', () => {
    const buff = buffOf(LYCAON, 'lycaon-other-dmg')
    expect(buff.value(context(LYCAON, SEED, ASTRA))).toBe(30)
    expect(buff.value(context(LYCAON, MIYABI_MEMBER, ASTRA))).toBe(0)
  })

  it('Orphie & Magus share Zeroed In, their DEF ignore only with Aftershock dealers', () => {
    const atk = buffOf(ORPHIE, 'orphie-zeroed-in-atk')
    expect(atk.value(context(ORPHIE, SEED, ASTRA, { energyRegen: 1.2 }))).toBe(280)
    expect(atk.value(context(ORPHIE, SEED, ASTRA, { energyRegen: 2 }))).toBeCloseTo(360)
    expect(atk.value(context(ORPHIE, SEED, ASTRA, { energyRegen: 5 }))).toBe(700)
    const def = buffOf(ORPHIE, 'orphie-aftershock-def')
    expect(def.value(context(ORPHIE, SEED, ASTRA))).toBe(0)
    expect(def.value(context(ORPHIE, member('1381', 'Electric', 'Attack'), ASTRA))).toBe(25)
  })

  it('Yanagi and Phoenix change the squad\'s anomalies', () => {
    const disorder = buffOf(YANAGI, 'yanagi-disorder')
    expect(disorder.value(context(YANAGI, SEED, ASTRA))).toBe(0)
    const add = disorder.value(context(YANAGI, MIYABI_MEMBER, ASTRA))
    expect(disorder.anomalies!(add, YANAGI, [])).toEqual({ disorder: { add: 250 } })

    const sear = buffOf(PHOENIX, 'phoenix-sear')
    const rate = sear.value(context(PHOENIX, MIYABI_MEMBER, YANAGI, { anomalyMastery: 205 }))
    expect(rate).toBeCloseTo(65)
    expect(sear.anomalies!(rate, PHOENIX, [MIYABI_MEMBER, PHOENIX, YANAGI]).disorder).toEqual({ critRate: rate, critDmg: 40 })
    expect(sear.anomalies!(rate, PHOENIX, [MIYABI_MEMBER, PHOENIX, ASTRA]).disorder!.critDmg).toBe(25)
  })
})

describe('the agents\' own hits', () => {
  const damage = (agentId: string, counts: Record<string, number>, stats: FinalStats, debuffs = NO_DEBUFFS) => {
    const kit = resolveZzzCombat(agentId, 0, {})
    const skills = rotationSkills(agentId, { counts, skillLevel: 12 }, kit.kindBonus, kit.skillBonus, undefined, {
      resIgnore: kit.kindResIgnore,
      bonusFromStat: kit.skillsFromStat,
    })
    return rotationDamage(stats, { ...skills, agentLevel: 60, enemy: { ...DEFAULT_ENEMY, def: 0 }, debuffs } as DamageSetup)
  }
  const stats: FinalStats = { ...STATS, atk: 1000, critRate: 0, critDmg: 50, elementDmg: 50, penRatio: 0, pen: 0, anomalyProficiency: 200 }

  it('Afterburn\'s DMG Bonus grows with Anomaly Proficiency, up to 30%', () => {
    expect(damage('1171', { 'Afterburn:0': 2 }, stats)).toBeCloseTo(1000 * 7 * (1 + 0.5 + 0.2))
    expect(damage('1171', { 'Afterburn:0': 2 }, { ...stats, anomalyProficiency: 500 })).toBeCloseTo(1000 * 7 * (1 + 0.5 + 0.3))
  })

  it('Frostburn - Break is 1,500% of ATK, and Roxy\'s +8% reaches direct hits', () => {
    expect(damage('1091', { 'FrostburnBreak:0': 1 }, stats)).toBeCloseTo(1000 * 15 * 1.5)
    expect(damage('1091', { 'FrostburnBreak:0': 1 }, stats, { ...NO_DEBUFFS, directDmg: 8 })).toBeCloseTo(1000 * 15 * 1.5 * 1.08)
  })

  it('Alice\'s Anomaly Proficiency comes from Anomaly Mastery above 140', () => {
    const effect = resolveZzzCombat('1401', 0, {}).statEffects.find((e) => e.fromStat)!
    expect(effect.fromStat).toMatchObject({ stat: 'anomalyMastery', above: 140, per: 1.6 })
  })

  it('counts the new hits in the default rotations', () => {
    for (const [id, key] of [['1021', 'SuperMeanPawprint'], ['1091', 'FrostburnBreak'], ['1171', 'Afterburn'], ['1331', 'ViviansProphecy']]) {
      expect(defaultRotation(id).counts[`${key}:0`], key).toBeGreaterThan(0)
    }
  })
})
