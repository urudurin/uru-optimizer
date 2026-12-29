import {
  KIT_EFFECTS,
  resolveWuwaCombat,
} from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  type DamageSetup,
  DEFAULT_ENEMY,
  isCoordinatedAttack,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import { CHARACTERS } from 'lib/games/wuwa/data/gameData'
import type { WuwaStats } from 'lib/games/wuwa/stats/computeStats'
import { wuwaTeamBuffsFor } from 'lib/games/wuwa/team/teamBuffs'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Verina, Baizhi, Aalto, Augusta and Buling, with numbers worked out by hand from the skill text

const stats: WuwaStats = {
  hp: 40000,
  atk: 1500,
  def: 1000,
  critRate: 20,
  critDmg: 200,
  energyRegen: 100,
  healingBonus: 0,
  elementDmg: 0,
  basicDmg: 0,
  heavyDmg: 0,
  skillDmg: 0,
  libDmg: 0,
}

// One line's damage with the kit against the same line without it, at 1,000 base ATK
function gain(charId: string, label: string, settings: Record<string, boolean | number> = {}) {
  const hit = characterHits(charId).find((h) => h.label === label)!
  const plain: DamageSetup = { charId, characterLevel: 90, rotation: { counts: { [hit.key]: 1 }, skillLevel: 10 }, enemy: DEFAULT_ENEMY, baseAtk: 1000 }
  const { lineBuffs } = resolveWuwaCombat(charId, 0, settings)
  return rotationDamage(stats, { ...plain, lineBuffs }) / rotationDamage(stats, plain)
}

describe('WuWa kits of the last five Resonators', () => {
  it('gives each their own stat bonuses', () => {
    const bonus = (id: string, settings = {}) => resolveWuwaCombat(id, 0, settings).bonus
    expect(bonus('verina')).toEqual({ atkPct: 20 })
    expect(bonus('baizhi')).toEqual({ atkPct: 15 })
    expect(bonus('augusta')).toEqual({ electroDmg: 15 })
    expect(bonus('augusta', { 'augusta-crown-of-wills': false })).toEqual({})
    expect(bonus('buling').skillDmg).toBe(25)
    expect(bonus('buling', { 'buling-thunder-spell': 1 }).skillDmg).toBe(10)
  })

  it('Aalto: 10% of base ATK through the Gate, but not on his Liberation, and a sure crit on aimed shots', () => {
    expect(gain('aalto', 'Mist Bullet Damage')).toBeCloseTo(1600 / 1500, 6)
    expect(gain('aalto', 'Stage 5 DMG')).toBeCloseTo(1600 / 1500, 6)
    expect(gain('aalto', 'Skill DMG')).toBeCloseTo(1, 6)
    // CRIT 2 (100%, 200%) against 1.2 (20%)
    expect(gain('aalto', 'Fully Charged Aimed Shot Damage')).toBeCloseTo(1600 / 1500 * 2 / 1.2, 6)
  })

  it('Baizhi: Euphonia for a teammate, and Remnant Entities are Coordinated Attacks', () => {
    const character = (charId: string): CharacterState => ({
      charId,
      level: 90,
      sequence: 0,
      weaponLevel: 90,
      refinement: 1,
      minorFortes: true,
      echoIds: [],
    })
    const team = wuwaTeamBuffsFor(character('aalto'), { teammates: ['baizhi'], settings: {} }, { characters: [character('baizhi')], echoes: [] })
    expect(team.bonus.atkPct).toBe(15)
    expect(team.amplify.all).toBe(15)
    expect(characterHits('baizhi').filter(isCoordinatedAttack).map((h) => h.label)).toEqual(['Remnant Entities Damage'])
  })

  it('leaves no Resonator with damage lines without a kit', () => {
    expect(Object.keys(CHARACTERS).filter((id) => characterHits(id).length > 0 && !KIT_EFFECTS[id]?.length)).toEqual([])
  })
})
