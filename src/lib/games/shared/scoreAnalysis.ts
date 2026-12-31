import {
  type PieceOps,
  setsKey,
} from 'lib/games/shared/benchmarkVariants'
import type { DamagePart } from 'lib/games/shared/damageBreakdown'
import { damageByGroup } from 'lib/games/shared/damageBreakdown'
import type {
  DamageScore,
  DamageScoreInput,
} from 'lib/games/shared/damageScore'
import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import { NO_SET } from 'lib/games/shared/teammateOverrides'
import {
  betterSwaps,
  rankTeammateUpgrades,
  teammateSetTries,
  type TeammateUpgrades,
} from 'lib/games/shared/teammateUpgrades'
import type { OverrideMember } from 'lib/games/shared/ui/optimizer/TeammateOverrideCard'
import type { StatListRow } from 'lib/games/shared/ui/Showcase'
import { calculateScorePercent } from 'lib/scoring/scoreScales'

// Why a DPS or support score is what it is, after the DPS Benchmark section under HSR's character card
// (lib/characterPreview/buildAnalysis/CharacterScoringSummary.tsx) and its upgrades
// (lib/simulations/scoringUpgrades.ts generateStatImprovements): the worn build with one more average roll of each
// substat, with one other main stat, and in the benchmark's sets, each as damage and as the score it would have, then the
// worn build next to the three simulated ones. Shown by shared/ui/ScoreAnalysisPanel.tsx.
// The simulated builds stay the ones the score used (DamageScore.builds), as in HSR.

export type Upgrade = {
  key: string,
  label: string,
  // Of the plain damage (support scores: of what they give)
  gain: number,
  percent: number,
  // The score it would have, and the change, in points
  score: number,
  scoreChange: number,
}

export type BuildColumn = {
  key: 'baseline' | 'character' | 'benchmark' | 'perfect',
  sets: { id: string, count: number }[],
  mains: { slot: string, stat: string }[],
  // The character's own in average rolls
  rolls: Record<string, number>,
  damage: number,
  // On the stat screen, and with the team's, kit's and set buffs of the score (support scores: none)
  basic: StatListRow[],
  combat?: StatListRow[],
  damageBy?: { group: string, damage: number }[],
}

export type ScoreAnalysis = {
  kind: 'dps' | 'support',
  score: DamageScore,
  // What the ruler goes by: the damage less what too little energy costs (DamageScoreInput.score)
  value: number,
  substats: Upgrade[],
  mains: Upgrade[],
  // The benchmark's sets on the worn build, when they're better
  set?: Upgrade & { sets: BuildColumn['sets'] },
  teammates?: TeammateUpgrades,
  builds: BuildColumn[],
  // Substats of the worn build that one more roll of would add nothing, in average rolls
  idle: { stat: string, rolls: number }[],
  // Crit Rate past 100% in combat, in points
  critOver: number,
  // A game's own remarks about the benchmark
  notes?: string[],
}

export type ScoreAnalysisInput<Piece> = {
  kind: 'dps' | 'support',
  score: DamageScore,
  // The worn pieces, in the order of the variants the score was given
  pieces: Piece[],
  variants: Piece[][],
  ops: PieceOps<Piece>,
  // The main stats worth having per slot (CharacterMetadata.parts); every legal one for a slot without any
  parts: Record<string, string[]>,
  mainOf: (piece: Piece) => string,
  slotLabel: (slot: string) => string,
  statLabel: (stat: string) => string,
  // The most pieces of a set that count for anything (4 in Genshin and ZZZ), all of them otherwise
  setPieces?: number,
  // The score's inputs for these pieces, each with its own sets' effects
  inputsFor: (lists: Piece[][]) => DamageScoreInput[],
  // The stats of these pieces with these extra stats (DamageScoreInput.score's)
  view: (pieces: Piece[], extra: Record<string, number>) => {
    basic: StatListRow[],
    combat?: StatListRow[],
    parts?: DamagePart[],
    critRate?: number,
  },
  // The substat that is CRIT Rate
  critRateStat: string,
  // Worked out only for the whole analysis
  teammates?: () => TeammateUpgrades,
  notes?: string[],
}

const EPSILON = 1e-9

function countSets(pieces: { setId: string }[], most = Infinity): BuildColumn['sets'] {
  const counts = new Map<string, number>()
  for (const { setId } of pieces) if (setId) counts.set(setId, (counts.get(setId) ?? 0) + 1)
  return [...counts].map(([id, count]) => ({ id, count: Math.min(count, most) })).filter(({ count }) => count > 1 || counts.size === 1).sort((a, b) =>
    b.count - a.count
  )
}

// The worn build against the simulated ones, with every single change to a main stat and the benchmark's sets
function compareScore<Piece extends { setId: string }>(input: ScoreAnalysisInput<Piece>) {
  const { score, pieces, ops, mainOf, statLabel, inputsFor } = input
  const { builds } = score
  const [worn] = inputsFor([pieces])
  const damageOf = (of: DamageScoreInput, extra: Record<string, number> = {}) => (of.damage ?? of.score)(extra)
  const percentOf = (value: number) => calculateScorePercent(value, builds.baseline.score, builds.benchmark.score, builds.perfect.score) * 100
  const value = worn.score({})
  const damage = damageOf(worn)
  const now = percentOf(value)
  const upgrade = (key: string, label: string, of: DamageScoreInput, extra: Record<string, number> = {}): Upgrade => {
    const gain = damageOf(of, extra) - damage
    const next = percentOf(of.score(extra))
    const cleaned = (n: number, size: number) => (Math.abs(n) <= Math.abs(size) * EPSILON ? 0 : n)
    return {
      key,
      label,
      gain: cleaned(gain, damage),
      percent: damage > 0 ? cleaned(gain, damage) / damage * 100 : 0,
      // Rounded down like the score itself (damageScore.ts)
      score: Math.max(0, Math.floor(next * 10 + 1e-6) / 10),
      scoreChange: cleaned(next - now, 100),
    }
  }
  const best = (a: Upgrade, b: Upgrade) => b.scoreChange - a.scoreChange || b.gain - a.gain

  // One piece at a time with another main stat, at max level
  const swaps = new Map<string, { label: string, pieces: Piece[] }>()
  pieces.forEach((piece, index) => {
    const slot = ops.slotOf(piece)
    const from = mainOf(piece)
    const usable = (stats: string[] = []) => stats.filter((stat) => ops.withMain(piece, stat) !== undefined)
    const curated = usable(input.parts[slot])
    for (const stat of curated.length > 0 ? curated : usable(ops.legalMains(slot))) {
      const key = `${slot}:${from}:${stat}`
      if (stat === from || swaps.has(key)) continue
      const next = [...pieces]
      next[index] = (ops.swapMain ?? ops.withMain)(piece, stat)!
      swaps.set(key, { label: `${input.slotLabel(slot)}: ${statLabel(from)} ➔ ${statLabel(stat)}`, pieces: next })
    }
  })
  const swapInputs = inputsFor([...swaps.values()].map((swap) => swap.pieces))
  const mains = [...swaps].map(([key, { label }], index) => upgrade(key, label, swapInputs[index])).sort(best)

  // The benchmark's sets on the worn pieces, as HSR does with its benchmark's
  const chosen = builds.variant === undefined ? pieces : input.variants[builds.variant]
  let set: ScoreAnalysis['set']
  if (setsKey(chosen) !== setsKey(pieces)) {
    const swapped = pieces.map((piece, index) => (chosen[index] ? ops.withSet(piece, chosen[index].setId) : piece))
    const row = upgrade('set', '', inputsFor([swapped])[0])
    if (row.scoreChange > 0.1) set = { ...row, sets: countSets(swapped, input.setPieces) }
  }
  return { worn, value, damage, chosen, upgrade, best, mains, set }
}

// The line under a score that says what to change first
export type ScoreFix = {
  // 'CRIT Rate reaches 119% in combat: what's above 100% does nothing'
  waste?: string,
  // 'Circlet: CRIT Rate ➔ CRIT DMG'
  change?: { label: string, score: number },
}

// What has to be at stake for a line under the score: points of the score, and of CRIT Rate past 100%
const FIX_POINTS = 5
const FIX_CRIT = 5

// The one change that helps the score most, a main stat or the benchmark's sets, and CRIT Rate the build wastes. The
// whole list is on the analysis; undefined when nothing stands out
export function biggestFix<Piece extends { setId: string }>(input: ScoreAnalysisInput<Piece>, setName: (setId: string) => string): ScoreFix | undefined {
  const { worn, value, mains, set } = compareScore(input)
  const { critRateStat } = input
  const critRate = input.view(input.pieces, {}).critRate ?? 0
  const more = worn.stats.includes(critRateStat) ? worn.score({ [critRateStat]: worn.roll(critRateStat, 'average') }) : Infinity
  const wasted = critRate >= 100 + FIX_CRIT && more <= value * (1 + EPSILON)
  const [change] = [
    ...mains.slice(0, 1),
    ...(set ? [{ ...set, label: set.sets.map(({ id, count }) => `${count}pc ${setName(id)}`).join(' + ') }] : []),
  ]
    // Against the score as shown: a change that still leaves it at 0% is no fix to name
    .filter((option) => option.score - input.score.percent >= FIX_POINTS).sort((a, b) => b.scoreChange - a.scoreChange)
  if (!wasted && !change) return undefined
  return {
    ...(wasted ? { waste: `${input.statLabel(critRateStat)} reaches ${critRate.toFixed(0)}% in combat: what's above 100% does nothing` } : {}),
    ...(change ? { change: { label: change.label, score: change.score } } : {}),
  }
}

export function analyseScore<Piece extends { setId: string }>(input: ScoreAnalysisInput<Piece>): ScoreAnalysis {
  const { score, pieces, ops, mainOf, statLabel, view } = input
  const { builds } = score
  const { worn, value, damage, chosen, upgrade, best, mains, set } = compareScore(input)
  const substats = worn.stats.map((stat) => upgrade(stat, statLabel(stat), worn, { [stat]: worn.roll(stat, 'average') })).sort(best)
  const teammates = input.teammates?.()

  const ownRolls = Object.fromEntries(worn.stats.map((stat) => [stat, (worn.actual[stat] ?? 0) / worn.roll(stat, 'average')]))
  const views = new Map<BuildColumn['key'], ReturnType<typeof view>>()
  const column = (key: BuildColumn['key'], of: Piece[], extra: Record<string, number>, rolls: Record<string, number>, total: number): BuildColumn => {
    const shown = view(of, extra)
    views.set(key, shown)
    return {
      key,
      sets: countSets(of, input.setPieces),
      // Pieces of one slot in a fixed order, so the builds line up
      mains: of.map((piece) => ({ slot: ops.slotOf(piece), stat: mainOf(piece) }))
        .map((main, index) => ({ main, index }))
        .sort((a, b) => (a.main.slot === b.main.slot ? a.main.stat.localeCompare(b.main.stat) : a.index - b.index))
        .map(({ main }) => main),
      rolls,
      damage: total,
      basic: shown.basic,
      ...(shown.combat ? { combat: shown.combat } : {}),
      ...(shown.parts ? { damageBy: damageByGroup(shown.parts) } : {}),
    }
  }
  const simulated = (key: 'baseline' | 'benchmark' | 'perfect') => column(key, chosen, builds[key].extra, builds[key].rolls, builds[key].damage)
  const columns = [simulated('baseline'), column('character', pieces, {}, ownRolls, damage), simulated('benchmark'), simulated('perfect')]

  const critOver = Math.max(0, (views.get('character')?.critRate ?? 0) - 100)
  const adds = new Map(substats.map((row) => [row.key, row.gain > 0 || row.scoreChange > 0]))
  return {
    kind: input.kind,
    score,
    value,
    substats,
    mains,
    ...(set ? { set } : {}),
    ...(teammates && teammates.bySet.length > 0 ? { teammates } : {}),
    ...(input.notes ? { notes: input.notes } : {}),
    builds: columns,
    // Not the energy a rotation needs, nor CRIT Rate that filled up to 100%
    idle: worn.stats
      .filter((stat) => (ownRolls[stat] ?? 0) > 0.05 && !adds.get(stat) && stat !== worn.energy?.stat && !(stat === input.critRateStat && critOver > 0))
      .map((stat) => ({ stat, rolls: ownRolls[stat] }))
      .sort((a, b) => b.rolls - a.rolls),
    critOver: adds.get(input.critRateStat) ? 0 : critOver,
  }
}

// Each teammate's other recommended sets, by the worn build's damage and, with ownChange, the teammate's own
export function teammateSetUpgrades(
  members: OverrideMember[],
  overrides: TeammateOverrides,
  damageWith: (overrides: TeammateOverrides) => number,
  ownChange?: (teammateId: string, setId: string) => number | undefined,
): TeammateUpgrades {
  const mates = members.map((member) => {
    const override = overrides[member.id]?.fourPiece
    return { id: member.id, name: member.name, fourPiece: override === NO_SET ? undefined : override ?? member.roster.fourPiece, sets: member.recommended }
  })
  const tries = teammateSetTries(mates, (id, set) => damageWith({ ...overrides, [id]: { ...overrides[id], fourPiece: set } }), ownChange)
  return betterSwaps(rankTeammateUpgrades(damageWith(overrides), tries))
}
