import { defaultBuildWeights } from 'lib/games/genshin/optimizer/artifactWeights'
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
  it('Anastasya: Elemental Mastery counts, which the table leaves out', () => {
    const weights = defaultBuildWeights(anastasya, roster)
    const table = defaultArtifactWeights(anastasya)
    expect(table.elementalMastery ?? 0).toBe(0)
    expect(weights.elementalMastery).toBeGreaterThan(0.6)
    expect(weights.critRate).toBeGreaterThan(0.5)
    expect(weights.critDmg).toBeGreaterThan(0.3)
    expect(weights.atkPct).toBeGreaterThan(0.3)
    expect(weights.def ?? 0).toBe(0)
    // Rotation damage can't see Energy Recharge: the table's weight stays
    expect(weights.energyRecharge).toBe(table.energyRecharge)
    expect(scoreArtifact(worn[4], weights, 'Anastasya')!.percent).not.toBe(scoreArtifact(worn[4], table, 'Anastasya')!.percent)
  })

  it('do not change with the artifacts worn, whatever they are', () => {
    const wearing = (artifacts: Artifact[]) => {
      const wearer = { ...anastasya, artifactIds: Object.fromEntries(artifacts.map((a) => [a.slot, a.id])) }
      return defaultBuildWeights(wearer, { characters: [wearer, ...roster.characters.slice(1)], artifacts })
    }
    const open = worn.map((a) => ({ ...a, setId: a.slot, ...(a.slot === 'circlet' ? { main: { stat: 'critDmg' as const, value: 62.2 } } : {}) }))
    expect(wearing(open)).toEqual(wearing(worn))
    expect(wearing([])).toEqual(wearing(worn))
  })

  it('keeps the table for supports without crits and without a weapon', () => {
    const bennett = character('Bennett', 'Pyro')
    expect(defaultBuildWeights(bennett, roster)).toEqual(defaultArtifactWeights(bennett))
    const unarmed = character('Anastasya', 'Cryo')
    expect(defaultBuildWeights(unarmed, roster)).toEqual(defaultArtifactWeights(unarmed))
  })
})
