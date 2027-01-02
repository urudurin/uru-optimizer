import {
  characterHits,
  defaultRotation,
  hitMultiplier,
  type SpecialKind,
} from 'lib/games/genshin/damage/damage'
import {
  DEFAULT_ROTATIONS,
  DEFAULT_SWIRLS,
  elementOfCharacter,
} from 'lib/games/genshin/damage/defaultRotations'
import hitPaths from 'lib/games/genshin/data/generated/hitPaths.json'
import talents from 'lib/games/genshin/data/generated/talents.json'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import { GENSHIN_RECOMMENDATIONS } from 'lib/games/genshin/data/recommendations'
import type { Element } from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const TEAMS: Element[][] = [[], ['Pyro', 'Dendro', 'Hydro'], ['Anemo', 'Cryo'], ['Electro', 'Cryo'], ['Electro', 'Hydro'], ['Geo'], ['Dendro']]
const KINDS: SpecialKind[][] = [[], ['stellarconduct', 'stellarswirl'], ['lunarcharged']]
const IDS = Object.keys(talents.characters)
const count = (id: string, key: string, elements: Element[] = [], constellation = 0) => defaultRotation(id, elements, [], constellation).counts[key]

describe('default rotations', () => {
  it('only name lines the character has, whatever the team and constellation', () => {
    const problems = new Set<string>()
    for (const [id, entry] of Object.entries(DEFAULT_ROTATIONS)) {
      const labels = new Set(characterHits(id).map((hit) => hit.key))
      for (const elements of TEAMS) {
        for (const kinds of KINDS) {
          for (const constellation of [0, 2, 4, 6]) {
            const spec = typeof entry === 'function' ? entry({ elements, kinds, constellation }) : entry
            for (const talent of ['auto', 'skill', 'burst'] as const) {
              for (const [label, n] of Object.entries(spec[talent] ?? {})) {
                if (!labels.has(`${talent}:${label}`)) problems.add(`${id}: no ${talent}:${label}`)
                if (!(n > 0)) problems.add(`${id}: ${label} counted ${n} times`)
              }
            }
          }
        }
      }
    }
    expect([...problems]).toEqual([])
  })

  it('are written for everyone, here or in DEFAULT_COUNTS', () => {
    const inDamage = 'Anastasya Danica Dehya Ganyu Jahoda Lohen Mitya Nahida Nicole Prune SangonomiyaKokomi Valeriy Varka Xilonen'
    expect(IDS.filter((id) => !DEFAULT_ROTATIONS[id]).sort().join(' ')).toBe(inDamage)
  })

  it('exist for every character, and count no line of a constellation at C0 or both Stellar kinds at once', () => {
    for (const id of IDS) {
      expect(elementOfCharacter(id), id).toBeDefined()
      for (const elements of TEAMS) {
        for (const kinds of KINDS) {
          const keys = Object.keys(defaultRotation(id, elements, kinds).counts)
          expect(keys.length, id).toBeGreaterThan(0)
          expect(keys.filter((key) => /:C\d:/.test(key)), id).toEqual([])
          const lines = keys.filter((key) => !key.startsWith('reaction:')).join()
          // Mizuki's Stellar line comes with her own kit
          expect(/Stellar-Conduct/.test(lines) && /Stellar Swirl/.test(lines), `${id} with ${elements.join()}`).toBe(false)
        }
      }
    }
  })

  it('count repeating hits, and Normal Attacks of the ones who fight with them', () => {
    expect(count('Xiao', 'auto:High Plunge DMG')).toBe(11)
    expect(defaultRotation('Xiao').infusion).toBe(true)
    // Stellar-Conduct hits only exist in a Polestar Field, which takes Cryo, Electro and someone who enables it
    expect(defaultRotation('Sandrone', ['Cryo', 'Electro', 'Cryo'], ['stellarconduct', 'stellarswirl']).polestar).toEqual({ active: true, hits: 6 })
    expect(defaultRotation('Sandrone', ['Hydro', 'Anemo'], ['stellarconduct', 'stellarswirl']).polestar).toBeUndefined()
    expect(defaultRotation('Sandrone', ['Cryo', 'Electro']).polestar).toBeUndefined()
    expect(count('Yoimiya', 'auto:5-Hit DMG')).toBe(4)
    expect(count('Furina', 'skill:Surintendante Chevalmarin DMG')).toBe(12)
    // Four more seconds of Pyronado at C4, a third more Sword Rain at C6
    expect(count('Xiangling', 'burst:Pyronado DMG', [], 4)).toBeGreaterThan(count('Xiangling', 'burst:Pyronado DMG'))
    expect(count('Xingqiu', 'burst:Sword Rain DMG', [], 6)).toBeGreaterThan(count('Xingqiu', 'burst:Sword Rain DMG'))
  })

  it('count one of the lines that exclude each other', () => {
    expect(count('HuTao', 'burst:Skill DMG')).toBeUndefined()
    expect(count('Bennett', 'skill:Press DMG')).toBe(2)
    expect(Object.keys(defaultRotation('Bennett').counts)).toHaveLength(2)
    const durin = (...elements: Element[]) => Object.keys(defaultRotation('Durin', elements).counts).join()
    expect(durin('Hydro')).not.toContain('Purity')
    expect(durin('Electro')).not.toContain('Dark')
    // Columbina's Interference is of the team's Lunar reaction
    expect(count('Columbina', 'skill:Gravity Interference: Lunar-Bloom DMG ×5', ['Dendro'])).toBe(4)
    expect(count('Columbina', 'skill:Gravity Interference: Lunar-Charged DMG', ['Dendro'])).toBeUndefined()
  })

  it('swirl a teammate\'s element, and need the team for Hyperbloom', () => {
    expect(count('KaedeharaKazuha', 'reaction:swirl:Hydro', ['Geo', 'Hydro'])).toBe(DEFAULT_SWIRLS.KaedeharaKazuha)
    // Nothing to swirl or absorb
    expect(Object.keys(defaultRotation('KaedeharaKazuha', ['Geo', 'Dendro']).counts).filter((key) => /swirl|Elemental|absorbed/.test(key))).toEqual([])
    expect(count('KukiShinobu', 'reaction:hyperbloom', ['Dendro', 'Hydro'])).toBe(12)
    expect(count('KukiShinobu', 'reaction:hyperbloom', ['Dendro', 'Electro'])).toBeUndefined()
  })

  it('split Chasca\'s six shells between her element and her teammates\'', () => {
    for (const elements of TEAMS) {
      const { counts } = defaultRotation('Chasca', elements)
      expect(counts['skill:Shadowhunt Shell DMG'] + (counts['skill:Shining Shadowhunt Shell DMG'] ?? 0)).toBe(30)
      expect((counts['burst:Soulseeker Shell DMG'] ?? 0) + (counts['burst:Radiant Soulseeker Shell DMG'] ?? 0)).toBe(6)
    }
  })

  it('know the element of every recommended teammate, and use the team in the Default scoring rotation', () => {
    for (const [id, { teammates = [] }] of Object.entries(GENSHIN_RECOMMENDATIONS)) {
      for (const mate of teammates) expect(elementOfCharacter(mate.id), `${id}: ${mate.id}`).toBeDefined()
    }
    const lyney = genshinMetadata('Lyney')
    expect(lyney.simulation!.rotation.counts).toEqual(lyney.rotation.counts)
    expect(genshinMetadata('Nilou').rotation.counts['reaction:bloom']).toBeUndefined()
    expect(genshinMetadata('Nilou').simulation!.rotation.counts['reaction:bloom']).toBe(5)
  })
})

describe('hits added with them', () => {
  const hit = (id: string, key: string) => characterHits(id).find((entry) => entry.key === key)!

  it('copy Razor\'s Normal Attacks at his Burst\'s share', () => {
    const levels = { auto: 9, skill: 1, burst: 10 }
    const own = hitMultiplier(hit('Razor', 'auto:1-Hit DMG'), levels).atk!
    // 43.2% at level 10
    expect(hitMultiplier(hit('Razor', 'burst:Soul Companion 1-Hit DMG'), levels).atk).toBeCloseTo(own * 0.432, 6)
  })

  it('make Freminet\'s Shattering Pressure Cryo and Physical by level', () => {
    expect(hit('Freminet', 'skill:Level 0 Shattering Pressure DMG').element).toBeUndefined()
    expect(hit('Freminet', 'skill:Level 2 Shattering Pressure Cryo DMG').element).toBeUndefined()
    expect(hit('Freminet', 'skill:Level 2 Shattering Pressure Physical DMG').element).toBe('physical')
    expect(hit('Freminet', 'skill:Level 4 Shattering Pressure DMG').element).toBe('physical')
  })

  it('can all be reached by imported rotations: every path leads to a line', () => {
    const problems = Object.entries(hitPaths.characters as Record<string, Record<string, string[]>>).flatMap(([id, paths]) => {
      const keys = new Set(characterHits(id).map((entry) => entry.key))
      return Object.entries(paths).flatMap(([path, lines]) => lines.filter((line) => !keys.has(line)).map((line) => `${id} ${path}: ${line}`))
    })
    expect(problems).toEqual([])
  })
})
