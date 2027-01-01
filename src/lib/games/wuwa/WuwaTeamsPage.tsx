import { TeamsView } from 'lib/games/shared/ui/TeamsView'
import { characterName } from 'lib/games/wuwa/data/gameData'
import { useWuwaImages } from 'lib/games/wuwa/data/images'
import { wuwaRoster } from 'lib/games/wuwa/state/roster'
import { useWuwaStore } from 'lib/games/wuwa/state/wuwaStore'
import { WuwaCharacterSelect } from 'lib/games/wuwa/ui/pickers'
import { wuwaOverrideMembers } from 'lib/games/wuwa/ui/teammateOverrideMembers'
import { SavedResonator } from 'lib/games/wuwa/WuwaCharactersPage'
import { useMemo } from 'react'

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
      member={(id) => ({ name: characterName(id), icon: art[id]?.icon ?? art[id]?.portrait, art: art[id]?.portrait })}
      card={(id) => {
        const character = roster.find((c) => c.charId === id)
        return character && <SavedResonator key={id} character={character} images={images} />
      }}
      rosterOf={(id) => wuwaOverrideMembers('', [id], roster, useWuwaStore.getState().echoes)[0]?.roster}
      picker={({ value, onChange, onClose }) => <WuwaCharacterSelect characters={roster} art={art} value={value} onChange={onChange} onClose={onClose} />}
    />
  )
}
