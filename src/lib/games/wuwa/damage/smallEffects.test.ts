import {
  characterHits,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import {
  ENERGY_REGEN_FULL,
  isSupport,
} from 'lib/games/wuwa/data/statPriorities'
import {
  wuwaDamageDefaults,
  type WuwaDamageSettings,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { defaultBuildEchoWeights } from 'lib/games/wuwa/optimizer/echoWeights'
import {
  computeWuwaStats,
  toDisplayStats,
} from 'lib/games/wuwa/stats/computeStats'
import { defaultEchoWeights } from 'lib/games/wuwa/stats/echoScore'
import {
  RESONATOR_BUFFS,
  type WuwaTeamBuff,
} from 'lib/games/wuwa/team/buffs'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Small effects added after the kits: Lily's Silvered Dream, Suisui's Undulating Mist, Law of Harmony on its wearer, and Energy
// Regen past what a support's buffs use

const echoes = (energyRegen: number, setId = 'rejuvenating-glow'): Echo[] =>
  ([4, 3, 3, 1, 1] as const).map((cost, i) => ({
    id: `e${i}`,
    defId: `d${i}`,
    cost,
    setId,
    mainStat: i === 1 || i === 2 ? 'energyRegen' : 'hpPct',
    level: 25,
    substats: [{ stat: 'energyRegen', value: energyRegen }],
  }))
const resonator = (charId: string, worn: Echo[] = []): CharacterState => ({
  charId,
  level: 90,
  sequence: 0,
  weaponId: undefined,
  weaponLevel: 90,
  refinement: 1,
  minorFortes: true,
  echoIds: [0, 1, 2, 3, 4].map((i) => worn[i]?.id ?? null),
})
const energyOf = (charId: string, worn: Echo[]) => toDisplayStats(computeWuwaStats(resonator(charId, worn), worn).stats).energyRegen
const setupOf = (charId: string, teammate: string, worn: Echo[], change: Partial<WuwaDamageSettings> = {}) =>
  wuwaDamageSetup(resonator(charId), { ...wuwaDamageDefaults(charId), teammates: [teammate], ...change }, [], undefined, true, {
    characters: [resonator(charId), resonator(teammate, worn)],
    echoes: worn,
  })

describe('Small WuWa effects', () => {
  it('Lily gives Echo Skill Crit from her Energy Regen above 190%, up to 260%', () => {
    const worn = echoes(8)
    const share = Math.min(1, Math.max(0, energyOf('lily', worn) - 190) / 70)
    expect(share).toBeGreaterThan(0)
    const { teamResult } = setupOf('galbrena', 'lily', worn)
    expect(teamResult.bonus.echoCrit).toBeCloseTo(10 * share, 6)
    expect(teamResult.echoCritDmg).toBeCloseTo(20 * share, 6)
    // An Echo Skill hit deals more with it, others don't
    const damage = (type: string, on: boolean) => {
      const hit = characterHits('galbrena').find(({ terms }) => terms.every(([kind]) => kind === type))!
      const teamSettings = Object.fromEntries(['silvered-dream-echo-crit', 'silvered-dream-echo-crit-dmg'].map((id) => [`lily:${id}`, on]))
      const { combatBonus, damageSetup } = setupOf('galbrena', 'lily', worn, { teamSettings, rotation: { counts: { [hit.key]: 1 }, skillLevel: 10 } })
      return rotationDamage(computeWuwaStats(resonator('galbrena'), [], combatBonus).stats, damageSetup)
    }
    expect(damage('echo', true)).toBeGreaterThan(damage('echo', false))
    expect(damage('heavy', true)).toBeCloseTo(damage('heavy', false), 6)
  })

  it('Suisui\'s Undulating Mist starts on for Xuanling, who spends Havoc Bane', () => {
    const counted = (charId: string) => setupOf(charId, 'suisui', echoes(12)).teamResult.applied.find(({ buff }) => buff.id === 'undulating-mist')!.counted
    expect(counted('yangyang-xuanling')).toBe(true)
    expect(counted('hsin')).toBe(false)
  })

  it('Law of Harmony raises its wearer\'s Echo Skill DMG, once with a teammate in the same set', () => {
    const own = (teamSets: boolean, stacks = 1) =>
      setupOf('phrolova', 'verina', [], {
        combatSettings: { 'set-law-of-harmony-echo': stacks },
        ...(teamSets ? { teammateOverrides: { verina: { fourPiece: 'law-of-harmony' } } } : {}),
      })
    expect(own(false).fullSetBonus?.['law-of-harmony']).toEqual({ heavyDmg: 30, echoDmg: 4 })
    expect(own(false, 4).fullSetBonus?.['law-of-harmony']?.echoDmg).toBe(16)
    const shared = own(true)
    expect(shared.teamResult.echoDmg).toBe(4)
    expect(shared.fullSetBonus?.['law-of-harmony']?.echoDmg).toBe(0)
  })

  it('knows where every support\'s buffs stop growing with Energy Regen', () => {
    const valueAt = (buff: WuwaTeamBuff, charId: string, energyRegen: number) => {
      const giver = resonator(charId)
      const giverStats = { ...toDisplayStats(computeWuwaStats(giver, []).stats), energyRegen }
      const setting = buff.toggle?.kind === 'stacks' ? buff.toggle.max : true
      return buff.value({ giver, giverStats, receiver: resonator('hsin'), setting })
    }
    for (const [id, buffs] of Object.entries(RESONATOR_BUFFS)) {
      const growing = buffs.filter((buff) => valueAt(buff, id, 300) > valueAt(buff, id, 101))
      if (growing.length === 0 || !isSupport(id)) continue
      const full = ENERGY_REGEN_FULL[id]
      expect(full, id).toBeDefined()
      for (const buff of growing) expect(valueAt(buff, id, full), buff.id).toBeCloseTo(valueAt(buff, id, 400), 6)
      expect(growing.some((buff) => valueAt(buff, id, full - 5) < valueAt(buff, id, full)), id).toBe(true)
    }
  })

  it('Energy Regen past that counts less in a support\'s echo scores', () => {
    const weights = (charId: string, substat: number) => {
      const worn = echoes(substat)
      return defaultBuildEchoWeights(resonator(charId, worn), worn, { characters: [resonator(charId, worn)], echoes: worn })
    }
    const table = defaultEchoWeights(resonator('lily'))
    expect(energyOf('lily', echoes(4))).toBeLessThan(260)
    expect(weights('lily', 4)).toEqual(table)
    const spare = energyOf('lily', echoes(20)) - 260
    expect(spare).toBeGreaterThan(0)
    expect(weights('lily', 20)).toEqual({ ...table, energyRegen: table.energyRegen * (1 - spare / 100) })
    // Verina's buffs don't grow with it
    expect(weights('verina', 20)).toEqual(defaultEchoWeights(resonator('verina')))
  })
})
