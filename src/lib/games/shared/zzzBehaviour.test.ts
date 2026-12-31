import type { CharacterMetadata } from 'lib/games/shared/characterMetadata'
import { SCORE_VERSION } from 'lib/games/shared/damageScore'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'
import { buildCoreSkill } from 'lib/games/zzz/data/agentLevels'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { zzzSampleData } from 'lib/games/zzz/data/sampleData'
import { wEngineAtBuild } from 'lib/games/zzz/data/wEngineLevels'
import {
  zzzBenchmarkVariants,
  zzzDamageScore,
} from 'lib/games/zzz/optimizer/analysis'
import {
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import { wornSets } from 'lib/games/zzz/optimizer/discWeights'
import type { Disc } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// As genshinBehaviour.test.ts, for the agents with stats of their own in data/agents.ts (the others' load from Enka at runtime)
const { builds, discs } = zzzSampleData()

function score(agentId: string, setsOf: (sets: string[]) => string[]) {
  const agent = AGENTS[agentId]
  const build = { ...builds[0], agentId }
  const settings = zzzScoringDefaults(agentId)
  const [four, two] = setsOf(zzzMetadata(agent).simulation!.sets[0])
  const worn = [1, 2, 3, 4, 5, 6].map((slot): Disc => ({ ...discs.find((d) => d.slot === slot)!, setId: slot <= 4 ? four : two ?? four }))
  const setupFor = (list: Disc[]) =>
    zzzDamageSetup(agent, settings, { wEngineId: build.wEngineId ?? '', refinement: 1, ...wornSets(list) }, true, { builds: [build], discs })
  const setup = setupFor(worn)
  const input = {
    agent,
    wEngine: wEngineAtBuild(build),
    wEngineRefinement: 1,
    coreSkillLevel: buildCoreSkill(build),
    conditions: settings.conditions,
    teamEffects: setup.combatEffects,
    discs: worn,
  }
  return zzzDamageScore(input, setup.damageSetup, zzzBenchmarkVariants(worn, zzzMetadata(agent)), setupFor)!
}

describe('every ZZZ agent with stats of their own', () => {
  it('deals more in their listed set than in none, with the same benchmark', () => {
    for (const id of Object.keys(AGENTS)) {
      const [worn, bare] = [score(id, (sets) => sets), score(id, () => ['none', 'nothing'])]
      expect(worn.damage, id).toBeGreaterThan(bare.damage * 1.001)
      expect(worn.benchmark / bare.benchmark, id).toBeCloseTo(1, 3)
    }
  })

  // When one changes and you meant it: raise SCORE_VERSION and update them with `npx vitest --run -u` on this file
  it('keeps its pinned scores within a SCORE_VERSION', () => {
    const scores = Object.fromEntries(Object.keys(AGENTS).map((id) => [id, Number(score(id, (sets) => sets).percent.toFixed(1))]))
    expect({ version: SCORE_VERSION, ...scores }).toMatchInlineSnapshot(`
      {
        "1091": 91.2,
        "1371": 25.9,
        "1381": 53.5,
        "1431": 30.4,
        "version": 49,
      }
    `)
  })
})

describe('sets worn for the squad', () => {
  const metadata: CharacterMetadata<unknown> = {
    ...zzzMetadata(AGENTS['1091']),
    simulation: { ...zzzMetadata(AGENTS['1091']).simulation!, sets: [['feathered-fate', 'chaos-jazz'], ['swing-jazz', 'feathered-fate']] },
  }
  const fourPieces = (worn: string, plainSets?: boolean) => {
    const pieces = [1, 2, 3, 4, 5, 6].map((slot): Disc => ({ ...discs.find((d) => d.slot === slot)!, setId: slot <= 4 ? worn : 'chaos-jazz' }))
    return new Set(zzzBenchmarkVariants(pieces, metadata, plainSets).map((variant) => fourPieceSetsOf(variant.map((disc) => disc.setId))[0]))
  }

  it('compares a listed squad set only with squad sets, except in support scores', () => {
    expect([...fourPieces('swing-jazz')]).toEqual(['swing-jazz'])
    expect(fourPieces('feathered-fate')).toContain('feathered-fate')
    expect(fourPieces('swing-jazz', false)).toContain('feathered-fate')
  })
})
