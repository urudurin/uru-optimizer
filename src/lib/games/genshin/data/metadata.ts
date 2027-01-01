import {
  defaultRotation,
  hasTalentData,
  type Rotation,
  teamReactions,
} from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import stats from 'lib/games/genshin/data/generated/stats.json'
import { MAIN_STAT_OPTIONS } from 'lib/games/genshin/data/mainStatOptions'
import {
  GENSHIN_RECOMMENDATIONS,
  OFF_FIELD,
  RECOMMENDATIONS_REVIEWED,
  SUB_DPS,
  SUB_DPS_BY_TEAM,
} from 'lib/games/genshin/data/recommendations'
import {
  isSupport,
  STAT_PRIORITIES,
  STAT_REVIEWED,
  statPriority,
  weightsFromPriority,
} from 'lib/games/genshin/data/statPriorities'
import { toGoodKey } from 'lib/games/genshin/goodKeys'
import type { MainStatSlot } from 'lib/games/genshin/optimizer/artifactOptimizer'
import { GENSHIN_TARGETS } from 'lib/games/genshin/optimizer/targets'
import {
  type Element,
  type GenshinStatKey,
  STAT_LABELS,
} from 'lib/games/genshin/types'
import type { CharacterMetadata } from 'lib/games/shared/characterMetadata'
import {
  importedPresets,
  type PresetResolver,
  withImported,
} from 'lib/games/shared/presetImports'

// Each Genshin character's metadata (shared/characterMetadata.ts, after HSR's ScoringMetadata), built from our tables:
// substat weights from data/statPriorities.ts, the optimizer's default rank (rotation damage when the character has
// talent data, average ATK hit otherwise), the default rotation (damage/damage.ts), and for the characters in
// data/recommendations.ts their main stats, benchmark sets and Default scoring team (the simulation).

export type GenshinMetadata = CharacterMetadata<Rotation>

const cache = new Map<string, GenshinMetadata>()

// constellation: for the default rotation's constellation lines (Mizuki's C1)
function baseGenshinMetadata(characterId: string, constellation: number): GenshinMetadata {
  const key = `${characterId}|${constellation}`
  const cached = cache.get(key)
  if (cached) return cached
  const priority = statPriority(characterId)
  const listed = STAT_PRIORITIES[characterId] !== undefined
  const recommended = GENSHIN_RECOMMENDATIONS[characterId]
  const weights = weightsFromPriority(priority)
  // Alone, and with the recommended team for its simulation (swirled elements, Stellar kinds, Hyperbloom)
  const teamIds = (recommended?.teammates ?? []).map((mate) => mate.id)
  const teamElements = teamIds.flatMap((id) => elementOfCharacter(id) ?? [])
  const rotation = defaultRotation(characterId, [], teamReactions([characterId]), constellation)
  const metadata: GenshinMetadata = {
    characterId,
    stats: weights,
    parts: recommended?.parts ?? {},
    sortOption: hasTalentData(characterId) ? 'damage' : 'avg:atk',
    rotation,
    ...(recommended
      ? {
        simulation: {
          teammates: recommended.teammates ?? [],
          rotation: defaultRotation(characterId, teamElements, teamReactions([characterId, ...teamIds]), constellation),
          sets: recommended.sets,
          parts: recommended.parts,
          substats: Object.keys(weights).filter((stat) => weights[stat] > 0),
        },
      }
      : {}),
    source: (listed
      ? 'Our own table (data/statPriorities.ts), from the in-game talent descriptions'
        + (priority.confidence === 'checked' ? ', compared with KQM\'s guides' : '')
      : 'Default for characters not in our table: an ATK crit damage dealer')
      + (recommended ? '; main stats, sets and team from our own data/recommendations.ts (unverified)' : ''),
    confidence: recommended ? 'unverified' : priority.confidence,
    reviewed: recommended ? recommended.reviewed ?? RECOMMENDATIONS_REVIEWED : STAT_REVIEWED,
  }
  cache.set(key, metadata)
  return metadata
}

const CHARACTER_IDS = new Set(Object.keys((stats as { characters: Record<string, unknown> }).characters))
const WEAPON_IDS = new Set(Object.keys((stats as { weapons: Record<string, unknown> }).weapons))
const STAT_BY_NAME = new Map(Object.entries(STAT_LABELS).flatMap(([key, label]) => [[key.toLowerCase(), key], [label.toLowerCase(), key]]))

// How a Genshin presets file names things (shared/presetImports.ts): GOOD keys or in-game names
export const GENSHIN_PRESET_RESOLVER: PresetResolver = {
  character: (value) => (CHARACTER_IDS.has(value) ? value : CHARACTER_IDS.has(toGoodKey(value)) ? toGoodKey(value) : undefined),
  stat: (value) => STAT_BY_NAME.get(value.toLowerCase()),
  slot: (value) => (value.toLowerCase() in MAIN_STAT_OPTIONS ? value.toLowerCase() : undefined),
  mainStat: (slot, stat) => MAIN_STAT_OPTIONS[slot as MainStatSlot]?.includes(stat as GenshinStatKey) ?? false,
  set: (value) => toGoodKey(value) || undefined,
  weapon: (value) => (WEAPON_IDS.has(toGoodKey(value)) ? toGoodKey(value) : undefined),
  sortOption: (value) => (value === 'damage' || GENSHIN_TARGETS.some((target) => target.value === value) ? value : undefined),
}

export function genshinImports() {
  return importedPresets('genshin', GENSHIN_PRESET_RESOLVER)
}

// The character's metadata, with the user's imported presets laid over it when there are some (shared/presetImports.ts)
// role: whether they're on the field and the 4-pieces their teammates wear, for characters whose sets depend on it
// (recommendations.ts offField), and the teammates' elements; the usual one without it
export type GenshinRole = { onField: boolean, teamSets: string[], teamElements?: Element[] }

export function genshinMetadata(characterId: string, constellation = 0, role?: GenshinRole): GenshinMetadata {
  return withImported(withRole(baseGenshinMetadata(characterId, constellation), role), genshinImports()?.byCharacter[characterId])
}

// Whether a character starts on the field: most do, a few are usually played off it
export const usuallyOnField = (characterId: string) => !OFF_FIELD.has(characterId) && !GENSHIN_RECOMMENDATIONS[characterId]?.offField?.usual

// Rated by what they give the team instead of their own damage: supports, and those who are one off the field
export const ratedAsSupport = (characterId: string, onField: boolean) =>
  isSupport(characterId) || (!onField && GENSHIN_RECOMMENDATIONS[characterId]?.offField?.support !== undefined)

// Whether their own damage comes next to a main DPS's (the user's correction on Furina, Jan 1 2027): their role on the card (shared/ui/CombatStats.tsx)
// Some are one only next to a teammate who is a main DPS (SUB_DPS_BY_TEAM)
export const isSubDps = (characterId: string, onField: boolean, teammates: string[] = []) =>
  !onField || SUB_DPS.has(characterId) || (SUB_DPS_BY_TEAM.has(characterId) && teammates.some(usuallyMainDps))

const usuallyMainDps = (characterId: string) =>
  !isSupport(characterId) && usuallyOnField(characterId) && !SUB_DPS.has(characterId) && !SUB_DPS_BY_TEAM.has(characterId)

// The teammates' elements for a build that needs some of them. Raiden's Hyperbloom one needs a rotation that has the reaction too:
// her Burst against an Elemental Mastery build would score far too high. No rotation: not known, so the team decides
export const roleElements = (teammates: string[], rotation?: Rotation): Element[] =>
  rotation && !((rotation.counts['reaction:hyperbloom'] ?? 0) > 0) ? [] : teammates.flatMap((id) => elementOfCharacter(id) ?? [])

function withRole(metadata: GenshinMetadata, role?: GenshinRole): GenshinMetadata {
  const recommended = GENSHIN_RECOMMENDATIONS[metadata.characterId]
  const simulation = metadata.simulation
  if (!recommended || !simulation) return metadata
  const { offField, unlessInTeam = [] } = recommended
  const { onField, teamSets, teamElements = [] } = role ?? { onField: usuallyOnField(metadata.characterId), teamSets: [] }
  const free = (sets: string[][]) => {
    const left = sets.filter((option) => !option.some((id) => unlessInTeam.includes(id) && teamSets.includes(id)))
    return left.length > 0 ? left : sets
  }
  // One role (Xilonen): only the sets depend on the team
  if (!offField) return unlessInTeam.length > 0 ? { ...metadata, simulation: { ...simulation, sets: free(recommended.sets) } } : metadata
  // Whether the off-field build is the one in use
  const isSub = !onField && (offField.needs ?? []).every((element) => teamElements.includes(element))
  const main = { sets: free(recommended.sets), parts: recommended.parts }
  const sub = { sets: free(offField.sets), parts: offField.parts ?? recommended.parts }
  const active = isSub ? sub : main
  // A role's own substats, most wanted first, also stand in for the character's weights
  const support = isSub ? offField.support : undefined
  const supportWeights = support && weightsFromPriority(support.priority)
  const substats = supportWeights ? Object.keys(supportWeights) : isSub ? offField.substats : recommended.substats
  return {
    ...metadata,
    ...(supportWeights
      ? { stats: supportWeights, sortOption: support.sortOption }
      : substats
      ? { stats: Object.fromEntries(substats.map((stat, i) => [stat, 1 - i / 10])) }
      : {}),
    parts: active.parts,
    simulation: {
      ...simulation,
      ...active,
      substats: substats ?? simulation.substats,
      roles: [
        { label: offField.needs ? 'Main DPS, or sub DPS in other teams' : 'Main DPS (on field)', ...main, active: !isSub },
        { label: offField.label ?? 'Sub DPS (off field)', ...sub, active: isSub },
      ],
    },
  }
}
