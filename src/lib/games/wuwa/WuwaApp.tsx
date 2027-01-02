import {
  IconCards,
  IconChartBar,
  IconListCheck,
  IconTrendingUp,
  IconUpload,
  IconUser,
} from '@tabler/icons-react'
import { isSampleId } from 'lib/games/shared/sampleData'
import { BackupReminder } from 'lib/games/shared/ui/BackupReminder'
import {
  CharactersTabs,
  useCharactersTabs,
} from 'lib/games/shared/ui/CharactersTabs'
import {
  GameLayout,
  type GameNavGroup,
  useGamePage,
} from 'lib/games/shared/ui/GameLayout'
import { SampleNotice } from 'lib/games/shared/ui/SampleNotice'
import { renameOldWuwaLines } from 'lib/games/wuwa/state/migrations'
import { useWuwaStore } from 'lib/games/wuwa/state/wuwaStore'
import { WuwaBenchmarksPage } from 'lib/games/wuwa/WuwaBenchmarksPage'
import { WuwaCharactersPage } from 'lib/games/wuwa/WuwaCharactersPage'
import { WuwaDataPage } from 'lib/games/wuwa/WuwaDataPage'
import { WuwaEchoesPage } from 'lib/games/wuwa/WuwaEchoesPage'
import { WuwaOptimizerPage } from 'lib/games/wuwa/WuwaOptimizerPage'
import { WuwaSetupPage } from 'lib/games/wuwa/WuwaSetupPage'
import { WuwaTeamsPage } from 'lib/games/wuwa/WuwaTeamsPage'
import { useState } from 'react'
import { useShallow } from 'zustand/react/shallow'

const PAGES = ['optimizer', 'characters', 'echoes', 'data', 'setup', 'benchmarks', 'teams'] as const
type WuwaPage = (typeof PAGES)[number]

const ICON_SIZE = 18

// Same names and order as HSR's Optimization group: Optimizer, Characters, Relics, Import / Save
const GROUPS: GameNavGroup<WuwaPage>[] = [
  {
    label: 'Optimization',
    items: [
      { key: 'optimizer', label: 'Optimizer', icon: <IconTrendingUp size={ICON_SIZE} /> },
      { key: 'echoes', label: 'Echoes', icon: <IconCards size={ICON_SIZE} /> },
      { key: 'characters', label: 'Resonators', icon: <IconUser size={ICON_SIZE} /> },
      { key: 'data', label: 'ImportSave', icon: <IconUpload size={ICON_SIZE} /> },
    ],
  },
  {
    label: 'Tools',
    items: [
      { key: 'setup', label: 'QuickSetup', icon: <IconListCheck size={ICON_SIZE} /> },
      { key: 'benchmarks', label: 'Benchmarks', icon: <IconChartBar size={ICON_SIZE} /> },
    ],
  },
]

export function WuwaApp() {
  useState(renameOldWuwaLines)
  const [page, setPage] = useGamePage<WuwaPage>('wuwa', PAGES, 'optimizer')
  const characters = useCharactersTabs(page, setPage, 'characters')
  // Gear ids in the save; the sample roster's start with sample- (shared/sampleData.ts)
  const gearIds = useWuwaStore(useShallow((s) => s.echoes.map((x) => x.id)))
  const sampleOnly = gearIds.length > 0 && gearIds.every(isSampleId)
  const hasData = useWuwaStore((s) => s.characters.length > 0) || (gearIds.length > 0 && !sampleOnly)
  const goToImport = () => setPage('data')

  return (
    <GameLayout
      gameName='Wuthering Waves'
      tagline='Echo stats and optimizer'
      groups={GROUPS}
      active={characters.navActive}
      onNavigate={characters.navigate}
      settings={{ game: 'wuwa', gearNoun: 'echoes' }}
      notice={sampleOnly
        ? <SampleNotice onRemove={() => useWuwaStore.getState().clear()} onImport={() => setPage('data')} />
        : page !== 'data' && <BackupReminder game='wuwa' hasData={hasData} onSave={() => setPage('data')} />}
    >
      {characters.shown && <CharactersTabs {...characters.tabs} characters={<WuwaCharactersPage />} teams={<WuwaTeamsPage />} />}
      {page === 'optimizer' && <WuwaOptimizerPage onImport={goToImport} />}
      {page === 'echoes' && <WuwaEchoesPage onImport={goToImport} />}
      {page === 'data' && <WuwaDataPage onSetup={() => setPage('setup')} />}
      {page === 'setup' && <WuwaSetupPage onImport={goToImport} />}
      {page === 'benchmarks' && <WuwaBenchmarksPage />}
    </GameLayout>
  )
}
