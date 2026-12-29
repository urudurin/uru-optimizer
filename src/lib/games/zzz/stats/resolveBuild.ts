import {
  agentAtBuild,
  buildCoreSkill,
} from 'lib/games/zzz/data/agentLevels'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type {
  AgentData,
  WEngineData,
} from 'lib/games/zzz/data/dataTypes'
import { W_ENGINES } from 'lib/games/zzz/data/wEngines'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import type { Disc } from 'lib/games/zzz/types'

// Everything the calculator needs from a saved build except the conditions, which the user picks
export type ResolvedBuild = {
  // With the build's level and Core Skill in the base stats (data/agentLevels.ts)
  agent: AgentData,
  coreSkillLevel: number,
  // None until the user picks one (default builds, state/roster.ts)
  wEngine?: WEngineData,
  wEngineRefinement: number,
  discs: Disc[],
}

export type ResolveResult =
  | { ok: true, build: ResolvedBuild, notes: string[] }
  | { ok: false, reason: string }

export function isSupportedBuild(build: ImportedBuild): boolean {
  return AGENTS[build.agentId] !== undefined
}

// Never throws: anything it can't resolve is reported in plain words
export function resolveBuild(build: ImportedBuild, allDiscs: Disc[]): ResolveResult {
  const known = AGENTS[build.agentId]
  if (!known) return { ok: false, reason: `No data for agent "${build.name}" (id ${build.agentId}) yet` }
  const agent = agentAtBuild(known, build)

  const wEngine = build.wEngineId ? W_ENGINES[build.wEngineId] : undefined
  if (build.wEngineId && !wEngine) return { ok: false, reason: `No data for W-Engine id ${build.wEngineId} yet` }

  const notes: string[] = []
  if (build.level !== agent.level) {
    notes.push(`The build is level ${build.level} but its stats at that level haven't loaded, so level ${agent.level} is shown`)
  }

  const byId = new Map(allDiscs.map((disc) => [disc.id, disc]))
  const discs: Disc[] = []
  for (const discId of Object.values(build.discIds)) {
    const disc = byId.get(discId)
    if (disc) discs.push(disc)
    else notes.push(`Disc ${discId} from this build isn't in your imported discs, so it is left out`)
  }

  return { ok: true, build: { agent, coreSkillLevel: buildCoreSkill(build), wEngine, wEngineRefinement: build.wEngineRefinement, discs }, notes }
}
