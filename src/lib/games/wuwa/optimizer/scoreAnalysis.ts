import { splitDamage } from 'lib/games/shared/damageBreakdown'
import {
  analyseScore,
  type ScoreAnalysis,
  teammateSetUpgrades,
} from 'lib/games/shared/scoreAnalysis'
import { supportScoreInputs } from 'lib/games/shared/supportScore'
import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import {
  type DamageSetup,
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/wuwa/damage/damage'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import {
  wuwaBenchmarkVariants,
  wuwaDamageScore,
  wuwaPieceOps,
  wuwaScoreInputs,
} from 'lib/games/wuwa/optimizer/analysis'
import {
  type WuwaDamageSettings,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { withFullSets } from 'lib/games/wuwa/optimizer/echoOptimizer'
import { completeSonataSets } from 'lib/games/wuwa/optimizer/echoWeights'
import {
  wuwaSupportInput,
  wuwaSupportScore,
} from 'lib/games/wuwa/optimizer/supportScore'
import {
  type Bonus,
  computeWuwaStats,
  toDisplayStats,
  type WuwaStats,
} from 'lib/games/wuwa/stats/computeStats'
import {
  type CharacterState,
  type Echo,
  type StatKey,
  statLabel,
} from 'lib/games/wuwa/types'
import { wuwaStatRows } from 'lib/games/wuwa/ui/resonatorStats'
import { wuwaOverrideMembers } from 'lib/games/wuwa/ui/teammateOverrideMembers'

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
  const variants = wuwaBenchmarkVariants(worn, wuwaMetadata(character.charId))
  const score = wuwaDamageScore(character, worn, target, bonusFor(worn), variants, bonusFor)
  return { setup, target, bonusFor, variants, score }
}

function partsOf(setup: DamageSetup, stats: WuwaStats) {
  return splitDamage(
    rotationLines(setup.charId, setup.rotation, setup.extraHits),
    (line) => rotationDamage(stats, { ...setup, rotation: singleLineRotation(setup.rotation, line) }),
  )
}

// Why a Resonator's score is what it is (shared/scoreAnalysis.ts): the support score's for supports who have one
export function wuwaScoreAnalysis(character: CharacterState, worn: Echo[], settings: WuwaDamageSettings, roster: Roster): ScoreAnalysis | undefined {
  // The benchmark's loadouts are in cost order (analysis.ts withCosts)
  const pieces = [...worn].sort((a, b) => b.cost - a.cost)
  const { charId } = character
  const metadata = wuwaMetadata(charId)
  const element = CHARACTER_INFO[charId]?.element ?? undefined
  const rows = (stats: WuwaStats) => wuwaStatRows(toDisplayStats(stats), element)
  const common = {
    pieces,
    parts: metadata.simulation?.parts ?? metadata.parts,
    mainOf: (echo: Echo) => echo.mainStat as string,
    slotLabel: (cost: string) => `Cost ${cost}`,
    statLabel: (stat: string) => statLabel(stat as StatKey),
    critRateStat: 'critRate',
  }

  const support = wuwaSupportScore(character, worn)
  const supportInput = support && wuwaSupportInput(character, worn)
  if (support && supportInput) {
    return analyseScore({
      ...common,
      kind: 'support',
      score: support,
      variants: supportInput.variants,
      ops: wuwaPieceOps(metadata, false),
      inputsFor: (lists) => supportScoreInputs(supportInput, lists),
      view: (list, extra) => ({ basic: rows(supportInput.statsWith(list, extra)) }),
    })
  }

  const { setup, target, bonusFor, variants, score } = wuwaPageScore(character, worn, settings, roster)
  if (!score) return undefined
  const members = wuwaOverrideMembers(charId, settings.teammates, roster.characters, roster.echoes)
  const damageWith = (teammateOverrides: TeammateOverrides) => {
    const other = wuwaPageSetup(character, worn, { ...settings, teammateOverrides }, roster)
    return rotationDamage(computeWuwaStats(character, worn, withFullSets(other.combatBonus, worn, other.fullSetBonus)).stats, other.damageSetup)
  }
  return analyseScore({
    ...common,
    kind: 'dps',
    score,
    variants,
    ops: wuwaPieceOps(metadata),
    inputsFor: (lists) => wuwaScoreInputs(character, worn, target, bonusFor(worn), lists, bonusFor)?.variants ?? [],
    view: (list, extra) => {
      const { stats } = computeWuwaStats(character, list, plus(bonusFor(list), extra))
      return {
        basic: rows(computeWuwaStats(character, list, extra as Bonus).stats),
        combat: rows(stats),
        parts: partsOf(setup.damageSetup, stats),
        critRate: stats.critRate,
      }
    },
    teammates: teammateSetUpgrades(members, settings.teammateOverrides, damageWith),
  })
}

const wuwaPageSetup = (character: CharacterState, worn: Echo[], settings: WuwaDamageSettings, roster: Roster) =>
  wuwaDamageSetup(character, settings, completeSonataSets(worn), settings.rotation.echo?.id ?? worn[0]?.defId, true, roster)
