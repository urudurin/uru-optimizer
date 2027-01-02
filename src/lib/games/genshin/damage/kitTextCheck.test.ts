import {
  type CombatSetup,
  kitEffectsOf,
  resolveCombat,
} from 'lib/games/genshin/damage/combatEffects'
import {
  characterHits,
  type DamageSetup,
  defaultRotation,
  migrateRotationCounts,
  rotationDamage,
} from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { CHARACTER_SCREEN_PASSIVES } from 'lib/games/genshin/data/screenPassives'
import {
  genshinDamageDefaults,
  genshinDamageSetup,
} from 'lib/games/genshin/optimizer/damageSetup'
import { baseAtkOf } from 'lib/games/genshin/stats/baseStats'
import { computeGenshinStats } from 'lib/games/genshin/stats/computeStats'
import type {
  GenshinCharacter,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// What the Dec 2026 check of every kit against the in-game text corrected

const character = (id: string, constellation = 0): GenshinCharacter => ({
  id,
  name: id,
  element: elementOfCharacter(id),
  level: 90,
  ascension: 6,
  constellation,
  talents: { auto: 9, skill: 9, burst: 9 },
  artifactIds: {},
  stats: {},
  statsDate: '',
})
const setupFor = (id: string, constellation = 0, mates: string[] = [], combatSettings = {}, mateConstellation = 0) => {
  const open = character(id, constellation)
  const settings = { ...genshinDamageDefaults(id, constellation), teammates: mates, onField: true, combatSettings }
  return genshinDamageSetup(open, settings, undefined, {
    characters: [open, ...mates.map((mate) => character(mate, mateConstellation))],
    artifacts: [],
  })
}
type Stats = Partial<Record<GenshinStatKey, number>>
const damage = (setup: DamageSetup, counts: Record<string, number>, stats: Stats) =>
  rotationDamage({ critRate: 0, critDmg: 0, ...stats }, { ...setup, teamHits: [], rotation: { ...setup.rotation, counts, reaction: 'none' } })
// How much n hits of a line do against one hit's damage without the effect
const ratio = (id: string, constellation: number, key: string, count: number, effect: string, stats: Stats = { atk: 2000 }) =>
  damage(setupFor(id, constellation).damageSetup, { [key]: count }, stats)
  / damage(setupFor(id, constellation, [], { [effect]: false }).damageSetup, { [key]: 1 }, stats)
const stat = (id: string, label: string) => characterHits(id).filter((hit) => hit.label === label).map((hit) => hit.terms.map(([name]) => name).join('+'))

describe('kits against the in-game text', () => {
  it('reads a stat written once at the end as every number\'s', () => {
    expect(stat('KukiShinobu', 'Total DMG (1)')).toEqual(['hp'])
    expect(stat('Nilou', 'Sword Dance Steps 1-Hit DMG')).toEqual(['hp'])
    expect(stat('Zibai', 'Lunar Phase Shift 3-Hit DMG (1)')).toEqual(['def'])
    expect(stat('Zibai', 'Lunar Phase Shift 3-Hit DMG (2)')).toEqual(['def'])
    // Saved rotations had one line for both hits
    expect(migrateRotationCounts('Zibai', { 'skill:Lunar Phase Shift 3-Hit DMG': 4, 'burst:Skill 1-Hit DMG': 1 })).toEqual({
      'skill:Lunar Phase Shift 3-Hit DMG (1)': 4,
      'skill:Lunar Phase Shift 3-Hit DMG (2)': 4,
      'burst:Skill 1-Hit DMG': 1,
    })
  })

  it('counts a passive on the character screen once', () => {
    for (const [id, dmg] of [['RaidenShogun', 'electroDmg'], ['Mona', 'hydroDmg']] as const) {
      const { combat, teamBuffs } = setupFor(id)
      const open = character(id)
      expect(computeGenshinStats(open, [], { energyRecharge: 60 }, teamBuffs, combat).stats[dmg])
        .toBeCloseTo(computeGenshinStats(open, [], { energyRecharge: 60 }).stats[dmg]!)
    }
    // None of them has the same stat bonus in the kit too
    for (const [id, { apply }] of Object.entries(CHARACTER_SCREEN_PASSIVES)) {
      const keys = Object.keys(apply({ baseAtk: 800, energyRecharge: 200 }, 1))
      for (const effect of kitEffectsOf(id)) {
        const context = {
          character: character(id),
          refinement: 1,
          setting: true,
          hexerei: 0,
          party: { elements: [], moonsign: 0, reactions: [] },
          onField: true,
        }
        const added = Object.keys(effect.final?.({ baseAtk: 800, energyRecharge: 200 }, context) ?? {})
        expect(added.filter((key) => keys.includes(key)), effect.id).toEqual([])
      }
    }
  })

  it('shares a bonus with a hit limit over the rotation\'s hits', () => {
    // Two Charged Attacks of three hits with +298%, the rest without
    expect(ratio('KamisatoAyaka', 6, 'auto:Charged Attack DMG ×3', 2, 'ayaka-c6')).toBeCloseTo(2 * 3.98)
    expect(ratio('KamisatoAyaka', 6, 'auto:Charged Attack DMG ×3', 6, 'ayaka-c6')).toBeCloseTo(6 + 2 * 2.98)
    expect(ratio('Diluc', 6, 'auto:1-Hit DMG', 24, 'diluc-c6')).toBeCloseTo(24 + 12 * 0.3)
    // Zibai's first Stride of four, among Lunar damage
    expect(ratio('Zibai', 1, 'skill:Spirit Steed\'s Stride 2-Hit DMG', 4, 'zibai-c1', { def: 2000 })).toBeCloseTo(4 + 2.2)
    // Skirk's Void Rifts: the bonus of 20 hits is half of 10's per hit
    const skirk = (count: number, rifts: number) =>
      damage(setupFor('Skirk', 0, ['Furina'], { 'skirk-void': rifts }).damageSetup, { 'skill:1-Hit DMG': count }, { atk: 2000 })
    expect(skirk(20, 3) - skirk(20, 0)).toBeCloseTo(skirk(10, 3) - skirk(10, 0))
  })

  it('takes Kokomi\'s A4 from her Healing Bonus', () => {
    const { damageSetup } = setupFor('SangonomiyaKokomi')
    const at = (healingBonus: number) => damage(damageSetup, { 'auto:1-Hit DMG': 1 }, { hp: 30000, atk: 0, healingBonus })
    // 15% of 40% more Healing Bonus is 6% of Max HP
    expect(at(65) - at(25)).toBeCloseTo(30000 * 0.06 * (190 / 390) * 0.9, 0)
  })

  it('needs Chevreuse\'s party for her own RES shred', () => {
    const shred = (mates: string[]) => setupFor('Chevreuse', 0, mates).resolvedCombat.debuffs.resShred
    expect(shred(['Xiangling', 'Fischl']).Pyro).toBe(40)
    expect(shred(['Furina', 'Fischl']).Pyro).toBeUndefined()
  })

  it('gives buffs to everyone the text names, their giver included', () => {
    const sucrose = (id: string) => setupFor(id, 0, ['Sucrose', 'Mona']).teamResult.premod.allDmg
    expect(sucrose('Klee')! - sucrose('Diluc')!).toBeCloseTo(7.1429)
    expect(setupFor('Flins', 6, ['Ineffa']).resolvedCombat.elevation.lunarcharged).toBe(45)
    expect(setupFor('Nefer', 6).resolvedCombat.elevation.lunarbloom).toBeUndefined()
    const faruzan = setupFor('Faruzan').resolvedCombat.hitFlats
    expect(faruzan).toEqual([{ flat: 0.32 * baseAtkOf(character('Faruzan')), triggers: Infinity, elements: ['Anemo'] }])
    // The element he absorbs, from the teammates
    const open = character('KaedeharaKazuha')
    const { combat, teamBuffs } = setupFor('KaedeharaKazuha', 0, ['Bennett'])
    const stats = computeGenshinStats(open, [], {}, teamBuffs, combat).stats
    expect(stats.pyroDmg).toBeCloseTo(0.04 * stats.elementalMastery!)
    const ifa = (c: number) =>
      setupFor('Sucrose', 0, ['Ifa', 'Ororon', 'Citlali'], {}, c).teamResult.applied.find(({ buff }) => buff.id === 'ifa-a1-stellarswirl')?.setting
    expect([ifa(0), ifa(2)]).toEqual([150, 200])
  })

  it('keeps Mona\'s C1 to Hydro Swirls', () => {
    const swirl = (element: string, constellation: number) =>
      damage(setupFor('Sucrose', 0, ['Mona'], {}, constellation).damageSetup, { [`reaction:swirl:${element}`]: 1 }, {})
    expect(swirl('Hydro', 1) / swirl('Hydro', 0)).toBeCloseTo(1.15)
    expect(swirl('Pyro', 1) / swirl('Pyro', 0)).toBeCloseTo(1)
  })

  it('has the missing attacks, in the right category', () => {
    const line = (id: string, label: string) => characterHits(id).find((hit) => hit.label === label)
    expect(line('Tartaglia', 'Riptide Slash DMG')?.category).toBe('skill')
    expect(line('Sethos', 'Dusk Bolt 1-Hit DMG')?.category).toBe('charged')
    expect(defaultRotation('Sethos').counts).toMatchObject({ 'auto:Dusk Bolt 1-Hit DMG': 4 })
    expect(defaultRotation('Sethos').counts['auto:1-Hit DMG']).toBeUndefined()
    expect(line('Chasca', 'A4: Burning Shining Shadowhunt Shell DMG')?.element).toBe('party')
    // Freezing Ice: the hit's own percent and 140% of ATK, Stellar damage in Radiance
    const plain = line('TravelerCryo', 'Charged Attack DMG (1)')!.terms[0][1][8]
    expect(line('TravelerCryo', 'Freezing Ice DMG (1)')?.terms[0][1][8]).toBeCloseTo(plain + 140)
    expect(line('TravelerCryo', 'Freezing Ice Stellar-Conduct DMG (1)')?.special).toBe('stellarconduct')
  })

  it('separates Varesa\'s two High Plunges before C1', () => {
    const plunge = (key: string, constellation: number) =>
      damage(setupFor('Varesa', constellation).damageSetup, { [key]: 1 }, { atk: 1000 })
      - damage(setupFor('Varesa', constellation, [], { 'varesa-a1': false }).damageSetup, { [key]: 1 }, { atk: 1000 })
    const share = (percent: number) => 10 * percent * (190 / 390) * 0.9
    expect(plunge('auto:High Plunge DMG', 0)).toBeCloseTo(share(50))
    expect(plunge('auto:High Plunge DMG #2', 0)).toBeCloseTo(share(180))
    expect(plunge('auto:High Plunge DMG', 1)).toBeCloseTo(share(180))
  })
})

// Found by shared/ownShares.test.ts: their team buff is theirs too
describe('own share of a team buff', () => {
  const party = (reactions: string[] = [], onField = true) => ({
    elements: ['Geo', 'Hydro', 'Geo', 'Pyro'],
    moonsign: 2,
    reactions,
    members: [],
    onField,
    gleamingMoon: [],
  })
  const resolve = (id: string, constellation: number, settings = {}, team = party()) =>
    resolveCombat(character(id, constellation), { sets: [], settings, hexerei: 0, onField: team.onField, party: team } as unknown as CombatSetup, new Map())

  it('Mavuika C4: 10% more DMG, only with Fighting Spirit spent', () => {
    expect(resolve('Mavuika', 4, { 'mavuika-spirit': 200 }).premod.allDmg).toBeCloseTo(50)
    expect(resolve('Mavuika', 3, { 'mavuika-spirit': 200 }).premod.allDmg).toBeCloseTo(32.8)
    expect(resolve('Mavuika', 4, { 'mavuika-spirit': 0 }).premod.allDmg ?? 0).toBe(0)
  })

  it('Danica C6: Stellar-Conduct DMG from her ATK, on the field in Royal Guard', () => {
    const bonus = (constellation: number, form: number, onField = true) =>
      resolve('Danica', constellation, { 'danica-form': form }, party(['stellarconduct'], onField)).reactionsFromStat
    expect(bonus(6, 2)).toEqual([{ keys: ['stellarconduct'], stat: 'atk', per: 0.01, cap: 40 }])
    expect([bonus(5, 2), bonus(6, 1), bonus(6, 2, false)]).toEqual([[], [], []])
  })

  it('Illuga: his song on his own Geo hits, one stack each, not off the field', () => {
    const song = (team = party()) => resolve('Illuga', 0, {}, team).hitBuffs.filter((buff) => buff.addHits)
    // Burst level 9: 57.12%, and 24% more with three Hydro or Geo members
    expect(song()).toMatchObject([{ elementalOnly: true, addHits: 21 }])
    expect(song()[0].addTerms?.elementalMastery).toBeCloseTo(57.12 + 24)
    expect(song(party([], false))).toEqual([])
  })

  it('Jahoda A4: Elemental Mastery +100 on the field', () => {
    expect(resolve('Jahoda', 0).premod.elementalMastery).toBe(100)
    expect(resolve('Jahoda', 0, {}, party([], false)).premod.elementalMastery ?? 0).toBe(0)
  })

  it('Valeriy: in Radiance: Stellar-Conduct, three times the share on the Stellar-Conduct he triggers', () => {
    const settings = { 'valeriy-directive': 100 }
    expect(resolve('Valeriy', 0, settings, party(['stellarconduct'])).specialFlatPerAtk.stellarconduct?.perAtk).toBeCloseTo(3 * (41.344 + 30))
    expect(resolve('Valeriy', 0, settings, party(['stellarconduct'])).specialFlatPerAtk.stellarconduct?.hits).toBe(15)
    expect(resolve('Valeriy', 0, settings).specialFlatPerAtk).toEqual({})
  })
})
