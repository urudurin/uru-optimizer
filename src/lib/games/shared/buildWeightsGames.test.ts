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

describe('gear score weights for a worn build', () => {
  it('ZZZ: CRIT Rate already over 100% is worth less than on the same discs without it', () => {
    const { builds, discs } = zzzSampleData()
    const build = builds[0]
    const worn = [1, 2, 3, 4, 5, 6].map((slot) => discs.find((d) => d.slot === slot)!)
    const roll = (rolls: number) =>
      worn.map((d) => ({ ...d, substats: [{ stat: 'CRIT Rate' as const, rolls }, { stat: 'CRIT DMG' as const, rolls: 2 }] })) as typeof worn
    const few = defaultBuildDiscWeights(build, roll(1), { builds, discs })
    const many = defaultBuildDiscWeights(build, roll(9), { builds, discs })
    expect(many['CRIT Rate'] ?? 0).toBeLessThan(few['CRIT Rate'])
    // Five discs aren't a build yet, and nor is one without a W-Engine
    expect(defaultBuildDiscWeights({ ...build, wEngineId: undefined }, roll(1), { builds, discs })).toEqual(defaultDiscWeights(AGENTS[build.agentId]))
    expect(defaultBuildDiscWeights(build, worn.slice(0, 5), { builds, discs })).toEqual(defaultDiscWeights(AGENTS[build.agentId]))
  })

  it('WuWa: the same for echoes, and supports keep the table', () => {
    const { characters, echoes } = wuwaSampleData()
    const hsin = characters[0]
    const cost = (c: number, n: number) => echoes.filter((e) => e.cost === c).slice(0, n)
    const worn = [...cost(4, 1), ...cost(3, 2), ...cost(1, 2)]
    expect(worn).toHaveLength(5)
    const roll = (value: number) => worn.map((e) => ({ ...e, substats: [{ stat: 'critRate' as const, value }, { stat: 'critDmg' as const, value: 15 }] }))
    const few = defaultBuildEchoWeights(hsin, roll(6.3), { characters, echoes })
    const many = defaultBuildEchoWeights(hsin, roll(30), { characters, echoes })
    expect(many.critRate ?? 0).toBeLessThan(few.critRate)
    const unarmed = { ...hsin, weaponId: undefined }
    expect(defaultBuildEchoWeights(unarmed, roll(6.3), { characters, echoes })).toEqual(defaultEchoWeights(unarmed))
    const verina = { ...hsin, charId: 'verina' }
    expect(defaultBuildEchoWeights(verina, worn, { characters, echoes })).toEqual(defaultEchoWeights(verina))
  })
})
