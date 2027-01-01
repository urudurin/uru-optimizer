import { setupPerSets } from 'lib/games/shared/benchmarkVariants'
import { splitDamage } from 'lib/games/shared/damageBreakdown'
import {
  analyseScore,
  type ScoreAnalysis,
  type ScoreAnalysisInput,
  teammateSetUpgrades,
} from 'lib/games/shared/scoreAnalysis'
import { statScore } from 'lib/games/shared/statScore'
import {
  growsWithSubstats,
  supportScoreInputs,
} from 'lib/games/shared/supportScore'
import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import {
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/zzz/damage/damage'
import { buildCoreSkill } from 'lib/games/zzz/data/agentLevels'
import type {
  AgentData,
  WEngineData,
} from 'lib/games/zzz/data/dataTypes'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { SETS } from 'lib/games/zzz/data/sets'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  wornUncountedSets,
  zzzBenchmarkMetadata,
  zzzBenchmarkVariants,
  zzzDamageScore,
  zzzPieceOps,
  zzzScoreInputs,
  zzzSubstatTotals,
} from 'lib/games/zzz/optimizer/analysis'
import {
  type ZzzDamageSettings,
  zzzDamageSetup,
} from 'lib/games/zzz/optimizer/damageSetup'
import { wornSets } from 'lib/games/zzz/optimizer/discWeights'
import {
  zzzSupportInput,
  zzzSupportScore,
} from 'lib/games/zzz/optimizer/supportScore'
import { zzzTeammateChange } from 'lib/games/zzz/optimizer/teammateChange'
import {
  computeStats,
  type FinalStats,
  statScreenConditions,
  toDisplayStats,
} from 'lib/games/zzz/stats/computeStats'
import { zzzDiscWeights } from 'lib/games/zzz/stats/discScore'
import { withStandardSquad } from 'lib/games/zzz/team/standardSquad'
import {
  type Disc,
  ZzzStats,
} from 'lib/games/zzz/types'
import { zzzStatRows } from 'lib/games/zzz/ui/agentStats'
import { zzzOverrideMembers } from 'lib/games/zzz/ui/teammateOverrideMembers'

type Roster = { builds: ImportedBuild[], discs: Disc[] }
// agent: at the build's level and Core Skill (data/agentLevels.ts agentAtBuild)
export type ScoredAgent = { agent: AgentData, wEngine?: WEngineData, build: ImportedBuild }

// The Agents page's score for this setup, with the setup itself
export function zzzPageScore({ agent, wEngine, build }: ScoredAgent, worn: Disc[], settings: ZzzDamageSettings, roster: Roster) {
  const setupFor = setupPerSets((discs: Disc[]) => zzzPageSetup({ agent, wEngine, build }, discs, settings, roster))
  const setup = setupFor(worn)
  const input = {
    agent,
    wEngine,
    wEngineRefinement: build.wEngineRefinement ?? 1,
    coreSkillLevel: buildCoreSkill(build),
    conditions: settings.conditions,
    teamEffects: setup.combatEffects,
    discs: worn,
  }
  const variants = zzzBenchmarkVariants(worn, zzzMetadata(agent))
  return { setup, setupFor, input, variants, score: zzzDamageScore(input, setup.damageSetup, variants, setupFor) }
}

const zzzPageSetup = ({ agent, build }: ScoredAgent, worn: Disc[], settings: ZzzDamageSettings, roster: Roster) =>
  zzzDamageSetup(
    agent,
    settings,
    { wEngineId: build.wEngineId ?? '', coreSkill: buildCoreSkill(build), refinement: build.wEngineRefinement ?? 1, ...wornSets(worn) },
    true,
    roster,
  )

// The stat screen's rows and the same with the setup's buffs, for the card's Combat Stats
export function zzzCombatStats(agent: AgentData, input: ReturnType<typeof zzzPageScore>['input']) {
  const rows = (stats: FinalStats) => zzzStatRows(toDisplayStats(stats), agent)
  return {
    basic: rows(computeStats({ ...input, teamEffects: undefined, conditions: statScreenConditions() }).stats),
    combat: rows(computeStats(input).stats),
  }
}

// Why an agent's score is what it is (shared/scoreAnalysis.ts): the support score's for supports who have one
export function zzzScoreAnalysis(scored: ScoredAgent, worn: Disc[], settings: ZzzDamageSettings, roster: Roster): ScoreAnalysis | undefined {
  const input = analysisInput(scored, worn, settings, roster)
  return input && analyseScore(input)
}

function analysisInput(scored: ScoredAgent, worn: Disc[], settings: ZzzDamageSettings, roster: Roster): ScoreAnalysisInput<Disc> | undefined {
  const { agent, build } = scored
  const metadata = zzzBenchmarkMetadata(worn, zzzMetadata(agent))
  const rows = (stats: FinalStats) => zzzStatRows(toDisplayStats(stats), agent)
  const common = {
    pieces: worn,
    parts: metadata.simulation?.parts ?? metadata.parts,
    mainOf: (disc: Disc) => disc.main.stat as string,
    slotLabel: (slot: string) => `Slot ${slot}`,
    statLabel: (stat: string) => stat,
    critRateStat: ZzzStats.CRIT_RATE as string,
  }

  const support = zzzSupportScore(build, worn)
  const supportInput = zzzSupportInput(build, worn)
  if (support && supportInput) {
    return {
      ...common,
      kind: 'support',
      score: support,
      variants: supportInput.variants,
      ops: zzzPieceOps(metadata, false),
      setPieces: 4,
      inputsFor: (lists) => supportScoreInputs(supportInput, lists),
      view: (discs, extra) => ({ basic: rows(supportInput.statsWith(discs, extra)) }),
    }
  }

  if (supportInput && !growsWithSubstats(supportInput)) {
    const ops = zzzPieceOps(metadata, false)
    const wanted = statScore({
      ...supportInput,
      weights: zzzDiscWeights(agent),
      ops,
      // A specialty's usual ones too, which don't limit a benchmark
      mains: zzzMetadata(agent).parts,
      mainValue: (disc) => disc.main.value,
      subsOf: zzzSubstatTotals,
    })
    return wanted && {
      ...common,
      ...wanted,
      kind: 'stats',
      variants: supportInput.variants,
      ops,
      setPieces: 4,
      view: (discs, extra) => ({ basic: rows(supportInput.statsWith(discs, extra)) }),
    }
  }

  const { setup, setupFor, input, variants, score } = zzzPageScore(scored, worn, settings, roster)
  if (!score) return undefined
  const uncounted = wornUncountedSets(worn, zzzMetadata(agent).simulation?.sets)
  const damageWith = (teammateOverrides: TeammateOverrides) => {
    const other = zzzPageSetup(scored, worn, { ...settings, teammateOverrides }, roster)
    return rotationDamage(computeStats({ ...input, teamEffects: other.combatEffects }).stats, other.damageSetup)
  }
  return {
    ...common,
    ...(uncounted
      ? {
        notes: [
          `The benchmark only wears ${uncounted.map((sets) => sets.map((id) => SETS[id]?.name ?? id).join(' + ')).join(' or ')}, like this build: `
          + 'this score doesn\'t count faster anomaly buildup or extra Energy, so other sets would look better than they are.',
        ],
      }
      : {}),
    kind: 'dps',
    score,
    variants,
    ops: zzzPieceOps(metadata),
    setPieces: 4,
    inputsFor: (lists) => zzzScoreInputs(input, setup.damageSetup, lists, setupFor)?.variants ?? [],
    view: (discs, extraStats) => {
      const own = setupFor(discs)
      const { stats } = computeStats({ ...input, teamEffects: own.combatEffects, discs, extraStats })
      return {
        basic: rows(computeStats({ ...input, teamEffects: undefined, conditions: statScreenConditions(), discs, extraStats }).stats),
        combat: rows(stats),
        parts: splitDamage(
          rotationLines(agent.id, agent.element, own.fullRotation, own.teamElements, own.extraLines),
          (line) => rotationDamage(stats, own.setupFor(singleLineRotation(own.fullRotation, line))),
        ),
        critRate: stats.critRate,
      }
    },
    teammates: () => {
      const squad = withStandardSquad(settings, roster)
      const members = zzzOverrideMembers(agent.id, settings.teammates, squad.builds, squad.discs)
      return teammateSetUpgrades(members, settings.teammateOverrides, damageWith, zzzTeammateChange(agent.id, settings, roster))
    },
  }
}
