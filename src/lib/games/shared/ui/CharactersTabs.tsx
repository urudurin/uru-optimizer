import { Tabs } from '@mantine/core'
import { CHARACTERS_TAB_WIDTH } from 'lib/constants/constantsUi'
import { CharactersPanel } from 'lib/tabs/tabCharacters/characterPanels'
import { CharactersPanelSwitch } from 'lib/tabs/tabCharacters/CharactersPanelSwitch'
import {
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'

// The characters page's two tabs, after HSR's Characters tab (lib/tabs/tabCharacters/CharacterTab.tsx, whose tab list it
// uses): Character Builds and Team Showcase. Each has its own address (#<game>-teams for the second) but one sidebar
// entry, which goes back to the tab shown last

const TEAMS = 'teams'

export function useCharactersTabs<K extends string>(page: K, setPage: (page: K) => void, charactersPage: K) {
  const teams = TEAMS as K
  const last = useRef(charactersPage)
  useEffect(() => {
    if (page === charactersPage || page === teams) last.current = page
  }, [page, charactersPage, teams])
  return {
    shown: page === charactersPage || page === teams,
    // The sidebar entry to highlight
    navActive: page === teams ? charactersPage : page,
    navigate: (next: K) => setPage(next === charactersPage ? last.current : next),
    tabs: {
      panel: page === teams ? CharactersPanel.TEAMS : CharactersPanel.CHARACTERS,
      onPanel: (panel: CharactersPanel) => setPage(panel === CharactersPanel.TEAMS ? teams : charactersPage),
    },
  }
}

export function CharactersTabs({ panel, onPanel, characters, teams }: {
  panel: CharactersPanel,
  onPanel: (panel: CharactersPanel) => void,
  characters: ReactNode,
  teams: ReactNode,
}) {
  // As in HSR the team cards mount once they're looked at, then both tabs stay as they were left
  const [mounted, setMounted] = useState<CharactersPanel[]>([panel])
  if (!mounted.includes(panel)) setMounted([...mounted, panel])
  return (
    <Tabs w={CHARACTERS_TAB_WIDTH} value={panel} onChange={(value) => value && onPanel(value as CharactersPanel)} variant='outline' data-wide-page>
      <CharactersPanelSwitch />
      {([[CharactersPanel.CHARACTERS, characters], [CharactersPanel.TEAMS, teams]] as const).map(([key, content]) => (
        <div key={key} role='tabpanel' hidden={key !== panel} style={{ paddingTop: 10 }}>
          {mounted.includes(key) && content}
        </div>
      ))}
    </Tabs>
  )
}
