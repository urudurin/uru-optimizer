import {
  KIT_EFFECTS,
  resolveZzzCombat,
  withExtraHits,
} from 'lib/games/zzz/damage/combatEffects'
import {
  agentHits,
  anomalyHits,
  defaultRotation,
  hitKey,
  rotationAnomaly,
  rotationDamage,
} from 'lib/games/zzz/damage/damage'
import { rotationDaze } from 'lib/games/zzz/damage/daze'
import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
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
  describe,
  expect,
  it,
} from 'vitest'

const { stats: screen } = computeStats({ agent: MIYABI, coreSkillLevel: 6, wEngineRefinement: 1, discs: [], conditions: statScreenConditions() })
const stats: FinalStats = { ...screen, atk: 3000, critRate: 50, critDmg: 100, anomalyProficiency: 300, impact: 100, def: 1000, sheerForce: 1500 }

const kit = (id: string, mindscape: number, settings: Record<string, boolean | number> = {}) => resolveZzzCombat(id, mindscape, settings)
const added = (id: string, mindscape: number, settings: Record<string, boolean | number> = {}) => {
  const usual = defaultRotation(id)
  const { counts } = withExtraHits(usual, kit(id, mindscape, settings).extraHits)
  return Object.fromEntries(
    Object.entries(counts).flatMap(([key, count]) => {
      const more = count - (usual.counts[key] ?? 0)
      return Math.abs(more) > 1e-9 ? [[key, Number(more.toFixed(4))]] : []
    }),
  )
}

type Agent = { element: string, specialty: string }
const damageAt = (
  id: string,
  { element, specialty }: Agent,
  mindscape: number,
  combatSettings: Record<string, boolean | number> = {},
  change: Partial<FinalStats> = {},
) => {
  const agent = { ...MIYABI, id, name: id, element, specialty, coreSkillStats: [] } as typeof MIYABI
  AGENTS[id] ??= agent
  const builds = [{ agentId: id, mindscapeLevel: mindscape, potential: 0 }] as never
  const settings = { ...zzzDamageDefaults(id), combatSettings }
  return zzzDamageSetup(agent, settings, { wEngineId: '', refinement: 1 }, true, { builds, discs: [] }).damageSetup && rotationDamage(
    { ...stats, ...change },
    zzzDamageSetup(agent, settings, { wEngineId: '', refinement: 1 }, true, { builds, discs: [] }).damageSetup,
  )
}

describe('hits Mindscapes add', () => {
  it('are lines the agent has, set off by lines the agent has, under an id of their own', () => {
    for (const [id, effects] of Object.entries(KIT_EFFECTS)) {
      expect(new Set(effects.map((effect) => effect.id)).size, id).toBe(effects.length)
      const lines = new Set([
        ...agentHits(id).map(hitKey),
        ...['Fire', 'Electric', 'Ether', 'Ice'].flatMap((element) => anomalyHits(id, element)).map(({ key }) => key),
      ])
      for (const effect of effects) {
        const context = { mindscape: 6, potential: 6, setting: 1, enemyStunned: true, levels: TOP_SKILL_LEVELS, core: 6 }
        for (const { key, needs } of [effect.extraHits?.(context) ?? []].flat()) {
          expect([key, ...needs].filter((line) => !lines.has(line)), effect.id).toEqual([])
        }
        // A skill, hit or kind a bonus names has to be one of the agent's, or it does nothing (Claret's Maim)
        const skills = new Set(agentHits(id).flatMap((hit) => [hit.skill, hitKey(hit), hit.kind, 'aftershock']))
        const kinds = ['assist', 'quickAssist', 'assistFollowUp', 'dash', 'dodgeCounter', 'special', 'exSpecial', 'chain', 'ult', 'basic']
        const named = [effect.skills, effect.hitScale, effect.hitAdd, effect.kindCritRate, effect.kindCritDmg, effect.kindResIgnore]
          .flatMap((of) => Object.keys(of?.(context) ?? {}))
        expect(named.filter((key) => !skills.has(key) && !kinds.includes(key)), effect.id).toEqual([])
      }
    }
  })

  it('come once for every hit that sets them off', () => {
    // Two EX Special explosions, a Chain Attack and an Ultimate
    expect(added('1101', 6)).toEqual({ 'ExtraExplosion:0': 4 })
    expect(added('1101', 4)).toEqual({})
    expect(added('1461', 6)).toEqual({ 'SlaughterLaser:0': 6 })
    expect(added('1391', 6)).toEqual({ 'Popcorn:0': 36 })
    expect(added('1371', 2)).toMatchObject({ 'EXSpecialAttackEndlessTalismanSuppressionBreak:0': 1 })
    expect(added('1381', 1)).toEqual({ 'SpecialAttackAzureFlash:0': 3 })
    expect(added('1611', 6)).toEqual({ 'SpecialAttackBloodbloomOathCleavingGoldAndIron:2': 2 })
    expect(added('1621', 6)).toEqual({ 'EyeOfTheStorm:2': 2 })
    expect(added('1641', 4)).toEqual({ 'anomaly:abloom:phoenix-m4': 3 })
    // Not in a rotation without the hit that sets them off
    const without = { ...defaultRotation('1461'), counts: { 'UltimateClockworkGardenBloom:0': 1 } }
    expect(withExtraHits(without, kit('1461', 6).extraHits).counts).toEqual(without.counts)
  })

  it('go by the setting where the text leaves the number open', () => {
    expect(added('1321', 6)).toEqual({ 'LunaluxGarroteFollowUp:0': 16 })
    expect(added('1321', 6, { 'evelyn-m6-more': 32 })).toEqual({ 'LunaluxGarroteFollowUp:0': 32 })
    expect(added('1321', 6, { 'evelyn-m6-more': 0 })).toEqual({})
    expect(added('1361', 6)).toEqual({ 'Disconnect:0': 2, 'ArmorBreakRound:0': 1 })
    expect(added('1311', 2)).toEqual({ 'Chord:0': 3, 'Chord:1': 9 })
  })

  it('can take another skill\'s place (Ye Shunguang)', () => {
    expect(added('1431', 6)).toEqual({ 'UltimateCleavingHeavens:0': 0.3333, 'EXSpecialAttackEnlightenedMindReturnToDust:0': -0.3333 })
  })

  it('make Yanagi\'s Polarity Disorder 20% of a Disorder, and 15% more for each extra thrust', () => {
    const share = (mindscape: number, settings = {}) => {
      const rotation = { counts: { 'anomaly:polarity': 1 }, skillLevel: 12 }
      return rotationAnomaly('1221', 'Electric', rotation, [], kit('1221', mindscape, settings).anomalyBonus).anomalyMultiplier!
    }
    // The Disorder after 0s: 450% + 10 x 125%, with her Core Skill's more on it
    const none = { 'yanagi-m2-thrusts': 0, 'yanagi-m6-thrusts': 0 }
    const disorder = share(0) / 0.15
    expect(share(2, none) / disorder).toBeCloseTo(0.2, 9)
    expect(share(2) / disorder).toBeCloseTo(0.5, 9)
    expect(share(6) / disorder).toBeCloseTo(0.8, 9)
    // Two EX Specials with two thrusts more each
    expect(added('1221', 2)).toEqual({ 'EXSpecialAttackGekkaRuten:0': 4 })
  })

  it('scale on what the text says', () => {
    // Alice's on Anomaly Proficiency, always a CRIT. ATK leaves them alone
    const alice = { element: 'Physical', specialty: 'Anomaly' }
    const followUps = (change: Partial<FinalStats>) => damageAt('1401', alice, 6, {}, change) - damageAt('1401', alice, 6, { 'alice-m6-more': 0 }, change)
    expect(followUps({})).toBeGreaterThan(0)
    expect(followUps({ atk: 6000 })).toBeCloseTo(followUps({}), 3)
    expect(followUps({ critRate: 5 })).toBeCloseTo(followUps({}), 3)
    expect(followUps({ anomalyProficiency: 600 })).toBeCloseTo(2 * followUps({}), 3)
    // Lighter's on ATK and Impact: 250% below 170 less his Morale's (27.4), 5% a point above, 750% at most
    const lighter = { element: 'Fire', specialty: 'Stun' }
    const impacts = (impact: number) => damageAt('1161', lighter, 6, {}, { impact }) - damageAt('1161', lighter, 6, { 'lighter-m6-more': 0 }, { impact })
    expect(impacts(162.6) / impacts(100)).toBeCloseTo(350 / 250, 6)
    expect(impacts(500) / impacts(100)).toBeCloseTo(3, 6)
  })

  it('go along with the skill that sets off an Abloom (Burnice, Grace)', () => {
    expect(added('1171', 0)).toEqual({ 'anomaly:abloom:toss': 1 })
    // No Pulse Grenade in Grace's Default rotation: it needs Awakened Potential
    expect(added('1181', 0)).toEqual({})
    const grenades = { ...defaultRotation('1181'), counts: { 'PulseGrenadeMultiplier:0': 2 } }
    expect(withExtraHits(grenades, kit('1181', 0).extraHits).counts['anomaly:abloom:pulse']).toBe(2)
  })

  it('build no Daze unless the text says so', () => {
    const plain = { impactOf: () => 100, bonusOf: () => 0 }
    const daze = (id: string, mindscape: number) =>
      rotationDaze(id, withExtraHits(defaultRotation(id), kit(id, mindscape).extraHits.filter((extra) => !extra.noDaze)), plain)
    expect(daze('1321', 6)).toBeCloseTo(daze('1321', 0), 6)
    expect(daze('1361', 4) - daze('1361', 0)).toBeCloseTo(240, 6)
  })

  it('only scale the Giant Windstorm (Roxy) and Maim (Claret)', () => {
    expect(kit('1621', 6).hitScale).toEqual({ 'EyeOfTheStorm:2': 2.5 })
    expect(kit('1611', 1).hitScale).toEqual({ 'SpecialAttackBloodbloomOathCleavingGoldAndIron:2': 1.3 })
  })
})
