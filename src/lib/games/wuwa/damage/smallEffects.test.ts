import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import {
  characterHits,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import { rotationModes } from 'lib/games/wuwa/damage/rotationModes'
import {
  isSupport,
} from 'lib/games/wuwa/data/statPriorities'
import {
  wuwaDamageDefaults,
  type WuwaDamageSettings,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import {
  computeWuwaStats,
  toDisplayStats,
} from 'lib/games/wuwa/stats/computeStats'
import {
  RESONATOR_BUFFS,
  type WuwaTeamBuff,
} from 'lib/games/wuwa/team/buffs'
import {
  giverStatsOf,
  wearingSet,
} from 'lib/games/wuwa/team/teamBuffs'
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
    // Alone with Suisui, Hsin plays Electro Flare and spends Electro Rage
    expect(counted('hsin')).toBe(true)
    expect(counted('chisa')).toBe(false)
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

  it('Law of Harmony starts full from Lucilla for an Echo Skill dealer: her main echo and three Oblivions', () => {
    const stacks = (charId: string, teammate: string) =>
      setupOf(charId, teammate, [], { teammateOverrides: { [teammate]: { fourPiece: 'law-of-harmony' } } })
        .teamResult.applied.find(({ buff }) => buff.id === 'set-law-of-harmony')!.setting
    expect(stacks('galbrena', 'lucilla')).toBe(4)
    expect(stacks('hiyuki', 'lucilla')).toBe(1)
    // His To Teach, To Save and To Sacrifice count as three more
    expect(stacks('galbrena', 'qiuyuan')).toBe(4)
    expect(stacks('galbrena', 'the-shorekeeper')).toBe(1)
    const modes = rotationModes('lucilla', [])
    expect(modes.map(({ combatSettings }) => combatSettings['set-law-of-harmony-echo'])).toEqual([1, 4])
  })

  it('teammates\' Energy Regen buffs go by the set picked for them, not the saved one', () => {
    const supernal = (saved: string, picked?: string) => {
      const teammateOverrides: TeammateOverrides = picked ? { 'the-shorekeeper': { fourPiece: picked } } : {}
      return setupOf('jinhsi', 'the-shorekeeper', echoes(8, saved), { teammateOverrides }).teamResult.bonus.critDmg!
    }
    // Moonlit Clouds' 2 pieces give Energy Regen +10%, Rejuvenating Glow's don't
    expect(supernal('moonlit-clouds') - supernal('rejuvenating-glow')).toBeCloseTo(1, 6)
    expect(supernal('rejuvenating-glow', 'moonlit-clouds')).toBe(supernal('moonlit-clouds'))
    expect(supernal('moonlit-clouds', 'rejuvenating-glow')).toBe(supernal('rejuvenating-glow'))
  })

  it('changes only as many echoes as a smaller set needs', () => {
    const sets = (setId?: string) => wearingSet(echoes(8, 'moonlit-clouds'), setId).map((echo) => echo.setId)
    expect(sets('law-of-harmony').filter((id) => id === 'law-of-harmony')).toHaveLength(3)
    expect(sets('law-of-harmony').filter((id) => id === 'moonlit-clouds')).toHaveLength(2)
    expect(sets('none')).toEqual(sets())
  })

  it('Shorekeeper and Mornye count the Energy Regen their own kits add in what they give', () => {
    const worn = echoes(8)
    const { bonus } = setupOf('jinhsi', 'the-shorekeeper', worn).teamResult
    expect(bonus.critDmg).toBeCloseTo((energyOf('the-shorekeeper', worn) + 10) / 10, 6)
    expect(giverStatsOf(resonator('mornye', worn), worn).energyRegen).toBeCloseTo(energyOf('mornye', worn) + 10, 6)
  })

  it('Shorekeeper gives Rover Energy Regen +10%, and lists it for nobody else', () => {
    const of = (charId: string) => setupOf(charId, 'the-shorekeeper', echoes(8)).teamResult
    expect(of('rover-havoc').bonus.energyRegen).toBe(10)
    expect(of('jinhsi').bonus.energyRegen).toBeUndefined()
    expect(of('jinhsi').applied.some(({ buff }) => buff.id === 'self-gravitation-rover')).toBe(false)
  })

  it('Shorekeeper\'s Discernment always crits', () => {
    const hit = characterHits('the-shorekeeper').find(({ label }) => label.startsWith('Discernment'))!
    const damage = (critRate: number) => {
      const { damageSetup } = setupOf('the-shorekeeper', 'verina', [], { rotation: { counts: { [hit.key]: 1 }, skillLevel: 10 } })
      const { stats } = computeWuwaStats(resonator('the-shorekeeper'), [])
      return rotationDamage({ ...stats, critRate }, damageSetup)
    }
    expect(damage(5)).toBeGreaterThan(0)
    expect(damage(5)).toBeCloseTo(damage(100), 6)
  })
})
