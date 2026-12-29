import {
  boostedTalents,
  characterHits,
  type DamageSetup,
  defaultRotation,
  moonsignLevel,
  rotationDamage,
  rotationLines,
  rotationModes,
  singleLineRotation,
} from 'lib/games/genshin/damage/damage'
import {
  genshinDamageDefaults,
  genshinDamageSetup,
} from 'lib/games/genshin/optimizer/damageSetup'
import { computeGenshinStats } from 'lib/games/genshin/stats/computeStats'
import type {
  Element,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Varka, Lohen, Prune, Nicole, Valeriy, Mitya and Jahoda: hand-worked numbers from genshin-optimizer's sheets
const ELEMENTS: Record<string, Element> = {
  Varka: 'Anemo',
  Lohen: 'Cryo',
  Prune: 'Anemo',
  Nicole: 'Pyro',
  Valeriy: 'Electro',
  Mitya: 'Electro',
  Jahoda: 'Anemo',
  Bennett: 'Pyro',
  Xiangling: 'Pyro',
  KaedeharaKazuha: 'Anemo',
  Fischl: 'Electro',
  Danica: 'Electro',
  Aino: 'Hydro',
}
const NEW = ['Varka', 'Lohen', 'Prune', 'Nicole', 'Valeriy', 'Mitya', 'Jahoda']

const character = (id: string, constellation = 0): GenshinCharacter => ({
  id,
  name: id,
  element: ELEMENTS[id],
  level: 90,
  ascension: 6,
  constellation,
  talents: { auto: 9, skill: 9, burst: 9 },
  artifactIds: {},
  stats: {},
  statsDate: '',
})

function setupFor(open: GenshinCharacter, teammates: GenshinCharacter[] = [], combatSettings = {}, buffSettings = {}) {
  const settings = {
    ...genshinDamageDefaults(open.id, open.constellation),
    teammates: teammates.map((c) => c.id),
    onField: true,
    combatSettings,
    buffSettings,
  }
  return genshinDamageSetup(open, settings, undefined, { characters: [open, ...teammates], artifacts: [] })
}

const counts = (key: string, count = 1) => ({ counts: { [key]: count }, infusion: false, reaction: 'none' as const, reactionShare: 100 })
const only = (setup: DamageSetup, key: string): DamageSetup => ({ ...setup, rotation: counts(key), teamHits: [] })
// Level 90 against the default level 100 enemy
const DEF = 190 / 390
const stats = { atk: 2000, critRate: 0, critDmg: 0 }
// Their ATK without weapon or artifacts, with the ascension stat
const screenAtk = (id: string) => computeGenshinStats(character(id), []).stats.atk!
const applied = (setup: ReturnType<typeof setupFor>, id: string) => setup.teamResult.applied.find((entry) => entry.buff.id === id)!

describe('the characters added in December', () => {
  it('only counts lines that exist, at every constellation and in every mode', () => {
    for (const id of NEW) {
      const keys = new Set(characterHits(id).map((hit) => hit.key))
      for (const constellation of [0, 1, 2, 4, 6]) {
        const rotations = [defaultRotation(id, ['Pyro'], [], constellation), ...rotationModes(id, ['Pyro'], constellation)]
        for (const { counts } of rotations) {
          expect(Object.keys(counts).length).toBeGreaterThan(0)
          for (const key of Object.keys(counts)) expect(key.startsWith('reaction:') || keys.has(key), `${id} ${key}`).toBe(true)
        }
      }
    }
  })

  it('raises the Normal Attack with C3 or C5 where the constellation says so', () => {
    expect(boostedTalents(character('Valeriy', 3))).toEqual({ auto: 12, skill: 9, burst: 9 })
    expect(boostedTalents(character('Valeriy', 5))).toEqual({ auto: 12, skill: 12, burst: 9 })
    expect(boostedTalents(character('Mitya', 3))).toEqual({ auto: 9, skill: 12, burst: 9 })
    expect(boostedTalents(character('Mitya', 5))).toEqual({ auto: 12, skill: 12, burst: 9 })
    expect(boostedTalents(character('Neuvillette', 3))).toEqual({ auto: 12, skill: 9, burst: 9 })
  })

  it('gives Varka\'s right claymore the party\'s element, Physical without one', () => {
    const right = 'skill:Sturm und Drang 1-Hit DMG'
    const damage = (teammates: string[], bonus: object) =>
      rotationDamage({ ...stats, ...bonus }, only({ ...setupFor(character('Varka'), teammates.map((id) => character(id))).damageSetup, hitBuffs: [] }, right))
    const plain = damage(['Bennett'], {})
    expect(plain).toBeCloseTo(2000 * 1.503291 * 0.9 * DEF, -1)
    expect(damage(['Bennett'], { pyroDmg: 50 }) / plain).toBeCloseTo(1.5)
    expect(damage(['Bennett'], { anemoDmg: 50 }) / plain).toBeCloseTo(1)
    // Pyro goes before Electro
    expect(damage(['Fischl', 'Bennett'], { pyroDmg: 50 }) / plain).toBeCloseTo(1.5)
    expect(damage([], { physicalDmg: 50 }) / damage([], {})).toBeCloseTo(1.5)
  })

  it('scales Varka\'s hits with pairs in the party', () => {
    const scale = (teammates: string[]) =>
      setupFor(character('Varka'), teammates.map((id) => character(id))).resolvedCombat.hitBuffs.reduce((sum, buff) => sum + (buff.scale ?? 0), 0)
    expect(scale(['Bennett'])).toBe(0)
    expect(scale(['Bennett', 'KaedeharaKazuha'])).toBe(0.4)
    expect(scale(['Bennett', 'Xiangling'])).toBe(0.4)
    expect(scale(['Bennett', 'Xiangling', 'KaedeharaKazuha'])).toBe(1.2)
  })

  it('raises Lohen\'s Etched Into Bone and Soul with Will to Win, more from C1', () => {
    const scale = (constellation: number) => setupFor(character('Lohen', constellation)).resolvedCombat.hitBuffs.find((buff) => buff.scale)!.scale
    expect(scale(0)).toBeCloseTo(0.4)
    expect(scale(1)).toBeCloseTo(1.2)
    // High Spirits: Skill level 9 + 1
    expect(setupFor(character('Lohen')).damageSetup.talents).toEqual({ auto: 9, skill: 10, burst: 9 })
  })

  it('gives Nicole\'s Grace, Guidance and Arcane Projections to a teammate', () => {
    const nicoleAtk = screenAtk('Nicole')
    const team = setupFor(character('Bennett'), [character('Nicole')])
    // Skill level 9: 14.25% of her ATK, at most 570; plus 300 for the active member
    expect(applied(team, 'nicole-grace').value).toBeCloseTo(Math.min(570, nicoleAtk * 0.1425), 0)
    expect(applied(team, 'nicole-guidance').value).toBe(300)
    // Burst level 9: 171% of Bennett's ATK, 4 times, and nothing of hers (Bennett isn't Hexerei)
    expect(team.damageSetup.teamHits).toEqual([expect.objectContaining({ atk: 171, flat: 0, count: 4 })])
    const none = { ...team.damageSetup, rotation: { ...team.damageSetup.rotation, counts: {} }, hitFlats: [], hitBuffs: [] }
    expect(rotationDamage(stats, none)).toBeCloseTo(4 * 2000 * 1.71 * 0.9 * DEF, -1)

    const c6 = setupFor(character('Bennett'), [character('Nicole', 6)])
    expect(applied(c6, 'nicole-guidance-c6').counted !== applied(c6, 'nicole-guidance').counted).toBe(true)
    expect(c6.damageSetup.debuffs).toMatchObject({ defIgnore: 40, resShred: { Pyro: 25 } })
    // Ignoring 40% of DEF: 190 / (190 + 200 x 0.6)
    expect(rotationDamage(stats, { ...none, debuffs: { defShred: 0, resShred: {}, defIgnore: 40 } }) / rotationDamage(stats, none))
      .toBeCloseTo(190 / 310 / DEF)
  })

  it('adds up the breakdown with a teammate\'s hits in it', () => {
    const setup = { ...setupFor(character('Bennett'), [character('Nicole')]).damageSetup, hitFlats: [] }
    const lines = rotationLines('Bennett', 'Pyro', setup.rotation, setup.teamReactions, setup.teamHits)
    const parts = lines.filter((entry) => entry.count > 0)
      .map((entry) => rotationDamage(stats, { ...setup, rotation: singleLineRotation(setup.rotation, entry) }))
    expect(parts.reduce((a, b) => a + b, 0)).toBeCloseTo(rotationDamage(stats, setup), 0)
    expect(lines.some((entry) => entry.group === 'Teammates')).toBe(true)
  })

  it('gives Prune\'s Tolling Rally only above 2,000 ATK, and Hexerei\'s 300% of Nicole\'s ATK to Hexerei members', () => {
    expect(applied(setupFor(character('Bennett'), [character('Prune')]), 'prune-tolling-rally').counted).toBe(false)
    const nicoleAtk = screenAtk('Nicole')
    const [projection] = setupFor(character('Varka'), [character('Nicole')]).damageSetup.teamHits!
    expect(projection.flat).toBeCloseTo(3 * (nicoleAtk * 1.1425 + 300), -1)
  })

  it('switches Valeriy\'s Offensive Directive with Radiance: Stellar-Conduct', () => {
    const atk = screenAtk('Valeriy')
    const outside = setupFor(character('Fischl'), [character('Valeriy')])
    // Normal Attack level 9: 41.344% ATK, and 0.3% for each of 100 Impact Momentum
    expect(applied(outside, 'valeriy-directive-electro').value).toBeCloseTo(atk * 0.71344, 0)
    expect(applied(outside, 'valeriy-directive-stellar').counted).toBe(false)
    const radiance = setupFor(character('Danica'), [character('Valeriy')])
    expect(applied(radiance, 'valeriy-directive-electro').counted).toBe(false)
    expect(radiance.damageSetup.specialFlat?.stellarconduct).toBeCloseTo(3 * atk * 0.71344, 0)
    expect(radiance.damageSetup.specialFlatHits?.stellarconduct).toBe(15)
    // A Cryo member's Stellar-Conduct DMG doesn't get it
    expect(applied(setupFor(character('Lohen'), [character('Valeriy'), character('Mitya')]), 'valeriy-directive-stellar').counted).toBe(false)
  })

  it('counts Mitya\'s Beacon hits as Stellar-Conduct from his Elemental Mastery', () => {
    const key = 'skill:Steady State Core Detonation DMG'
    expect(characterHits('Mitya').find((hit) => hit.key === key)?.special).toBe('stellarconduct')
    const setup = { ...only(setupFor(character('Mitya')).damageSetup, key), hitBuffs: [] }
    // 156.4% of 500 EM, his own passive 14%, 6 x 500 / 2500 from Elemental Mastery, 10% RES
    expect(rotationDamage({ elementalMastery: 500, critRate: 0, critDmg: 0 }, setup)).toBeCloseTo(500 * 1.564 * 1.14 * (1 + 1.2) * 0.9, 0)
    expect(setupFor(character('Mitya')).resolvedCombat.premod).toMatchObject({ elementalMastery: 120, critRate: 20 })
    const [steady, overloaded] = rotationModes('Mitya', [], 2)
    expect(setupFor(character('Mitya', 2), [], steady.combatSettings).resolvedCombat.premod).toMatchObject({ elementalMastery: 273 })
    expect(setupFor(character('Mitya', 2), [], overloaded.combatSettings).resolvedCombat.premod).toMatchObject({ elementalMastery: 234, critDmg: 40 })
  })

  it('raises the Moonsign level with Jahoda, who has no Lunar reaction', () => {
    expect(moonsignLevel(['Jahoda', 'Aino'])).toBe(2)
    expect(setupFor(character('Jahoda')).damageSetup.teamReactions).toEqual([])
    const c6 = (teammates: GenshinCharacter[]) => applied(setupFor(character('Aino'), teammates), 'jahoda-c6-critDmg').value
    expect(c6([character('Jahoda', 6)])).toBe(40)
    expect(applied(setupFor(character('Bennett'), [character('Jahoda', 6)]), 'jahoda-c6-critDmg').reason).toContain('2 Moonsign')
    const robots = (id: string) => setupFor(character('Jahoda'), [character(id)]).resolvedCombat.hitBuffs.length
    expect(robots('Bennett')).toBe(1)
    expect(robots('Fischl')).toBe(0)
  })
})
