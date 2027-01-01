import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { ENERGY_TARGETS } from 'lib/games/genshin/data/energyTargets'
import { GENSHIN_RECOMMENDATIONS } from 'lib/games/genshin/data/recommendations'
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

// Constellations, passives and Bursts that give teammates Energy (damage/energy.ts MATE_ENERGY, MATE_PASSIVES)

const character = (id: string, constellation = 0): GenshinCharacter => ({
  id,
  name: id,
  element: elementOfCharacter(id),
  level: 90,
  constellation,
  artifactIds: {},
  stats: {},
  statsDate: '',
})

// The Energy Recharge goal with these teammates, the first one's constellation given
function goal(id: string, onField: boolean, mates: string[], constellation: number) {
  const team = mates.map((mate, index) => character(mate, index === 0 ? constellation : 0))
  const settings = { ...genshinDamageDefaults(id), teammates: mates, onField }
  return genshinDamageSetup(character(id), settings, undefined, { characters: [character(id), ...team], artifacts: [] }).damageSetup.energyNeed ?? 100
}
// What the constellation takes off the goal, in percent of it
const change = (id: string, onField: boolean, mates: string[], from: number) => {
  const [before, after] = [goal(id, onField, mates, from - 1), goal(id, onField, mates, from)]
  return Math.round((1 - after / before) * 100)
}

describe('Energy from a teammate\'s constellation', () => {
  it('Xilonen C2: 25 for Electro members, on the field or off it', () => {
    // 25 of 80
    expect(change('Beidou', false, ['Xilonen', 'Bennett', 'Sucrose'], 2)).toBeGreaterThan(25)
    expect(change('Xiangling', false, ['Xilonen', 'Bennett', 'Sucrose'], 2)).toBe(0)
  })

  it('Klee C6 and Cyno C4: members off the field, Cyno with someone to react with', () => {
    expect(change('Bennett', false, ['Klee', 'Sucrose', 'Zhongli'], 6)).toBeGreaterThan(5)
    expect(change('Yelan', false, ['Cyno', 'Nahida', 'Zhongli'], 4)).toBeGreaterThan(15)
    expect(change('Yelan', true, ['Cyno', 'Nahida', 'Zhongli'], 4)).toBe(0)
    expect(change('Gorou', false, ['Cyno', 'Zhongli', 'Sucrose'], 4)).toBe(0)
  })

  it('Danica C4: off the field in a Stellar-Conduct party, on top of the tables', () => {
    // 12 of 60 off 190
    expect([goal('Valeriy', false, ['Danica', 'Odette', 'Sucrose'], 3), goal('Valeriy', false, ['Danica', 'Odette', 'Sucrose'], 4)]).toEqual([190, 150])
    expect(change('Bennett', false, ['Danica', 'Sucrose', 'Zhongli'], 4)).toBe(0)
  })

  it('Chevreuse C1: the one on the field in a Pyro and Electro party', () => {
    // 12 of 60
    expect(change('Clorinde', true, ['Chevreuse', 'Fischl', 'Bennett'], 1)).toBeGreaterThan(15)
    expect(change('Clorinde', true, ['Chevreuse', 'Fischl', 'Sucrose'], 1)).toBe(0)
    expect(change('Fischl', false, ['Chevreuse', 'Xiangling', 'Bennett'], 1)).toBe(0)
  })

  it('Columbina C1: the one on the field in a Lunar-Charged party with two Moonsign characters', () => {
    expect(change('Clorinde', true, ['Columbina', 'Ineffa', 'Sucrose'], 1)).toBeGreaterThan(15)
    expect(change('Clorinde', true, ['Columbina', 'Fischl', 'Sucrose'], 1)).toBe(0)
    expect(change('Clorinde', true, ['Columbina', 'Ineffa', 'Nahida'], 1)).toBe(0)
  })
})

describe('Energy from a teammate\'s passive or Burst', () => {
  // What swapping Bennett (4.5 particles) for them changes, in points of Energy Recharge
  const swap = (id: string, onField: boolean, mate: string, others: string[]) =>
    goal(id, onField, [mate, ...others], 0) - goal(id, onField, ['Bennett', ...others], 0)

  it('Dori, the Electro Traveler and Ororon: the one on the field', () => {
    for (const mate of ['Dori', 'TravelerElectro', 'Ororon']) {
      expect(swap('KamisatoAyaka', true, mate, ['Furina', 'Sucrose']), mate).toBeLessThan(0)
      expect(swap('Charlotte', false, mate, ['Furina', 'Sucrose']), mate).toBeGreaterThanOrEqual(0)
    }
  })

  it('Venti: the members of the only element he can absorb', () => {
    // Fischl makes more particles than Zhongli, but brings a second element
    expect(goal('Kaeya', true, ['Venti', 'Sucrose', 'Zhongli'], 0)).toBeLessThan(goal('Kaeya', true, ['Venti', 'Sucrose', 'Fischl'], 0))
  })

  it('leaves a guide\'s number for the team it was given for', () => {
    // KQM's 160 counts Kujou Sara already
    const usual = GENSHIN_RECOMMENDATIONS.RaidenShogun.teammates!.map((mate) => mate.id)
    expect(usual).toContain('KujouSara')
    expect(goal('RaidenShogun', true, usual, 0)).toBe(ENERGY_TARGETS.RaidenShogun.need)
  })

  it('leaves the user\'s tables by Electro count', () => {
    expect(goal('Valeriy', false, ['Odette', 'Sucrose', 'KujouSara'], 0)).toBe(190)
  })
})
