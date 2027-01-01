import { TeamsView } from 'lib/games/shared/ui/TeamsView'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import {
  DEFAULT_FACE,
  FACES,
} from 'lib/games/wuwa/data/faces'
import { characterName } from 'lib/games/wuwa/data/gameData'
import {
  loadPortrait,
  useWuwaImages,
} from 'lib/games/wuwa/data/images'
import { wuwaRoster } from 'lib/games/wuwa/state/roster'
import { useWuwaStore } from 'lib/games/wuwa/state/wuwaStore'
import { WuwaCharacterSelect } from 'lib/games/wuwa/ui/pickers'
import { wuwaOverrideMembers } from 'lib/games/wuwa/ui/teammateOverrideMembers'
import { SavedResonator } from 'lib/games/wuwa/WuwaCharactersPage'
import { useMemo } from 'react'

// Behind each Resonator in the team cut-in, by element
const CUT_IN_COLORS: Record<string, string> = {
  glacioDmg: '#3cbfec',
  fusionDmg: '#ff6a2e',
  electroDmg: '#9a58f5',
  aeroDmg: '#2bc79b',
  spectroDmg: '#f0c330',
  havocDmg: '#cf3a8c',
}

// WuWa's Team Showcase tab (shared/ui/TeamsView.tsx), after HSR's: three-Resonator teams
export function WuwaTeamsPage() {
  const saved = useWuwaStore((s) => s.characters)
  const images = useWuwaImages()
  const art = images.characters
  const roster = useMemo(() => wuwaRoster(saved), [saved])
  const ids = useMemo(() => roster.map((c) => c.charId), [roster])
  return (
    <TeamsView
      game='wuwa'
      size={3}
      ids={ids}
      saved={saved.map((c) => c.charId)}
      member={(id) => ({
        name: characterName(id),
        icon: art[id]?.icon ?? art[id]?.portrait,
        art: art[id]?.portrait,
        color: CUT_IN_COLORS[CHARACTER_INFO[id]?.element ?? ''],
        face: FACES[id] ?? DEFAULT_FACE,
      })}
      // Not the user's own art: often a framed poster, and the cut-in needs a cut-out
      loadCutOut={loadPortrait}
      card={(id) => {
        const character = roster.find((c) => c.charId === id)
        return character && <SavedResonator key={id} character={character} images={images} />
      }}
      rosterOf={(id) => wuwaOverrideMembers('', [id], roster, useWuwaStore.getState().echoes)[0]?.roster}
      picker={({ value, onChange, onClose }) => <WuwaCharacterSelect characters={roster} art={art} value={value} onChange={onChange} onClose={onClose} />}
    />
  )
}
