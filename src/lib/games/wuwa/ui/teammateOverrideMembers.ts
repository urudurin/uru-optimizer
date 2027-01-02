import { teammateSets } from 'lib/games/shared/teammateUpgrades'
import type { OverrideMember } from 'lib/games/shared/ui/optimizer/TeammateOverrideCard'
import {
  characterName,
  fullPieces,
  SONATA_SETS,
} from 'lib/games/wuwa/data/gameData'
import {
  setsInUse,
  wuwaMetadata,
} from 'lib/games/wuwa/data/metadata'
import { SET_TEAM_BUFFS } from 'lib/games/wuwa/team/buffs'
import { fullSetsOf } from 'lib/games/wuwa/team/teamBuffs'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import { WEAPON_OPTIONS } from 'lib/games/wuwa/ui/ResonatorForm'

// The set an option completes: the small one next to 2-pieces
export const completeSetOf = (option: string[]) => option.find((setId) => fullPieces(setId) < 5) ?? option[0]

// The teammate override card's members for a WuWa team (the optimizer's Teammates row and the scoring setup): each
// teammate's Sequence, weapon, rank and worn full set from the save, sets with team buffs
export function wuwaOverrideMembers(charId: string, teammates: string[], characters: CharacterState[], echoes: Echo[]): OverrideMember[] {
  const echoById = new Map(echoes.map((echo) => [echo.id, echo]))
  const setOf = (id: string) =>
    fullSetsOf((characters.find((c) => c.charId === id)?.echoIds ?? []).flatMap((echoId) => (echoId ? echoById.get(echoId) ?? [] : [])))[0]
  return teammates.flatMap((id) => {
    const mate = characters.find((c) => c.charId === id)
    if (!mate || id === charId) return []
    const fourPiece = setOf(id)
    return [{
      id,
      name: characterName(id),
      roster: { rank: mate.sequence, weaponId: mate.weaponId, refinement: mate.refinement, fourPiece },
      weapons: WEAPON_OPTIONS,
      sets: [...new Set([...(fourPiece ? [fourPiece] : []), ...Object.keys(SET_TEAM_BUFFS)])]
        .map((setId) => ({ value: setId, label: SONATA_SETS[setId]?.name ?? setId })),
      recommended: teammateSets(
        { sets: setsInUse(wuwaMetadata(id, undefined, { teammates: [charId, ...teammates].filter((other) => other !== id), setOf }).simulation) },
        completeSetOf,
        Object.keys(SET_TEAM_BUFFS),
      ),
    }]
  })
}
