import { TeamsView } from 'lib/games/shared/ui/TeamsView'
import { characterName } from 'lib/games/wuwa/data/gameData'
import { useWuwaImages } from 'lib/games/wuwa/data/images'
import { wuwaScoringDefaults } from 'lib/games/wuwa/optimizer/damageSetup'
import { wuwaRoster } from 'lib/games/wuwa/state/roster'
import { useWuwaStore } from 'lib/games/wuwa/state/wuwaStore'
import { WuwaCharacterSelect } from 'lib/games/wuwa/ui/pickers'
import { SavedResonator } from 'lib/games/wuwa/WuwaCharactersPage'
import { useMemo } from 'react'

// WuWa's Teams page (shared/ui/TeamsView.tsx), after HSR's Team Showcase: three-Resonator teams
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
      characterPage='Resonators'
      member={(id) => ({ name: characterName(id), icon: art[id]?.icon ?? art[id]?.portrait, art: art[id]?.portrait })}
      card={(id) => {
        const character = roster.find((c) => c.charId === id)
        return character && <SavedResonator key={id} character={character} images={images} />
      }}
      teammatesOf={(id) => wuwaScoringDefaults(id).teammates}
      picker={({ value, onChange, onClose }) => <WuwaCharacterSelect characters={roster} art={art} value={value} onChange={onChange} onClose={onClose} />}
    />
  )
}
