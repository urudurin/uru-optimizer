import { splitDamage } from 'lib/games/shared/damageBreakdown'
import {
  analyseScore,
  type ScoreAnalysis,
  type ScoreAnalysisInput,
  teammateSetUpgrades,
} from 'lib/games/shared/scoreAnalysis'
import { statScore } from 'lib/games/shared/statScore'
import { substatTotals } from 'lib/games/shared/statSimulation'
import {
  growsWithSubstats,
  supportScoreInputs,
} from 'lib/games/shared/supportScore'
import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import {
  type DamageSetup,
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/wuwa/damage/damage'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import {
  ECHO_DEFINITIONS,
  setOptionPieces,
  SONATA_SETS,
} from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { mainStatValue } from 'lib/games/wuwa/echoStats'
import {
  wuwaBenchmarkVariants,
  wuwaDamageScore,
  wuwaPieceOps,
  wuwaScoreInputs,
} from 'lib/games/wuwa/optimizer/analysis'
import {
  wuwaBenchmarkFor,
  type WuwaDamageSettings,
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { withFullSets } from 'lib/games/wuwa/optimizer/echoOptimizer'
import { wuwaMetadataFor } from 'lib/games/wuwa/optimizer/metadataFor'
import {
  wuwaSupportInput,
  wuwaSupportScore,
} from 'lib/games/wuwa/optimizer/supportScore'
import {
  type Bonus,
  computeWuwaStats,
  setPieceCounts,
  toDisplayStats,
  type WuwaStats,
} from 'lib/games/wuwa/stats/computeStats'
import { wuwaEchoWeights } from 'lib/games/wuwa/stats/echoScore'
import { withStandardTeam } from 'lib/games/wuwa/team/standardTeammates'
import {
  type CharacterState,
  type Echo,
  MAX_LOADOUT_ECHOES,
  type StatKey,
  statLabel,
} from 'lib/games/wuwa/types'
import { wuwaStatRows } from 'lib/games/wuwa/ui/resonatorStats'
import {
  completeSetOf,
  wuwaOverrideMembers,
} from 'lib/games/wuwa/ui/teammateOverrideMembers'

type Roster = { characters: CharacterState[], echoes: Echo[] }

const plus = (bonus: Bonus, extra: Record<string, number>): Bonus => {
  const total: Bonus = { ...bonus }
  for (const [stat, value] of Object.entries(extra) as [keyof Bonus, number][]) total[stat] = (total[stat] ?? 0) + value
  return total
}

// The Resonators page's score for this setup, with the setup itself
export function wuwaPageScore(character: CharacterState, worn: Echo[], settings: WuwaDamageSettings, roster: Roster) {
  const setup = wuwaPageSetup(character, worn, settings, roster)
  const target = { kind: 'damage' as const, setup: setup.damageSetup }
  const bonusFor = (list: Echo[]) => withFullSets(setup.combatBonus, list, setup.fullSetBonus)
  const variants = wuwaBenchmarkVariants(worn, wuwaMetadataFor(character.charId, settings, roster))
  const benchmarkFor = wuwaBenchmarkFor(character, setup, settings.rotation.echo?.id, worn[0]?.defId)
  const score = wuwaDamageScore(character, worn, target, bonusFor(worn), variants, bonusFor, benchmarkFor)
  return { setup, target, bonusFor, benchmarkFor, variants, score }
}

const rowsFor = (character: CharacterState, stats: WuwaStats) =>
  wuwaStatRows(toDisplayStats(stats), character, CHARACTER_INFO[character.charId]?.element ?? undefined)

// The overview screen's rows and the same with the setup's buffs, for the card's Combat Stats
export function wuwaCombatStats(character: CharacterState, worn: Echo[], bonus: Bonus) {
  return { basic: rowsFor(character, computeWuwaStats(character, worn).stats), combat: rowsFor(character, computeWuwaStats(character, worn, bonus).stats) }
}

function partsOf(setup: DamageSetup, stats: WuwaStats) {
  return splitDamage(
    rotationLines(setup.charId, setup.rotation, setup.extraHits),
    (line) => rotationDamage(stats, { ...setup, rotation: singleLineRotation(setup.rotation, line) }),
  )
}

// Why a Resonator's score is what it is (shared/scoreAnalysis.ts): the support score's for supports who have one
export function wuwaScoreAnalysis(character: CharacterState, worn: Echo[], settings: WuwaDamageSettings, roster: Roster): ScoreAnalysis | undefined {
  const input = analysisInput(character, worn, settings, roster)
  return input && analyseScore(input)
}

function analysisInput(
  character: CharacterState,
  worn: Echo[],
  settings: WuwaDamageSettings,
  roster: Roster,
): ScoreAnalysisInput<Echo> | undefined {
  // The benchmark's loadouts are in cost order (analysis.ts withCosts)
  const pieces = [...worn].sort((a, b) => b.cost - a.cost)
  const { charId } = character
  const metadata = wuwaMetadataFor(charId, settings, roster)
  const rows = (stats: WuwaStats) => rowsFor(character, stats)
  const common = {
    pieces,
    parts: metadata.simulation?.parts ?? metadata.parts,
    mainOf: (echo: Echo) => echo.mainStat as string,
    slotLabel: (cost: string) => `Cost ${cost}`,
    statLabel: (stat: string) => statLabel(stat as StatKey),
    critRateStat: 'critRate',
  }

  const support = wuwaSupportScore(character, worn)
  const supportInput = wuwaSupportInput(character, worn)
  if (support && supportInput) {
    return {
      ...common,
      kind: 'support',
      score: support,
      variants: supportInput.variants,
      ops: wuwaPieceOps(metadata, false),
      inputsFor: (lists) => supportScoreInputs(supportInput, lists),
      view: (list, extra) => ({ basic: rows(supportInput.statsWith(list, extra)) }),
    }
  }

  if (supportInput && !growsWithSubstats(supportInput)) {
    const ops = wuwaPieceOps(metadata, false)
    const wanted = statScore({
      ...supportInput,
      weights: wuwaEchoWeights(character),
      ops,
      mains: common.parts,
      mainValue: (echo) => mainStatValue(echo.cost, echo.mainStat, echo.level),
      subsOf: (echoes) => substatTotals(echoes.flatMap((echo) => echo.substats)),
    })
    return wanted && {
      ...common,
      ...wanted,
      kind: 'stats',
      variants: supportInput.variants,
      ops,
      view: (list, extra) => ({ basic: rows(supportInput.statsWith(list, extra)) }),
    }
  }

  const { setup, target, bonusFor, benchmarkFor, variants, score } = wuwaPageScore(character, worn, settings, roster)
  if (!score) return undefined
  const damageWith = (teammateOverrides: TeammateOverrides) => {
    const other = wuwaPageSetup(character, worn, { ...settings, teammateOverrides }, roster)
    return rotationDamage(computeWuwaStats(character, worn, withFullSets(other.combatBonus, worn, other.fullSetBonus)).stats, other.damageSetup)
  }
  const benchmarkEcho = score.builds.variant === undefined ? undefined : benchmarkFor(variants[score.builds.variant]).mainEcho
  const echoName = benchmarkEcho && benchmarkEcho !== worn[0]?.defId ? ECHO_DEFINITIONS[benchmarkEcho]?.name : undefined
  return {
    ...common,
    ...(echoName ? { notes: [`The benchmark has ${echoName} in the main slot.`] } : {}),
    kind: 'dps',
    score,
    variants,
    ops: wuwaPieceOps(metadata),
    inputsFor: (lists) => wuwaScoreInputs(character, worn, target, bonusFor(worn), lists, bonusFor)?.variants ?? [],
    view: (list, extra) => {
      // The benchmark's builds have their own main echo
      const own = variants.includes(list) ? benchmarkFor(list) : undefined
      const { stats } = computeWuwaStats(character, list, plus(own?.bonus ?? bonusFor(list), extra))
      return {
        basic: rows(computeWuwaStats(character, list, extra as Bonus).stats),
        combat: rows(stats),
        parts: partsOf(own?.target.setup ?? setup.damageSetup, stats),
        critRate: stats.critRate,
      }
    },
    teammates: () => {
      const team = withStandardTeam(settings, roster, charId)
      const members = wuwaOverrideMembers(charId, settings.teammates, team.characters, team.echoes)
      return teammateSetUpgrades(members, settings.teammateOverrides, damageWith, (id, set) => teammateChange(charId, id, set, settings, team))
    },
  }
}

// What a teammate's own damage gains or loses in another full set: their worn echoes as if they were of that set, with their
// own default rotation and this team. Not known without their weapon and five echoes
function teammateChange(charId: string, id: string, setId: string, settings: WuwaDamageSettings, roster: Roster): number | undefined {
  const saved = roster.characters.find((c) => c.charId === id)
  if (!saved) return undefined
  const override = settings.teammateOverrides[id]
  const mate: CharacterState = {
    ...saved,
    sequence: override?.rank ?? saved.sequence,
    weaponId: override?.weaponId ?? saved.weaponId,
    refinement: override?.refinement ?? saved.refinement,
  }
  const echoes = mate.echoIds.flatMap((echoId) => roster.echoes.find((echo) => echo.id === echoId) ?? [])
  if (!mate.weaponId || echoes.length < MAX_LOADOUT_ECHOES) return undefined
  const { [id]: _own, ...others } = settings.teammateOverrides
  const setup: WuwaDamageSettings = {
    ...wuwaScoringDefaults(id),
    // The roster has them already; the scored Resonator keeps their own build
    standardTeam: false,
    teammates: [charId, ...settings.teammates.filter((other) => other !== id)],
    teammateOverrides: others,
    enemy: settings.enemy,
  }
  const options = wuwaMetadata(id).simulation?.sets ?? []
  // Copies of one echo count once for a set, so all but the main echo get ids of their own
  const wearing = (set: string) => {
    const option = options.find((sets) => completeSetOf(sets) === set) ?? [set]
    const sets = setOptionPieces(option, MAX_LOADOUT_ECHOES).flatMap((count, i) => Array.from({ length: count }, () => option[i]))
    return echoes.map((echo, i) => ({ ...echo, setId: sets[i] ?? '', defId: i === 0 ? echo.defId : `${echo.defId}:${i}` }))
  }
  const damage = (worn: Echo[]) => {
    const own = wuwaPageSetup(mate, worn, setup, roster)
    return rotationDamage(computeWuwaStats(mate, worn, withFullSets(own.combatBonus, worn, own.fullSetBonus)).stats, own.damageSetup)
  }
  const now = override?.fourPiece
  return damage(wearing(setId)) - damage(now ? wearing(now) : echoes)
}

const wuwaPageSetup = (character: CharacterState, worn: Echo[], settings: WuwaDamageSettings, roster: Roster) =>
  wuwaDamageSetup(character, settings, completeSonataSets(worn), settings.rotation.echo?.id ?? worn[0]?.defId, true, roster)

// The Sonata sets these echoes complete
function completeSonataSets(echoes: Echo[]): string[] {
  return [...setPieceCounts(echoes)].filter(([id, count]) => count >= (SONATA_SETS[id]?.fullPieces ?? 5)).map(([id]) => id)
}
