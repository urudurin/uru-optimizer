import {
  rankUpgrades,
  type SubstatUpgrade,
} from 'lib/games/shared/analysis'
import {
  benchmarkVariants,
  type PieceOps,
  setsKey,
  setupPerSets,
} from 'lib/games/shared/benchmarkVariants'
import type { CharacterMetadata } from 'lib/games/shared/characterMetadata'
import {
  type DamageScore,
  damageScore,
  type DamageScoreInput,
  type DamageScoreParams,
  SET_MARGIN,
} from 'lib/games/shared/damageScore'
import {
  simulationExtra,
  type SimulationRolls,
  substatTotals,
} from 'lib/games/shared/statSimulation'
import {
  type DamageSetup,
  rotationDamage,
} from 'lib/games/zzz/damage/damage'
import { AGENTS } from 'lib/games/zzz/data/agents'
import {
  curatedMainStats,
  suitsSlot6,
  uncountedSets,
} from 'lib/games/zzz/data/presets'
import { SETS } from 'lib/games/zzz/data/sets'
import {
  getSubstatValue,
  SUBSTAT_STATS,
} from 'lib/games/zzz/discStats'
import { MAIN_STATS_BY_SLOT } from 'lib/games/zzz/discStats'
import type { RankKey } from 'lib/games/zzz/optimizer/discOptimizer'
import { wornSets } from 'lib/games/zzz/optimizer/discWeights'
import {
  type ComputeInput,
  computeStats,
} from 'lib/games/zzz/stats/computeStats'
import { SET_4PC_BUFFS } from 'lib/games/zzz/team/buffs'
import {
  type Disc,
  type MainStatSlot,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'
import { sMainValue } from 'lib/games/zzz/ui/discKind'

// What one more S-rank roll of each disc substat would add to what this build is ranked by (a stat, or the rotation's
// damage with the damage setup), best first
export function zzzSubstatUpgrades(input: ComputeInput, sortBy: RankKey, damage?: DamageSetup): SubstatUpgrade[] {
  const score = (extraStats = {}) => {
    const stats = computeStats({ ...input, extraStats }).stats
    return sortBy === 'damage' ? (damage ? rotationDamage(stats, damage) : 0) : stats[sortBy]
  }
  return rankUpgrades(
    score(),
    SUBSTAT_STATS.map((stat) => {
      const roll = getSubstatValue('S', stat, 1) ?? 0
      return { stat, label: stat, roll, score: score({ [stat]: roll }) }
    }),
  )
}

// HSR's DPS score rolls (shared/damageScore.ts; lib/scoring/simScoringUtils.ts benchmarkScoringParams and
// maximumScoringParams), since six S-rank discs have HSR's 54 rolls: the benchmark is 48 rolls at 80% value (HSR's low
// roll; ZZZ rolls are one fixed value), 2 on every substat and the rest placed, at most 30 less 5 per matching main;
// perfect is 54 full rolls, at most 36 less 6 per matching main. The benchmark's rolls of one stat count for less past 12, less 2 per
// matching main, as in HSR
export const BENCHMARK_QUALITY = 0.8
export const ZZZ_SCORE_PARAMS: DamageScoreParams = {
  setMargin: SET_MARGIN,
  benchmark: { goal: 48, free: 2, maxPerSub: 30, deductionPerMain: 5, pieceSubstats: 4, diminish: { limit: 12, perMain: 2 } },
  perfect: { goal: 54, free: 0, maxPerSub: 36, deductionPerMain: 6, pieceSubstats: 4 },
}

// The squad and kit effects and damage setup with these discs' sets (zzzDamageSetup)
export type ZzzSetupFor = (discs: Disc[]) => { combatEffects: ComputeInput['teamEffects'], damageSetup: DamageSetup }

// The build's rating by rotation damage; only for six discs with a damage setup
// variants: the builds the benchmark may be (zzzBenchmarkVariants); setupFor: the setup for each one's sets, the one
// given for all of them without it
export function zzzDamageScore(input: ComputeInput, damage?: DamageSetup, variants: Disc[][] = [], setupFor?: ZzzSetupFor): DamageScore | undefined {
  const inputs = zzzScoreInputs(input, damage, variants, setupFor)
  return inputs && damageScore(inputs.input, ZZZ_SCORE_PARAMS, inputs.variants)
}

// The DPS score's inputs (shared/damageScore.ts) for these discs and their benchmark variants; the Benchmarks page shows
// the simulated builds from them
export function zzzScoreInputs(
  input: ComputeInput,
  damage?: DamageSetup,
  variants: Disc[][] = [],
  setupFor?: ZzzSetupFor,
): { input: DamageScoreInput, variants: DamageScoreInput[] } | undefined {
  if (!damage || input.discs.length < 6) return undefined
  const actual: Record<string, number> = {}
  for (const disc of input.discs) {
    for (const sub of disc.substats) actual[sub.stat] = (actual[sub.stat] ?? 0) + (getSubstatValue(disc.rarity, sub.stat, sub.rolls) ?? 0)
  }
  const setups = setupFor && setupPerSets(setupFor)
  const inputFor = (discs: Disc[]) => {
    const own = setups?.(discs)
    const teamEffects = own ? own.combatEffects : input.teamEffects
    const setup = own ? own.damageSetup : damage
    return {
      stats: SUBSTAT_STATS,
      roll: (stat: string, kind: 'average' | 'max') => (getSubstatValue('S', stat as ZzzStatsValues, 1) ?? 0) * (kind === 'max' ? 1 : BENCHMARK_QUALITY),
      actual,
      mains: discs.map((disc) => disc.main.stat),
      sets: setsKey(discs),
      score: (extraStats: Record<string, number>) => rotationDamage(computeStats({ ...input, teamEffects, discs, extraStats }).stats, setup),
    }
  }
  return { input: inputFor(input.discs as Disc[]), variants: variants.map(inputFor) }
}

const FIXED_MAIN: Partial<Record<string, ZzzStatsValues>> = { 1: ZzzStats.HP, 2: ZzzStats.ATK, 3: ZzzStats.DEF }
// Each attribute's 2-piece DMG set, for agents without curated sets
const ELEMENT_SETS: Record<string, string> = {
  Fire: 'inferno-metal',
  Ice: 'polar-metal',
  Electric: 'thunder-metal',
  Ether: 'chaotic-metal',
  Physical: 'fanged-metal',
  Wind: 'wuthering-salon',
}

// The builds the DPS score's benchmark may be (shared/benchmarkVariants.ts): a 4-piece + 2-piece set option with every
// choice of main stats on S-rank discs at +15. Without curated sets, two 4-pieces every fighting agent can keep up
// (Woodpecker Electro, Hormone Punk) with their attribute's 2-piece; plainSets: false leaves those out (support scores)
export function zzzBenchmarkVariants(discs: Disc[], metadata: CharacterMetadata<unknown>, plainSets = true): Disc[][] {
  const judged = plainSets ? withWornSets(discs, metadata) : metadata
  return benchmarkVariants(discs, zzzBenchmarkMetadata(discs, judged), zzzPieceOps(metadata, plainSets))
}

// The metadata with only the set options these discs are compared with, when what they wear gives more than their own damage
function withWornSets(discs: Disc[], metadata: CharacterMetadata<unknown>): CharacterMetadata<unknown> {
  const { simulation } = metadata
  const sets = simulation && (squadSets(discs, simulation.sets) ?? wornUncountedSets(discs, simulation.sets))
  return sets ? { ...metadata, simulation: { ...simulation, sets } } : metadata
}

// In a listed 4-piece that buffs the squad, only the listed ones that do: what they give the others isn't in the wearer's own
// damage (as in Genshin, genshin/optimizer/analysis.ts wornTeamSet). A Stun agent's first one, King of the Summit, stays in.
// Not for support scores, which count it
function squadSets(discs: Disc[], listed: string[][]): string[][] | undefined {
  const { fourPieceSet } = wornSets(discs)
  const team = listed.filter(([fourPiece]) => SET_4PC_BUFFS[fourPiece]?.length > 0)
  return team.some(([fourPiece]) => fourPiece === fourPieceSet) ? team : undefined
}

// In a listed set for anomaly buildup or Energy, which the damage numbers miss, only those options (data/presets.ts uncountedSets)
export function wornUncountedSets(discs: Disc[], listed: string[][] = []): string[][] | undefined {
  if (squadSets(discs, listed)) return undefined
  const { fourPieceSet, twoPieceSet } = wornSets(discs)
  return uncountedSets(fourPieceSet, twoPieceSet, listed)
}

// The metadata with only the main stats the benchmark may have
export function zzzBenchmarkMetadata(discs: Disc[], metadata: CharacterMetadata<unknown>): CharacterMetadata<unknown> {
  const parts = { ...curatedMainStats(metadata) }
  let { simulation } = metadata
  const listed = simulation?.parts[6] ?? metadata.parts[6] ?? []
  const worn = discs.find((disc) => disc.slot === 6)?.main.stat
  // As HSR's Energy Regen rope: an agent who wears a slot 6 stat that suits them but the damage doesn't count (Energy Regen,
  // Impact, Anomaly Mastery) is compared with one who wears it too
  if (worn && suitsSlot6(metadata.characterId, AGENTS[metadata.characterId]?.specialty, worn, listed)) {
    parts[6] = [worn]
    if (simulation) simulation = { ...simulation, parts: { ...simulation.parts, 6: [worn] } }
  }
  return { ...metadata, parts, simulation }
}

export function zzzPieceOps(metadata: CharacterMetadata<unknown>, plainSets = true): PieceOps<Disc> {
  const elementSet = ELEMENT_SETS[AGENTS[metadata.characterId]?.element ?? '']
  const withMain: PieceOps<Disc>['withMain'] = (disc, stat) => {
    const value = sMainValue(stat as ZzzStatsValues, 15)
    const legal = FIXED_MAIN[disc.slot] ? FIXED_MAIN[disc.slot] === stat : MAIN_STATS_BY_SLOT[disc.slot as MainStatSlot]?.includes(stat as ZzzStatsValues)
    if (value === undefined || !legal) return undefined
    return { ...disc, rarity: 'S', level: 15, main: { stat: stat as ZzzStatsValues, value } }
  }
  return {
    slotOf: (disc) => String(disc.slot),
    legalMains: (slot) =>
      FIXED_MAIN[slot]
        ? [FIXED_MAIN[slot]]
        : (MAIN_STATS_BY_SLOT[Number(slot) as MainStatSlot] ?? []),
    fallbackSets: plainSets ? ['woodpecker-electro', 'hormone-punk'].map((four) => (elementSet ? [four, elementSet] : [four])) : [],
    withMain,
    swapMain: (disc, stat) => {
      const next = withMain(disc, stat)
      const old = disc.main.stat
      return next && {
        ...next,
        substats: next.substats.flatMap((sub) => (sub.stat !== stat ? sub : SUBSTAT_STATS.includes(old) ? { ...sub, stat: old } : [])),
      }
    },
    withSet: (disc, setId) => ({ ...disc, setId, setName: SETS[setId]?.name ?? setId }),
    setPattern: (option) => (option.length === 1 ? [4] : [4, 2]),
  }
}

// Stat simulation (shared/statSimulation.ts): one S-rank roll of each disc substat (ZZZ rolls have one value)
export const ZZZ_SIM_ROLLS: SimulationRolls = { stats: SUBSTAT_STATS, roll: (stat) => getSubstatValue('S', stat as ZzzStatsValues, 1) ?? 0 }

// The disc substats' totals, by the value each disc's rolls are worth
export function zzzSubstatTotals(discs: ComputeInput['discs']): Record<string, number> {
  return substatTotals(
    discs.flatMap((disc) => disc.substats.map((sub) => ({ stat: sub.stat, value: getSubstatValue(disc.rarity, sub.stat, sub.rolls) ?? 0 }))),
  )
}

// The stats of these discs' sets and main stats with these substat rolls instead of their own
export function zzzSimulatedStats(input: ComputeInput, rolls: Record<string, number>) {
  return computeStats({ ...input, extraStats: simulationExtra(ZZZ_SIM_ROLLS, zzzSubstatTotals(input.discs), rolls) }).stats
}
