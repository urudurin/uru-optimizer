import {
  KIT_EFFECTS,
  resolveZzzCombat,
  withExtraHits,
} from 'lib/games/zzz/damage/combatEffects'
import {
  agentHits,
  anomalyHits,
  DEFAULT_ENEMY,
  defaultRotation,
  hitKey,
  hitMultiplier,
  NO_DEBUFFS,
  type Rotation,
  rotationAnomaly,
  rotationDamage,
  rotationSkills,
} from 'lib/games/zzz/damage/damage'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import {
  zzzDamageDefaults,
  zzzDamageSetup,
} from 'lib/games/zzz/optimizer/damageSetup'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'
import { ZzzStats } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Kafka, Sunna, Sigrid, Cissia, Promeia and Starlight Billy (Dec 29 2026): numbers worked out by hand from the skill text
const KITS: [string, string][] = [['1651', 'Electric'], ['1491', 'Physical'], ['1591', 'Ice'], ['1521', 'Electric'], ['1541', 'Ice'], ['1531', 'Physical']]

const stats: FinalStats = {
  hp: 10000,
  atk: 2000,
  def: 700,
  impact: 90,
  anomalyMastery: 250,
  anomalyProficiency: 300,
  critRate: 50,
  critDmg: 100,
  penRatio: 0,
  pen: 0,
  energyRegen: 2,
  elementDmg: 0,
  sheerForce: 1500,
}
const base = { multiplier: 0, agentLevel: 60, enemy: DEFAULT_ENEMY, debuffs: NO_DEBUFFS }
const def = (ignore = 0) => 794 / (794 + 635 * (1 - ignore))
const one = (key: string): Rotation => ({ counts: { [key]: 1 }, skillLevel: 12 })

function skillDamageOf(agentId: string, element: string, mindscape: number, key: string, settings = {}, sheer = false) {
  const kit = resolveZzzCombat(agentId, mindscape, settings)
  const skills = rotationSkills(agentId, one(key), kit.kindBonus, kit.skillBonus, undefined, {
    defIgnore: kit.kindDefIgnore,
    critDmg: kit.kindCritDmg,
    resIgnore: kit.kindResIgnore,
    penRatio: kit.kindPenRatio,
    sheerDmg: kit.kindSheerDmg,
    scale: kit.hitScale,
    add: kit.hitAdd,
  })
  return rotationDamage(stats, { ...base, ...skills, ...rotationAnomaly(agentId, element, one(key), [], kit.anomalyBonus), scaling: sheer ? 'sheer' : 'atk' })
}

describe('December ZZZ kits', () => {
  it('only names hits that exist, in the kits and in the default rotations', () => {
    for (const [id, element] of KITS) {
      const hits = agentHits(id)
      expect(hits.length).toBeGreaterThan(0)
      const known = new Set<string>([...hits.flatMap((hit) => [hit.kind, hit.skill, hitKey(hit)]), ...anomalyHits(id, element).map((hit) => hit.key)])
      const missing = Object.keys(defaultRotation(id).counts).filter((key) => !known.has(key))
      for (let mindscape = 0; mindscape <= 6; mindscape++) {
        const kit = resolveZzzCombat(id, mindscape, {})
        const scoped = [kit.kindBonus, kit.skillBonus, kit.kindDefIgnore, kit.kindCritDmg, kit.kindResIgnore, kit.kindPenRatio, kit.kindSheerDmg, kit.hitAdd]
        missing.push(...scoped.flatMap((values) => Object.keys(values)).filter((key) => !known.has(key)))
        missing.push(...Object.keys(kit.anomalyBonus).filter((key) => key.startsWith('anomaly:') && !known.has(key)))
      }
      expect(missing).toEqual([])
      expect(new Set(KIT_EFFECTS[id].map((effect) => effect.id)).size).toBe(KIT_EFFECTS[id].length)
    }
  })

  it('Kafka: multipliers at skill level 12', () => {
    const at12 = Object.fromEntries(agentHits('1651').map((hit) => [hitKey(hit), hitMultiplier(hit, 12)]))
    expect(at12['UltimateRequiemForYesterday:0']).toBeCloseTo(3990.5, 6)
    expect(at12['BasicAttackDiscordantEcho:0']).toBeCloseTo(2147, 6)
    expect(at12['AssistFollowUpMonologue:0']).toBeCloseTo(866.6, 6)
  })

  it('Kafka: Polarity Disorder and Lightning Surge with her stun multiplier and Mindscapes', () => {
    // Shock 13s: Disorder 450% + 13 x 125% = 2075%; plus 28 (Discordant Echo) or 20 (Recitative) x AP, all x AP / 100 x 2
    const disorder = (share: number, flat: number) => (2000 * share * 20.75 + flat * 300) * 3 * 2
    expect(skillDamageOf('1651', 'Electric', 0, 'anomaly:polarity:echo')).toBeCloseTo(disorder(0.25, 28) * def() * 1.35, 4)
    expect(skillDamageOf('1651', 'Electric', 1, 'anomaly:polarity:echo')).toBeCloseTo(disorder(0.25, 28) * 1.25 * def() * 1.35, 4)
    expect(skillDamageOf('1651', 'Electric', 6, 'anomaly:surge:recitative'))
      .toBeCloseTo(disorder(0.15, 20) * 1.25 * def(0.3) * 1.35 * 1.15, 4)
    // Shock itself has none of that
    expect(skillDamageOf('1651', 'Electric', 0, 'anomaly:shock')).toBeCloseTo(2000 * 16.25 * 3 * 2 * def(), 4)
  })

  it('Kafka: a stunned enemy keeps its own multiplier when that is higher', () => {
    const kit = resolveZzzCombat('1651', 0, {})
    const anomaly = rotationAnomaly('1651', 'Electric', one('anomaly:disorder'), [], kit.anomalyBonus)
    const at = (stunMultiplier: number, stunned = true) => rotationDamage(stats, { ...base, ...anomaly, enemy: { ...DEFAULT_ENEMY, stunned, stunMultiplier } })
    expect(at(150) / at(150, false)).toBeCloseTo(1.5 / 1.35, 6)
    expect(at(120)).toBeCloseTo(at(150, false), 6)
  })

  it('Promeia: Abloom with DEF ignore, Anomaly Mastery and her Mindscapes', () => {
    // A fixed 635% of ATK (not of the anomaly), x (1 + 0.35% x 100) from 250 Anomaly Mastery, 40% DEF ignore
    const abloom = (multiplier: number) => 2000 * multiplier * 3 * 2 * 1.35
    expect(skillDamageOf('1541', 'Ice', 0, 'anomaly:abloom:trial')).toBeCloseTo(abloom(6.35) * def(0.4), 4)
    expect(skillDamageOf('1541', 'Ice', 2, 'anomaly:abloom:trial')).toBeCloseTo(abloom(7.55) * def(0.6), 4)
    expect(skillDamageOf('1541', 'Ice', 6, 'anomaly:abloom:chain')).toBeCloseTo(abloom(1) * def(0.6) * 1.15, 4)
    expect(skillDamageOf('1541', 'Ice', 0, 'anomaly:shatter')).toBeCloseTo(2000 * 5 * 3 * 2 * def(), 4)
  })

  it('Sigrid: PEN Ratio on her spear hits only, Mindscape 6 multiplier, Contamination off to start', () => {
    const stage3 = 'BasicAttackConvergingSpear3rdStage:0'
    // Tempered +20%, 50% x 100% CRIT
    expect(skillDamageOf('1591', 'Ice', 6, stage3)).toBeCloseTo(2000 * (16.297 + 1) * 1.2 * 1.5 * def(0.24), 0)
    expect(skillDamageOf('1591', 'Ice', 2, 'BasicAttackFrostTippedSpear:0')).toBeCloseTo(2000 * 1.54 * 1.5 * def(), 0)
    expect(skillDamageOf('1591', 'Ice', 2, 'BasicAttackFrostTippedSpear:3')).toBeCloseTo(2000 * 4.421 * 1.5 * def(0.24), 0)
    const contamination = (settings: Record<string, boolean>) =>
      resolveZzzCombat('1591', 0, settings).applied.find((entry) => entry.effect.id === 'sigrid-ability-contamination')?.counted
    expect(contamination({})).toBe(false)
    expect(contamination({ 'sigrid-ability-contamination': true })).toBe(true)
  })

  it('Cissia: Corrode Bone\'s extra multiplier and DEF ignore from Energy Regen', () => {
    expect(skillDamageOf('1521', 'Electric', 0, 'CorrodeBone:0')).toBeCloseTo(2000 * (2.544 + 3.35) * 1.5 * def(), 0)
    const ignore = (mindscape: number, energyRegen: number) => {
      const defIgnoreFromStat = resolveZzzCombat('1521', mindscape, {}).defIgnoreFromStat
      return rotationDamage({ ...stats, energyRegen }, { ...base, multiplier: 100, defIgnoreFromStat }) / (2000 * 1.5)
    }
    // 6% + 5 x 1% at 2.0; 25% from 3.68; x1.4 at Mindscape 1
    expect(ignore(0, 2)).toBeCloseTo(def(0.11), 6)
    expect(ignore(0, 4)).toBeCloseTo(def(0.25), 6)
    expect(ignore(1, 4)).toBeCloseTo(def(0.35), 6)
  })

  it('Sigrid: Mindscape 1 adds a 100% of ATK hit with the Converging Spear bonuses', () => {
    const counts = (mindscape: number, rotation = defaultRotation('1591'), settings = {}) =>
      withExtraHits(rotation, resolveZzzCombat('1591', mindscape, settings).extraHits).counts['ConvergingSpearExtra:0']
    expect(counts(0)).toBeUndefined()
    expect(counts(1)).toBe(2)
    expect(counts(1, defaultRotation('1591'), { 'sigrid-m1-extra': 5 })).toBe(5)
    // No Converging Spear, no extra hit
    expect(counts(1, one('UltimateFrozenHeavens:0'))).toBeUndefined()
    expect(skillDamageOf('1591', 'Ice', 2, 'ConvergingSpearExtra:0')).toBeCloseTo(2000 * 1 * 1.2 * 1.5 * def(0.24), 0)
  })

  it('Cissia: her Mindscapes add Corrode Bones to the rotation\'s 12', () => {
    const bones = (mindscape: number, stunned = false, settings = {}, rotation = defaultRotation('1521')) =>
      withExtraHits(rotation, resolveZzzCombat('1521', mindscape, settings, undefined, stunned).extraHits).counts['CorrodeBone:0']
    expect(bones(0, true)).toBe(12)
    expect(bones(1)).toBe(12)
    expect(bones(1, false, { 'cissia-m1-corrode': 3 })).toBe(15)
    expect(bones(2)).toBe(12)
    expect(bones(2, true)).toBe(18)
    expect(bones(4)).toBe(16)
    expect(bones(6, true)).toBe(28)
    // The rotation itself is left alone, and one without Corrode Bones stays without
    expect(defaultRotation('1521').counts['CorrodeBone:0']).toBe(12)
    expect(bones(6, true, {}, one('UltimateOphidiophobia:0'))).toBeUndefined()
  })

  it('Shining Aria: DMG +25% only while the Enemy card says stunned', () => {
    const gear = { refinement: 1, sets: [{ setId: 'shining-aria', pieces: 4 as const }], specialty: 'Attack', element: 'Ice' }
    const dmg = (stunned: boolean) =>
      resolveZzzCombat('1591', 0, {}, gear, stunned).statEffects.filter((effect) => effect.stat === ZzzStats.ELEMENT_DMG).reduce(
        (sum, effect) => sum + effect.value,
        0,
      )
    expect(dmg(true) - dmg(false)).toBe(25)
  })

  it('Starlight Billy: Sheer Force hits with Starlight and Mindscape 6', () => {
    const key = 'BasicAttackFullThrottleStarlight:0'
    expect(skillDamageOf('1531', 'Physical', 0, key, {}, true)).toBeCloseTo(1500 * 20.871 * 1.4 * 1.5, 0)
    expect(skillDamageOf('1531', 'Physical', 6, key, {}, true)).toBeCloseTo(1500 * 22.871 * 1.9 * 1.5 * 1.18, 0)
  })

  it('reaches the optimizer\'s damage setup', () => {
    const agent = { ...Object.values(AGENTS)[0], id: '1521', element: 'Electric', specialty: 'Attack' } as AgentData
    AGENTS['1521'] = agent
    try {
      const { damageSetup } = zzzDamageSetup(agent, zzzDamageDefaults('1521'), { refinement: 1, wEngineId: '' }, true, {
        builds: [],
        discs: [],
      })
      expect(damageSetup.defIgnoreFromStat?.max).toBe(25)
      expect(damageSetup.multiplier).toBeGreaterThan(12 * 589.4)
    } finally {
      delete AGENTS['1521']
    }
  })
})
