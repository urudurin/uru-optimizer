import {
  setupPerSets,
  withoutWornSets,
} from 'lib/games/shared/benchmarkVariants'
import {
  currentScoringSettings,
  sameWeights,
  weightsFromBenchmark,
} from 'lib/games/shared/damageWeights'
import {
  type GearScore,
  scoreBuild,
  weightsFromPriority,
} from 'lib/games/shared/gearScore'
import { withWeightOverrides } from 'lib/games/shared/scoreWeights'
import { agentHits } from 'lib/games/zzz/damage/damage'
import {
  agentAtBuild,
  buildCoreSkill,
} from 'lib/games/zzz/data/agentLevels'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { getPreset } from 'lib/games/zzz/data/presets'
import { wEngineAtBuild } from 'lib/games/zzz/data/wEngineLevels'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  ZZZ_SCORE_PARAMS,
  zzzBenchmarkVariants,
  zzzScoreInputs,
} from 'lib/games/zzz/optimizer/analysis'
import {
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import {
  defaultDiscWeights,
  scoreDisc,
} from 'lib/games/zzz/stats/discScore'
import {
  type Disc,
  ZzzStats,
} from 'lib/games/zzz/types'

// Disc score weights from rotation damage in the DPS score's benchmark build (shared/damageWeights.ts), so a grade doesn't
// change with the other discs worn. The preset's fixed weights (data/presets.ts) stay for buffers, Support and Defense
// agents (their own damage isn't why they're played), agents without skill data, no W-Engine, and weights from an imported presets file

const RULES = { crit: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG] as string[] }
const SUPPORT_SPECIALTIES = new Set(['Support', 'Defense'])

type Roster = { builds: ImportedBuild[], discs: Disc[] }

// The 4-piece and 2-piece sets some discs complete (the most pieces first)
export function wornSets(discs: Disc[]): { fourPieceSet?: string, twoPieceSet?: string } {
  const counts = new Map<string, number>()
  for (const disc of discs) counts.set(disc.setId, (counts.get(disc.setId) ?? 0) + 1)
  const sorted = [...counts].sort((a, b) => b[1] - a[1])
  const four = sorted.find(([, n]) => n >= 4)?.[0]
  const two = sorted.find(([id, n]) => n >= 2 && id !== four)?.[0]
  return { fourPieceSet: four, twoPieceSet: two }
}

// Rated by their discs, not their own damage, which isn't why they're played
export function isSupportAgent(agent: AgentData): boolean {
  return Boolean(getPreset(agent).buffer) || SUPPORT_SPECIALTIES.has(agent.specialty)
}

function usesDamage(agent: AgentData, wEngineId: string | undefined, table: Record<string, number>): boolean {
  const preset = getPreset(agent)
  return Boolean(wEngineId)
    && agentHits(agent.id).length > 0
    && !isSupportAgent(agent)
    && sameWeights(weightsFromPriority(preset.substatPriority), table)
}

const BLANK: Disc[] = ([1, 2, 3, 4, 5, 6] as const).map((slot) => ({
  id: `blank-${slot}`,
  slot,
  setId: '',
  setName: '',
  rarity: 'S',
  level: 15,
  main: { stat: ZzzStats.HP, value: 0 },
  substats: [],
  locked: false,
}))

// Before the user's own weights (the Scoring weights modal shows these as the defaults)
export function defaultBuildDiscWeights(build: ImportedBuild, roster: Roster): Record<string, number> {
  const known = AGENTS[build.agentId]
  if (!known) return {}
  const agent = agentAtBuild(known, build)
  const table = defaultDiscWeights(agent)
  if (!usesDamage(agent, build.wEngineId, table)) return table
  const settings = currentScoringSettings('zzz', agent.id, zzzScoringDefaults(agent.id))
  const refinement = build.wEngineRefinement ?? 1
  const setupFor = setupPerSets((discs: Disc[]) =>
    zzzDamageSetup(
      agent,
      settings,
      { wEngineId: build.wEngineId ?? '', coreSkill: buildCoreSkill(build), refinement, ...wornSets(discs.filter((disc) => disc.setId)) },
      true,
      roster,
    )
  )
  const variants = withoutWornSets(zzzBenchmarkVariants(BLANK, zzzMetadata(agent)))
  const setup = setupFor(variants[0])
  const inputs = zzzScoreInputs(
    {
      agent,
      wEngine: wEngineAtBuild(build),
      wEngineRefinement: refinement,
      coreSkillLevel: buildCoreSkill(build),
      conditions: settings.conditions,
      teamEffects: setup.combatEffects,
      discs: variants[0],
    },
    setup.damageSetup,
    variants,
    setupFor,
  )
  return inputs ? weightsFromBenchmark(inputs.variants, ZZZ_SCORE_PARAMS.benchmark, table, RULES) : table
}

export function zzzBuildWeights(build: ImportedBuild, roster: Roster): Record<string, number> {
  return withWeightOverrides('zzz', build.agentId, defaultBuildDiscWeights(build, roster))
}

// The worn discs' rating with those weights
export function zzzBuildScore(build: ImportedBuild, worn: Disc[], roster: Roster): GearScore | undefined {
  const agent = AGENTS[build.agentId]
  if (!agent) return undefined
  const weights = zzzBuildWeights(build, roster)
  return scoreBuild(worn.map((disc) => scoreDisc(disc, weights, agent)), 6)
}
