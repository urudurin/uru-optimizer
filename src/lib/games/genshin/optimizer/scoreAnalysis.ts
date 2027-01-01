import {
  type DamageSetup,
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/genshin/damage/damage'
import type { GenshinImages } from 'lib/games/genshin/data/images'
import {
  genshinMetadata,
  ratedAsSupport,
} from 'lib/games/genshin/data/metadata'
import { nameFromGoodKey } from 'lib/games/genshin/goodKeys'
import {
  genshinBenchmarkVariants,
  genshinDamageScore,
  genshinPieceOps,
  genshinScoreInputs,
  wornEqualSet,
  wornTeamSet,
} from 'lib/games/genshin/optimizer/analysis'
import {
  type GenshinDamageSettings,
  genshinDamageSetup,
  genshinRole,
} from 'lib/games/genshin/optimizer/damageSetup'
import {
  genshinSupportInput,
  genshinSupportScore,
  supportMetadata,
  wornEqualCirclet,
} from 'lib/games/genshin/optimizer/supportScore'
import { genshinTeammateChange } from 'lib/games/genshin/optimizer/teammateChange'
import {
  genshinArtifactWeights,
  hasFavonius,
} from 'lib/games/genshin/stats/artifactScore'
import { computeGenshinStats } from 'lib/games/genshin/stats/computeStats'
import { withStandardTeam } from 'lib/games/genshin/team/standardTeammates'
import {
  type Artifact,
  type GenshinCharacter,
  type GenshinStatKey,
  statLabel,
} from 'lib/games/genshin/types'
import { genshinStatRows } from 'lib/games/genshin/ui/characterStats'
import { genshinOverrideMembers } from 'lib/games/genshin/ui/teammateOverrideMembers'
import { setupPerSets } from 'lib/games/shared/benchmarkVariants'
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
import {
  fourPieceSetsOf,
  type TeammateOverrides,
} from 'lib/games/shared/teammateOverrides'

type Roster = { characters: GenshinCharacter[], artifacts: Artifact[] }

// The Characters page's score for this setup, with the setup itself
export function genshinPageScore(character: GenshinCharacter, worn: Artifact[], settings: GenshinDamageSettings, roster: Roster) {
  const setupFor = setupPerSets((pieces: Artifact[]) => genshinDamageSetup(character, settings, fourPieceSetsOf(pieces.map((a) => a.setId))[0], roster))
  const setup = setupFor(worn)
  const metadata = genshinMetadata(character.id, 0, genshinRole(settings, roster, character.id))
  const variants = genshinBenchmarkVariants(worn, metadata)
  const target = { kind: 'damage' as const, setup: setup.damageSetup }
  const score = genshinDamageScore(character, worn, target, setup.teamBuffs, setup.combat, variants, setupFor)
  return { setup, setupFor, metadata, variants, target, score }
}

// The stat screen's rows and the same with the setup's buffs, for the card's Combat Stats
export function genshinCombatStats(character: GenshinCharacter, worn: Artifact[], { teamBuffs, combat }: ReturnType<typeof genshinPageScore>['setup']) {
  return {
    basic: genshinStatRows(character, computeGenshinStats(character, worn).stats),
    combat: genshinStatRows(character, computeGenshinStats(character, worn, {}, teamBuffs, combat).stats),
  }
}

function partsOf(setup: DamageSetup, stats: Partial<Record<GenshinStatKey, number>>) {
  return splitDamage(
    rotationLines(setup.characterId, setup.element, setup.rotation, setup.teamReactions, setup.teamHits, setup.fixedHits),
    (line) => rotationDamage(stats, { ...setup, rotation: singleLineRotation(setup.rotation, line) }),
  )
}

// Why a character's score is what it is (shared/scoreAnalysis.ts): the support score's for supports who have one
export function genshinScoreAnalysis(
  character: GenshinCharacter,
  worn: Artifact[],
  settings: GenshinDamageSettings,
  roster: Roster,
  images: GenshinImages,
): ScoreAnalysis | undefined {
  const input = analysisInput(character, worn, settings, roster, images)
  return input && analyseScore(input)
}

function analysisInput(
  character: GenshinCharacter,
  worn: Artifact[],
  settings: GenshinDamageSettings,
  roster: Roster,
  images: GenshinImages,
): ScoreAnalysisInput<Artifact> | undefined {
  const common = {
    pieces: worn,
    mainOf: (artifact: Artifact) => artifact.main.stat as string,
    slotLabel: (slot: string) => `${slot[0].toUpperCase()}${slot.slice(1)}`,
    statLabel: (stat: string) => statLabel(stat as GenshinStatKey),
    critRateStat: 'critRate',
    ...(hasFavonius(character) ? { wantedStats: ['critRate'] } : {}),
  }

  const mates = ratedAsSupport(character.id, settings.onField) ? genshinDamageSetup(character, settings, undefined, roster).teamResult.members : []
  const support = genshinSupportScore(character, worn, settings, mates)
  const supportInput = genshinSupportInput(character, worn, settings, mates)
  if (support && supportInput) {
    const metadata = supportMetadata(character, worn)
    const circlet = wornEqualCirclet(character, worn)
    return {
      ...common,
      ...(circlet
        ? { notes: [`Compared with builds on a ${statLabel(circlet as GenshinStatKey)} circlet too: it's a good choice for ${character.name}.`] }
        : {}),
      kind: 'support',
      score: support,
      variants: supportInput.variants,
      parts: metadata.simulation?.parts ?? metadata.parts,
      ops: genshinPieceOps(metadata, false),
      setPieces: 4,
      inputsFor: (lists) => supportScoreInputs(supportInput, lists),
      view: (pieces, extra) => ({ basic: genshinStatRows(character, supportInput.statsWith(pieces, extra)) }),
    }
  }

  if (supportInput && !growsWithSubstats(supportInput)) {
    const metadata = supportMetadata(character, worn)
    const ops = genshinPieceOps(metadata, false)
    const parts = metadata.simulation?.parts ?? metadata.parts
    const wanted = statScore({
      ...supportInput,
      weights: genshinArtifactWeights(character),
      ops,
      mains: parts,
      mainValue: (artifact) => artifact.main.value,
      subsOf: (artifacts) => substatTotals(artifacts.flatMap((artifact) => artifact.substats)),
    })
    return wanted && {
      ...common,
      ...wanted,
      kind: 'stats',
      variants: supportInput.variants,
      parts,
      ops,
      setPieces: 4,
      view: (pieces, extra) => ({ basic: genshinStatRows(character, supportInput.statsWith(pieces, extra)) }),
    }
  }

  const { setup, setupFor, metadata, variants, target, score } = genshinPageScore(character, worn, settings, roster)
  if (!score) return undefined
  const fourPiece = fourPieceSetsOf(worn.map((a) => a.setId))[0]
  const teamSet = wornTeamSet(character.id, worn, metadata.simulation?.sets)
  const listed = metadata.simulation?.sets
  const equalSet = wornEqualSet(character.id, worn, listed)
  const others = (listed ?? []).flatMap((option) => (option.length === 1 && option[0] !== equalSet ? [nameFromGoodKey(option[0])] : []))
  const setName = teamSet && nameFromGoodKey(teamSet)
  const notes = setName
    ? [
      `Compared with builds in ${setName} too: what it gives the team isn't in this score.`,
      // Reactions with different elements can both count (Viridescent Venerer, Archaic Petra)
      ...(genshinRole(settings, roster, character.id).teamSets.includes(teamSet) && !['ViridescentVenerer', 'ArchaicPetra'].includes(teamSet)
        ? [`A teammate in this setup wears ${setName} too, and the team gets it only once.`]
        : []),
    ]
    : equalSet
    ? [
      `Compared with builds in ${nameFromGoodKey(equalSet)} too: ${others.join(' and ')} ${
        others.length > 1 ? 'are' : 'is'
      } just as good for ${character.name}.`,
    ]
    : undefined
  const damageWith = (teammateOverrides: TeammateOverrides) => {
    const other = genshinDamageSetup(character, { ...settings, teammateOverrides }, fourPiece, roster)
    return rotationDamage(computeGenshinStats(character, worn, {}, other.teamBuffs, other.combat).stats, other.damageSetup)
  }
  return {
    ...common,
    ...(notes ? { notes } : {}),
    kind: 'dps',
    score,
    variants,
    parts: metadata.simulation?.parts ?? metadata.parts,
    ops: genshinPieceOps(metadata),
    setPieces: 4,
    inputsFor: (lists) => genshinScoreInputs(character, worn, target, setup.teamBuffs, setup.combat, lists, setupFor)?.variants ?? [],
    view: (pieces, extra) => {
      const own = setupFor(pieces)
      const { stats } = computeGenshinStats(character, pieces, extra, own.teamBuffs, own.combat)
      return {
        basic: genshinStatRows(character, computeGenshinStats(character, pieces, extra).stats),
        combat: genshinStatRows(character, stats),
        parts: partsOf(own.damageSetup, stats),
        critRate: stats.critRate,
      }
    },
    teammates: () => {
      const team = withStandardTeam(settings, roster, character.id)
      const members = genshinOverrideMembers(character.id, settings.teammates, { ...team, images, setName: nameFromGoodKey })
      return teammateSetUpgrades(members, settings.teammateOverrides, damageWith, genshinTeammateChange(character.id, settings, team))
    },
  }
}
