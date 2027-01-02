import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import type { Rotation } from 'lib/games/wuwa/damage/damage'
import { modeInUse } from 'lib/games/wuwa/damage/rotationModes'
import {
  type WuwaMetadata,
  wuwaMetadata,
} from 'lib/games/wuwa/data/metadata'
import { fullSetsOf } from 'lib/games/wuwa/team/teamBuffs'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'

type Settings = {
  teammates: string[],
  teammateOverrides: TeammateOverrides,
  standardTeam: boolean,
  rotation: Rotation,
  combatSettings: Record<string, boolean | number>,
}

// The Resonator's metadata for these settings: recommended sets can depend on the Resonance Mode in use, the teammates, and what
// those wear (a changed set, else their own echoes; a standard teammate wears what this team calls for)
export function wuwaMetadataFor(charId: string, settings: Settings, roster: { characters: CharacterState[], echoes: Echo[] }): WuwaMetadata {
  const setOf = (id: string) => {
    const changed = settings.teammateOverrides[id]?.fourPiece
    if (changed !== undefined || settings.standardTeam) return changed
    const echoIds = new Set(roster.characters.find((c) => c.charId === id)?.echoIds)
    return fullSetsOf(roster.echoes.filter((echo) => echoIds.has(echo.id)))[0] ?? ''
  }
  return wuwaMetadata(charId, modeInUse(charId, settings), { teammates: settings.teammates, setOf })
}
