import {
  rankUpgrades,
  type SubstatUpgrade,
} from 'lib/games/shared/analysis'
import {
  benchmarkVariants,
  type PieceOps,
  setsKey,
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
  damageShare,
  energyFactor,
} from 'lib/games/shared/energyNeed'
import {
  simulationExtra,
  type SimulationRolls,
  substatTotals,
} from 'lib/games/shared/statSimulation'
import { characterHits } from 'lib/games/wuwa/damage/damage'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import { setOptionPieces } from 'lib/games/wuwa/data/gameData'
import {
  setsInUse,
  type WuwaMetadata,
} from 'lib/games/wuwa/data/metadata'
import { ROLE_SETS } from 'lib/games/wuwa/data/recommendations'
import {
  avgRollPct,
  maxRoll,
  SUBSTAT_KEYS,
} from 'lib/games/wuwa/echoStats'
import { MAIN_STAT_MAX } from 'lib/games/wuwa/echoStats'
import {
  type EchoTarget,
  scoreStats,
} from 'lib/games/wuwa/optimizer/echoOptimizer'
import {
  type Bonus,
  computeWuwaStats,
  setPieceCounts,
} from 'lib/games/wuwa/stats/computeStats'
import {
  type CharacterState,
  type Cost,
  type Echo,
  ELEMENT_DMG_KEYS,
  isFullLoadout,
  MAX_ECHO_LEVEL,
  MAX_LOADOUT_COST,
  MAX_LOADOUT_ECHOES,
  type StatKey,
  statLabel,
  type SubstatKey,
} from 'lib/games/wuwa/types'

function statsScorer(character: CharacterState, echoes: Echo[], teamBonus: Bonus) {
  return (extra: Bonus = {}) => {
    const total: Bonus = { ...teamBonus }
    for (const [stat, value] of Object.entries(extra) as [keyof Bonus, number][]) total[stat] = (total[stat] ?? 0) + value
    return computeWuwaStats(character, echoes, total).stats
  }
}

function scorer(character: CharacterState, echoes: Echo[], target: EchoTarget, teamBonus: Bonus) {
  const statsWith = statsScorer(character, echoes, teamBonus)
  return (extra: Bonus = {}) => scoreStats(statsWith(extra), target)
}

// What one more average roll of each echo substat would add to this loadout's score, best first
// teamBonus: what teammates give (team/teamBuffs.ts), counted under every roll
export function wuwaSubstatUpgrades(character: CharacterState, echoes: Echo[], target: EchoTarget, teamBonus: Bonus = {}): SubstatUpgrade[] {
  const score = scorer(character, echoes, target, teamBonus)
  return rankUpgrades(
    score(),
    SUBSTAT_KEYS.map((stat) => {
      const roll = avgRollPct(stat) * maxRoll(stat)
      return { stat, label: statLabel(stat), roll, score: score({ [stat]: roll }) }
    }),
  )
}

// HSR's DPS score rolls (shared/damageScore.ts) for five echoes with five substats each, every substat at most once per
// echo: the benchmark is 25 average rolls, 1 on every substat and 12 placed (our WuWa standard build, echoScore.ts
// standardBenchmark); perfect is the same 25 at their top tier
export const WUWA_SCORE_PARAMS: DamageScoreParams = {
  setMargin: SET_MARGIN,
  benchmark: { goal: 25, free: 1, maxPerSub: 5, deductionPerMain: 0, pieceSubstats: 5 },
  perfect: { goal: 25, free: 0, maxPerSub: 5, deductionPerMain: 0, pieceSubstats: 5 },
}

// The team's, kit's and complete sets' bonuses with these echoes (withFullSets)
export type WuwaBonusFor = (echoes: Echo[]) => Bonus
// What a benchmark build is scored with: its own main echo's target and bonuses (damageSetup.ts wuwaBenchmarkFor)
export type WuwaBenchmarkFor = (echoes: Echo[]) => { mainEcho?: string, target: EchoTarget, bonus: Bonus }

// The loadout's rating by rotation damage; only for a finished loadout ranked by damage
// variants: the builds the benchmark may be (wuwaBenchmarkVariants); bonusFor: the bonus for each one's sets, the one
// given for all of them without it
export function wuwaDamageScore(
  character: CharacterState,
  echoes: Echo[],
  target: EchoTarget,
  teamBonus: Bonus = {},
  variants: Echo[][] = [],
  bonusFor?: WuwaBonusFor,
  benchmarkFor?: WuwaBenchmarkFor,
): DamageScore | undefined {
  if (!isFullLoadout(echoes)) return undefined
  const inputs = wuwaScoreInputs(character, echoes, target, teamBonus, variants, bonusFor, benchmarkFor)
  return inputs && damageScore(inputs.input, WUWA_SCORE_PARAMS, inputs.variants)
}

// The DPS score's inputs (shared/damageScore.ts) for these echoes and their benchmark variants; the Benchmarks page shows
// the simulated builds from them
export function wuwaScoreInputs(
  character: CharacterState,
  echoes: Echo[],
  target: EchoTarget,
  teamBonus: Bonus = {},
  variants: Echo[][] = [],
  bonusFor?: WuwaBonusFor,
  benchmarkFor?: WuwaBenchmarkFor,
): { input: DamageScoreInput, variants: DamageScoreInput[] } | undefined {
  if (target.kind !== 'damage' || echoes.length === 0) return undefined
  const actual: Record<string, number> = {}
  for (const echo of echoes) for (const sub of echo.substats) actual[sub.stat] = (actual[sub.stat] ?? 0) + sub.value
  const need = target.setup.energyNeed
  const liberation = new Set(characterHits(character.charId).filter((hit) => hit.section === 'liberation').map((hit) => hit.key))
  const inputFor = (pieces: Echo[], own?: ReturnType<WuwaBenchmarkFor>) => {
    const statsWith = statsScorer(character, pieces, own?.bonus ?? bonusFor?.(pieces) ?? teamBonus)
    const by = own?.target ?? target
    // The Liberation's part of this build's damage: what too little Energy Regen puts at risk. Each build's own, or the
    // benchmark would follow the worn sets
    const base = statsWith()
    const share = by.kind === 'damage' ? damageShare(by.setup, (key) => liberation.has(key), (setup) => scoreStats(base, { kind: 'damage', setup })) : 0
    return {
      stats: SUBSTAT_KEYS,
      roll: (stat: string, kind: 'average' | 'max') => maxRoll(stat as SubstatKey) * (kind === 'max' ? 1 : avgRollPct(stat as SubstatKey)),
      actual,
      mains: pieces.map((echo) => echo.mainStat),
      sets: setsKey(pieces),
      score: (extra: Record<string, number>) => {
        const stats = statsWith(extra)
        return scoreStats(stats, by) * energyFactor(stats.energyRegen, need, share)
      },
      damage: (extra: Record<string, number>) => scoreStats(statsWith(extra), by),
      ...(need ? { energy: { stat: 'energyRegen', label: statLabel('energyRegen'), have: base.energyRegen, need } } : {}),
    }
  }
  return { input: inputFor(echoes), variants: variants.map((pieces) => inputFor(pieces, benchmarkFor?.(pieces))) }
}

// Each element's first 5-piece set, for Resonators without curated sets: 30% of their element's DMG from attacking or
// coming in, which every Resonator does
const ELEMENT_SETS: Partial<Record<StatKey, string>> = {
  glacioDmg: 'freezing-frost',
  fusionDmg: 'molten-rift',
  electroDmg: 'void-thunder',
  aeroDmg: 'sierra-gale',
  spectroDmg: 'celestial-light',
  havocDmg: 'havoc-eclipse',
}
const USUAL_COSTS: Cost[] = [4, 3, 3, 1, 1]

// The echoes at these costs, the most expensive first; missing ones are plain
function withCosts(echoes: Echo[], costs: Cost[]): Echo[] {
  const sorted = [...echoes].sort((a, b) => b.cost - a.cost)
  return costs.map((cost, index) => ({
    ...(sorted[index] ?? { id: `benchmark-${index}`, defId: `benchmark-${index}`, setId: '', mainStat: 'atkPct', substats: [] }),
    cost,
    level: MAX_ECHO_LEVEL,
  }))
}

// The builds the DPS score's benchmark may be (shared/benchmarkVariants.ts): the usual 4-3-3-1-1 loadout, and the worn
// costs when they are five echoes that use all 12, with a set option over the whole loadout (or 2 + the rest) and every
// choice of main stats at +25
// plainSets: false leaves out the element's set for Resonators without curated ones (support scores)
export function wuwaBenchmarkVariants(echoes: Echo[], metadata: WuwaMetadata, plainSets = true): Echo[][] {
  const worn = echoes.map((echo) => echo.cost).sort((a, b) => b - a)
  const layouts = [USUAL_COSTS]
  if (
    isFullLoadout(echoes) && worn.length === MAX_LOADOUT_ECHOES && worn.reduce((sum, cost) => sum + cost, 0) === MAX_LOADOUT_COST
    && worn.join() !== USUAL_COSTS.join()
  ) {
    layouts.push(worn)
  }
  const ops = wuwaPieceOps(metadata, plainSets)
  const { simulation } = metadata
  // A set for another Resonance Mode or team isn't one to aim for
  const sets = setsInUse(simulation)
  const team = wornTeamSets(metadata.characterId, echoes, sets)
  const judged = simulation ? { ...metadata, simulation: { ...simulation, sets: team ? [team] : sets } } : metadata
  return layouts.flatMap((costs) => benchmarkVariants(withCosts(echoes, costs), judged, ops))
}

// The team set option these echoes complete, for Resonators with a list per role (data/recommendations.ts ROLE_SETS): what it
// gives the others isn't in their own damage, so a benchmark in a damage set would mark a good support build down
function wornTeamSets(charId: string, echoes: Echo[], listed: string[][]): string[] | undefined {
  const counts = setPieceCounts(echoes)
  return (ROLE_SETS[charId] ?? []).filter((role) => role.team).flatMap((role) => role.sets).find((option) =>
    listed.some((sets) => sets.join() === option.join())
    && setOptionPieces(option, MAX_LOADOUT_ECHOES).every((pieces, i) => (counts.get(option[i]) ?? 0) >= pieces)
  )
}

export function wuwaPieceOps(metadata: CharacterMetadata<unknown>, plainSets = true): PieceOps<Echo> {
  const element = CHARACTER_INFO[metadata.characterId]?.element ?? undefined
  const elementSet = element && ELEMENT_SETS[element]
  return {
    slotOf: (echo) => String(echo.cost),
    // Everything but other elements' DMG (Energy Regen can add damage: Brant)
    legalMains: (cost) =>
      Object.keys(MAIN_STAT_MAX[Number(cost) as Cost]).filter((stat) => !(ELEMENT_DMG_KEYS as readonly string[]).includes(stat) || stat === element),
    fallbackSets: elementSet && plainSets ? [[elementSet]] : [],
    withMain: (
      echo,
      stat,
    ) => (MAIN_STAT_MAX[echo.cost]?.[stat as StatKey] === undefined ? undefined : { ...echo, mainStat: stat as StatKey, level: MAX_ECHO_LEVEL }),
    // Different echoes, so the set counts every one
    withSet: (echo, setId) => ({ ...echo, setId, defId: `benchmark-${echo.id}` }),
    setPattern: setOptionPieces,
  }
}

// Stat simulation (shared/statSimulation.ts): one average roll (the tiers' mean) of each echo substat
export const WUWA_SIM_ROLLS: SimulationRolls = { stats: SUBSTAT_KEYS, roll: (stat) => maxRoll(stat as SubstatKey) * avgRollPct(stat as SubstatKey) }

// The stats of these echoes' sets and main stats with these substat rolls instead of their own
export function wuwaSimulatedStats(character: CharacterState, echoes: Echo[], rolls: Record<string, number>, teamBonus: Bonus = {}) {
  const extra = simulationExtra(WUWA_SIM_ROLLS, substatTotals(echoes.flatMap((e) => e.substats)), rolls)
  const total: Bonus = { ...teamBonus }
  for (const [stat, value] of Object.entries(extra) as [keyof Bonus, number][]) total[stat] = (total[stat] ?? 0) + value
  return computeWuwaStats(character, echoes, total).stats
}
