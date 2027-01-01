import {
  defaultEffectSetting,
  WEAPON_EFFECTS,
} from 'lib/games/genshin/damage/combatEffects'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { ELEMENTAL_SWORDS } from 'lib/games/genshin/data/kitConditions'
import { weaponKind } from 'lib/games/genshin/data/weaponTypes'
import { teamBuffsFor } from 'lib/games/genshin/team/teamBuffs'
import type { GenshinCharacter } from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// A weapon's passive only starts counted for a wearer who can set it off, in a party that can

const character = (id: string, weapon?: string): GenshinCharacter => ({
  id,
  name: id,
  element: elementOfCharacter(id),
  level: 90,
  constellation: 0,
  artifactIds: {},
  ...(weapon ? { weapon: { id: weapon, name: weapon, rarity: 5, level: 90, refinement: 1 } } : {}),
  stats: {},
  statsDate: '',
})

function starts(weapon: string, id: string, mates: string[] = [], onField = true) {
  const { party } = teamBuffsFor(character(id), { teammates: mates, onField, settings: {} }, {
    characters: mates.map((mate) => character(mate)),
    artifacts: [],
  })
  return WEAPON_EFFECTS[weapon].filter(({ toggle }) => toggle).map((effect) => defaultEffectSetting(effect, character(id), party))
}
const start = (...args: Parameters<typeof starts>) => starts(...args)[0]

describe('weapon conditions', () => {
  it('go by changing HP', () => {
    expect([start('CashflowSupervision', 'Wriothesley'), start('CashflowSupervision', 'Ningguang'), start('CashflowSupervision', 'Ningguang', ['Furina'])])
      .toEqual([3, 0, 3])
    expect(start('TomeOfTheEternalFlow', 'Neuvillette')).toBe(3)
    // Skill DMG from her own HP, Max HP from the others'
    expect([starts('SplendorOfTranquilWaters', 'Furina'), starts('SplendorOfTranquilWaters', 'Furina', ['Yelan'])]).toEqual([[3, 0], [3, 2]])
    expect([start('StaffOfHoma', 'HuTao'), start('StaffOfHoma', 'Zhongli')]).toEqual([true, false])
  })

  it('go by the reactions the wearer can trigger', () => {
    for (const weapon of ['MissiveWindspear', 'SerenitysCall', 'Emberwell', 'EchoesOfTheHeart', 'BladeOfAtonement', 'MasterKey', 'SnareHook']) {
      expect([start(weapon, 'Ganyu', ['Bennett']), start(weapon, 'Ganyu', ['Nahida']), start(weapon, 'Ganyu')], weapon).toEqual([true, false, false])
    }
    expect([start('MappaMare', 'Klee', ['Mona']), start('MappaMare', 'Klee')]).toEqual([2, 0])
    expect([start('Frostbreath', 'Xiangling', ['Mona']), start('Frostbreath', 'Xiangling', ['Fischl'])]).toEqual([true, false])
    // Electro swirled counts, Electro crystallized doesn't
    const dark = (id: string) => start('DarkIronSword', id, ['Fischl'])
    expect([dark('KaedeharaKazuha'), dark('Albedo'), dark('Keqing'), start('DarkIronSword', 'Keqing', ['Bennett'])]).toEqual([true, false, false, true])
    expect([start('SunnyMorningSleepIn', 'Sucrose', ['Bennett']), start('SunnyMorningSleepIn', 'Sucrose', ['Nahida'])]).toEqual([true, false])
    expect([start('Verdict', 'Navia', ['Bennett']), start('Verdict', 'Navia', ['Gorou'])]).toEqual([2, 0])
    expect([start('FangOfTheMountainKing', 'Kinich', ['Bennett']), start('FangOfTheMountainKing', 'Kinich', ['Mona'])]).toEqual([6, 3])
    expect([start('FlameForgedInsight', 'Navia', ['Bennett']), start('FlameForgedInsight', 'Diluc', ['Mona'])]).toEqual([true, false])
  })

  it('go by being on the field', () => {
    for (const weapon of ['KingsSquire', 'TulaytullahsRemembrance', 'DisasterAndRemorse', 'BeyondTheChrysalis']) {
      expect([start(weapon, 'Ganyu', [], true), start(weapon, 'Ganyu', [], false)], weapon).toEqual([true, false])
    }
    expect([start('RainbowSerpentsRainBow', 'Fischl', [], true), start('RainbowSerpentsRainBow', 'Fischl', [], false)]).toEqual([false, true])
    expect([start('CalamityQueller', 'Shenhe', [], true), start('CalamityQueller', 'Shenhe', [], false)]).toEqual([6, 12])
    expect([start('PeakPatrolSong', 'Xilonen', [], true), start('PeakPatrolSong', 'Xilonen', [], false)]).toEqual([2, 0])
  })

  it('go by teammates and the kit', () => {
    expect([start('HaranGeppakuFutsu', 'KamisatoAyato'), start('HaranGeppakuFutsu', 'KamisatoAyato', ['Mona', 'Bennett'])]).toEqual([0, 2])
    expect([start('MountainBracingBolt', 'Yelan'), start('MountainBracingBolt', 'Yelan', ['Mona'])]).toEqual([false, true])
    expect(['Sigewinne', 'Diona', 'Yelan'].map((id) => start('SilvershowerHeartstrings', id))).toEqual([3, 2, 1])
    expect([start('LightOfFoliarIncision', 'Alhaitham'), start('LightOfFoliarIncision', 'Xingqiu')]).toEqual([true, false])
    for (const id of ELEMENTAL_SWORDS) expect(weaponKind(id), id).toBe('Sword')
    // Stellar-Conduct from the wearer's Electro hits
    expect([start('TorrentsOfSpring', 'Mitya', ['Sandrone']), start('TorrentsOfSpring', 'Mitya', ['Bennett'])]).toEqual([true, false])
    expect([starts('StarsealedEdict', 'Mitya', ['Sandrone']), starts('StarsealedEdict', 'Mitya')]).toEqual([[true, 3], [true, 0]])
  })

  it('a teammate\'s weapon needs their own reaction', () => {
    const given = (id: string, weapon: string, mates: string[], buffId: string) =>
      teamBuffsFor(character('Diluc'), { teammates: [id, ...mates], onField: true, settings: {} }, {
        characters: [character(id, weapon), ...mates.map((mate) => character(mate))],
        artifacts: [],
      }).applied.find(({ buff }) => buff.id === buffId)?.counted
    expect([given('KukiShinobu', 'FreedomSworn', [], 'freedom-sworn-atk'), given('KaedeharaKazuha', 'FreedomSworn', [], 'freedom-sworn-atk')])
      .toEqual([true, true])
    // The Leaf: Dendro is in the party, but Kazuha doesn't react with it
    expect([given('KukiShinobu', 'SapwoodBlade', ['Nahida'], 'sapwood-blade'), given('KaedeharaKazuha', 'SapwoodBlade', ['Nahida'], 'sapwood-blade')])
      .toEqual([true, false])
  })
})
