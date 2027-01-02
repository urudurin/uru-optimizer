import type { CharacterMetadata } from 'lib/games/shared/characterMetadata'
import { SCORE_VERSION } from 'lib/games/shared/damageScore'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'
import { buildCoreSkill } from 'lib/games/zzz/data/agentLevels'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { getPreset } from 'lib/games/zzz/data/presets'
import { zzzSampleData } from 'lib/games/zzz/data/sampleData'
import { wEngineAtBuild } from 'lib/games/zzz/data/wEngineLevels'
import {
  wornUncountedSets,
  zzzBenchmarkVariants,
  zzzDamageScore,
} from 'lib/games/zzz/optimizer/analysis'
import {
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import { wornSets } from 'lib/games/zzz/optimizer/discWeights'
import { addEveryAgent } from 'lib/games/zzz/testing/testAgents'
import { ZzzStats } from 'lib/games/zzz/types'
import type { Disc } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// As genshinBehaviour.test.ts. Few agents have stats of their own in data/agents.ts (the others' load from Enka at runtime), and only
// their scores are pinned: the rest have made-up stats here
const REAL_STATS = Object.keys(AGENTS)
const EVERY_AGENT = addEveryAgent()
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

describe('every ZZZ agent', () => {
  it('deals more in their listed set than in none, with the same benchmark', () => {
    expect(EVERY_AGENT.length).toBeGreaterThanOrEqual(65)
    const problems: string[] = []
    for (const id of EVERY_AGENT) {
      const [worn, bare] = [score(id, (sets) => sets), score(id, () => ['none', 'nothing'])]
      if (!(worn.damage > bare.damage * 1.001)) problems.push(`${id}: their set adds nothing`)
      // A set for anomaly buildup or Energy is only compared with the same (wornUncountedSets)
      const listed = zzzMetadata(AGENTS[id]).simulation!.sets
      const [four, two] = listed[0]
      const discsWorn = [1, 2, 3, 4, 5, 6].map((slot): Disc => ({ ...discs.find((d) => d.slot === slot)!, setId: slot <= 4 ? four : two ?? four }))
      if (!wornUncountedSets(discsWorn, listed) && !(Math.abs(worn.benchmark / bare.benchmark - 1) < 0.001)) {
        problems.push(`${id}: the benchmark follows the worn set`)
      }
    }
    expect(problems).toEqual([])
  }, 60_000)

  // When one changes and you meant it: raise SCORE_VERSION and update them with `npx vitest --run -u` on this file
  it('keeps its pinned scores within a SCORE_VERSION', () => {
    const scores = Object.fromEntries(REAL_STATS.map((id) => [id, Number(score(id, (sets) => sets).percent.toFixed(1))]))
    expect({ version: SCORE_VERSION, ...scores }).toMatchInlineSnapshot(`
      {
        "1091": 91.2,
        "1371": 25.9,
        "1381": 53.5,
        "1431": 30.4,
        "version": 86,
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

  it('puts Energy Regen first in slot 6 for the Anomaly agents whose Anomaly Mastery grows with it', () => {
    const slot6 = (id: string) => getPreset({ ...AGENTS['1091'], id, specialty: 'Anomaly' }).mainStats[6][0]
    expect([slot6('1561'), slot6('1651')]).toEqual([ZzzStats.ENERGY_REGEN, ZzzStats.ENERGY_REGEN])
    expect(slot6('1401')).toBe(ZzzStats.ANOMALY_MASTERY)
  })

  it('compares a listed set for anomaly buildup or Energy only with the same', () => {
    const optionsFor = (worn: [string, string], sets: string[][]) => {
      const pieces = [1, 2, 3, 4, 5, 6].map((slot): Disc => ({ ...discs.find((d) => d.slot === slot)!, setId: worn[slot <= 4 ? 0 : 1] }))
      const listed = { ...metadata, simulation: { ...metadata.simulation!, sets } }
      return [...new Set(zzzBenchmarkVariants(pieces, listed).map((variant) => `${variant[0].setId}+${variant[5].setId}`))].sort()
    }
    const sets = [['chaos-jazz', 'swing-jazz'], ['freedom-blues', 'swing-jazz'], ['feathered-fate', 'chaos-jazz']]
    expect(optionsFor(['chaos-jazz', 'swing-jazz'], sets)).toEqual(['chaos-jazz+swing-jazz'])
    // Any Energy Regen 2-piece, and any 2-piece with Freedom Blues
    expect(optionsFor(['chaos-jazz', 'bloodwing-nocturne'], sets)).toEqual(['chaos-jazz+bloodwing-nocturne', 'chaos-jazz+swing-jazz'])
    expect(optionsFor(['freedom-blues', 'chaos-jazz'], sets)).toEqual(['freedom-blues+chaos-jazz', 'freedom-blues+swing-jazz'])
    // Not listed for them, or nothing the damage misses
    expect(optionsFor(['thunder-metal', 'swing-jazz'], sets)).toHaveLength(4)
    expect(optionsFor(['chaos-jazz', 'feathered-fate'], sets)).toHaveLength(4)
  })

  it('compares a listed squad set only with squad sets, except in support scores', () => {
    expect([...fourPieces('swing-jazz')]).toEqual(['swing-jazz'])
    expect(fourPieces('feathered-fate')).toContain('feathered-fate')
    expect(fourPieces('swing-jazz', false)).toContain('feathered-fate')
  })
})
