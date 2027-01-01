import {
  IconCards,
  IconChartBar,
  IconId,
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
import { useZzzStore } from 'lib/games/zzz/state/zzzStore'
import { UnreadStatsNotice } from 'lib/games/zzz/ui/UnreadStatsNotice'
import { ZzzBenchmarksPage } from 'lib/games/zzz/ZzzBenchmarksPage'
import { ZzzCharactersPage } from 'lib/games/zzz/ZzzCharactersPage'
import { ZzzDataPage } from 'lib/games/zzz/ZzzDataPage'
import { ZzzDiscsPage } from 'lib/games/zzz/ZzzDiscsPage'
import { ZzzOptimizerPage } from 'lib/games/zzz/ZzzOptimizerPage'
import { ZzzShowcasePage } from 'lib/games/zzz/ZzzShowcasePage'
import { ZzzTeamsPage } from 'lib/games/zzz/ZzzTeamsPage'
import { useShallow } from 'zustand/react/shallow'

const PAGES = ['optimizer', 'agents', 'discs', 'data', 'benchmarks', 'teams', 'showcase'] as const
type ZzzPage = (typeof PAGES)[number]

const ICON_SIZE = 18

// Same names and order as HSR's Optimization group: Optimizer, Characters, Relics, Import / Save
const GROUPS: GameNavGroup<ZzzPage>[] = [
  {
    label: 'Optimization',
    items: [
      { key: 'optimizer', label: 'Optimizer', icon: <IconTrendingUp size={ICON_SIZE} /> },
      { key: 'discs', label: 'Discs', icon: <IconCards size={ICON_SIZE} /> },
      { key: 'agents', label: 'Agents', icon: <IconUser size={ICON_SIZE} /> },
      { key: 'data', label: 'ImportSave', icon: <IconUpload size={ICON_SIZE} /> },
    ],
  },
  {
    label: 'Tools',
    items: [
      { key: 'benchmarks', label: 'Benchmarks', icon: <IconChartBar size={ICON_SIZE} /> },
      { key: 'showcase', label: 'Showcase', icon: <IconId size={ICON_SIZE} /> },
    ],
  },
]

export function ZzzApp() {
  const [page, setPage] = useGamePage<ZzzPage>('zzz', PAGES, 'optimizer')
  const characters = useCharactersTabs(page, setPage, 'agents')
  // Gear ids in the save; the sample roster's start with sample- (shared/sampleData.ts)
  const gearIds = useZzzStore(useShallow((s) => s.discs.map((x) => x.id)))
  const sampleOnly = gearIds.length > 0 && gearIds.every(isSampleId)
  const hasData = useZzzStore((s) => s.builds.length > 0) || (gearIds.length > 0 && !sampleOnly)
  const goToImport = () => setPage('data')

  return (
    <GameLayout
      gameName='Zenless Zone Zero'
      tagline='Disc stats and optimizer'
      groups={GROUPS}
      active={characters.navActive}
      onNavigate={characters.navigate}
      settings={{ game: 'zzz', gearNoun: 'discs' }}
      notice={
        <>
          <UnreadStatsNotice />
          {sampleOnly
            ? <SampleNotice onRemove={() => useZzzStore.getState().clear()} onImport={() => setPage('data')} />
            : page !== 'data' && <BackupReminder game='zzz' hasData={hasData} onSave={() => setPage('data')} />}
        </>
      }
    >
      {characters.shown && <CharactersTabs {...characters.tabs} characters={<ZzzCharactersPage />} teams={<ZzzTeamsPage />} />}
      {page === 'optimizer' && <ZzzOptimizerPage onImport={goToImport} />}
      {page === 'discs' && <ZzzDiscsPage onImport={goToImport} />}
      {page === 'data' && <ZzzDataPage />}
      {page === 'showcase' && <ZzzShowcasePage />}
      {page === 'benchmarks' && <ZzzBenchmarksPage />}
    </GameLayout>
  )
}
