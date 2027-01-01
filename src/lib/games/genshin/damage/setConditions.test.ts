import {
  type CombatParty,
  defaultEffectSetting,
  SET_4PC_EFFECTS,
} from 'lib/games/genshin/damage/combatEffects'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { weaponKind } from 'lib/games/genshin/data/weaponTypes'
import { GENSHIN_ROSTER_IDS } from 'lib/games/genshin/state/roster'
import { SET_4PC_BUFFS } from 'lib/games/genshin/team/buffs'
import { teamBuffsFor } from 'lib/games/genshin/team/teamBuffs'
import type { GenshinCharacter } from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// A 4-piece only starts counted for who can set it off, in a party that can

const character = (id: string): GenshinCharacter => ({
  id,
  name: id,
  element: elementOfCharacter(id),
  level: 90,
  constellation: 0,
  artifactIds: {},
  stats: {},
  statsDate: '',
})

// The party the optimizer makes for these characters
function partyOf(id: string, mates: string[], onField: boolean): CombatParty {
  return teamBuffsFor(character(id), { teammates: mates, onField, settings: {} }, { characters: mates.map(character), artifacts: [] }).party
}

function starts(set: string, id: string, mates: string[] = [], onField = true) {
  const party = partyOf(id, mates, onField)
  return Object.fromEntries(
    SET_4PC_EFFECTS[set].filter(({ toggle }) => toggle).map((effect) => [effect.id, defaultEffectSetting(effect, character(id), party)]),
  )
}
const start = (...args: Parameters<typeof starts>) => Object.values(starts(...args))[0]

describe('4-piece conditions', () => {
  it('know every character\'s weapon', () => {
    for (const id of GENSHIN_ROSTER_IDS) expect(weaponKind(id), id).toBeDefined()
  })

  it('go by the weapon: Gladiator\'s Finale and Wanderer\'s Troupe', () => {
    expect([start('GladiatorsFinale', 'Diluc'), start('GladiatorsFinale', 'Ningguang'), start('GladiatorsFinale', 'Ganyu')]).toEqual([true, false, false])
    expect([start('WanderersTroupe', 'Diluc'), start('WanderersTroupe', 'Ningguang'), start('WanderersTroupe', 'Ganyu')]).toEqual([false, true, true])
  })

  it('go by the party\'s elements', () => {
    expect([start('BlizzardStrayer', 'Ganyu', ['Mona']), start('BlizzardStrayer', 'Ganyu', ['Bennett']), start('BlizzardStrayer', 'Diluc')]).toEqual([2, 1, 0])
    expect([start('NighttimeWhispersInTheEchoingWoods', 'Navia', ['Bennett']), start('NighttimeWhispersInTheEchoingWoods', 'Navia', ['Gorou'])]).toEqual([2, 1])
    expect([start('UnfinishedReverie', 'Kinich', ['Bennett']), start('UnfinishedReverie', 'Kinich', ['Nahida'])]).toEqual([5, 0])
    // Cryo and Dendro don't react, nor do Anemo and Geo
    expect([start('GildedDreams', 'Nahida', ['Fischl']), start('GildedDreams', 'Nahida', ['Ganyu'])]).toEqual([true, false])
    expect([start('ScrollOfTheHeroOfCinderCity', 'Xilonen', ['Gaming']), start('ScrollOfTheHeroOfCinderCity', 'Xilonen', ['Gorou', 'Sucrose'])])
      .toEqual([true, false])
    const disenchantment = (mate: string) => starts('DisenchantmentInDeepShadow', 'Ganyu', [mate])['disenchantment-crit']
    expect([disenchantment('Fischl'), disenchantment('Bennett')]).toEqual([true, false])
    expect([start('HeartOfTheFurnace', 'Sandrone', ['Odette', 'Mitya']), start('HeartOfTheFurnace', 'Diluc', ['Bennett'])]).toEqual([true, false])
  })

  it('go by the kit', () => {
    expect(['Neuvillette', 'HuTao', 'Ganyu'].map((id) => start('MarechausseeHunter', id))).toEqual([3, 1, 0])
    // Furina drains everyone
    expect(start('MarechausseeHunter', 'Ganyu', ['Furina'])).toBe(3)
    expect(['Arlecchino', 'Clorinde', 'Sigewinne', 'Diluc'].map((id) => start('FragmentOfHarmonicWhimsy', id))).toEqual([3, 3, 2, 0])
    // Healed by their Bond of Life, or after it
    expect(['Arlecchino', 'Clorinde', 'Sigewinne'].map((id) => start('MarechausseeHunter', id))).toEqual([1, 1, 1])
    expect([start('ObsidianCodex', 'Mualani'), start('ObsidianCodex', 'Diluc')]).toEqual([true, false])
    expect([start('ADayCarvedFromRisingWinds', 'Klee'), start('ADayCarvedFromRisingWinds', 'Diluc')]).toEqual([2, 1])
    expect([start('ShimenawasReminiscence', 'HuTao'), start('ShimenawasReminiscence', 'Mavuika')]).toEqual([true, false])
    expect(starts('FinaleOfTheDeepGalleries', 'Skirk')).toEqual({ 'deep-galleries-normal': true, 'deep-galleries-burst': true })
    expect(starts('FinaleOfTheDeepGalleries', 'Ganyu')).toEqual({ 'deep-galleries-normal': false, 'deep-galleries-burst': false })
    // The Burst's 8% stays without HP losses
    expect(starts('VermillionHereafter', 'Xiao')).toEqual({ 'vermillion-4pc-burst': true, 'vermillion-4pc': 4 })
    expect(starts('VermillionHereafter', 'Zhongli')).toEqual({ 'vermillion-4pc-burst': true, 'vermillion-4pc': 0 })
  })

  it('go by being on the field', () => {
    expect([start('GoldenTroupe', 'Chiori', [], true), start('GoldenTroupe', 'Chiori', [], false)]).toEqual([1, 2])
    // Mona starts on the field for her buffs, but her Skill hits off it
    expect(start('GoldenTroupe', 'Mona', [], true)).toBe(2)
    expect([start('AubadeOfMorningstarAndMoon', 'Columbina', ['Zibai'], true), start('AubadeOfMorningstarAndMoon', 'Columbina', ['Zibai'], false)])
      .toEqual([0, 2])
    expect(starts('NightOfTheSkysUnveiling', 'Zibai', ['Columbina'], true)).toEqual({ 'night-sky-crit': 2, 'night-sky-lunar': 1 })
    expect(starts('NightOfTheSkysUnveiling', 'Zibai', ['Columbina'], false)).toEqual({ 'night-sky-crit': 0, 'night-sky-lunar': 0 })
    expect(starts('SilkenMoonsSerenade', 'Columbina', ['Zibai'], false)).toEqual({ 'silken-moon-em': 2, 'silken-moon-lunar': 1 })
    expect(starts('VermillionHereafter', 'Xiao', [], false)).toEqual({ 'vermillion-4pc-burst': false, 'vermillion-4pc': 0 })
  })

  it('a teammate\'s Instructor needs someone to react with', () => {
    expect(SET_4PC_BUFFS.Instructor).toHaveLength(1)
    const given = (mate: string) =>
      teamBuffsFor(character('Ganyu'), { teammates: [mate], onField: true, settings: {}, overrides: { [mate]: { fourPiece: 'Instructor' } } }, {
        characters: [character(mate)],
        artifacts: [],
      }).applied.find(({ buff }) => buff.id === 'instructor-4pc')
    expect(given('Fischl')).toMatchObject({ counted: true, value: 120 })
    expect(given('Nahida')).toMatchObject({ counted: false, reason: 'Nahida has no one to react with' })
  })
})
