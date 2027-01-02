import {
  defaultEffectSetting,
  kitEffectsOf,
} from 'lib/games/genshin/damage/combatEffects'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { teamBuffsFor } from 'lib/games/genshin/team/teamBuffs'
import type { GenshinCharacter } from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Passives, constellations and team buffs only start counted in a party that can set them off

const character = (id: string, constellation = 6): GenshinCharacter => ({
  id,
  name: id,
  element: elementOfCharacter(id),
  level: 90,
  constellation,
  artifactIds: {},
  stats: {},
  statsDate: '',
})

const team = (id: string, mates: string[], onField: boolean, constellation = 6) =>
  teamBuffsFor(character(id, constellation), { teammates: mates, onField, settings: {} }, {
    characters: mates.map((mate) => character(mate)),
    artifacts: [],
  })

function own(effect: string, id: string, mates: string[] = [], onField = true, constellation = 6) {
  const found = kitEffectsOf(id).find((candidate) => candidate.id === effect)!
  return defaultEffectSetting(found, character(id, constellation), team(id, mates, onField, constellation).party)
}
// How a teammate's buff starts for this character
const given = (buff: string, id: string, mates: string[], onField = true) => team(id, mates, onField).applied.find((entry) => entry.buff.id === buff)?.setting

describe('kit conditions', () => {
  it('Nilou\'s HP raises her own Blooms too, in a Hydro and Dendro party', () => {
    expect(own('nilou-a4-own', 'Nilou', ['Nahida', 'SangonomiyaKokomi'])).toBe(true)
    expect(own('nilou-a4-own', 'Nilou', ['Nahida', 'KukiShinobu'])).toBe(false)
    const effect = kitEffectsOf('Nilou').find(({ id }) => id === 'nilou-a4-own')!
    // The same as her teammates get: 9% per 1,000 above 30,000, up to 400%
    expect(effect.reactionsFromStat!({ character: { ...character('Nilou'), ascension: 6 }, setting: true } as never))
      .toEqual([{ keys: ['bloom'], stat: 'hp', per: 0.009, over: 30000, cap: 400 }])
  })

  it('go by the reactions of the party', () => {
    // One Past Draconic Glory for each kind of Hydro reaction, one more at C1
    const glories = (mates: string[], constellation: number) => own('neuvillette-a1', 'Neuvillette', mates, true, constellation)
    expect([glories([], 0), glories(['Furina', 'KaedeharaKazuha', 'Zhongli'], 0), glories(['Furina', 'KaedeharaKazuha', 'Zhongli'], 1)]).toEqual([0, 2, 3])
    expect(own('neuvillette-c2', 'Neuvillette', ['Fischl', 'KaedeharaKazuha', 'Zhongli'], true, 2)).toBe(3)
    expect([own('emilie-a4', 'Emilie', ['Kinich', 'Bennett']), own('emilie-a4', 'Emilie', ['Nahida'])]).toEqual([true, false])
    expect([own('keqing-c4', 'Keqing', ['Nahida']), own('keqing-c4', 'Keqing', ['Zhongli'])]).toEqual([true, false])
    expect([own('clorinde-a1', 'Clorinde', ['Chevreuse']), own('clorinde-a1', 'Clorinde', ['Fischl'])]).toEqual([3, 0])
    expect([own('freminet-a4', 'Freminet', ['Xingqiu']), own('freminet-a4', 'Freminet', ['Fischl'])]).toEqual([true, false])
    expect([own('freminet-c6', 'Freminet', ['Fischl']), own('freminet-c6', 'Freminet', ['Zhongli'])]).toEqual([3, 0])
    expect([own('skirk-void', 'Skirk', ['Furina']), own('skirk-void', 'Skirk', ['Escoffier'])]).toEqual([3, 0])
    expect([own('varka-a4', 'Varka', ['Bennett']), own('varka-a4', 'Varka', ['Nahida'])]).toEqual([4, 0])
    expect([own('nahida-c2-def-own', 'Nahida', ['KukiShinobu']), own('nahida-c2-def-own', 'Nahida', ['Nilou'])]).toEqual([true, false])
    expect([given('nahida-c2-def', 'Alhaitham', ['Nahida', 'KukiShinobu']), given('nahida-c2-def', 'Nilou', ['Nahida'])]).toEqual([true, false])
    expect([own('durin-light-own', 'Durin', ['Varka']), own('durin-light-own', 'Durin', ['Mona']), own('durin-light-own', 'Durin')]).toEqual([
      true,
      false,
      false,
    ])
    expect([own('columbina-a1', 'Columbina', ['Zibai']), own('columbina-a1', 'Columbina', ['Bennett'])]).toEqual([3, 0])
    expect([own('wanderer-a1-pyro', 'Wanderer', ['Bennett']), own('wanderer-a1-pyro', 'Wanderer', ['Faruzan'])]).toEqual([true, false])
  })

  it('tell Overloaded from Electro-Charged for Fischl', () => {
    expect([['Mavuika'], ['Mona'], ['Nicole'], ['Sucrose']].map((mates) => own('fischl-hexerei', 'Fischl', mates))).toEqual([1, 2, 1, 0])
    expect(given('fischl-hexerei', 'Klee', ['Fischl'])).toBe(1)
  })

  it('go by who is in the party', () => {
    expect([own('skirk-a4', 'Skirk'), own('skirk-a4', 'Skirk', ['Escoffier', 'Shenhe', 'Furina'])]).toEqual([0, 3])
    expect([own('furina-members', 'Furina'), own('furina-members', 'Furina', ['Yelan', 'Bennett'])]).toEqual([1, 3])
    expect([own('charlotte-a4', 'Charlotte', ['Furina', 'Bennett']), own('charlotte-a4', 'Charlotte')]).toEqual([1, 0])
    expect([own('chiori-a4', 'Chiori', ['Albedo']), own('chiori-a4', 'Chiori', ['Gorou'])]).toEqual([true, false])
    expect([own('xilonen-a1', 'Xilonen', ['Furina', 'Bennett']), own('xilonen-a1', 'Xilonen', ['Furina', 'Nahida'])]).toEqual([false, true])
    expect([own('linnea-a4', 'Linnea', ['Zibai'], false), own('linnea-a4', 'Linnea', ['Navia'], false), own('linnea-a4', 'Linnea', ['Navia'])])
      .toEqual([false, true, false])
    // Bennett only heals up to 70% HP
    expect([own('gaming-c2', 'Gaming', ['Bennett']), own('gaming-c2', 'Gaming', ['Xianyun'])]).toEqual([false, true])
    expect([given('nilou-c2', 'Nahida', ['Nilou']), given('nilou-c2', 'Nahida', ['Nilou', 'KukiShinobu'])]).toEqual([true, false])
  })

  it('count Nightsoul Bursts by the Natlan characters', () => {
    expect([own('varesa-a4', 'Varesa'), own('varesa-a4', 'Varesa', ['Iansan', 'Mavuika'])]).toEqual([1, 2])
    // Each stack goes into one of his Cannons
    expect([own('kinich-a4', 'Kinich', ['Emilie', 'Bennett']), own('kinich-a4', 'Kinich', ['Mavuika'])]).toEqual([1, 2])
    expect([own('ifa-a1-own', 'Ifa'), own('ifa-a1-own', 'Ifa', ['Ororon', 'Citlali'])]).toEqual([80, 200])
    expect([own('ororon-c6-own', 'Ororon', ['Chasca']), own('ororon-c6-own', 'Ororon', ['Bennett'])]).toEqual([3, 1])
    expect([given('traveler-pyro-c1-nightsoul', 'Mualani', ['TravelerPyro']), given('traveler-pyro-c1-nightsoul', 'Diluc', ['TravelerPyro'])])
      .toEqual([true, false])
  })

  it('go by being on the field', () => {
    for (const [effect, id] of [['iansan-burst-own', 'Iansan'], ['iansan-c6-own', 'Iansan'], ['aino-c6-own', 'Aino'], ['mitya-c1', 'Mitya']]) {
      expect([own(effect, id), own(effect, id, [], false)], effect).toEqual([true, false])
    }
    expect([own('collei-c1', 'Collei'), own('collei-c1', 'Collei', [], false)]).toEqual([false, true])
    expect([own('xiao-c2', 'Xiao'), own('xiao-c2', 'Xiao', [], false)]).toEqual([false, true])
  })

  it('go by Stellar-Conduct and Stellar Swirl', () => {
    expect([own('danica-a1-radiance', 'Danica', ['Anastasya']), own('danica-a1-radiance', 'Danica', ['Bennett'])]).toEqual([true, false])
    expect([own('wriothesley-c2-outside', 'Wriothesley', ['Furina']), own('wriothesley-c2-outside', 'Wriothesley', ['Danica'])]).toEqual([true, false])
    // A Wandering Vortex takes Lead Vocal over from Hydro and Cryo hits
    const vocal = (id: string, mates: string[]) =>
      ['vodyanitsa-lead-vocal', 'vodyanitsa-lead-vocal-swirl', 'vodyanitsa-a1-anemo'].map((buff) => given(buff, id, mates))
    expect(vocal('Vesna', ['Vodyanitsa', 'Odette', 'TravelerCryo'])).toEqual([0, 25, true])
    expect(vocal('Skirk', ['Vodyanitsa', 'Escoffier'])).toEqual([25, 0, false])
  })

  it('count one enemy, as the rotations do', () => {
    expect([own('yelan-c4-own', 'Yelan'), own('charlotte-c2', 'Charlotte'), own('nahida-c4', 'Nahida'), own('kachina-c4-own', 'Kachina')]).toEqual([1, 1, 1, 1])
    // Kachina's C4 goes by enemies, not by the party's elements
    const buff = team('Navia', ['Kachina', 'Bennett', 'Furina'], true).applied.find((entry) => entry.buff.id === 'kachina-c4')
    expect(buff?.value).toBe(8)
    expect(own('razor-c2', 'Razor')).toBe(false)
  })
})
