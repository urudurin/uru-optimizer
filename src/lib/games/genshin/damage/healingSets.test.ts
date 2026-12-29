import {
  characterHits,
  type DamageSetup,
  joinHitFlats,
  type Rotation,
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/genshin/damage/damage'
import {
  HEALER_IDS,
  healing,
} from 'lib/games/genshin/data/healers'
import {
  genshinDamageDefaults,
  genshinDamageSetup,
} from 'lib/games/genshin/optimizer/damageSetup'
import type {
  Element,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Ocean-Hued Clam, Song of Days Past, Vourukasha's Glow and Bloodstained Chivalry: hand-worked numbers from the sets' text

const character = (id: string, element: Element, constellation = 0): GenshinCharacter => ({
  id,
  name: id,
  element,
  level: 90,
  ascension: 6,
  constellation,
  talents: { auto: 9, skill: 9, burst: 9 },
  artifactIds: {},
  stats: {},
  statsDate: '',
})
const kokomi = character('SangonomiyaKokomi', 'Hydro')
const bennett = character('Bennett', 'Pyro')
const xiangling = character('Xiangling', 'Pyro')

function setupFor(
  open: GenshinCharacter,
  set: string | undefined,
  { teammates = [], overrides = {}, combatSettings = {}, teamSettings = {}, onField = true }: {
    teammates?: GenshinCharacter[],
    overrides?: TeammateOverrides,
    combatSettings?: Record<string, number | boolean>,
    teamSettings?: Record<string, number | boolean>,
    onField?: boolean,
  } = {},
) {
  const settings = {
    ...genshinDamageDefaults(open.id, open.constellation),
    teammates: teammates.map((c) => c.id),
    teammateOverrides: overrides,
    onField,
    combatSettings,
    teamSettings,
  }
  return genshinDamageSetup(open, settings, set, { characters: [open, ...teammates], artifacts: [] })
}

// Level 90 against the default level 100 enemy with 10% RES
const DEF = 190 / 390
const RES = 0.9
const stats = { atk: 2000, hp: 40000, critRate: 0, critDmg: 0 }
const rotation = (counts: Record<string, number>): Rotation => ({ counts, infusion: false, reaction: 'none', reactionShare: 100 })
const songOn = { SangonomiyaKokomi: { fourPiece: 'SongOfDaysPast' } }

describe('healing sets', () => {
  it('only lists healers that exist', () => {
    for (const id of HEALER_IDS) expect(characterHits(id).length, id).toBeGreaterThan(0)
    expect(healing(character('Zhongli', 'Geo', 5))).toBeUndefined()
    expect(healing(character('Zhongli', 'Geo', 6))).toBe('minor')
  })

  it('deals 90% of the healing in Ocean-Hued Clam\'s foams, lowered only by Physical RES', () => {
    const { damageSetup } = setupFor(kokomi, 'OceanHuedClam')
    const foams = (setup: DamageSetup, own = stats) => rotationDamage(own, { ...setup, rotation: rotation({}), hitFlats: [] })
    expect(foams(damageSetup)).toBeCloseTo(100000 * 0.9 * RES, 6)
    // No CRIT, DMG Bonus or DEF
    expect(foams(damageSetup, { ...stats, critRate: 100, critDmg: 200, physicalDmg: 58.3, allDmg: 50 } as typeof stats)).toBeCloseTo(81000, 6)
    expect(foams({ ...damageSetup, debuffs: { defShred: 50, resShred: { Physical: 40 } } })).toBeCloseTo(90000 * 1.15, 6)
    // One full foam
    expect(foams(setupFor(kokomi, 'OceanHuedClam', { combatSettings: { 'ocean-hued-clam-4pc': 30 } }).damageSetup)).toBeCloseTo(27000 * RES, 6)
    // Off the field too, nothing for someone who doesn't heal
    expect(foams(setupFor(kokomi, 'OceanHuedClam', { onField: false }).damageSetup)).toBeCloseTo(81000, 6)
    expect(foams(setupFor(xiangling, 'OceanHuedClam').damageSetup)).toBe(0)
  })

  it('adds a teammate\'s Song of Days Past to five of the active member\'s hits', () => {
    const { damageSetup } = setupFor(xiangling, undefined, { teammates: [kokomi], overrides: songOn })
    expect(damageSetup.hitFlats).toEqual([expect.objectContaining({ flat: 1200, triggers: 5 })])
    const burst = characterHits('Xiangling').find((hit) => hit.category === 'burst' && hit.times === 1)!
    const extra = (count: number, bonus = {}) => {
      const setup = { ...damageSetup, rotation: rotation({ [burst.key]: count }) }
      return rotationDamage({ ...stats, ...bonus }, setup) - rotationDamage({ ...stats, ...bonus }, { ...setup, hitFlats: [] })
    }
    expect(extra(3)).toBeCloseTo(3 * 1200 * DEF * RES, 6)
    expect(extra(20)).toBeCloseTo(5 * 1200 * DEF * RES, 6)
    // Flat DMG takes DMG Bonus and CRIT
    expect(extra(20, { pyroDmg: 50, critRate: 100, critDmg: 100 })).toBeCloseTo(5 * 1200 * DEF * RES * 1.5 * 2, 6)
  })

  it('only counts Song of Days Past on the field, from someone who heals', () => {
    expect(setupFor(xiangling, undefined, { teammates: [kokomi], overrides: songOn, onField: false }).damageSetup.hitFlats).toEqual([])
    const fromXiangling = setupFor(kokomi, undefined, { teammates: [xiangling], overrides: { Xiangling: { fourPiece: 'SongOfDaysPast' } } })
    expect(fromXiangling.damageSetup.hitFlats).toEqual([])
    expect(fromXiangling.teamResult.applied.find((entry) => entry.buff.id === 'song-of-days-past-4pc')!.reason).toBe('Xiangling doesn\'t heal')
    expect(setupFor(kokomi, 'SongOfDaysPast', { onField: false }).damageSetup.hitFlats).toEqual([])
  })

  it('shares one Song of Days Past between the wearer and a teammate', () => {
    const both = (own: number, team: number) =>
      setupFor(kokomi, 'SongOfDaysPast', {
        teammates: [bennett],
        overrides: { Bennett: { fourPiece: 'SongOfDaysPast' } },
        combatSettings: { 'song-of-days-past-4pc-self': own },
        teamSettings: { 'Bennett:song-of-days-past-4pc': team },
      }).damageSetup.hitFlats!.map((entry) => entry.flat)
    expect(both(15, 15)).toEqual([1200])
    expect(both(5, 10)).toEqual([800])
    expect(both(12, 10)).toEqual([960])
    // Flat DMG without a group all counts
    const plain = { flat: 100, triggers: 5, elements: [] }
    expect(joinHitFlats([plain], [plain])).toHaveLength(2)
  })

  it('adds up the breakdown with foams and Song of Days Past in it', () => {
    for (const set of ['OceanHuedClam', 'SongOfDaysPast']) {
      const setup = setupFor(kokomi, set, { teammates: [bennett], overrides: { Bennett: { fourPiece: 'SongOfDaysPast' } } }).damageSetup
      const lines = rotationLines(setup.characterId, setup.element, setup.rotation, setup.teamReactions, setup.teamHits, setup.fixedHits)
        .filter((line) => line.count > 0)
      const parts = lines.map((line) => rotationDamage(stats, { ...setup, rotation: singleLineRotation(setup.rotation, line) }))
      expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(rotationDamage(stats, setup), 3)
      expect(lines.some((line) => line.label === 'Sea-Dyed Foam')).toBe(set === 'OceanHuedClam')
    }
  })
})

describe('Vourukasha\'s Glow and Bloodstained Chivalry', () => {
  const premod = (open: GenshinCharacter, set: string, combatSettings = {}) => setupFor(open, set, { combatSettings }).resolvedCombat.premod

  it('gives Skill and Burst DMG 10%, and 8% per hit taken', () => {
    const dehya = character('Dehya', 'Pyro')
    expect(premod(xiangling, 'VourukashasGlow')).toMatchObject({ skillDmg: 10, burstDmg: 10 })
    expect(premod(dehya, 'VourukashasGlow')).toMatchObject({ skillDmg: 34, burstDmg: 34 })
    expect(premod(dehya, 'VourukashasGlow', { 'vourukasha-4pc-stacks': 5 })).toMatchObject({ skillDmg: 50, burstDmg: 50 })
  })

  it('gives Charged Attack DMG 50% only once switched on', () => {
    expect(premod(xiangling, 'BloodstainedChivalry').chargedDmg).toBeUndefined()
    expect(premod(xiangling, 'BloodstainedChivalry', { 'bloodstained-chivalry-4pc': true }).chargedDmg).toBe(50)
  })
})
