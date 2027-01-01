import {
  energyNeedOf,
  estimatedNeed,
} from 'lib/games/shared/energyNeed'
import {
  characterHits,
  defaultRotation,
  type Rotation,
} from 'lib/games/wuwa/damage/damage'
import {
  ENERGY_NOT_KNOWN,
  ENERGY_TARGETS,
} from 'lib/games/wuwa/data/energyTargets'
import skills from 'lib/games/wuwa/data/generated/skills.json'

// The Energy Regen a Resonator needs to have their Liberation back every rotation. The Resonance Energy each line gives
// and the Liberation's cost are the datamine's (skills.json energy, energyCost); the rotations are ours
// (defaultRotations.ts). Off-field Resonators get half of what the one on the field gains. Echo Skills, weapons and
// energy that skills restore on their own aren't counted, so it is an estimate on the high side.

const DATA = skills.characters as unknown as Record<string, { energyCost?: number, hits: { energy?: number }[] }>
const OFF_FIELD_SHARE = 0.5
const TEAMMATES = 2

export function rotationEnergy(charId: string, counts: Record<string, number>): number {
  const hits = characterHits(charId)
  return (DATA[charId]?.hits ?? []).reduce((sum, hit, index) => sum + (hit.energy ?? 0) * (counts[hits[index].key] ?? 0), 0)
}

const ownEnergy = new Map<string, number>()
function usualEnergy(charId: string): number {
  let energy = ownEnergy.get(charId)
  if (energy === undefined) ownEnergy.set(charId, energy = rotationEnergy(charId, defaultRotation(charId).counts))
  return energy
}

// An empty teammate slot counts as an average Resonator
let average: number | undefined
function averageEnergy(): number {
  const ids = Object.keys(DATA)
  return average ??= ids.reduce((sum, id) => sum + usualEnergy(id), 0) / Math.max(1, ids.length)
}

// Liberations in the rotation: more of its lines than the default rotation has is more casts
function liberations(charId: string, counts: Record<string, number>): number {
  const lines = characterHits(charId).filter((hit) => hit.section === 'liberation' && (counts[hit.key] ?? 0) > 0)
  if (lines.length === 0) return 0
  const usual = defaultRotation(charId).counts
  const ratios = lines.flatMap((hit) => (usual[hit.key] > 0 ? [counts[hit.key] / usual[hit.key]] : []))
  return Math.max(1, ratios.length > 0 ? Math.min(...ratios) : 1)
}

export function estimatedEnergyRegen(charId: string, rotation: Rotation, teammates: string[]): number | undefined {
  const cost = DATA[charId]?.energyCost ?? 0
  const casts = liberations(charId, rotation.counts)
  if (cost <= 0 || casts === 0) return undefined
  const mates = Array.from({ length: TEAMMATES }, (_, i) => (DATA[teammates[i]] ? usualEnergy(teammates[i]) : averageEnergy()))
  const team = mates.reduce((sum, energy) => sum + energy * OFF_FIELD_SHARE, 0)
  return estimatedNeed({ cost: cost * casts, scaled: rotationEnergy(charId, rotation.counts) + team * casts })
}

// fullSets: the complete set worn, or the one picked for the search, comes first
export function energyRegenNeed(charId: string, rotation: Rotation, teammates: string[], fullSets: string[] = []): number | undefined {
  return energyNeedOf(rotation.energyTarget, defaultEnergyRegen(charId, rotation, teammates, fullSets))
}

// The need without a typed target: what a guide asks for (data/energyTargets.ts), our estimate otherwise
export function defaultEnergyRegen(charId: string, rotation: Rotation, teammates: string[], fullSets: string[] = []): number | undefined {
  const sourced = ENERGY_TARGETS[charId]
  if (!sourced) return estimatedEnergyRegen(charId, rotation, teammates)
  const mate = teammates.find((id) => sourced.withMate?.[id] !== undefined)
  const need = sourced.withSet?.[fullSets[0]] ?? (mate ? sourced.withMate![mate] : sourced.need)
  return need > 100 ? need : undefined
}

// Whether the lack of a need means it isn't known, not that 100% is enough
export const energyNotKnown = (charId: string): string | undefined => ENERGY_NOT_KNOWN[charId]
