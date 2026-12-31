import {
  type GearScore,
  scoreBuild,
} from 'lib/games/shared/gearScore'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import { getPreset } from 'lib/games/zzz/data/presets'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  scoreDisc,
  zzzDiscWeights,
} from 'lib/games/zzz/stats/discScore'
import type { Disc } from 'lib/games/zzz/types'

const SUPPORT_SPECIALTIES = new Set(['Support', 'Defense'])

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

// The worn discs' rating
export function zzzBuildScore(build: ImportedBuild, worn: Disc[]): GearScore | undefined {
  const agent = AGENTS[build.agentId]
  if (!agent) return undefined
  const weights = zzzDiscWeights(agent)
  return scoreBuild(worn.map((disc) => scoreDisc(disc, weights, agent)), 6)
}
