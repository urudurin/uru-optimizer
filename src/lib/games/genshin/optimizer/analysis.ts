import type { CombatSetup } from 'lib/games/genshin/damage/combatEffects'
import type { DamageSetup } from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { burstShare } from 'lib/games/genshin/damage/energy'
import {
  MAIN_STAT_OPTIONS,
  MAX_MAIN_VALUE,
} from 'lib/games/genshin/data/mainStatOptions'
import {
  EQUAL_SETS,
  FOR_OWN_DAMAGE,
} from 'lib/games/genshin/data/recommendations'
import {
  averageRoll,
  maxRoll,
  SUBSTAT_STATS,
} from 'lib/games/genshin/goodKeys'
import { nameFromGoodKey } from 'lib/games/genshin/goodKeys'
import {
  type OptimizerTarget,
  scoreStats,
} from 'lib/games/genshin/optimizer/artifactOptimizer'
import type { MainStatSlot } from 'lib/games/genshin/optimizer/artifactOptimizer'
import {
  computeGenshinStats,
  type TeamBuffTotals,
} from 'lib/games/genshin/stats/computeStats'
import { SET_4PC_BUFFS } from 'lib/games/genshin/team/buffs'
import {
  type Artifact,
  type GenshinCharacter,
  type GenshinStatKey,
  statLabel,
} from 'lib/games/genshin/types'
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
  damageShare,
  energyFactor,
} from 'lib/games/shared/energyNeed'
import {
  simulationExtra,
  type SimulationRolls,
  substatTotals,
} from 'lib/games/shared/statSimulation'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'

// What one more average 5-star roll of each substat would add to this build's score, best first
export function genshinSubstatUpgrades(
  character: GenshinCharacter,
  artifacts: Artifact[],
  target: OptimizerTarget,
  teamBuffs?: TeamBuffTotals,
  combat?: CombatSetup,
): SubstatUpgrade[] {
  const score = (extra = {}) => scoreStats(computeGenshinStats(character, artifacts, extra, teamBuffs, combat).stats, target)
  return rankUpgrades(
    score(),
    SUBSTAT_STATS.map((stat) => {
      const roll = averageRoll(stat)
      return { stat, label: statLabel(stat), roll, score: score({ [stat]: roll }) }
    }),
  )
}

// HSR's DPS score rolls (shared/damageScore.ts) for five 5-star artifacts, after KQM Standards: the benchmark is 40
// average rolls, 2 on every substat and 20 placed, at most 2 per artifact whose main stat isn't that substat (12 less 2
// per matching main); perfect is 45 max rolls (9 per artifact), at most 6 per artifact on one substat
export const GENSHIN_SCORE_PARAMS: DamageScoreParams = {
  setMargin: SET_MARGIN,
  benchmark: { goal: 40, free: 2, maxPerSub: 12, deductionPerMain: 2, pieceSubstats: 4 },
  perfect: { goal: 45, free: 0, maxPerSub: 30, deductionPerMain: 6, pieceSubstats: 4 },
}

// The team buffs, combat effects and damage setup with these artifacts' sets (genshinDamageSetup)
export type GenshinSetupFor = (artifacts: Artifact[]) => { teamBuffs?: TeamBuffTotals, combat?: CombatSetup, damageSetup: DamageSetup }

// The build's rating by rotation damage; only for a full set of artifacts ranked by damage
export function genshinDamageScore(
  character: GenshinCharacter,
  artifacts: Artifact[],
  target: OptimizerTarget,
  teamBuffs?: TeamBuffTotals,
  combat?: CombatSetup,
  // The builds the benchmark may be (genshinBenchmarkVariants)
  variants: Artifact[][] = [],
  // The setup for each one's sets; the one given for all of them without it
  setupFor?: GenshinSetupFor,
): DamageScore | undefined {
  const inputs = genshinScoreInputs(character, artifacts, target, teamBuffs, combat, variants, setupFor)
  return inputs && damageScore(inputs.input, GENSHIN_SCORE_PARAMS, inputs.variants)
}

// The DPS score's inputs (shared/damageScore.ts) for these artifacts and their benchmark variants; the Benchmarks page
// shows the simulated builds from them
export function genshinScoreInputs(
  character: GenshinCharacter,
  artifacts: Artifact[],
  target: OptimizerTarget,
  teamBuffs?: TeamBuffTotals,
  combat?: CombatSetup,
  variants: Artifact[][] = [],
  setupFor?: GenshinSetupFor,
): { input: DamageScoreInput, variants: DamageScoreInput[] } | undefined {
  if (target.kind !== 'damage' || artifacts.length < 5) return undefined
  const actual: Record<string, number> = {}
  for (const artifact of artifacts) for (const sub of artifact.substats) actual[sub.stat] = (actual[sub.stat] ?? 0) + sub.value
  const setups = setupFor && setupPerSets(setupFor)
  const inputFor = (pieces: Artifact[]) => {
    const own = setups?.(pieces)
    const pieceTarget: OptimizerTarget = own ? { kind: 'damage', setup: own.damageSetup } : target
    const [buffs, pieceCombat] = own ? [own.teamBuffs, own.combat] : [teamBuffs, combat]
    const need = pieceTarget.kind === 'damage' ? pieceTarget.setup.energyNeed : undefined
    const statsWith = (extra: Record<string, number>) => computeGenshinStats(character, pieces, extra, buffs, pieceCombat).stats
    // The Burst's part of this build's damage: what too little Energy Recharge puts at risk. Each build's own, or the
    // benchmark would follow the worn sets
    const base = statsWith({})
    const share = burstShare(character.id)
      ?? damageShare(own?.damageSetup ?? target.setup, (key) => key.startsWith('burst:'), (setup) => scoreStats(base, { kind: 'damage', setup }))
    return {
      stats: SUBSTAT_STATS,
      roll: (stat: string, kind: 'average' | 'max') => (kind === 'max' ? maxRoll : averageRoll)(stat as GenshinStatKey),
      actual,
      mains: pieces.map((artifact) => artifact.main.stat),
      sets: setsKey(pieces),
      score: (extra: Record<string, number>) => {
        const stats = statsWith(extra)
        return scoreStats(stats, pieceTarget) * energyFactor(stats.energyRecharge ?? 100, need, share)
      },
      damage: (extra: Record<string, number>) => scoreStats(statsWith(extra), pieceTarget),
      ...(need ? { energy: { stat: 'energyRecharge', label: statLabel('energyRecharge'), have: base.energyRecharge ?? 100, need } } : {}),
    }
  }
  return { input: inputFor(artifacts), variants: variants.map(inputFor) }
}

const FIXED_MAIN: Partial<Record<string, GenshinStatKey>> = { flower: 'hp', plume: 'atk' }
// Each element's 2-piece DMG set, for characters without curated sets: with Gladiator's ATK, it needs nothing to happen
const ELEMENT_SETS: Record<string, string> = {
  Pyro: 'CrimsonWitchOfFlames',
  Hydro: 'HeartOfDepth',
  Anemo: 'ViridescentVenerer',
  Electro: 'ThunderingFury',
  Dendro: 'DeepwoodMemories',
  Cryo: 'BlizzardStrayer',
  Geo: 'ArchaicPetra',
}

// The builds the DPS score's benchmark may be (shared/benchmarkVariants.ts): a 4-piece set (and the fifth piece as it
// is) or 2 + 2, with every choice of main stats at +20
// plainSets: false leaves out the element's sets for characters without curated ones (support scores)
export function genshinBenchmarkVariants(artifacts: Artifact[], metadata: CharacterMetadata<unknown>, plainSets = true): Artifact[][] {
  const { simulation } = metadata
  const worn = wornTeamSet(metadata.characterId, artifacts, simulation?.sets) ?? wornEqualSet(metadata.characterId, artifacts, simulation?.sets)
  const judged = worn && simulation ? { ...metadata, simulation: { ...simulation, sets: [[worn]] } } : metadata
  return benchmarkVariants(artifacts, judged, genshinPieceOps(metadata, plainSets))
}

// The 4-piece these artifacts complete, when it's one of the character's listed sets and buffs the team: what it gives the
// others isn't in their own damage, so a benchmark in a damage set would mark a good support build down (as in WuWa,
// wuwa/optimizer/analysis.ts wornTeamSets)
export function wornTeamSet(characterId: string, artifacts: Artifact[], listed: string[][] = []): string | undefined {
  if (FOR_OWN_DAMAGE.has(characterId)) return undefined
  const [worn] = fourPieceSetsOf(artifacts.map((artifact) => artifact.setId))
  return worn && SET_4PC_BUFFS[worn]?.length > 0 && listed.some((option) => option.length === 1 && option[0] === worn) ? worn : undefined
}

// The listed 4-piece these artifacts complete, for a character whose listed sets are equally good
export function wornEqualSet(characterId: string, artifacts: Artifact[], listed: string[][] = []): string | undefined {
  if (!EQUAL_SETS.has(characterId)) return undefined
  const [worn] = fourPieceSetsOf(artifacts.map((artifact) => artifact.setId))
  return worn && listed.some((option) => option.length === 1 && option[0] === worn) ? worn : undefined
}

export function genshinPieceOps(metadata: CharacterMetadata<unknown>, plainSets = true): PieceOps<Artifact> {
  const element = elementOfCharacter(metadata.characterId)
  const elementSet = element && ELEMENT_SETS[element]
  const elementDmg = element && `${element.toLowerCase()}Dmg`
  const withMain: PieceOps<Artifact>['withMain'] = (artifact, stat) => {
    const value = MAX_MAIN_VALUE[stat as GenshinStatKey]
    const legal = FIXED_MAIN[artifact.slot]
      ? FIXED_MAIN[artifact.slot] === stat
      : MAIN_STAT_OPTIONS[artifact.slot as MainStatSlot]?.includes(stat as GenshinStatKey)
    if (value === undefined || !legal) return undefined
    return { ...artifact, rarity: 5, level: 20, main: { stat: stat as GenshinStatKey, value } }
  }
  return {
    slotOf: (artifact) => artifact.slot,
    // Everything but other elements' DMG
    legalMains: (slot) =>
      FIXED_MAIN[slot]
        ? [FIXED_MAIN[slot]]
        : (MAIN_STAT_OPTIONS[slot as MainStatSlot] ?? []).filter((stat) => !stat.endsWith('Dmg') || ['critDmg', 'physicalDmg', elementDmg].includes(stat)),
    fallbackSets: elementSet && plainSets ? [[elementSet, 'GladiatorsFinale']] : [],
    withMain,
    swapMain: (artifact, stat) => {
      const next = withMain(artifact, stat)
      const old = artifact.main.stat
      return next && {
        ...next,
        substats: next.substats.flatMap((sub) => {
          if (sub.stat !== stat) return sub
          return SUBSTAT_STATS.includes(old) ? { ...sub, stat: old, value: sub.value / averageRoll(sub.stat) * averageRoll(old) } : []
        }),
      }
    },
    withSet: (artifact, setId) => ({ ...artifact, setId, setName: nameFromGoodKey(setId) }),
    setPattern: (option) => (option.length === 1 ? [4] : option.map(() => 2)),
  }
}

// Stat simulation (shared/statSimulation.ts): one average roll of each artifact substat
export const GENSHIN_SIM_ROLLS: SimulationRolls = { stats: SUBSTAT_STATS, roll: (stat) => averageRoll(stat as GenshinStatKey) }

// The stats of these artifacts' sets and main stats with these substat rolls instead of their own
export function genshinSimulatedStats(
  character: GenshinCharacter,
  artifacts: Artifact[],
  rolls: Record<string, number>,
  teamBuffs?: TeamBuffTotals,
  combat?: CombatSetup,
) {
  const extra = simulationExtra(GENSHIN_SIM_ROLLS, substatTotals(artifacts.flatMap((a) => a.substats)), rolls)
  return computeGenshinStats(character, artifacts, extra, teamBuffs, combat).stats
}
