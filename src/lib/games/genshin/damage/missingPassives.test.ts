// @vitest-environment jsdom
import {
  characterHits,
  rotationDamage,
} from 'lib/games/genshin/damage/damage'
import {
  elementOfCharacter,
} from 'lib/games/genshin/damage/defaultRotations'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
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

// Passives found missing on Dec 31 2026: Columbina's A4, Chongyun's A4 and Razor's Hexerei lightning strike
const character = (id: string, ascension: GenshinCharacter['ascension'] = 6): GenshinCharacter => ({
  id,
  name: id,
  element: elementOfCharacter(id),
  level: 90,
  ascension,
  constellation: 0,
  talents: { auto: 9, skill: 9, burst: 9 },
  artifactIds: {},
  stats: {},
  statsDate: '',
})
const setupOf = (id: string, teammates: string[], ascension: GenshinCharacter['ascension'] = 6) =>
  genshinDamageSetup(
    character(id),
    { ...genshinDamageDefaults(id, 0), teammates, onField: true },
    '',
    { characters: [character(id), ...teammates.map((mate) => character(mate, ascension))], artifacts: [] },
  ).damageSetup
const stats = { atk: 2000, hp: 20000, def: 800, elementalMastery: 200, critRate: 50, critDmg: 100 }

describe('Columbina\'s A4', () => {
  it('gives the party and herself 33% more Lunar-Charged and Lunar-Crystallize reaction hits', () => {
    expect(setupOf('Flins', ['Columbina', 'Ineffa']).reactionExtra).toMatchObject({ lunarcharged: 33 })
    expect(setupOf('Zibai', ['Columbina', 'Linnea']).reactionExtra).toMatchObject({ lunarcrystallize: 33 })
    expect(setupOf('Columbina', ['Flins']).reactionExtra).toMatchObject({ lunarcharged: 33 })
    expect(setupOf('Flins', ['Ineffa']).reactionExtra).toEqual({})
    expect(setupOf('Flins', ['Columbina'], 1).reactionExtra).toEqual({})
  })

  it('raises the triggered reaction, not the direct Lunar hits', () => {
    const setup = setupOf('Flins', ['Columbina', 'Ineffa'])
    const gain = (counts: Record<string, number>) => {
      const one = { ...setup, rotation: { ...setup.rotation, counts } }
      return rotationDamage(stats, one) / rotationDamage(stats, { ...one, reactionExtra: {} })
    }
    const direct = characterHits('Flins').find((hit) => hit.special === 'lunarcharged')!
    expect(gain({ 'reaction:lunarcharged': 5 })).toBeCloseTo(1.33, 6)
    expect(gain({ [direct.key]: 5 })).toBeCloseTo(1, 6)
  })
})

describe('Extra hits', () => {
  const hit = (id: string, start: string) => characterHits(id).find(({ label }) => label.startsWith(start))!

  it('Chongyun\'s blade deals his Skill DMG once more, once per Skill', () => {
    const blade = hit('Chongyun', 'A4')
    const skill = characterHits('Chongyun').find(({ talent, label }) => talent === 'skill' && label === 'Skill DMG')!
    expect(blade).toMatchObject({ category: 'skill', terms: skill.terms })
    const { counts } = genshinMetadata('Chongyun').rotation
    expect([counts[skill.key], counts[blade.key]]).toEqual([1, 1])
  })

  it('Razor\'s strike is 150% of ATK and off until counted', () => {
    const strike = hit('Razor', 'Hexerei')
    expect(strike.terms[0][0]).toBe('atk')
    expect(strike.terms[0][1][8]).toBe(150)
    expect(genshinMetadata('Razor').rotation.counts[strike.key] ?? 0).toBe(0)
  })
})
