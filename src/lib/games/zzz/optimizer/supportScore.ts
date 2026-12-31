import { setsKey } from 'lib/games/shared/benchmarkVariants'
import {
  type SupportPart,
  type SupportScore,
  supportScore,
  type SupportScoreInput,
} from 'lib/games/shared/supportScore'
import { clampPotential } from 'lib/games/zzz/data/awakenedPotential'
import { FACTIONS } from 'lib/games/zzz/data/factions'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import {
  buildSkillLevels,
  TOP_SKILL_LEVELS,
} from 'lib/games/zzz/data/skillLevels'
import { SUPPORT_AMOUNTS } from 'lib/games/zzz/data/supportAmounts'
import {
  getSubstatValue,
  SUBSTAT_STATS,
} from 'lib/games/zzz/discStats'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  BENCHMARK_QUALITY,
  ZZZ_SCORE_PARAMS,
  zzzBenchmarkVariants,
  zzzSubstatTotals,
} from 'lib/games/zzz/optimizer/analysis'
import { isSupportAgent } from 'lib/games/zzz/optimizer/discWeights'
import {
  computeStats,
  type FinalStats,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import { resolveBuild } from 'lib/games/zzz/stats/resolveBuild'
import {
  AGENT_BUFFS,
  type SquadMember,
  W_ENGINE_TEAM_BUFFS,
  type ZzzTeamBuff,
} from 'lib/games/zzz/team/buffs'
import {
  defaultSetting,
  squadMember,
} from 'lib/games/zzz/team/teamBuffs'
import type {
  Disc,
  ZzzStatsValues,
} from 'lib/games/zzz/types'

// A ZZZ support's score (shared/supportScore.ts): the kit's and W-Engine's squad buffs that grow with their stat screen,
// and their squad heal or shield (data/supportAmounts.ts), from the discs they wear

const ELEMENTS = ['Fire', 'Ice', 'Electric', 'Ether', 'Physical', 'Wind']
const SPECIALTIES = ['Attack', 'Anomaly', 'Stun', 'Support', 'Defense', 'Rupture', 'Armorer']

// The buff on whoever it helps most, in a squad that meets its conditions
function buffPart(buff: ZzzTeamBuff, giver: SquadMember, refinement: number, ownStats: FinalStats): SupportPart<FinalStats> {
  const setting = defaultSetting(buff, giver)
  const others = ELEMENTS.flatMap((element) =>
    SPECIALTIES.map((specialty): SquadMember => ({
      agentId: `${element}-${specialty}`,
      name: specialty,
      element,
      specialty,
      faction: FACTIONS[giver.agentId],
      mindscape: 0,
      levels: TOP_SKILL_LEVELS,
    }))
  )
  let best: { receiver: SquadMember, squad: SquadMember[], value: number } | undefined
  for (const receiver of others) {
    if (buff.element && buff.element !== receiver.element) continue
    for (const third of others) {
      const squad = [receiver, giver, third]
      const value = buff.value({ giver, giverStats: ownStats, receiver, squad, setting, refinement })
      if (!best || value > best.value) best = { receiver, squad, value }
    }
  }
  return {
    kind: 'buff',
    label: buff.label,
    value: (giverStats) => (best ? buff.value({ giver, giverStats, receiver: best.receiver, squad: best.squad, setting, refinement }) : 0),
  }
}

export function zzzSupportScore(build: ImportedBuild, worn: Disc[]): SupportScore | undefined {
  const input = zzzSupportInput(build, worn)
  return input && supportScore(input)
}

// What the score is worked out from, undefined for anyone but a support with full gear
export function zzzSupportInput(build: ImportedBuild, worn: Disc[]): SupportScoreInput<Disc, FinalStats> | undefined {
  const resolved = resolveBuild(build, worn)
  const giver = squadMember(build.agentId, build.mindscapeLevel, buildSkillLevels(build), clampPotential(build.agentId, build.potential))
  if (!resolved.ok || !giver || worn.length < 6 || !isSupportAgent(resolved.build.agent)) return undefined
  const { agent } = resolved.build
  const refinement = build.wEngineRefinement ?? 1
  const statsWith = (discs: Disc[], extraStats: Record<string, number>) =>
    computeStats({ ...resolved.build, discs, conditions: statScreenConditions(), extraStats }).stats
  const own = statsWith(worn, {})
  const buffs = [...(AGENT_BUFFS[agent.id] ?? []), ...(W_ENGINE_TEAM_BUFFS[build.wEngineId ?? ''] ?? [])]
  const amount = SUPPORT_AMOUNTS[agent.id]
  return {
    parts: [
      ...buffs.map((buff) => buffPart(buff, giver, refinement, own)),
      ...(amount
        ? [{
          kind: amount.kind,
          label: amount.kind === 'heal' ? 'Healing' : 'Shield',
          value: (stats: FinalStats) => amount.value(stats, giver.levels, giver.mindscape),
        }]
        : []),
    ],
    pieces: worn,
    variants: zzzBenchmarkVariants(worn, zzzMetadata(agent), false),
    // HSR's supports lose rolls sooner: past 6, less 1 per matching main (supportDiminishingReturns)
    params: { ...ZZZ_SCORE_PARAMS, benchmark: { ...ZZZ_SCORE_PARAMS.benchmark, diminish: { limit: 6, perMain: 1 } } },
    stats: SUBSTAT_STATS,
    roll: (stat, kind) => (getSubstatValue('S', stat as ZzzStatsValues, 1) ?? 0) * (kind === 'max' ? 1 : BENCHMARK_QUALITY),
    actual: zzzSubstatTotals(worn),
    mainOf: (disc) => disc.main.stat,
    setsOf: setsKey,
    statsWith,
  }
}
