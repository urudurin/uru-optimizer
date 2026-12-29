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
