import {
  bestBenchmark,
  type DamageScoreInput,
} from 'lib/games/shared/damageScore'
import { weightsFromBenchmark } from 'lib/games/shared/damageWeights'
import { wuwaSampleData } from 'lib/games/wuwa/data/sampleData'
import { defaultBuildEchoWeights } from 'lib/games/wuwa/optimizer/echoWeights'
import { defaultEchoWeights } from 'lib/games/wuwa/stats/echoScore'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { zzzSampleData } from 'lib/games/zzz/data/sampleData'
import { defaultBuildDiscWeights } from 'lib/games/zzz/optimizer/discWeights'
import { defaultDiscWeights } from 'lib/games/zzz/stats/discScore'
import {
  describe,
  expect,
  it,
} from 'vitest'

describe('gear score weights from the benchmark build', () => {
  it('ZZZ: the same whatever discs are saved or worn; the preset without a W-Engine', () => {
    const { builds, discs } = zzzSampleData()
    const build = builds[0]
    const weights = defaultBuildDiscWeights(build, { builds, discs })
    expect(weights).not.toEqual(defaultDiscWeights(AGENTS[build.agentId]))
    const bare = { ...build, discIds: {} }
    expect(defaultBuildDiscWeights(bare, { builds: [bare], discs: [] })).toEqual(weights)
    expect(defaultBuildDiscWeights({ ...build, wEngineId: undefined }, { builds, discs })).toEqual(defaultDiscWeights(AGENTS[build.agentId]))
  })

  it('WuWa: the same for echoes, and supports keep the table', () => {
    const { characters, echoes } = wuwaSampleData()
    const hsin = characters[0]
    const weights = defaultBuildEchoWeights(hsin, { characters, echoes })
    expect(weights).not.toEqual(defaultEchoWeights(hsin))
    const bare = { ...hsin, echoIds: [] }
    expect(defaultBuildEchoWeights(bare, { characters: [bare], echoes: [] })).toEqual(weights)
    const unarmed = { ...hsin, weaponId: undefined }
    expect(defaultBuildEchoWeights(unarmed, { characters, echoes })).toEqual(defaultEchoWeights(unarmed))
    const verina = { ...hsin, charId: 'verina' }
    expect(defaultBuildEchoWeights(verina, { characters, echoes })).toEqual(defaultEchoWeights(verina))
  })

  it('come from the candidate with the best benchmark, and none keeps the table', () => {
    const params = { goal: 8, free: 0, maxPerSub: 6, deductionPerMain: 0, pieceSubstats: 2 }
    const input = (score: DamageScoreInput['score']): DamageScoreInput => ({ stats: ['a', 'b'], roll: () => 1, actual: {}, mains: ['x'], sets: 's', score })
    const candidates = [input((x) => 1 + (x.a ?? 0)), input((x) => 1 + 4 * (x.b ?? 0) + 2 * (x.a ?? 0))]
    const table = { a: 1, b: 1 }
    expect(bestBenchmark(candidates, params)?.index).toBe(1)
    expect(weightsFromBenchmark(candidates, params, table, { crit: [] })).toEqual({ a: 0.5, b: 1 })
    expect(weightsFromBenchmark([], params, table, { crit: [] })).toBe(table)
  })
})
