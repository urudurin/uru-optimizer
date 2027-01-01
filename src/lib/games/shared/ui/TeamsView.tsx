import {
  DndContext,
  useDraggable,
  useDroppable,
} from '@dnd-kit/core'
import {
  Button,
  Stack,
  Switch,
} from '@mantine/core'
import {
  IconBookmarkPlus,
  IconCamera,
  IconDownload,
  IconTrash,
  IconUsersGroup,
} from '@tabler/icons-react'
import {
  cardBorderRadius,
  cardTotalW,
  parentH,
} from 'lib/constants/constantsUi'
import {
  type SavedTeamEntry,
  scoreWithTeam,
  teamsStore,
} from 'lib/games/shared/savedTeams'
import {
  type ScoringMode,
  scoringStore,
} from 'lib/games/shared/scoringOverrides'
import {
  emptySlots,
  membersOf,
  reordered,
  sameMembers,
  slotsOf,
  type TeamSlots,
  withSlot,
} from 'lib/games/shared/teamSlots'
import { confirmAction } from 'lib/games/shared/ui/confirm'
import { PageHeader } from 'lib/games/shared/ui/GameLayout'
import { SavedTeamsGallery } from 'lib/games/shared/ui/SavedTeamsGallery'
import { initials } from 'lib/games/shared/ui/Showcase'
import {
  type TeamCard,
  TeamCardContext,
} from 'lib/games/shared/ui/teamCard'
import classes from 'lib/games/shared/ui/TeamsView.module.css'
import { useScreenshotAction } from 'lib/hooks/useScreenshotAction'
import { Message } from 'lib/interactions/message'
import type { ScoringType } from 'lib/scoring/scoringConfig'
import sidebar from 'lib/tabs/tabTeamShowcase/savedTeams/SavedTeamsSidebar.module.css'
import { SlotCellOverlay } from 'lib/tabs/tabTeamShowcase/SlotCellOverlay'
import {
  SlotDragContext,
  type SlotDragHandle,
  useSlotDrag,
} from 'lib/tabs/tabTeamShowcase/slotDrag'
import gridStyles from 'lib/tabs/tabTeamShowcase/TeamCardGrid.module.css'
import {
  DISPLAY_SCALE,
  GRID_GAP,
  GRID_SIZE,
} from 'lib/tabs/tabTeamShowcase/teamShowcaseConstants'
import layout from 'lib/tabs/tabTeamShowcase/TeamShowcaseLayout.module.css'
import type { SlotScoring } from 'lib/tabs/tabTeamShowcase/teamShowcaseScoring'
import {
  type SlotInteractions,
  useSlotInteractions,
} from 'lib/tabs/tabTeamShowcase/useSlotInteractions'
import {
  ScreenshotAction,
  ScreenshotLayout,
} from 'lib/utils/screenshotUtils'
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useMemo,
} from 'react'

// The Teams page of every game, after HSR's Team Showcase (lib/tabs/tabTeamShowcase), whose drag, card controls and styles it
// uses: the members' Characters page cards in a 2 x 2 grid that can be copied or downloaded as one picture, a gallery of
// saved teams (shared/savedTeams.ts), and a switch that scores the members with each other, HSR's Sync benchmark teams.
// Teams of three have a card with the team's name in the fourth place.

const GRID_ID = 'uru-team-grid'
const COLUMNS = 2
const ICON = 16

// HSR's card controls list scoring types by number; here they are the character's own two setups
const MODES: ScoringMode[] = ['default', 'custom']
const slotScoringOf = (mode: ScoringMode): SlotScoring => ({
  options: [{ value: '0', label: 'Default' }, { value: '1', label: 'Custom' }],
  value: MODES.indexOf(mode) as ScoringType,
})

export type TeamMemberInfo = { name: string, icon?: string, art?: string }

export function TeamsView({ game, size, ids, saved, member, card, teammatesOf, picker, characterPage }: {
  game: string,
  // Members per team (Genshin 4, ZZZ and WuWa 3)
  size: number,
  // Everyone who can be picked
  ids: string[],
  // Those with a build in the save: only they come along with the first pick
  saved: string[],
  member: (id: string) => TeamMemberInfo,
  // Their card on the Characters page
  card: (id: string) => ReactNode,
  // The teammates of their Default scoring setup
  teammatesOf: (id: string) => string[],
  // The game's character picker, as a window
  picker: (props: { value: string, onChange: (id: string) => void, onClose: () => void }) => ReactNode,
  // What the game calls its characters page
  characterPage: string,
}) {
  const store = teamsStore(game)
  const teams = store((s) => s.teams)
  const working = store((s) => s.working)
  const modes = scoringStore(game)((s) => s.modes)
  const custom = scoringStore(game)((s) => s.overrides.byCharacter)
  const interactions = useSlotInteractions()
  const { activeAction: shooting, trigger: shoot } = useScreenshotAction(GRID_ID, GRID_SIZE, ScreenshotLayout.TILED)

  const known = useMemo(() => new Set(ids), [ids])
  const slots: TeamSlots = emptySlots(size).map((_, index) => {
    const id = working.slots[index]
    return id && known.has(id) ? id : null
  })
  const together = working.scoredTogether
  const members = membersOf(slots)
  const setWorking = (next: TeamSlots, scoredTogether = together) => store.getState().setWorking({ slots: next, scoredTogether })
  const isShown = (team: SavedTeamEntry) =>
    sameMembers(membersOf(slotsOf(team.members, size, (id) => known.has(id))), members)
    && (team.scoredTogether ?? false) === together
  const active = members.length > 0 ? teams.find(isShown) : undefined

  // Who comes along with the first pick: their Custom team when they score with Custom, their Default one otherwise
  function bringsAlong(id: string): string[] {
    const own = modes[id] === 'custom' ? custom[id]?.teammates : undefined
    return (Array.isArray(own) ? own as string[] : teammatesOf(id)).filter((mate) => known.has(mate) && saved.includes(mate))
  }

  function save() {
    store.getState().save({ id: `team-${Date.now()}`, name: `Team ${teams.length + 1}`, members, ...(together ? { scoredTogether: true } : {}) })
  }

  async function remove(team: SavedTeamEntry) {
    if (!await confirmAction('Delete team', `Delete "${team.name}"?`, { danger: true, confirmLabel: 'Delete' })) return
    store.getState().remove(team.id)
  }

  // Changes the saved team on screen too, as HSR's sync does
  function scoreTogether(on: boolean) {
    if (active) store.getState().save({ ...active, scoredTogether: on })
    setWorking(slots, on)
  }

  const name = active?.name ?? 'Team'
  const busy = shooting !== null

  return (
    <Stack gap='md'>
      <PageHeader
        title='Teams'
        description={`Your characters' cards side by side. Pick a team, drag the cards to reorder them, and save the teams you like.`}
      />
      <div className={classes.columns} data-wide-page>
        <aside className={sidebar.panel}>
          <div className={sidebar.root}>
            <div className={sidebar.group}>
              <Button
                fullWidth
                size='sm'
                leftSection={<IconCamera size={ICON} />}
                loading={shooting === ScreenshotAction.Clipboard}
                disabled={members.length === 0 || busy}
                onClick={() => shoot(ScreenshotAction.Clipboard, name)}
              >
                Copy screenshot
              </Button>
              <Button
                fullWidth
                size='sm'
                variant='default'
                leftSection={<IconDownload size={ICON} />}
                loading={shooting === ScreenshotAction.Download}
                disabled={members.length === 0 || busy}
                onClick={() => shoot(ScreenshotAction.Download, name)}
              >
                Download screenshot
              </Button>
            </div>
            <div className={sidebar.group}>
              <h3 className={sidebar.title}>Controls</h3>
              <Switch
                size='sm'
                checked={together}
                disabled={members.length < 2 || busy}
                onChange={(event) => scoreTogether(event.currentTarget.checked)}
                label='Score as this team'
                description='Every card scores with the other members, on their saved gear. Off: each with the team of their own scoring setup.'
              />
              <Button
                fullWidth
                size='sm'
                variant='default'
                leftSection={<IconUsersGroup size={ICON} />}
                disabled={members.length < 2 || busy}
                title={`Saves the other members as each one's Custom team, so the ${characterPage} page scores them with it too`}
                onClick={() => {
                  scoreWithTeam(game, members, size - 1)
                  Message.success(`The ${characterPage} page now scores each member with this team (Custom)`)
                }}
              >
                Set as Custom team
              </Button>
              <Button
                fullWidth
                size='sm'
                variant='transparent'
                className={sidebar.clearButton}
                leftSection={<IconTrash size={ICON} />}
                disabled={members.length === 0 || busy}
                onClick={() => setWorking(emptySlots(size), false)}
              >
                Clear characters
              </Button>
            </div>
          </div>
          <div className={sidebar.gallerySection}>
            <h3 className={sidebar.title}>Gallery</h3>
            <Button
              fullWidth
              size='sm'
              leftSection={<IconBookmarkPlus size={ICON} />}
              disabled={members.length === 0 || active !== undefined || busy}
              onClick={save}
            >
              Save team
            </Button>
            <div className={sidebar.listSlot} inert={busy}>
              <SavedTeamsGallery
                teams={teams}
                activeId={active?.id}
                size={size}
                art={(id) => member(id).art ?? member(id).icon}
                onLoad={(team) => setWorking(slotsOf(team.members, size, (id) => known.has(id)), team.scoredTogether ?? false)}
                onDelete={(team) => void remove(team)}
                onRename={(team, next) => store.getState().save({ ...team, name: next })}
                onMove={(from, to) => store.getState().move(from, to)}
              />
            </div>
          </div>
        </aside>

        <div className={classes.scroller}>
          <div className={layout.gridMat}>
            <TeamGrid
              slots={slots}
              together={together && members.length > 1}
              card={card}
              summary={size < COLUMNS * 2
                && (
                  <TeamSummary
                    name={active?.name ?? (members.map((id) => member(id).name).join(' / ') || 'New team')}
                    members={members.map(member)}
                    together={together}
                  />
                )}
              interactions={interactions}
              locked={busy}
              scoringOf={(id) => slotScoringOf(modes[id] ?? 'default')}
              onScoring={(id, mode) => scoringStore(game).getState().setMode(id, mode)}
              onReorder={(order) => setWorking(reordered(slots, order))}
              onRemove={(index) => setWorking(withSlot(slots, index, null, bringsAlong))}
            />
          </div>
        </div>
      </div>

      {interactions.pickerSlot !== null && picker({
        value: slots[interactions.pickerSlot] ?? '',
        onChange: (id) => setWorking(withSlot(slots, interactions.pickerSlot!, id, bringsAlong)),
        onClose: () => interactions.setPickerSlot(null),
      })}
    </Stack>
  )
}

function TeamGrid({ slots, together, card, summary, interactions, locked, scoringOf, onScoring, onReorder, onRemove }: {
  slots: TeamSlots,
  together: boolean,
  card: (id: string) => ReactNode,
  summary: ReactNode,
  interactions: SlotInteractions,
  locked: boolean,
  scoringOf: (id: string) => SlotScoring,
  onScoring: (id: string, mode: ScoringMode) => void,
  onReorder: (order: number[]) => void,
  onRemove: (index: number) => void,
}) {
  const drag = useSlotDrag({
    count: slots.length,
    columns: COLUMNS,
    scale: DISPLAY_SCALE,
    pitchX: cardTotalW + GRID_GAP,
    pitchY: parentH + GRID_GAP,
    onReorder,
    onDrop: interactions.revealSlot,
  })
  return (
    <DndContext {...drag.dndProps}>
      <div className={gridStyles.viewport} style={{ width: GRID_SIZE.width * DISPLAY_SCALE, height: GRID_SIZE.height * DISPLAY_SCALE }}>
        {/* What the screenshot shows, at full size: the controls are on a layer of their own */}
        <div className={gridStyles.scaleWrapper} style={{ transform: `scale(${DISPLAY_SCALE})` }} inert>
          <div
            id={GRID_ID}
            className={gridStyles.grid}
            style={{ gridTemplateColumns: `${cardTotalW}px ${cardTotalW}px`, gridAutoRows: parentH, gap: GRID_GAP, width: GRID_SIZE.width }}
          >
            {slots.map((id, index) => (
              <div key={drag.slotKeys[index]} ref={drag.cardRefs[index]} className={gridStyles.cardCell} data-screenshot-tile>
                {id
                  ? <MemberCard teammates={together ? slots.filter((mate): mate is string => mate !== null && mate !== id) : undefined}>{card(id)}</MemberCard>
                  : <div className={classes.emptyCard} style={{ height: parentH }} />}
              </div>
            ))}
            {summary && <div data-screenshot-tile>{summary}</div>}
          </div>
        </div>
        {!locked && (
          <div
            className={gridStyles.overlayLayer}
            style={{
              'gridTemplateColumns': '1fr 1fr',
              'gridTemplateRows': '1fr 1fr',
              'gap': GRID_GAP * DISPLAY_SCALE,
              '--team-card-radius': `${cardBorderRadius * DISPLAY_SCALE}px`,
            } as CSSProperties}
          >
            {slots.map((id, index) => (
              <DragCell key={drag.slotKeys[index]} index={index} innerRef={drag.overlayRefs[index]} dragActive={drag.dragActive}>
                <SlotCellOverlay
                  index={index}
                  filled={id !== null}
                  interactions={interactions}
                  scoring={id ? scoringOf(id) : null}
                  onScoringChange={(value) => id && onScoring(id, MODES[value] ?? 'default')}
                  onRemove={() => onRemove(index)}
                />
              </DragCell>
            ))}
          </div>
        )}
      </div>
    </DndContext>
  )
}

function MemberCard({ teammates, children }: { teammates?: string[], children: ReactNode }) {
  const key = teammates?.join()
  const value = useMemo<TeamCard>(() => (key === undefined ? {} : { teammates: key.split(',') }), [key])
  return <TeamCardContext value={value}>{children}</TeamCardContext>
}

function TeamSummary({ name, members, together }: { name: string, members: TeamMemberInfo[], together: boolean }) {
  return (
    <div className={classes.summary} style={{ height: parentH }}>
      <div className={classes.summaryName}>{name}</div>
      <div className={classes.faces}>
        {members.map((info) => (
          <div key={info.name} className={classes.face}>
            {info.icon ? <img src={info.icon} alt='' draggable={false} /> : <span className={classes.faceInitials}>{initials(info.name)}</span>}
            <span>{info.name}</span>
          </div>
        ))}
      </div>
      {members.length > 1 && <div className={classes.summaryNote}>{together ? 'Scored as this team' : 'Each scored with their own setup'}</div>}
    </div>
  )
}

// HSR's SlotDragCell (TeamCardGrid.tsx): the drop target stays put while its inner cell moves
function DragCell({ index, innerRef, dragActive, children }: {
  index: number,
  innerRef: (node: HTMLDivElement | null) => void,
  dragActive: boolean,
  children: ReactNode,
}) {
  const { setNodeRef: setDroppable } = useDroppable({ id: index })
  const { setNodeRef: setDraggable, setActivatorNodeRef, listeners, isDragging } = useDraggable({ id: index })
  const setCell = useCallback((node: HTMLDivElement | null) => {
    setDroppable(node)
    setDraggable(node)
  }, [setDroppable, setDraggable])
  const handle = useMemo<SlotDragHandle>(
    () => ({ setActivatorNodeRef, listeners, isDragging, dragActive }),
    [setActivatorNodeRef, listeners, isDragging, dragActive],
  )
  return (
    <div ref={setCell} className={gridStyles.overlayCell}>
      <div ref={innerRef} className={gridStyles.overlayCellInner}>
        <SlotDragContext.Provider value={handle}>{children}</SlotDragContext.Provider>
      </div>
    </div>
  )
}
