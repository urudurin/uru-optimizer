import {
  currentScoringSettings,
  sameWeights,
  weightsFromDamage,
} from 'lib/games/shared/damageWeights'
import { weightsFromPriority } from 'lib/games/shared/gearScore'
import { withWeightOverrides } from 'lib/games/shared/scoreWeights'
import {
  agentHits,
  type DamageSetup,
} from 'lib/games/zzz/damage/damage'
import {
  agentAtBuild,
  buildCoreSkill,
} from 'lib/games/zzz/data/agentLevels'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import { getPreset } from 'lib/games/zzz/data/presets'
import { W_ENGINES } from 'lib/games/zzz/data/wEngines'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import { zzzScoreInputs } from 'lib/games/zzz/optimizer/analysis'
import {
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import type { ComputeInput } from 'lib/games/zzz/stats/computeStats'
import { defaultDiscWeights } from 'lib/games/zzz/stats/discScore'
import {
  type Disc,
  ZzzStats,
} from 'lib/games/zzz/types'

// Disc score weights from rotation damage in the worn build (shared/damageWeights.ts). The preset's fixed weights
// (data/presets.ts) stay for buffers, Support and Defense agents (their own damage isn't why they're played), agents
// without skill data, fewer than six discs, no W-Engine, and weights from an imported presets file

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

function usesDamage(agent: AgentData, wEngineId: string | undefined, worn: Disc[], table: Record<string, number>): boolean {
  const preset = getPreset(agent)
  return worn.length >= 6
    && Boolean(wEngineId)
    && agentHits(agent.id).length > 0
    && !preset.buffer
    && !SUPPORT_SPECIALTIES.has(agent.specialty)
    && sameWeights(weightsFromPriority(preset.substatPriority), table)
}

// Before the user's own weights (the Scoring weights modal shows these as the defaults)
export function defaultBuildDiscWeights(build: ImportedBuild, worn: Disc[], roster: Roster): Record<string, number> {
  const known = AGENTS[build.agentId]
  if (!known) return {}
  const agent = agentAtBuild(known, build)
  const table = defaultDiscWeights(agent)
  if (!usesDamage(agent, build.wEngineId, worn, table)) return table
  const settings = currentScoringSettings('zzz', agent.id, zzzScoringDefaults(agent.id))
  const refinement = build.wEngineRefinement ?? 1
  const setup = zzzDamageSetup(agent, settings, { wEngineId: build.wEngineId ?? '', refinement, ...wornSets(worn) }, true, roster)
  const inputs = zzzScoreInputs({
    agent,
    wEngine: build.wEngineId ? W_ENGINES[build.wEngineId] : undefined,
    wEngineRefinement: refinement,
    coreSkillLevel: buildCoreSkill(build),
    conditions: settings.conditions,
    teamEffects: setup.combatEffects,
    discs: worn,
  }, setup.damageSetup)
  return inputs ? weightsFromDamage(inputs.input, table, RULES) : table
}

export function zzzBuildWeights(build: ImportedBuild, worn: Disc[], roster: Roster): Record<string, number> {
  return withWeightOverrides('zzz', build.agentId, defaultBuildDiscWeights(build, worn, roster))
}

// The same for a build in the optimizer, with the squad, enemy and rotation set there; damage: undefined for other ranks
export function zzzTargetWeights(input: ComputeInput, damage: DamageSetup | undefined): Record<string, number> {
  const { agent, discs } = input
  const table = defaultDiscWeights(agent)
  const inputs = usesDamage(agent, input.wEngine?.id, discs as Disc[], table) ? zzzScoreInputs(input, damage) : undefined
  return withWeightOverrides('zzz', agent.id, inputs ? weightsFromDamage(inputs.input, table, RULES) : table)
}
