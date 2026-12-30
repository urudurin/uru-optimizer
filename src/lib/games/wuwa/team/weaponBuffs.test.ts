import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import {
  NOT_TRIGGERED,
  WEAPON_TEAM_TRIGGERS,
} from 'lib/games/wuwa/damage/setTriggers'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import {
  CHARACTERS,
  WEAPONS,
} from 'lib/games/wuwa/data/gameData'
import {
  wuwaTeamBuffsFor,
  type WuwaTeamSetup,
} from 'lib/games/wuwa/team/teamBuffs'
import { WEAPON_TEAM_BUFFS } from 'lib/games/wuwa/team/weaponBuffs'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Team buffs from the weapons teammates hold, with the numbers of the weapon text

const resonator = (charId: string, weaponId?: string, refinement = 1): CharacterState => ({
  charId,
  level: 90,
  sequence: 0,
  weaponId,
  weaponLevel: 90,
  refinement,
  minorFortes: true,
  echoIds: [null, null, null, null, null],
})

type Held = [charId: string, weaponId: string, refinement?: number]

// What the receiver gets from these weapons: applied entries by weapon, only the weapons' part
function fromWeapons(receiverId: string, held: Held[], settings: WuwaTeamSetup['settings'] = {}, overrides: TeammateOverrides = {}) {
  const receiver = resonator(receiverId)
  const team = held.map(([id, weaponId, refinement]) => resonator(id, weaponId, refinement))
  const result = wuwaTeamBuffsFor(receiver, { teammates: held.map(([id]) => id), settings, overrides }, { characters: [receiver, ...team], echoes: [] })
  return { result, entries: result.applied.filter((entry) => entry.weaponId) }
}
const values = (receiverId: string, held: Held[], settings: WuwaTeamSetup['settings'] = {}) =>
  fromWeapons(receiverId, held, settings).entries.map((entry) => entry.value)

describe('team buffs from weapons', () => {
  it('name weapons and Resonators we have, with unique ids', () => {
    const ids = Object.values(WEAPON_TEAM_BUFFS).flat().map((buff) => buff.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(Object.keys(WEAPON_TEAM_BUFFS).filter((id) => !WEAPONS[id])).toEqual([])
    expect(Object.keys(WEAPON_TEAM_TRIGGERS).filter((id) => !WEAPON_TEAM_BUFFS[id])).toEqual([])
  })

  it('someone who can hold each conditional weapon can trigger it', () => {
    for (const [weaponId, trigger] of Object.entries(WEAPON_TEAM_TRIGGERS)) {
      const holders = Object.keys(CHARACTER_INFO).filter((id) => CHARACTERS[id]?.weaponType === WEAPONS[weaponId].weaponType)
      expect(holders.some((id) => trigger(id, ['phoebe'])), weaponId).toBe(true)
    }
  })

  it('grow with the giver\'s Rank, saved or picked as an override', () => {
    expect(values('jinhsi', [['the-shorekeeper', 'stellar-symphony']])).toEqual([14])
    expect(values('jinhsi', [['the-shorekeeper', 'stellar-symphony', 5]])).toEqual([28])
    const picked = fromWeapons('jinhsi', [['the-shorekeeper', 'cosmic-ripples']], {}, {
      'the-shorekeeper': { weaponId: 'stellar-symphony', refinement: 3 },
    })
    expect(picked.entries.map((entry) => entry.value)).toEqual([21])
    expect(values('cartethyia', [['rover-aero', 'bloodpacts-pledge', 5]])).toEqual([26])
    expect(values('cartethyia', [['ciaccona', 'woodland-aria', 5]])).toEqual([16])
  })

  it('start off when the kit can\'t trigger them, and can be switched on', () => {
    const { entries } = fromWeapons('jinhsi', [['verina', 'stellar-symphony']])
    expect(entries[0]).toMatchObject({ counted: false, reason: NOT_TRIGGERED })
    expect(values('jinhsi', [['verina', 'stellar-symphony']], { 'verina:weapon-stellar-symphony': true })).toEqual([14])
    // Only Rover: Aero's own skill sets Bloodpact's Pledge off
    expect(values('cartethyia', [['rover-havoc', 'bloodpacts-pledge']])).toEqual([0])
  })

  it('reach only the element or the Resonators they name', () => {
    expect(values('changli', [['lupa', 'wildfire-mark']])).toEqual([24])
    expect(values('jinhsi', [['lupa', 'wildfire-mark']])).toEqual([0])
    // Binding Mind for everyone, Lullaby's ATK only for who gains Unison, its Echo Skill DMG for all
    expect(values('hsin', [['suoming', 'unspoken-rue'], ['lily', 'lullaby']])).toEqual([24, 16, 24])
    expect(values('calcharo', [['suoming', 'unspoken-rue'], ['lily', 'lullaby']])).toEqual([24, 0, 24])
    // Who inflicts the status themselves
    expect(values('hiyuki', [['chisa', 'kumokiri']])).toEqual([24])
    expect(values('jinhsi', [['chisa', 'kumokiri']])).toEqual([0])
    expect(values('aemeath', [['denia', 'forged-dwarf-star']])).toEqual([24])
  })

  it('go to the right part of the damage setup', () => {
    const { result } = fromWeapons('luuk-herssen', [['lynae', 'spectrum-blaster'], ['mornye', 'starfield-calibrator']])
    const plain = fromWeapons('luuk-herssen', [['lynae', 'static-mist'], ['mornye', 'broadblade41']], { 'lynae:weapon-static-mist': false }).result
    expect((result.bonus.spectroDmg ?? 0) - (plain.bonus.spectroDmg ?? 0)).toBe(24)
    expect((result.bonus.critDmg ?? 0) - (plain.bonus.critDmg ?? 0)).toBe(20)
    expect(values('luuk-herssen', [['lynae', 'spectrum-blaster', 2]], { 'lynae:weapon-spectrum-blaster': 2 })).toEqual([20])
    expect(fromWeapons('zani', [['phoebe', 'luminous-hymn']]).result.amplify.frazzle).toBeGreaterThanOrEqual(30)
    expect(fromWeapons('galbrena', [['qiuyuan', 'emerald-sentence']]).result.echoDmg).toBeGreaterThanOrEqual(20)
  })

  it('the same weapon on two teammates counts once, the higher Rank', () => {
    const { entries } = fromWeapons('jinhsi', [['the-shorekeeper', 'stellar-symphony'], ['baizhi', 'stellar-symphony', 2]])
    expect(entries.map((entry) => entry.value)).toEqual([0, 17.5])
    expect(entries[0].reason).toContain('Same weapon effect')
  })

  it('Static Mist only from whoever leaves last', () => {
    const { entries } = fromWeapons('jinhsi', [['mortefi', 'static-mist'], ['aalto', 'static-mist']])
    expect(entries.filter((entry) => entry.counted)).toHaveLength(1)
  })

  it('Defier\'s Thorn starts off: its text may only mean the wielder', () => {
    expect(values('rover-aero', [['cartethyia', 'defiers-thorn']])).toEqual([0])
    expect(values('rover-aero', [['cartethyia', 'defiers-thorn']], { 'cartethyia:weapon-defiers-thorn': true })).toEqual([20])
  })
})
