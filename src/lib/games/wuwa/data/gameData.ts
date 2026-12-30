import type { DatamineFile } from 'lib/games/wuwa/data/dataTypes'
import datamine from 'lib/games/wuwa/data/generated/datamine.json'

// WuWa game data from the community datamine. See data/README.md for where it came from and how it may be used
// (personal, non-commercial). Nothing in here comes from guide sites.

const data = datamine as DatamineFile

export const DATA_PROVENANCE = data.provenance
export const CHARACTER_BASES = data.bases
export const WEAPONS = data.weapons
// A Phantom echo is a skin of the ordinary one and drops in the same sets, but the datamine often lists only its first sets
// (a scan of the user's has Phantom: Iceglint Dancers in Wishes of Quiet Snowfall), so it also gets the ordinary one's
export const ECHO_DEFINITIONS = Object.fromEntries(
  Object.entries(data.echoes).map(([id, echo]) => {
    const ordinary = id.startsWith('phantom-') ? data.echoes[id.slice('phantom-'.length)] : undefined
    return [id, ordinary ? { ...echo, setIds: [...new Set([...echo.setIds, ...ordinary.setIds])] } : echo]
  }),
) as typeof data.echoes
export const SONATA_SETS = data.sets
export const CHARACTERS = data.characters

// The datamine's weapon types
export const WEAPON_TYPES: Record<number, string> = { 1: 'Broadblade', 2: 'Sword', 3: 'Pistols', 4: 'Gauntlets', 5: 'Rectifier' }

// The in-game name from the datamine, or one derived from the id for characters it doesn't have: "rover-havoc" -> "Rover Havoc"
export function characterName(id: string): string {
  return CHARACTERS[id]?.name ?? id.split('-').map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
}

// Pieces that complete a set: 5, or 3 or 1 for the small ones
export const fullPieces = (setId: string): number => SONATA_SETS[setId]?.fullPieces ?? 5

// How many of a loadout's echoes each set of a recommended option takes: one set alone all of them, a small set next to
// others its full 3 or 1, and the rest 2 each
export function setOptionPieces(option: string[], echoes: number): number[] {
  if (option.length === 1) return [echoes]
  return option.map((setId) => (fullPieces(setId) < 5 ? fullPieces(setId) : 2))
}

// A recommended option as the optimizer's set filters: its small set (or the only one) complete, the rest as 2-pieces
export function setOptionFilters(option: string[]): { fullSet: string | null, twoPieceSets: string[] } {
  const fullSet = option.length === 1 ? option[0] : option.find((setId) => fullPieces(setId) < 5) ?? null
  return { fullSet, twoPieceSets: option.filter((setId) => setId !== fullSet).slice(0, 2) }
}
