import {
  type CombatParty,
  resolveCombat,
  SET_4PC_EFFECTS,
  setCountsOf,
} from 'lib/games/genshin/damage/combatEffects'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import type { ScreenStats } from 'lib/games/genshin/data/screenPassives'
import { SET_4PC_BUFFS } from 'lib/games/genshin/team/buffs'
import type {
  Element,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Artifact sets and weapons whose team buff reaches the wearer too

const made = (id: string, weaponId = ''): GenshinCharacter => ({
  id,
  name: id,
  element: elementOfCharacter(id),
  level: 90,
  constellation: 0,
  ascension: 6,
  weapon: { id: weaponId, name: weaponId, rarity: 5, level: 90, refinement: 1 },
  artifactIds: {},
  stats: {},
  statsDate: '',
} as unknown as GenshinCharacter)
const party = (elements: Element[], reactions: CombatParty['reactions'] = []): CombatParty => ({ elements, reactions, moonsign: 0 })
const wearing = (id: string, set: string, team: CombatParty, fromTeam: Record<string, number> = {}) =>
  resolveCombat(made(id), { sets: [set], settings: {}, party: team, fromTeam }, setCountsOf(Array(4).fill(set)))
const holding = (id: string, weaponId: string, stats: Partial<ScreenStats>, rest: { onField?: boolean, hexerei?: number, elements?: Element[] } = {}) => {
  const { elements = ['Hydro'], ...combat } = rest
  const { finals } = resolveCombat(made(id, weaponId), { sets: [], settings: {}, party: party(elements), ...combat }, new Map())
  return finals.map((final) => final({ baseAtk: 1000, ...stats }))
}

describe('Genshin gear buffs on their wearer', () => {
  it('Viridescent Venerer: every element the party has to swirl, and Stellar Swirl', () => {
    const own = wearing('Sucrose', 'ViridescentVenerer', party(['Anemo', 'Pyro', 'Hydro', 'Geo']))
    expect(own.debuffs.resShred).toEqual({ Pyro: 40, Hydro: 40 })
    expect(own.reactions).toMatchObject({ swirl: 60, stellarswirl: 20 })
    // A teammate's copy comes off its own element only
    const shared = wearing('Sucrose', 'ViridescentVenerer', party(['Anemo', 'Pyro', 'Hydro', 'Anemo']), { 'vv-4pc': 40, 'vv-4pc:resShred:Pyro': 40 })
    expect(shared.debuffs.resShred).toEqual({ Pyro: 0, Hydro: 40 })
    expect(wearing('Bennett', 'ViridescentVenerer', party(['Pyro', 'Hydro'])).debuffs.resShred).toEqual({})
  })

  it('Instructor: once with a teammate\'s', () => {
    const team = party(['Cryo', 'Pyro'])
    expect(wearing('Citlali', 'Instructor', team).premod.elementalMastery).toBe(120)
    expect(wearing('Citlali', 'Instructor', team, { instructor: 120 }).premod.elementalMastery).toBe(0)
    expect(wearing('Citlali', 'Instructor', party(['Cryo'])).premod.elementalMastery).toBeUndefined()
  })

  it('Archaic Petra: Geo DMG only with Lunar-Crystallize', () => {
    expect(wearing('Zibai', 'ArchaicPetra', party(['Geo', 'Hydro'], ['lunarcrystallize'])).premod.geoDmg).toBe(35)
    expect(wearing('Zibai', 'ArchaicPetra', party(['Geo', 'Pyro'])).premod.geoDmg).toBeUndefined()
  })

  it('Hymn of the Maelstrom: ATK for the wearer on the field, from Max HP above 40,000', () => {
    const atk = (hp: number, rest = {}) => {
      const sum = (weaponId: string) => holding('Vodyanitsa', weaponId, { hp }, rest).reduce((total, stats) => total + (stats.atk ?? 0), 0)
      return sum('HymnOfTheMaelstrom') - sum('')
    }
    // 10,000 over: 4% per stack, 3 stacks, and 75% more with Frozen
    expect(atk(50000)).toBeCloseTo(120)
    expect(atk(50000, { elements: ['Hydro', 'Cryo'] })).toBeCloseTo(210)
    expect(atk(90000)).toBeCloseTo(240)
    expect(atk(50000, { onField: false })).toBe(0)
  })

  it('Angelos\' Heptades: half for a Hexerei wearer off the field', () => {
    const dmg = (rest: { onField?: boolean, hexerei?: number }) =>
      holding('Nicole', 'AngelosHeptades', { atk: 2000 }, rest).reduce((sum, stats) => sum + (stats.allDmg ?? 0), 0)
    expect(dmg({ onField: false, hexerei: 2 })).toBeCloseTo(10)
    expect(dmg({ onField: true, hexerei: 2 })).toBeCloseTo(20)
    expect(dmg({ onField: false, hexerei: 1 })).toBe(0)
  })

  it('Every 4-piece that helps the team has an entry for its wearer', () => {
    expect(Object.keys(SET_4PC_BUFFS).filter((id) => !SET_4PC_EFFECTS[id])).toEqual([])
  })

  it('Mona C1 and Valeriy C6 reach the one who gives them', () => {
    const own = (id: string, constellation: number, elements: Element[]) =>
      resolveCombat({ ...made(id), constellation }, { sets: [], settings: {}, party: party(elements) }, new Map())
    expect(own('Mona', 1, ['Hydro', 'Electro']).reactions).toMatchObject({ lunarcharged: 15, lunarcrystallize: 15 })
    expect(own('Mona', 0, ['Hydro', 'Electro']).reactions.lunarcharged ?? 0).toBe(0)
    expect(own('Valeriy', 6, ['Electro', 'Cryo']).specialCrit.stellarconduct?.dmg).toBe(40)
    expect(own('Valeriy', 5, ['Electro', 'Cryo']).specialCrit.stellarconduct?.dmg ?? 0).toBe(0)
  })
})
