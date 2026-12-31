import {
  characterHits as talentHitsOf,
  rotationLines,
  singleLineRotation,
} from 'lib/games/genshin/damage/damage'
import {
  boostedTalents,
  characterHits,
  type DamageSetup,
  DEFAULT_ENEMY,
  defaultRotation,
  hitMultiplier,
  migrateRotationCounts,
  NO_DEBUFFS,
  polestarDmgBonus,
  polestarMultiplier,
  reactionLevelMultiplier,
  reactionsFor,
  rotationDamage,
  stellarContribution,
  teamReactions,
  transformativeLines,
} from 'lib/games/genshin/damage/damage'
import type {
  GenshinCharacter,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import { splitDamage } from 'lib/games/shared/damageBreakdown'
import {
  describe,
  expect,
  it,
} from 'vitest'

const character = (id: string, parts: Partial<GenshinCharacter> = {}): GenshinCharacter => ({
  id,
  name: id,
  level: 90,
  ascension: 6,
  constellation: 0,
  talents: { auto: 9, skill: 9, burst: 9 },
  artifactIds: {},
  stats: {},
  statsDate: '',
  ...parts,
})

const LEVEL_9 = { auto: 9, skill: 9, burst: 9 }
const stats: Partial<Record<GenshinStatKey, number>> = {
  atk: 2000,
  hp: 30000,
  elementalMastery: 200,
  critRate: 60,
  critDmg: 150,
  pyroDmg: 46.6,
  physicalDmg: 20,
}

const hit = (id: string, label: string) => characterHits(id).find((h) => h.label === label)!

// One hit of Xiangling's Guoba (skill) through the whole formula, against the default enemy
function setup(parts: Partial<DamageSetup> = {}): DamageSetup {
  return {
    characterId: 'Xiangling',
    characterLevel: 90,
    element: 'Pyro',
    rotation: { counts: { [hit('Xiangling', 'Flame DMG').key]: 1 }, infusion: false, reaction: 'none', reactionShare: 100 },
    talents: LEVEL_9,
    enemy: DEFAULT_ENEMY,
    debuffs: NO_DEBUFFS,
    ...parts,
  }
}

describe('Genshin damage', () => {
  it('reads talent multipliers by level, with every scaling term', () => {
    expect(hitMultiplier(hit('Xiangling', 'Flame DMG'), LEVEL_9).atk).toBeCloseTo(189.176, 3)
    // Nahida's Tri-Karma Purification scales on ATK and Elemental Mastery
    expect(hitMultiplier(hit('Nahida', 'Tri-Karma Purification DMG'), LEVEL_9)).toEqual({
      atk: expect.closeTo(175.44, 2),
      elementalMastery: expect.closeTo(350.88, 2),
    })
    expect(hitMultiplier(hit('Neuvillette', 'Charged Attack: Equitable Judgment'), LEVEL_9).hp).toBeGreaterThan(0)
    // Xiangling's 4th normal attack lands 4 times
    expect(hit('Xiangling', '4-Hit DMG ×4').physical).toBe(true)
    // Catalyst normal attacks are elemental
    expect(hit('Nahida', '1-Hit DMG').physical).toBe(false)
  })

  it('adds 3 talent levels at C3 and C5 to the right talents', () => {
    // Furina's C3 raises her Burst, C5 her Skill
    expect(boostedTalents(character('Furina', { constellation: 3 }))).toEqual({ auto: 9, skill: 9, burst: 12 })
    expect(boostedTalents(character('Furina', { constellation: 5 }))).toEqual({ auto: 9, skill: 12, burst: 12 })
    expect(Object.keys(defaultRotation('Furina').counts).every((key) => !key.startsWith('auto'))).toBe(true)
  })

  it('adds Swirl to Mizuki\'s default rotation, of a teammate\'s element when one can be swirled', () => {
    expect(defaultRotation('YumemizukiMizuki').counts['reaction:swirl:Pyro']).toBe(8)
    const withTeam = defaultRotation('YumemizukiMizuki', ['Anemo', 'Geo', 'Hydro']).counts
    expect(withTeam['reaction:swirl:Hydro']).toBe(8)
    expect(withTeam['reaction:swirl:Pyro']).toBeUndefined()
    expect(Object.keys(defaultRotation('Furina').counts).some((key) => key.startsWith('reaction:'))).toBe(false)
  })

  it('makes Mizuki\'s default Swirls Stellar Swirls when the team can trigger them', () => {
    const counts = defaultRotation('YumemizukiMizuki', ['Hydro'], ['stellarswirl', 'stellarconduct']).counts
    expect(counts['reaction:stellarswirl']).toBe(8)
    expect(counts['reaction:stellarvortex1']).toBe(8)
    expect(Object.keys(counts).some((key) => key.startsWith('reaction:swirl'))).toBe(false)
    // Lunar kinds don't change it
    expect(defaultRotation('YumemizukiMizuki', ['Hydro'], ['lunarcharged']).counts['reaction:swirl:Hydro']).toBe(8)
  })

  it('multiplies every factor like genshin-optimizer\'s formula', () => {
    const crit = 1 + 0.6 * 1.5
    const def = 190 / (190 + 200)
    const base = 2000 * 1.89176 * 1.466 * crit * def * 0.9
    expect(rotationDamage(stats, setup())).toBeCloseTo(base, 6)

    // RES below 0 counts half; DEF shred; Vaporize with Elemental Mastery, on half the hits
    expect(rotationDamage(stats, setup({ debuffs: { defShred: 0, resShred: { Pyro: 40 } } }))).toBeCloseTo(base / 0.9 * 1.15, 6)
    expect(rotationDamage(stats, setup({ debuffs: { defShred: 30, resShred: {} } }))).toBeCloseTo(base / def * 190 / (190 + 200 * 0.7), 6)
    const vaporize = 1.5 * (1 + 2.78 * 200 / 1600)
    const reacting = setup({ rotation: { ...setup().rotation, reaction: 'vaporize', reactionShare: 50 } })
    expect(rotationDamage(stats, reacting)).toBeCloseTo(base * (1 + 0.5 * (vaporize - 1)), 6)
  })

  it('deals physical hits with the Physical DMG Bonus unless infused', () => {
    const normal = hit('Xiangling', '1-Hit DMG')
    const rotation = { counts: { [normal.key]: 1 }, infusion: false, reaction: 'none' as const, reactionShare: 100 }
    const physical = rotationDamage(stats, setup({ rotation }))
    const infused = rotationDamage(stats, setup({ rotation: { ...rotation, infusion: true } }))
    expect(infused / physical).toBeCloseTo(1.466 / 1.2, 6)
    // Physical hits don't vaporize
    expect(rotationDamage(stats, setup({ rotation: { ...rotation, reaction: 'vaporize' } }))).toBeCloseTo(physical, 6)
  })

  it('adds Aggravate and Spread as flat damage on each reacting hit, before the DMG Bonus and CRIT', () => {
    expect(reactionLevelMultiplier(90)).toBeCloseTo(1446.8535, 4)
    expect(reactionsFor('Electro')).toEqual(['aggravate'])
    expect(reactionsFor('Dendro')).toEqual(['spread'])
    expect(reactionsFor('Pyro')).toEqual(['vaporize', 'melt'])

    // Nahida's Tri-Karma once, against the default enemy, with and without Spread on half the hits
    const tkp = hit('Nahida', 'Tri-Karma Purification DMG')
    const nahida = { ...stats, dendroDmg: 46.6, pyroDmg: 0 }
    const rotation = { counts: { [tkp.key]: 2 }, infusion: false, reaction: 'none' as const, reactionShare: 50 }
    const base: DamageSetup = { ...setup(), characterId: 'Nahida', element: 'Dendro', rotation }
    const plain = rotationDamage(nahida, base)
    const spread = rotationDamage(nahida, { ...base, rotation: { ...rotation, reaction: 'spread' } })
    const flat = 1.25 * 1446.8535 * (1 + 5 * 200 / 1400)
    const perPoint = plain / (2 * (2000 * 1.7544 + 200 * 3.5088))
    expect(spread - plain).toBeCloseTo(perPoint * 0.5 * 2 * flat, 0)
  })

  it('counts a line that lands several times once per hit for Aggravate and Spread', () => {
    expect(hit('Xiangling', '4-Hit DMG ×4').times).toBe(4)
    expect(hit('Xiangling', '1-Hit DMG').times).toBe(1)
  })

  it('works out transformative reactions from Elemental Mastery, level and RES, without DEF or CRIT', () => {
    expect(transformativeLines('Anemo').map((line) => line.key)).toEqual([
      'reaction:swirl:Pyro',
      'reaction:swirl:Hydro',
      'reaction:swirl:Electro',
      'reaction:swirl:Cryo',
      'reaction:stellarswirl',
      'reaction:stellarvortex1',
      'reaction:stellarvortex2',
    ])
    expect(transformativeLines('Electro').map((line) => line.reaction)).toEqual(['overloaded', 'electrocharged', 'superconduct', 'hyperbloom', 'lunarcharged'])
    // Lunar and Stellar lines only when the team can trigger them
    expect(transformativeLines('Electro', []).map((line) => line.reaction)).not.toContain('lunarcharged')
    expect(transformativeLines('Anemo', teamReactions(['KaedeharaKazuha'])).map((line) => line.reaction)).toEqual(['swirl', 'swirl', 'swirl', 'swirl'])
    expect(transformativeLines('Anemo', teamReactions(['KaedeharaKazuha', 'Sandrone'])).map((line) => line.reaction)).toContain('stellarvortex2')

    const nahida = { ...stats, elementalMastery: 800 }
    const rotation = { counts: { 'reaction:bloom': 3 }, infusion: false, reaction: 'none' as const, reactionShare: 100 }
    const bloom: DamageSetup = { ...setup(), characterId: 'Nahida', element: 'Dendro', rotation }
    const expected = 3 * 2 * 1446.8535 * (1 + 16 * 800 / 2800) * 0.9
    expect(rotationDamage(nahida, bloom)).toBeCloseTo(expected, 3)
    // CRIT and ATK don't change it; VV-style shred on the swirled element does
    expect(rotationDamage({ ...nahida, critDmg: 300, atk: 9999 }, bloom)).toBeCloseTo(expected, 3)
    const swirl: DamageSetup = { ...setup(), characterId: 'KaedeharaKazuha', element: 'Anemo', rotation: { ...rotation, counts: { 'reaction:swirl:Pyro': 1 } } }
    const shredded = rotationDamage(stats, { ...swirl, debuffs: { defShred: 0, resShred: { Pyro: 40 } } })
    expect(shredded / rotationDamage(stats, swirl)).toBeCloseTo(1.15 / 0.9, 6)
  })

  it('works out Lunar and Stellar damage: no DEF or DMG Bonus, the smaller EM bracket, and CRIT', () => {
    const crit = 1 + 0.6 * 1.5
    const em = 6 * 200 / 2200
    // Lunar-Charged as a reaction: 1.8 x level multiplier, Electro RES
    const lunar: DamageSetup = {
      ...setup(),
      characterId: 'Flins',
      element: 'Electro',
      rotation: { counts: { 'reaction:lunarcharged': 2 }, infusion: false, reaction: 'none', reactionShare: 100 },
    }
    // Flins's own passive: Lunar-Charged Base DMG +0.7% per 100 ATK, capped at 14% (2,000 ATK)
    expect(rotationDamage(stats, lunar)).toBeCloseTo(2 * 1.8 * 1446.8535 * 1.14 * (1 + em) * crit * 0.9, 3)
    expect(rotationDamage({ ...stats, electroDmg: 99 }, lunar)).toBeCloseTo(rotationDamage(stats, lunar), 6)

    // Flins's Burst line deals Lunar-Charged directly: ATK x multiplier x 3
    const final = hit('Flins', 'Final Phase Lunar-Charged DMG')
    expect(final.special).toBe('lunarcharged')
    const direct: DamageSetup = { ...lunar, rotation: { ...lunar.rotation, counts: { [final.key]: 1 } } }
    const multiplier = final.terms[0][1][8] / 100
    expect(rotationDamage(stats, direct)).toBeCloseTo(2000 * multiplier * 3 * 1.14 * (1 + em) * crit * 0.9, 3)
    // A teammate's base increase adds to the character's own
    expect(rotationDamage(stats, { ...direct, baseBonus: { lunarcharged: 20 } }) / rotationDamage(stats, direct)).toBeCloseTo(1.34 / 1.14, 6)
    // Set bonuses for the kind add inside the EM bracket
    expect(rotationDamage(stats, { ...direct, reactionBonus: { lunarcharged: 20 } }) / rotationDamage(stats, direct)).toBeCloseTo((1.2 + em) / (1 + em), 6)

    // Stellar lines are found by name too
    const sandrone = hit('Sandrone', 'Prism Shot Stellar-Conduct DMG')
    expect(sandrone.special).toBe('stellarconduct')

    // Nefer's Shades deal Lunar-Bloom though their names don't say so; her own Phantasm hits stay Dendro
    expect(hit('Nefer', 'Phantasm Performance 3-Hit DMG (Shades)').special).toBe('lunarbloom')
    expect(hit('Nefer', 'Phantasm Performance 1-Hit DMG (Nefer)').special).toBeUndefined()
    const shade = hit('Nefer', 'Phantasm Performance 1-Hit DMG (Shades)')
    const shades: DamageSetup = { ...lunar, characterId: 'Nefer', element: 'Dendro', rotation: { ...lunar.rotation, counts: { [shade.key]: 1 } } }
    const plain = rotationDamage(stats, shades)
    expect(rotationDamage({ ...stats, dendroDmg: 99 }, shades)).toBeCloseTo(plain, 6)
    expect(rotationDamage(stats, { ...shades, reactionBonus: { lunarbloom: 20 } })).toBeGreaterThan(plain)
    // A multiplier scale on the line (her Veils) carries over
    const scaled = { ...shades, hitBuffs: [{ labels: [shade.label], scale: 0.24 }] }
    expect(rotationDamage(stats, scaled) / plain).toBeCloseTo(1.24, 6)
  })

  it('adds teammates\' flat damage per Lunar hit and CRIT for one kind', () => {
    const crit = 1 + 0.6 * 1.5
    const em = 6 * 200 / 2200
    const lunar: DamageSetup = {
      ...setup(),
      characterId: 'Flins',
      element: 'Electro',
      rotation: { counts: { 'reaction:lunarcharged': 2 }, infusion: false, reaction: 'none', reactionShare: 100 },
    }
    const base = rotationDamage(stats, lunar)
    // 1,000 flat per hit: after the Base DMG increase, inside the EM bracket and CRIT, with RES
    expect(rotationDamage(stats, { ...lunar, specialFlat: { lunarcharged: 1000 } }) - base).toBeCloseTo(2 * 1000 * (1 + em) * crit * 0.9, 3)
    // Another kind's flat or CRIT doesn't reach it
    expect(rotationDamage(stats, { ...lunar, specialFlat: { lunarbloom: 1000 } })).toBeCloseTo(base, 6)
    const critUp = rotationDamage(stats, { ...lunar, specialCrit: { lunarcharged: { rate: 20, dmg: 30 } } })
    expect(critUp / base).toBeCloseTo((1 + 0.8 * 1.8) / crit, 6)
  })

  it('counts the character\'s Stellar Swirl share by their contribution rank', () => {
    const swirl: DamageSetup = {
      ...setup(),
      characterId: 'KaedeharaKazuha',
      element: 'Anemo',
      rotation: { counts: { 'reaction:stellarswirl': 1 }, infusion: false, reaction: 'none', reactionShare: 100 },
    }
    const alone = rotationDamage(stats, swirl)
    const own = stellarContribution(90, stats)
    // A weaker teammate leaves them first; one stronger makes them second (1/2); two stronger, third (1/12)
    expect(rotationDamage(stats, { ...swirl, stellarContributors: [own / 2] })).toBeCloseTo(alone, 6)
    expect(rotationDamage(stats, { ...swirl, stellarContributors: [own * 2] })).toBeCloseTo(alone / 2, 6)
    expect(rotationDamage(stats, { ...swirl, stellarContributors: [own * 2, own * 3] })).toBeCloseTo(alone / 12, 6)
    // Lunar-Charged has its own ranking (lunarContributors)
    const lunar: DamageSetup = { ...swirl, characterId: 'Flins', element: 'Electro', rotation: { ...swirl.rotation, counts: { 'reaction:lunarcharged': 1 } } }
    expect(rotationDamage(stats, { ...lunar, stellarContributors: [own * 9] })).toBeCloseTo(rotationDamage(stats, lunar), 6)
  })

  it('knows who enables Lunar and Stellar reactions', () => {
    expect(teamReactions(['Flins'])).toEqual(['lunarcharged'])
    expect(teamReactions(['Ineffa', 'Lauma']).sort()).toEqual(['lunarbloom', 'lunarcharged'])
    expect(teamReactions(['Sandrone']).sort()).toEqual(['stellarconduct', 'stellarswirl'])
    expect(teamReactions(['Xiangling', 'Bennett'])).toEqual([])
  })

  it('scales Stellar-Conduct with the Polestar Field and gives Cryo and Electro DMG inside it', () => {
    expect(polestarMultiplier(0)).toBe(1)
    expect(polestarMultiplier(1)).toBeCloseTo(1.45, 6)
    expect(polestarMultiplier(12)).toBeCloseTo(2, 6)
    expect(polestarDmgBonus(0)).toBe(20)
    expect(polestarDmgBonus(12)).toBe(40)

    const conduct = hit('Sandrone', 'Prism Shot Stellar-Conduct DMG')
    const base: DamageSetup = {
      ...setup(),
      characterId: 'Sandrone',
      element: 'Electro',
      rotation: { counts: { [conduct.key]: 1 }, infusion: false, reaction: 'none', reactionShare: 100 },
      teamReactions: ['stellarconduct', 'stellarswirl'],
    }
    const outside = rotationDamage(stats, base)
    const field = { ...base, rotation: { ...base.rotation, polestar: { active: true, hits: 6 } } }
    expect(rotationDamage(stats, field) / outside).toBeCloseTo(1.7, 6)
    // Without someone to make the field, it doesn't count
    expect(rotationDamage(stats, { ...field, teamReactions: [] })).toBeCloseTo(outside, 6)

    // A regular Electro hit gets the field's DMG Bonus: 34% at 6 hits
    const normal = hit('Sandrone', '1-Hit DMG')
    if (!normal) return
    const plain: DamageSetup = { ...base, rotation: { ...base.rotation, counts: { [normal.key]: 1 }, infusion: true } }
    const inField = { ...plain, rotation: { ...plain.rotation, polestar: { active: true, hits: 6 } } }
    expect(rotationDamage(stats, inField) / rotationDamage(stats, plain)).toBeCloseTo(1.34, 6)
  })

  it('keys hits by talent and name, and turns old position keys into them', () => {
    expect(hit('RaidenShogun', 'Musou no Hitotachi Base DMG').key).toBe('burst:Musou no Hitotachi Base DMG')
    // A name that repeats in one talent gets a number
    expect(characterHits('Odette').filter((h) => h.label === 'Stellar Swirl DMG').map((h) => h.key)).toEqual([
      'skill:Stellar Swirl DMG',
      'skill:Stellar Swirl DMG #2',
      'skill:Stellar Swirl DMG #3',
    ])
    expect(migrateRotationCounts('RaidenShogun', { 'skill:10': 1, 'burst:12': 2, 'reaction:overloaded': 3, 'skill:Skill DMG': 4 })).toEqual({
      'skill:Skill DMG': 4,
      'burst:Musou no Hitotachi Base DMG': 2,
      'reaction:overloaded': 3,
    })
  })

  it('splits rotation damage by line, the parts adding up to the whole', () => {
    const hits = characterHits('Xiangling')
    const full = setup({
      rotation: {
        counts: { [hits[0].key]: 4, [hits[hits.length - 1].key]: 2, 'reaction:overloaded': 1 },
        infusion: false,
        reaction: 'none',
        reactionShare: 100,
      },
    })
    const parts = splitDamage(
      rotationLines(full.characterId, full.element, full.rotation),
      (line) => rotationDamage(stats, { ...full, rotation: singleLineRotation(full.rotation, line) }),
    )
    expect(parts).toHaveLength(3)
    expect(parts.reduce((sum, p) => sum + p.damage, 0)).toBeCloseTo(rotationDamage(stats, full), 4)
    expect(parts.find((p) => p.key === 'reaction:overloaded')?.group).toBe('Reactions')
  })
})
