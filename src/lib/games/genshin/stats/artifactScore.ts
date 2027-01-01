import { defaultEnergyRecharge } from 'lib/games/genshin/damage/energy'
import { ENERGY_TARGETS } from 'lib/games/genshin/data/energyTargets'
import {
  genshinMetadata,
  ratedAsSupport,
  roleElements,
  usuallyOnField,
} from 'lib/games/genshin/data/metadata'
import { GENSHIN_RECOMMENDATIONS } from 'lib/games/genshin/data/recommendations'
import { weightsFromPriority } from 'lib/games/genshin/data/statPriorities'
import { maxRoll } from 'lib/games/genshin/goodKeys'
import {
  type Artifact,
  ARTIFACT_SLOTS,
  type ArtifactSlot,
  type GenshinCharacter,
  type GenshinStatKey,
} from 'lib/games/genshin/types'
import { currentScoringSettings } from 'lib/games/shared/buildWeights'
import {
  gearPotential,
  type GearScore,
  gradeMainStat,
  type PieceRules,
  scoreBuild,
  scoreGear,
} from 'lib/games/shared/gearScore'
import { withWeightOverrides } from 'lib/games/shared/scoreWeights'

// Artifact scores (shared/gearScore.ts) for one character, with fixed weights per character like Fribbels' HSR relic
// scores: CRIT Rate and CRIT DMG 1 when crits matter, the stat they scale on 0.75 (1 without crits), its flat version
// 0.4 of that, Energy Recharge and Elemental Mastery as data/statPriorities.ts says. Only 5-star artifacts are
// scored, like HSR.
//
// The build rating's 100% is the character's KQM Standards build (compendium.keqingmains.com): 40 average rolls, 2 of
// every substat plus 20 placed on the best stats (at most 2 per artifact, never on the main stat), with the best main
// stats. Like HSR, where 100% is the character's benchmark build.

// 4 substats, then 5 upgrades by +20; a substat is never the main stat
export const ARTIFACT_RULES: PieceRules = { substats: 4, upgrades: 5, substatCanMatchMain: false }

// On the field in the Characters page's setup
const onFieldNow = (characterId: string) => currentScoringSettings('genshin', characterId, { onField: usuallyOnField(characterId) }).onField

// Whether the Characters page rates them as a support now
export const isSupportNow = (character: GenshinCharacter) => ratedAsSupport(character.id, onFieldNow(character.id))

// Favonius weapons make energy for the team on CRIT Hits
export const hasFavonius = (character: GenshinCharacter) => character.weapon?.id.startsWith('Favonius') ?? false

// The metadata their artifacts are rated by. The same in every setup, but for those with a role that wants other stats (data/
// recommendations.ts offField): supports off the field, and Raiden in a Hyperbloom setup (the user, Jan 1 2027)
export function ratedMetadata(characterId: string) {
  const { support, needs } = GENSHIN_RECOMMENDATIONS[characterId]?.offField ?? {}
  if (!support && !needs) return genshinMetadata(characterId)
  const { onField, teammates, rotation } = currentScoringSettings('genshin', characterId, {
    onField: usuallyOnField(characterId),
    teammates: [] as string[],
    rotation: genshinMetadata(characterId).rotation,
  })
  return genshinMetadata(characterId, 0, { onField, teamSets: [], teamElements: roleElements(teammates, rotation) })
}

// The table's weights, before the user's own (the Scoring weights modal resets to these). Fixed per role (ratedMetadata). CRIT Rate
// counts fully for anyone holding a Favonius weapon (the user's rule, Dec 31 2026), and Energy Recharge follows their goal
// (energyWeight below; chosen with the user, Jan 1 2027)
export function defaultArtifactWeights(character: GenshinCharacter): Record<string, number> {
  const { stats } = ratedMetadata(character.id)
  const energyRecharge = energyWeight(character, stats.energyRecharge ?? 0)
  return {
    ...stats,
    ...(energyRecharge > 0 ? { energyRecharge } : {}),
    ...(hasFavonius(character) ? { critRate: 1 } : {}),
  }
}

// What Energy Recharge is worth to someone who needs none: about what data/statPriorities.ts gives them
const NO_GOAL_WEIGHT = 0.25
// The least it's worth with a goal, as in data/statPriorities.ts
const goalWeight = (goal: number) => goal >= 170 ? 0.75 : goal >= 130 ? 0.5 : NO_GOAL_WEIGHT

// The table's weight is for C0 without a Favonius weapon. Where the character's own constellation or Favonius weapon moves
// their Energy Recharge goal (damage/energy.ts), the weight moves with it. The team never does: an artifact's rating stays the
// same in any team
function energyWeight(character: GenshinCharacter, usual: number): number {
  const own = hasFavonius(character) ? character.weapon?.id : undefined
  // Someone who needs some on the field and none off it (Mitya)
  const offField = ENERGY_TARGETS[character.id]?.offFieldBySameElement
  if (offField && !onFieldNow(character.id) && Object.values(offField).every((need) => need <= 100)) return Math.min(usual, NO_GOAL_WEIGHT)
  if (!own && character.constellation === 0) return usual
  const { rotation } = genshinMetadata(character.id)
  const goal = (constellation: number, weapon?: string) =>
    defaultEnergyRecharge(character.id, rotation, [], onFieldNow(character.id), { own: weapon, party: [weapon], constellation }) ?? 100
  const [before, now] = [goal(0), goal(character.constellation, own)]
  if (now === before) return usual
  if (now > before) return Math.max(usual, goalWeight(now))
  if (usual <= NO_GOAL_WEIGHT) return usual
  const left = NO_GOAL_WEIGHT + (usual - NO_GOAL_WEIGHT) * (now - 100) / (before - 100)
  return Math.max(Math.min(usual, goalWeight(now)), Math.round(left * 20) / 20)
}

export function genshinArtifactWeights(character: GenshinCharacter): Record<string, number> {
  // The user's own weights for this character win (shared/scoreWeights.ts)
  return withWeightOverrides('genshin', character.id, defaultArtifactWeights(character))
}

// The curated main stats per slot, in every role the character is played in
function curatedMains(characterId: string, slot: string): string[] {
  const { parts, simulation } = genshinMetadata(characterId)
  return [parts, ...(simulation?.roles ?? []).map((role) => role.parts)].flatMap((mains) => mains[slot] ?? [])
}

// characterId: who it's scored for; a main stat they have no use for gets '?' instead of a grade
export function scoreArtifact(artifact: Artifact, weights: Record<string, number>, characterId: string): GearScore | undefined {
  if (artifact.rarity !== 5) return undefined
  const substats = artifact.substats.map((sub) => ({ stat: sub.stat, units: maxRoll(sub.stat) > 0 ? sub.value / maxRoll(sub.stat) : 0 }))
  const score = scoreGear(substats, artifact.main.stat, weights, ARTIFACT_RULES)
  return gradeMainStat(score, artifact.main.stat, curatedMains(characterId, artifact.slot), weights)
}

// The artifact as it will be at +4, for judging whether it's worth levelling
export function withHiddenSubstat(artifact: Artifact): Artifact {
  const { hiddenSubstat, substats } = artifact
  return hiddenSubstat && substats.length < 4 ? { ...artifact, substats: [...substats, hiddenSubstat] } : artifact
}

// The artifact's score once at +20, average and best case (shared/gearScore.ts gearPotential), 5-star only: a roll
// every 4 levels, the first ones adding a 4th substat if it has 3. One the source already named (hiddenSubstat) counts as
// itself, as HSR's previewSubstats do (lib/relics/scoring/futureScore.ts)
export function artifactPotential(artifact: Artifact, weights: Record<string, number>): { avg: number, max: number } | undefined {
  if (artifact.rarity !== 5) return undefined
  const rolls = Math.max(0, 5 - Math.floor(artifact.level / 4))
  const added = Math.min(rolls, Math.max(0, 4 - artifact.substats.length))
  const known = withHiddenSubstat(artifact).substats
  const newSubstats = Math.max(0, added - (known.length - artifact.substats.length))
  const substats = known.map((sub) => ({ stat: sub.stat, units: maxRoll(sub.stat) > 0 ? sub.value / maxRoll(sub.stat) : 0 }))
  return gearPotential(substats, artifact.main.stat, weights, ARTIFACT_RULES, {
    newSubstats,
    upgrades: rolls - added,
    pool: SUBSTATS,
    averageRoll: () => AVERAGE_ROLL,
  })
}

// KQM Standards
const SUBSTATS: GenshinStatKey[] = ['hp', 'hpPct', 'atk', 'atkPct', 'def', 'defPct', 'elementalMastery', 'critRate', 'critDmg', 'energyRecharge']
// An average roll against a max roll: rolls are 70, 80, 90 or 100% of the highest
const AVERAGE_ROLL = 0.85
const MAIN_OPTIONS: Record<ArtifactSlot, GenshinStatKey[]> = {
  flower: ['hp'],
  plume: ['atk'],
  sands: ['atkPct', 'hpPct', 'defPct', 'elementalMastery', 'energyRecharge'],
  // An element's DMG Bonus stands for every DMG goblet: it's never a substat
  goblet: ['pyroDmg', 'atkPct', 'hpPct', 'defPct', 'elementalMastery'],
  circlet: ['critRate', 'critDmg', 'atkPct', 'hpPct', 'defPct', 'elementalMastery', 'healingBonus'],
}

// The KQM Standards substats on five artifacts with these main stats, in average rolls per artifact
export function kqmsRolls(weights: Record<string, number>, mains: GenshinStatKey[]): { main: GenshinStatKey, rolls: Record<string, number> }[] {
  const pieces = mains.map((main) => ({ main, rolls: {} as Record<string, number> }))
  const add = (piece: (typeof pieces)[number], stat: string, rolls: number) => piece.rolls[stat] = (piece.rolls[stat] ?? 0) + rolls
  // 2 fixed rolls of every substat, on the artifacts with the fewest so far
  for (const stat of SUBSTATS) {
    for (let i = 0; i < 2; i++) {
      const open = pieces.filter((p) => p.main !== stat).sort((a, b) => Object.keys(a.rolls).length - Object.keys(b.rolls).length)
      if (open[0]) add(open[0], stat, 1)
    }
  }
  // 20 more on the best stats, at most 2 per artifact
  let left = 20
  for (const stat of SUBSTATS.filter((s) => (weights[s] ?? 0) > 0).sort((a, b) => weights[b] - weights[a])) {
    for (const piece of pieces) {
      if (left === 0 || piece.main === stat) continue
      const rolls = Math.min(2, left)
      add(piece, stat, rolls)
      left -= rolls
    }
  }
  return pieces
}

function kqmsAverage(weights: Record<string, number>, mains: GenshinStatKey[]): number {
  const scores = kqmsRolls(weights, mains).map((p) =>
    scoreGear(Object.entries(p.rolls).map(([stat, rolls]) => ({ stat, units: rolls * AVERAGE_ROLL })), p.main, weights, ARTIFACT_RULES)?.percent ?? 0
  )
  return scores.reduce((sum, s) => sum + s, 0) / scores.length
}

const benchmarkCache = new Map<string, number>()

// The average artifact score of the character's KQM Standards build, with whichever main stats score best
export function kqmsBenchmark(weights: Record<string, number>): number {
  const key = JSON.stringify(weights)
  const cached = benchmarkCache.get(key)
  if (cached !== undefined) return cached
  let best = 0
  for (const sands of MAIN_OPTIONS.sands) {
    for (const goblet of MAIN_OPTIONS.goblet) {
      for (const circlet of MAIN_OPTIONS.circlet) best = Math.max(best, kqmsAverage(weights, ['hp', 'atk', sands, goblet, circlet]))
    }
  }
  benchmarkCache.set(key, best)
  return best
}

// The worn artifacts' rating against the character's KQM Standards build (100%)
export function genshinBuildScore(
  character: GenshinCharacter,
  worn: Artifact[],
  weights: Record<string, number> = genshinArtifactWeights(character),
): GearScore | undefined {
  return scoreBuild(worn.map((artifact) => scoreArtifact(artifact, weights, character.id)), ARTIFACT_SLOTS.length, kqmsBenchmark(weights))
}

// Kept here for older imports; the formula lives next to the table
export { weightsFromPriority } from 'lib/games/genshin/data/statPriorities'
