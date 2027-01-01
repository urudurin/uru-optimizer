import {
  characterHits,
  rotationDamage,
  rotationModes,
} from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import {
  genshinDamageDefaults,
  genshinDamageSetup,
} from 'lib/games/genshin/optimizer/damageSetup'
import type { GenshinCharacter } from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Venti on the field: Windsunder Arrows, which need another Hexerei character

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

describe('Venti on the field', () => {
  it('each arrow is 240% of his average shot at talent level 9', () => {
    const arrow = characterHits('Venti').find(({ key }) => key === 'auto:Hexerei: Windsunder Arrow DMG ×8')!
    const string = 37.446 * 2 + 81.528 + 96.222 + 47.874 * 2 + 93.062 + 130.35
    // A "×8" line holds all eight arrows
    expect(arrow.terms[0][1][8]).toBeCloseTo(string * 2.4, 3)
    expect(arrow.times).toBe(8)
    expect(arrow.physical).toBe(false)
  })

  it('hand-written "×N" lines hold every hit, as the talent data does', () => {
    const level9 = (id: string, key: string) => characterHits(id).find((hit) => hit.key === key)!.terms[0][1][8]
    expect(level9('Chongyun', 'auto:C1: ice blade DMG ×3')).toBe(150)
    expect(level9('Venti', 'auto:C1: split Aimed Shot DMG ×2')).toBeCloseTo(level9('Venti', 'auto:Aimed Shot') * 0.66, 6)
  })

  it('deals nothing with them without a second Hexerei character', () => {
    const damage = (mate: string) => {
      const counts = { 'auto:Hexerei: Windsunder Arrow DMG ×8': 1 }
      const defaults = genshinDamageDefaults('Venti')
      const settings = { ...defaults, teammates: [mate], onField: true, rotation: { ...defaults.rotation, counts } }
      const setup = genshinDamageSetup(character('Venti'), settings, undefined, { characters: [character('Venti'), character(mate)], artifacts: [] })
      return rotationDamage({ atk: 2000, critRate: 50, critDmg: 100 }, setup.damageSetup)
    }
    expect(damage('Zhongli')).toBe(0)
    expect(damage('Sucrose')).toBeGreaterThan(0)
  })

  it('shoots only on the field, with C1\'s extra arrows and C2\'s stronger Skill', () => {
    const arrows = (constellation: number) =>
      rotationModes('Venti', ['Pyro'], constellation).map(({ counts }) => Object.keys(counts).filter((key) => /Windsunder|C2/.test(key)).length)
    expect([0, 1, 2].map(arrows)).toEqual([[1, 0], [2, 0], [3, 0]])
  })
})
