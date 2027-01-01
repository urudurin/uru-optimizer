import { useGenshinImages } from 'lib/games/genshin/data/images'
import { SavedCharacter } from 'lib/games/genshin/GenshinCharactersPage'
import { useGenshinStore } from 'lib/games/genshin/state/genshinStore'
import { genshinRoster } from 'lib/games/genshin/state/roster'
import { GenshinCharacterSelect } from 'lib/games/genshin/ui/pickers'
import { genshinOverrideMembers } from 'lib/games/genshin/ui/teammateOverrideMembers'
import { TeamsView } from 'lib/games/shared/ui/TeamsView'
import { useMemo } from 'react'

// Genshin's Team Showcase tab (shared/ui/TeamsView.tsx), after HSR's: four-person teams
export function GenshinTeamsPage() {
  const saved = useGenshinStore((s) => s.characters)
  const images = useGenshinImages()
  const roster = useMemo(() => genshinRoster(saved, images), [saved, images])
  const ids = useMemo(() => roster.map((c) => c.id), [roster])
  const artOf = (id: string) => images.characters[id.startsWith('Traveler') ? 'Traveler' : id] ?? images.characters[id]
  return (
    <TeamsView
      game='genshin'
      size={4}
      ids={ids}
      saved={saved.map((c) => c.id)}
      member={(id) => ({ name: roster.find((c) => c.id === id)?.name ?? id, icon: artOf(id)?.icon, art: artOf(id)?.portrait })}
      card={(id) => {
        const character = roster.find((c) => c.id === id)
        return character && <SavedCharacter key={id} character={character} images={images} />
      }}
      rosterOf={(id) =>
        genshinOverrideMembers('', [id], { characters: roster, artifacts: useGenshinStore.getState().artifacts, images, setName: (setId) => setId })[0]?.roster}
      picker={({ value, onChange, onClose }) => (
        <GenshinCharacterSelect characters={roster} images={images} value={value} onChange={onChange} onClose={onClose} />
      )}
    />
  )
}
