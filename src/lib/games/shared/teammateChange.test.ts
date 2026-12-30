import { genshinDamageDefaults } from 'lib/games/genshin/optimizer/damageSetup'
import { genshinTeammateChange } from 'lib/games/genshin/optimizer/teammateChange'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { zzzSampleData } from 'lib/games/zzz/data/sampleData'
import { wEngineAtBuild } from 'lib/games/zzz/data/wEngineLevels'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import { zzzScoringDefaults } from 'lib/games/zzz/optimizer/damageSetup'
import { zzzScoreAnalysis } from 'lib/games/zzz/optimizer/scoreAnalysis'
import { zzzTeammateChange } from 'lib/games/zzz/optimizer/teammateChange'
import {
  describe,
  expect,
  it,
} from 'vitest'

// What a teammate's own damage gains or loses in another 4-piece
describe('a teammate\'s own damage', () => {
  const SLOTS = [['flower', 'hp', 4780], ['plume', 'atk', 311], ['sands', 'atkPct', 46.6], ['goblet', 'electroDmg', 46.6], [
    'circlet',
    'critRate',
    31.1,
  ]] as const
  const character = (id: string, element: GenshinCharacter['element'], weapon: string | undefined): GenshinCharacter => ({
    id,
    name: id,
    element,
    level: 90,
    constellation: 0,
    weapon: weapon ? { id: weapon, name: weapon, rarity: 4, level: 90, refinement: 1 } : undefined,
    artifactIds: Object.fromEntries(SLOTS.map(([slot]) => [slot, `${id}-${slot}`])),
    stats: {},
    statsDate: '',
  })
  const wearing = (id: string, setId: string): Artifact[] =>
    SLOTS.map(([slot, stat, value]) => ({
      id: `${id}-${slot}`,
      slot,
      setId: slot === 'goblet' ? 'Other' : setId,
      setName: setId,
      rarity: 5,
      level: 20,
      main: { stat, value },
      substats: [],
    }))
  const change = (weapon: string | undefined, fourPiece?: string) =>
    genshinTeammateChange(
      'RaidenShogun',
      { ...genshinDamageDefaults('RaidenShogun'), teammates: ['Fischl'], teammateOverrides: fourPiece ? { Fischl: { fourPiece } } : {} },
      {
        characters: [character('RaidenShogun', 'Electro', 'TheCatch'), character('Fischl', 'Electro', weapon)],
        artifacts: [...wearing('RaidenShogun', 'EmblemOfSeveredFate'), ...wearing('Fischl', 'GoldenTroupe')],
      },
    )

  it('Genshin: Fischl loses Oz\'s damage without Golden Troupe', () => {
    const lost = change('TheStringless')('Fischl', 'NoblesseOblige')!
    expect(lost).toBeLessThan(0)
    // The other way round from an override
    expect(change('TheStringless', 'NoblesseOblige')('Fischl', 'GoldenTroupe')).toBeCloseTo(-lost, 4)
    expect(change('TheStringless')('Fischl', 'GoldenTroupe')).toBe(0)
    expect(change(undefined)('Fischl', 'NoblesseOblige')).toBeUndefined()
  })

  it('ZZZ: a damage dealer loses their own 4-piece, and it isn\'t known without a W-Engine or six discs', () => {
    const { builds: [sample], discs } = zzzSampleData()
    const slots = [1, 2, 3, 4, 5, 6] as const
    const agent = (agentId: string, change: Partial<ImportedBuild> = {}): ImportedBuild => ({
      ...sample,
      id: agentId,
      agentId,
      discIds: Object.fromEntries(slots.map((slot) => [slot, `${agentId}-${slot}`])),
      ...change,
    })
    const lossOf = (id: string, own: string, to: string, change: Partial<ImportedBuild> = {}) =>
      zzzTeammateChange(sample.agentId, { ...zzzScoringDefaults(sample.agentId), standardTeam: false, teammates: [id] }, {
        builds: [sample, agent(id, change)],
        discs: [
          ...discs,
          ...slots.map((slot) => ({ ...discs.find((d) => d.slot === slot)!, id: `${id}-${slot}`, setId: slot <= 4 ? own : 'woodpecker-electro' })),
        ],
      })(id, to)
    // Yixuan, and Ye Shunguang, whose set needs an Ether Veil
    expect(lossOf('1371', 'yunkui-tales', 'swing-jazz')).toBeLessThan(0)
    expect(lossOf('1431', 'white-water-ballad', 'swing-jazz')).toBeLessThan(0)
    expect(lossOf('1371', 'yunkui-tales', 'yunkui-tales')).toBe(0)
    expect(lossOf('1371', 'yunkui-tales', 'swing-jazz', { wEngineId: undefined })).toBeUndefined()
    expect(lossOf('1371', 'yunkui-tales', 'swing-jazz', { discIds: { 1: '1371-1' } })).toBeUndefined()
  })

  it('ZZZ: the DPS Benchmark tab suggests a set that only helps the teammate', () => {
    const { builds: [sample], discs } = zzzSampleData()
    const slots = [1, 2, 3, 4, 5, 6] as const
    const agent = AGENTS[sample.agentId]
    const worn = slots.map((slot) => discs.find((d) => d.slot === slot)!)
    const yixuan: ImportedBuild = {
      ...sample,
      id: 'yixuan',
      agentId: '1371',
      name: 'Yixuan',
      discIds: Object.fromEntries(slots.map((slot) => [slot, `y-${slot}`])),
    }
    const mateDiscs = worn.map((disc) => ({ ...disc, id: `y-${disc.slot}`, setId: 'swing-jazz' }))
    // A short rotation, so what Miyabi loses is less than Yixuan's gain
    const defaults = zzzScoringDefaults(sample.agentId)
    const rotation = { ...defaults.rotation, counts: { ...defaults.rotation.counts, 'BasicAttackShimotsuki:2': 1 } }
    const analysis = zzzScoreAnalysis(
      { agent, wEngine: wEngineAtBuild(sample), build: sample },
      worn,
      { ...defaults, rotation, standardTeam: false, teammates: ['1371'] },
      { builds: [sample, yixuan], discs: [...discs, ...mateDiscs] },
    )
    const [row] = analysis?.teammates?.swaps ?? []
    expect(row).toMatchObject({ teammateId: '1371', to: 'yunkui-tales' })
    // Miyabi loses Swing Jazz's DMG, Yixuan gains more
    expect(row.delta).toBeLessThan(0)
    expect(row.own).toBeGreaterThan(-row.delta)
  })
})
