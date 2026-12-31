import {
  hasWeaponEffects,
  WEAPON_EFFECTS,
} from 'lib/games/genshin/damage/combatEffects'
import {
  MORE_WEAPON_EFFECTS,
  weaponLeftOut,
  WEAPONS_WITHOUT_EFFECTS,
} from 'lib/games/genshin/damage/weaponEffects'
import stats from 'lib/games/genshin/data/generated/stats.json'
import { WEAPON_BUFFS } from 'lib/games/genshin/team/weaponBuffs'
import {
  describe,
  expect,
  it,
} from 'vitest'

const WEAPONS = stats.weapons as Record<string, { rarity: number }>

describe('Genshin weapon passives', () => {
  it('every 3 to 5 star weapon has an effect, a team buff or a stated reason', () => {
    const missing = Object.keys(WEAPONS).filter((id) => WEAPONS[id].rarity >= 3 && !WEAPON_EFFECTS[id] && !WEAPON_BUFFS[id] && !WEAPONS_WITHOUT_EFFECTS[id])
    expect(missing).toEqual([])
  })

  it('lists no weapon that does not exist, nor one both with an effect and a reason for none', () => {
    const listed = [...Object.keys(WEAPON_EFFECTS), ...Object.keys(WEAPON_BUFFS), ...Object.keys(WEAPONS_WITHOUT_EFFECTS)]
    expect(listed.filter((id) => !WEAPONS[id])).toEqual([])
    expect(Object.keys(WEAPONS_WITHOUT_EFFECTS).filter((id) => WEAPON_EFFECTS[id])).toEqual([])
  })

  it('uses every effect id once', () => {
    const ids = Object.values(WEAPON_EFFECTS).flat().map((effect) => effect.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
    // Nothing in the longer list is overwritten by combatEffects.ts
    expect(Object.keys(MORE_WEAPON_EFFECTS).filter((id) => WEAPON_EFFECTS[id] !== MORE_WEAPON_EFFECTS[id])).toEqual([])
  })

  it('names a weapon whose passive is left out', () => {
    expect(weaponLeftOut({ id: 'Verdict', name: 'Verdict' }, hasWeaponEffects)).toEqual([])
    expect(weaponLeftOut({ id: 'FavoniusSword', name: 'Favonius Sword' }, hasWeaponEffects)).toEqual([])
    expect(weaponLeftOut({ id: 'TheFlute', name: 'The Flute' }, hasWeaponEffects)[0]).toContain('The Flute')
    expect(weaponLeftOut({ id: 'SomethingNew', name: 'Something New' }, hasWeaponEffects)).toEqual(['Something New\'s passive (no entry yet)'])
  })
})
