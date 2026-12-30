import { resolveWuwaSetEffects } from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  type DamageSetup,
  DEFAULT_ENEMY,
  isCoordinatedAttack,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import type { WuwaStats } from 'lib/games/wuwa/stats/computeStats'
import {
  describe,
  expect,
  it,
} from 'vitest'

const STATS: WuwaStats = {
  hp: 15000,
  atk: 2000,
  def: 1200,
  critRate: 50,
  critDmg: 200,
  energyRegen: 100,
  healingBonus: 0,
  elementDmg: 0,
  basicDmg: 0,
  heavyDmg: 0,
  skillDmg: 0,
  libDmg: 0,
}

// One line of a Resonator's, with these extra stats, against the same line without
function gain(charId: string, find: (hit: ReturnType<typeof characterHits>[number]) => boolean, extra: Partial<WuwaStats>) {
  const hit = characterHits(charId).find(find)!
  const setup = {
    charId,
    characterLevel: 90,
    enemy: DEFAULT_ENEMY,
    rotation: { skillLevel: 10, counts: { [hit.key]: 1 } },
  } as unknown as DamageSetup
  return rotationDamage({ ...STATS, ...extra }, setup) / rotationDamage(STATS, setup)
}

describe('full-set bonuses for one kind of hit', () => {
  const type = (kind: string) => (hit: ReturnType<typeof characterHits>[number]) => hit.terms[0][0] === kind

  it('Echo Skill DMG and its Crit Rate count on Echo Skill hits only', () => {
    expect(gain('galbrena', type('echo'), { echoDmg: 35 })).toBeCloseTo(1.35)
    expect(gain('galbrena', type('echo'), { echoCrit: 20 })).toBeCloseTo(1.7 / 1.5)
    expect(gain('galbrena', type('heavy'), { echoDmg: 35, echoCrit: 20 })).toBeCloseTo(1)
  })

  it('Heavy Attack Crit Rate counts on Heavy Attack hits only', () => {
    expect(gain('galbrena', type('heavy'), { heavyCrit: 20 })).toBeCloseTo(1.7 / 1.5)
    expect(gain('galbrena', type('echo'), { heavyCrit: 20 })).toBeCloseTo(1)
  })

  it('Coordinated Attack DMG counts on the lines the skill text calls so', () => {
    for (const charId of ['mortefi', 'yinlin', 'zhezhi', 'cantarella', 'yuanwu', 'hsin']) {
      expect(gain(charId, isCoordinatedAttack, { coordinatedDmg: 80 }), charId).toBeCloseTo(1.8)
    }
    expect(gain('mortefi', (hit) => !isCoordinatedAttack(hit), { coordinatedDmg: 80 })).toBeCloseTo(1)
  })

  it('come from the sets', () => {
    const { bonusBySet } = resolveWuwaSetEffects([], 0, {})
    expect(bonusBySet['dream-of-the-lost']).toEqual({ critRate: 20, echoDmg: 35 })
    expect(bonusBySet['flamewings-shadow']).toEqual({ fusionDmg: 16, heavyCrit: 20, echoCrit: 20 })
    expect(bonusBySet['sound-of-true-name']).toEqual({ aeroDmg: 15, echoCrit: 20 })
    expect(bonusBySet['empyrean-anthem']).toEqual({ coordinatedDmg: 80 })
  })
})
