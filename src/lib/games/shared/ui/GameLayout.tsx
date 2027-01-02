import {
  Alert,
  Badge,
  Button,
  Code,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core'
import {
  IconAlertTriangle,
  IconHelp,
  IconInfoCircle,
  IconNews,
  IconSettings,
} from '@tabler/icons-react'
import {
  gamePageHash,
  type OtherGame,
  readGameHash,
  showHash,
} from 'lib/games/gameHash'
import {
  readStorage,
  writeStorage,
} from 'lib/games/shared/storage'
import classes from 'lib/games/shared/ui/GameLayout.module.css'
import { GameModals } from 'lib/games/shared/ui/GameModals'
import { GameSettingsDrawer } from 'lib/games/shared/ui/GameSettingsDrawer'
import {
  ChangelogModal,
  GettingStartedDrawer,
} from 'lib/games/shared/ui/GamesHelp'
import { SaveWarnings } from 'lib/games/shared/ui/SaveWarnings'
import {
  type ReactNode,
  useEffect,
  useState,
} from 'react'
import {
  ErrorBoundary,
  type FallbackProps,
} from 'react-error-boundary'
import { useTranslation } from 'react-i18next'

// Page shell, page header and building blocks shared by the ZZZ and WuWa pages, styled after HSR's sidebar and panels

// Sidebar labels, keys of the games namespace's Pages (public/locales/<language>/games.yaml)
export type GamePageLabel =
  | 'Optimizer'
  | 'Discs'
  | 'Agents'
  | 'Artifacts'
  | 'Characters'
  | 'Echoes'
  | 'Resonators'
  | 'ImportSave'
  | 'Optimization'
  | 'Tools'
  | 'Showcase'
  | 'QuickSetup'
  | 'Benchmarks'

export type GameNavItem<K extends string> = {
  key: K,
  label: GamePageLabel,
  icon: ReactNode,
  // Small tag next to the label, e.g. "Soon"
  badge?: string,
}

export type GameNavGroup<K extends string> = {
  label: GamePageLabel,
  items: GameNavItem<K>[],
}

type GameLayoutProps<K extends string> = {
  gameName: string,
  tagline: string,
  groups: GameNavGroup<K>[],
  active: K,
  onNavigate: (key: K) => void,
  // Shown above every page, e.g. the backup reminder
  notice?: ReactNode,
  // A Settings entry at the end of the last group that opens the game's Settings drawer, like HSR's sidebar
  settings?: { game: string, gearNoun: string },
  children: ReactNode,
}

export function GameLayout<K extends string>({ gameName, tagline, groups, active, onNavigate, notice, settings, children }: GameLayoutProps<K>) {
  const items = groups.flatMap((group) => group.items)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [changelogOpen, setChangelogOpen] = useState(false)
  const { t } = useTranslation('games')

  return (
    <div className={classes.shell}>
      <aside className={classes.aside}>
        <div className={classes.asideInner}>
          <div className={classes.gameBlock}>
            <div className={classes.gameName}>{gameName}</div>
            <div className={classes.gameTagline}>{tagline}</div>
          </div>
          {groups.map((group) => (
            <div key={group.label} className={classes.group}>
              <div className={classes.groupLabel}>{t(($) => $.Pages[group.label])}</div>
              {group.items.map((item) => (
                <UnstyledButton
                  key={item.key}
                  className={classes.item}
                  data-active={item.key === active || undefined}
                  onClick={() => onNavigate(item.key)}
                >
                  <span className={classes.itemIcon}>{item.icon}</span>
                  {t(($) => $.Pages[item.label])}
                  {item.badge && <Badge className={classes.itemBadge} size='xs' variant='light'>{item.badge}</Badge>}
                </UnstyledButton>
              ))}
              {settings && group === groups[groups.length - 1] && (
                <UnstyledButton className={classes.item} onClick={() => setSettingsOpen(true)}>
                  <span className={classes.itemIcon}>
                    <IconSettings size={18} />
                  </span>
                  {t(($) => $.Layout.Settings)}
                </UnstyledButton>
              )}
              {settings && group === groups[groups.length - 1] && (
                <>
                  <UnstyledButton className={classes.item} onClick={() => setHelpOpen(true)}>
                    <span className={classes.itemIcon}>
                      <IconHelp size={18} />
                    </span>
                    Getting started
                  </UnstyledButton>
                  <UnstyledButton className={classes.item} onClick={() => setChangelogOpen(true)}>
                    <span className={classes.itemIcon}>
                      <IconNews size={18} />
                    </span>
                    Changelog
                  </UnstyledButton>
                </>
              )}
            </div>
          ))}
          <div className={classes.asideFooter}>{t(($) => $.Layout.Footer)}</div>
        </div>
      </aside>

      <nav className={classes.mobileNav}>
        {items.map((item) => (
          <UnstyledButton
            key={item.key}
            className={classes.mobileItem}
            data-active={item.key === active || undefined}
            onClick={() => onNavigate(item.key)}
          >
            {item.icon}
            {t(($) => $.Pages[item.label])}
          </UnstyledButton>
        ))}
        {settings && (
          <UnstyledButton className={classes.mobileItem} onClick={() => setSettingsOpen(true)}>
            <IconSettings size={18} />
            {t(($) => $.Layout.Settings)}
          </UnstyledButton>
        )}
      </nav>

      <GameModals />
      {settings && <GameSettingsDrawer game={settings.game} gearNoun={settings.gearNoun} opened={settingsOpen} onClose={() => setSettingsOpen(false)} />}
      {settings && <GettingStartedDrawer game={settings.game} opened={helpOpen} onClose={() => setHelpOpen(false)} />}
      <ChangelogModal opened={changelogOpen} onClose={() => setChangelogOpen(false)} />

      <main className={classes.main}>
        <div className={classes.mainInner}>
          {settings && <SaveWarnings game={settings.game} />}
          {notice}
          {/* A page that breaks shows its error here, keeping the sidebar and game switcher; picking a page clears it */}
          <ErrorBoundary FallbackComponent={PageError} resetKeys={[active]}>
            {children}
          </ErrorBoundary>
        </div>
      </main>
    </div>
  )
}

function PageError({ error, resetErrorBoundary }: FallbackProps) {
  return (
    <Alert color='red' variant='light' icon={<IconAlertTriangle size={18} />} title='This page ran into a problem'>
      <Stack gap='sm' align='flex-start'>
        <Text size='sm'>
          Your saved data is untouched. Try again, or pick another page from the sidebar. If it keeps happening, the message below helps find the cause.
        </Text>
        <Code block>{error instanceof Error ? error.message : String(error)}</Code>
        <Button size='xs' variant='light' onClick={resetErrorBoundary}>Try again</Button>
      </Stack>
    </Alert>
  )
}

export function PageHeader({ title, description, actions }: { title: string, description?: ReactNode, actions?: ReactNode }) {
  return (
    <div className={classes.pageHeader}>
      <div>
        <div className={classes.pageTitle}>{title}</div>
        {description && <div className={classes.pageDescription}>{description}</div>}
      </div>
      {actions}
    </div>
  )
}

export function Panel({ title, description, actions, children }: {
  title?: ReactNode,
  description?: ReactNode,
  actions?: ReactNode,
  children: ReactNode,
}) {
  return (
    <section className={classes.panel}>
      {(title || actions) && (
        <div className={classes.panelHeader}>
          <div>
            {title && <div className={classes.panelTitle}>{title}</div>}
            {description && <div className={classes.panelDescription}>{description}</div>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function EmptyState({ icon, title, children, action }: { icon: ReactNode, title: string, children?: ReactNode, action?: ReactNode }) {
  return (
    <div className={classes.empty}>
      <div className={classes.emptyIcon}>{icon}</div>
      <div className={classes.emptyTitle}>{title}</div>
      {children && <div className={classes.emptyText}>{children}</div>}
      {action}
    </div>
  )
}

export type StatTileData = { key: string, label: string, value: string, highlight?: boolean }

export function StatGrid({ stats }: { stats: StatTileData[] }) {
  return (
    <div className={classes.statGrid}>
      {stats.map((stat) => (
        <div key={stat.key} className={classes.statTile} data-highlight={stat.highlight || undefined}>
          <div className={classes.statLabel}>{stat.label}</div>
          <div className={classes.statValue}>{stat.value}</div>
        </div>
      ))}
    </div>
  )
}

export function SideLayout({ side, children }: { side: ReactNode, children: ReactNode }) {
  return (
    <div className={classes.sideLayout}>
      {side}
      <Stack gap='lg'>{children}</Stack>
    </div>
  )
}

export type PickItem = { key: string, title: string, meta: string, badge?: ReactNode }

// A list of selectable cards, e.g. the user's builds or characters
export function PickList({ items, active, onPick }: { items: PickItem[], active?: string, onPick: (key: string) => void }) {
  return (
    <div className={classes.pickList}>
      {items.map((item) => (
        <UnstyledButton
          key={item.key}
          className={classes.pickItem}
          data-active={item.key === active || undefined}
          onClick={() => onPick(item.key)}
        >
          <span className={classes.pickTop}>
            <span className={classes.pickTitle}>{item.title}</span>
            {item.badge}
          </span>
          <span className={classes.pickMeta}>{item.meta}</span>
        </UnstyledButton>
      ))}
    </div>
  )
}

// A quiet list of things the user should know, instead of a loud alert block
export function Notices({ title, messages, max = 6 }: { title?: string, messages: string[], max?: number }) {
  if (messages.length === 0) return null
  return (
    <div className={classes.notice}>
      <IconInfoCircle size={16} className={classes.noticeIcon} />
      <Stack gap={2}>
        {title && <Text size='xs' fw={600}>{title}</Text>}
        {messages.slice(0, max).map((message, i) => <Text key={i} size='xs' c='dimmed'>{message}</Text>)}
        {messages.length > max && <Text size='xs' c='dimmed'>{`...and ${messages.length - max} more`}</Text>}
      </Stack>
    </div>
  )
}

// A game's open page, after HSR's tabs: its own address (#<game>-<page>, lib/games/gameHash.ts) so Back / Forward and
// links work, and the last one remembered in this browser (`<game>-page`) for when the address names none
export function useGamePage<K extends string>(game: OtherGame, pages: readonly K[], fallback: K): [K, (page: K) => void] {
  const storageKey = `${game}-page`
  const pageInHash = () => {
    const fromHash = readGameHash()
    return fromHash?.kind === 'game' && fromHash.game === game && pages.includes(fromHash.page as K) ? fromHash.page as K : undefined
  }
  const [page, setPage] = useState<K>(() => {
    const stored = readStorage(storageKey)
    return pageInHash() ?? (pages.includes(stored as K) ? stored as K : fallback)
  })

  useEffect(() => {
    // The address shows the page from the first render, without a new history entry
    showHash(gamePageHash(game, page), true)
    const onHashChange = () => {
      const next = pageInHash()
      if (!next) return
      writeStorage(storageKey, next)
      setPage(next)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
    // Mount only: later pages push their own address below
  }, [])

  return [page, (next) => {
    writeStorage(storageKey, next)
    setPage(next)
    showHash(gamePageHash(game, next))
  }]
}
