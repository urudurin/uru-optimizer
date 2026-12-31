import {
  type DamageSetup,
  defaultRotation,
  NO_DEBUFFS,
  rotationDamage,
  stellarContribution,
  teamReactions,
  transformativeLines,
} from 'lib/games/genshin/damage/damage'
import {
  defaultReaction,
  REACTING_CHARACTERS,
} from 'lib/games/genshin/damage/defaultReactions'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import type { Element } from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const stats = { atk: 2000, hp: 20000, def: 1000, elementalMastery: 200, critRate: 50, critDmg: 100 }
const setup = (characterId: string, rotation: Partial<DamageSetup['rotation']>, extra: Partial<DamageSetup> = {}): DamageSetup => ({
  characterId,
  characterLevel: 90,
  element: elementOfCharacter(characterId),
  rotation: { counts: {}, infusion: false, reaction: 'none', reactionShare: 100, ...rotation },
  talents: { auto: 9, skill: 9, burst: 9 },
  enemy: { level: 90, res: 10 },
  debuffs: NO_DEBUFFS,
  ...extra,
})
const reaction = (id: string, ...team: Element[]) => defaultReaction(id, elementOfCharacter(id), team).reaction

const NO_REACTION_IN_DEFAULT_TEAM = new Set(['Klee', 'Lyney', 'Kinich', 'Bennett', 'RaidenShogun', 'Clorinde', 'Rosaria', 'Fischl', 'Ganyu', 'Wriothesley'])

describe('reactions of default rotations', () => {
  it('follow the team\'s elements', () => {
    expect(defaultRotation('HuTao', ['Hydro', 'Geo'])).toMatchObject({ reaction: 'vaporize', reactionShare: 80 })
    expect(reaction('HuTao', 'Cryo')).toBe('melt')
    expect(reaction('HuTao', 'Electro')).toBe('none')
    expect(reaction('Mavuika', 'Hydro', 'Cryo')).toBe('melt')
    expect(reaction('Mavuika', 'Hydro')).toBe('vaporize')
    expect(reaction('Mualani', 'Pyro')).toBe('vaporize')
    expect(reaction('Lohen', 'Pyro')).toBe('melt')
    expect(reaction('Keqing', 'Dendro')).toBe('aggravate')
    expect(reaction('Tighnari', 'Electro')).toBe('spread')
    // Nobody else's, and nothing without a team
    expect(reaction('Neuvillette', 'Pyro')).toBe('none')
    for (const id of REACTING_CHARACTERS) expect(defaultRotation(id), id).toMatchObject({ reaction: 'none', reactionShare: 100 })
  })

  it('give every listed character with a team something, on lines that exist', () => {
    for (const id of REACTING_CHARACTERS) {
      const element = elementOfCharacter(id)
      expect(element, id).toBeDefined()
      const simulation = genshinMetadata(id).simulation
      if (!simulation?.teammates.length) continue
      const team = teamReactions([id, ...simulation.teammates.map((mate) => mate.id)])
      const lines = Object.keys(simulation.rotation.counts).filter((key) => key.startsWith('reaction:'))
      // These react in other teams than their Default one
      if (!NO_REACTION_IN_DEFAULT_TEAM.has(id)) expect(simulation.rotation.reaction !== 'none' || lines.length > 0, id).toBe(true)
      const known = transformativeLines(element, team).map((line) => line.key)
      expect(lines.filter((key) => !known.includes(key)), id).toEqual([])
      // The benchmark can only use Elemental Mastery when it has a weight
      if (simulation.rotation.reaction !== 'none') expect(simulation.substats, id).toContain('elementalMastery')
    }
  })

  it('count Bloom, Hyperbloom, Overloaded and Swirl by who is there', () => {
    const counts = (id: string, ...team: Element[]) => defaultRotation(id, team).counts
    expect(counts('Nahida', 'Hydro')['reaction:bloom']).toBe(6)
    expect(counts('Nahida', 'Hydro', 'Electro')['reaction:bloom']).toBe(2)
    expect(counts('Nahida', 'Electro')['reaction:bloom']).toBeUndefined()
    expect(counts('Cyno', 'Hydro', 'Dendro')['reaction:hyperbloom']).toBe(5)
    expect(counts('Beidou', 'Pyro', 'Hydro')).toMatchObject({ 'reaction:overloaded': 3, 'reaction:electrocharged': 3 })
    expect(counts('Varka', 'Pyro')['reaction:swirl:Pyro']).toBe(5)
    expect(Object.keys(counts('Varka', 'Geo')).some((key) => key.startsWith('reaction:'))).toBe(false)
    const vesna = defaultRotation('Vesna', ['Cryo'], ['stellarswirl']).counts
    expect([vesna['reaction:stellarswirl'], vesna['reaction:stellarvortex1']]).toEqual([6, 6])
    // Lunar reactions need someone who enables them
    expect(defaultRotation('Flins', ['Hydro'], ['lunarcharged']).counts['reaction:lunarcharged']).toBe(8)
    expect(defaultRotation('Flins', ['Hydro']).counts['reaction:lunarcharged']).toBeUndefined()
    expect(defaultRotation('Ineffa', ['Hydro'], ['lunarcharged']).counts['reaction:lunarcharged']).toBe(8)
    // Columbina's Hydro makes either
    const columbina = (...team: Element[]) => defaultRotation('Columbina', team, ['lunarcharged', 'lunarbloom', 'lunarcrystallize']).counts
    expect(columbina('Electro', 'Geo')).toMatchObject({ 'reaction:lunarcharged': 8 })
    expect(columbina('Geo', 'Geo')).toMatchObject({ 'reaction:lunarcrystallize': 9 })
    for (const team of [['Dendro'], ['Pyro'], []] as Element[][]) {
      expect(Object.keys(columbina(...team)).some((key) => key.startsWith('reaction:'))).toBe(false)
    }
  })
})

describe('Superconduct', () => {
  it('starts on with Cryo and Electro, but not in a Polestar Field', () => {
    expect(defaultRotation('Eula', ['Electro', 'Cryo', 'Geo']).superconduct).toBe(true)
    expect(defaultRotation('Eula', ['Cryo', 'Geo']).superconduct).toBeUndefined()
    const field = defaultRotation('Eula', ['Electro'], ['stellarconduct'])
    expect(field.superconduct).toBeUndefined()
    expect(field.polestar?.active).toBe(true)
  })

  it('deals its own Cryo hit, only without a Polestar Field', () => {
    expect(defaultRotation('Eula', ['Electro']).counts['reaction:superconduct']).toBe(5)
    expect(defaultRotation('Eula', ['Cryo']).counts['reaction:superconduct']).toBeUndefined()
    expect(defaultRotation('Eula', ['Electro'], ['stellarconduct']).counts['reaction:superconduct']).toBeUndefined()
    const one = rotationDamage(stats, setup('Eula', { counts: { 'reaction:superconduct': 1 } }))
    // 1.5 times the level multiplier, no CRIT and no DEF, Cryo RES 10%
    expect(one).toBeCloseTo(1.5 * 1446.853458 * (1 + 16 * 200 / 2200) * 0.9, 0)
  })

  it('takes 40% off Physical RES, once', () => {
    const counts = { 'auto:1-Hit DMG': 1 }
    const damage = (rotation: Partial<DamageSetup['rotation']>) => rotationDamage(stats, setup('Eula', { counts, ...rotation }))
    // 10% RES to -30%: x1.15 instead of x0.9
    expect(damage({ superconduct: true }) / damage({})).toBeCloseTo(1.15 / 0.9, 6)
    const polestar = { active: true, hits: 6 }
    expect(damage({ superconduct: true, polestar })).toBeCloseTo(damage({ polestar }), 6)
    // Cryo hits don't change
    const cryo = { counts: { 'burst:Skill DMG': 1 } }
    expect(damage({ ...cryo, superconduct: true })).toBeCloseTo(damage(cryo), 6)
  })
})

describe('Lunar reactions\' own damage', () => {
  it('gives Lunar-Crystallize 0.96 of the level multiplier per hit, with CRIT and Geo RES', () => {
    const one = rotationDamage({ ...stats, def: 0 }, setup('Zibai', { counts: { 'reaction:lunarcrystallize': 1 } }))
    const em = 1 + 6 * 200 / 2200
    expect(one).toBeCloseTo(0.96 * 1446.853458 * em * 1.5 * 0.9, 0)
    // Only Geo characters have the line, and only with an enabler
    expect(transformativeLines('Geo', []).some((line) => line.reaction === 'lunarcrystallize')).toBe(false)
    expect(transformativeLines('Geo', ['lunarcrystallize']).some((line) => line.reaction === 'lunarcrystallize')).toBe(true)
  })

  it('ranks the contributors, each kind on its own', () => {
    const own = stellarContribution(90, stats)
    const damage = (extra: Partial<DamageSetup> = {}) => rotationDamage(stats, setup('Flins', { counts: { 'reaction:lunarcharged': 1 } }, extra))
    expect(damage({ lunarContributors: { lunarcharged: [own / 2] } })).toBeCloseTo(damage(), 6)
    expect(damage({ lunarContributors: { lunarcharged: [own * 2] } })).toBeCloseTo(damage() / 2, 6)
    expect(damage({ lunarContributors: { lunarcharged: [own * 2, own * 3, own * 4] } })).toBeCloseTo(damage() / 12, 6)
    expect(damage({ lunarContributors: { lunarcrystallize: [own * 2] } })).toBeCloseTo(damage(), 6)
  })
})
