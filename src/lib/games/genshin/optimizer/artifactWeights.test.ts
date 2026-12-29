import {
  defaultBuildWeights,
  weightsFromDamage,
} from 'lib/games/genshin/optimizer/artifactWeights'
import {
  defaultArtifactWeights,
  scoreArtifact,
} from 'lib/games/genshin/stats/artifactScore'
import type {
  Artifact,
  ArtifactSlot,
  Element,
  GenshinCharacter,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const piece = (slot: ArtifactSlot, setId: string, main: [GenshinStatKey, number], subs: [GenshinStatKey, number][]): Artifact => ({
  id: slot,
  slot,
  setId,
  setName: setId,
  rarity: 5,
  level: 20,
  main: { stat: main[0], value: main[1] },
  substats: subs.map(([stat, value]) => ({ stat, value, rolls: 1 })),
})
const character = (id: string, element: Element, more: Partial<GenshinCharacter> = {}): GenshinCharacter => ({
  id,
  name: id,
  element,
  level: 90,
  constellation: 0,
  artifactIds: {},
  stats: {},
  statsDate: '',
  ...more,
})

// The user's Anastasya (Dec 29 2026 screenshot): 92.9% CRIT Rate, with 40% more from 4-piece Epochal Advent on Stellar DMG
const worn = [
  piece('flower', 'EpochalAdvent', ['hp', 4780], [['atk', 29], ['critRate', 6.2], ['atkPct', 8.7], ['critDmg', 14]]),
  piece('plume', 'EpochalAdvent', ['atk', 311], [['hp', 299], ['critDmg', 21], ['energyRecharge', 17.5], ['atkPct', 4.7]]),
  piece('sands', 'WanderersTroupe', ['atkPct', 46.6], [['critRate', 11.7], ['critDmg', 16.3], ['hpPct', 4.7], ['hp', 209]]),
  piece('goblet', 'EpochalAdvent', ['atkPct', 46.6], [['critRate', 11.3], ['critDmg', 21.8], ['defPct', 6.6], ['energyRecharge', 10.4]]),
  piece('circlet', 'EpochalAdvent', ['critRate', 31.1], [['atkPct', 15.2], ['critDmg', 18.7], ['def', 16], ['elementalMastery', 19]]),
]
const anastasya = character('Anastasya', 'Cryo', { weapon: { id: 'BreezeborneRefrain', name: 'Breezeborne Refrain', rarity: 4, level: 90, refinement: 1 } })
const roster = { characters: [anastasya, character('Danica', 'Electro'), character('Bennett', 'Pyro')], artifacts: worn }

describe('artifact weights from rotation damage', () => {
  it('Anastasya: CRIT Rate her set already covers is worth next to nothing, Elemental Mastery counts', () => {
    const weights = defaultBuildWeights(anastasya, worn, roster)
    const table = defaultArtifactWeights(anastasya)
    expect(table.critRate).toBe(1)
    expect(weights.critRate ?? 0).toBeLessThan(0.15)
    expect(weights.elementalMastery).toBeGreaterThan(0.8)
    expect(weights.critDmg).toBeGreaterThan(0.3)
    expect(weights.atkPct).toBeGreaterThan(0.3)
    expect(weights.def ?? 0).toBe(0)
    // Rotation damage can't see Energy Recharge: the table's weight stays
    expect(weights.energyRecharge).toBe(table.energyRecharge)
    // Her CRIT Rate goblet no longer rates near perfect
    expect(scoreArtifact(worn[3], table)!.percent).toBeGreaterThan(75)
    expect(scoreArtifact(worn[3], weights)!.percent).toBeLessThan(50)
  })

  it('CRIT Rate matters again with a CRIT DMG circlet and without the set', () => {
    const open = worn.map((a) => ({ ...a, setId: a.slot, ...(a.slot === 'circlet' ? { main: { stat: 'critDmg' as const, value: 62.2 } } : {}) }))
    const weights = defaultBuildWeights(anastasya, open, roster)
    expect(weights.critRate).toBeGreaterThan(0.5)
  })

  it('keeps the table for supports without crits and for unfinished builds', () => {
    const bennett = character('Bennett', 'Pyro')
    expect(defaultBuildWeights(bennett, worn, roster)).toEqual(defaultArtifactWeights(bennett))
    expect(defaultBuildWeights(anastasya, worn.slice(0, 4), roster)).toEqual(defaultArtifactWeights(anastasya))
  })

  it('averages each stat over the rolls worn, and keeps the table when nothing adds damage', () => {
    const input = (score: (extra: Record<string, number>) => number) => ({
      stats: ['critRate', 'critDmg'],
      roll: () => 1,
      actual: { critRate: 20 },
      mains: [],
      score,
    })
    // Half of the worn 20% CRIT Rate is over the cap
    const weights = weightsFromDamage(input((x) => Math.min(10, 20 + (x.critRate ?? 0)) * 10 + (x.critDmg ?? 0) * 5), {})
    expect(weights.critDmg).toBe(1)
    expect(weights.critRate).toBeGreaterThan(0.3)
    expect(weights.critRate).toBeLessThan(0.5)
    // A wanted stat the damage setup doesn't count keeps the table's weight; CRIT covered already doesn't
    expect(weightsFromDamage(input((x) => x.critDmg ?? 0), { critRate: 1, critDmg: 1, elementalMastery: 0.5 })).toEqual({
      critDmg: 1,
      elementalMastery: 0.5,
      energyRecharge: 0,
    })
    expect(weightsFromDamage(input(() => 5), { critDmg: 1 })).toEqual({ critDmg: 1 })
  })
})
