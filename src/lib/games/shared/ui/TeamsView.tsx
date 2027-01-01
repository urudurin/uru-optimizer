import {
  DndContext,
  useDraggable,
  useDroppable,
} from '@dnd-kit/core'
import { Button } from '@mantine/core'
import { IconBookmarkPlus } from '@tabler/icons-react'
import {
  cardBorderRadius,
  cardTotalW,
  parentH,
} from 'lib/constants/constantsUi'
import {
  type SavedTeamEntry,
  teamsStore,
} from 'lib/games/shared/savedTeams'
import {
  type ScoreView,
  type ScoringMode,
  scoringStore,
} from 'lib/games/shared/scoringOverrides'
import {
  NO_SET,
  type TeammateOverrides,
  type TeammateRoster,
} from 'lib/games/shared/teammateOverrides'
import {
  membersOf,
  reordered,
  sameSlots,
  slotsOf,
  type TeamSlots,
  withSlot,
} from 'lib/games/shared/teamSlots'
import { SavedTeamsGallery } from 'lib/games/shared/ui/SavedTeamsGallery'
import {
  type TeamCard,
  TeamCardContext,
} from 'lib/games/shared/ui/teamCard'
import {
  type Face,
  TeamCutIn,
  TeamNameEditor,
} from 'lib/games/shared/ui/TeamCutIn'
import classes from 'lib/games/shared/ui/TeamsView.module.css'
import { useScreenshotAction } from 'lib/hooks/useScreenshotAction'
import { Message } from 'lib/interactions/message'
import type { ScoringType } from 'lib/scoring/scoringConfig'
import { SavedTeamsActions } from 'lib/tabs/tabTeamShowcase/savedTeams/SavedTeamsActions'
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
import { ScreenshotLayout } from 'lib/utils/screenshotUtils'
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useMemo,
} from 'react'

// The Team Showcase tab of every game, after HSR's (lib/tabs/tabTeamShowcase), whose drag, buttons, card controls and styles
// it uses: the members' cards in a 2 x 2 grid that can be copied or downloaded as one picture, a gallery of saved teams
// (shared/savedTeams.ts), and Sync benchmark teams, which scores the members with each other as they were when it was
// pressed. Teams of three have a cut-in of the members in the fourth place (TeamCutIn.tsx). Not from HSR: its sync also scores slots
// 2-4 as sub DPS, a setting these games don't have.

const GRID_ID = 'uru-team-grid'
const COLUMNS = 2
const ICON = 16

// HSR's card controls list what a card can show by number; here the benchmark is one of the character's two setups
type CardChoice = { label: string, view: ScoreView, mode?: ScoringMode }
const CHOICES: CardChoice[] = [
  { label: 'Default Benchmark', view: 'benchmark', mode: 'default' },
  { label: 'Custom Benchmark', view: 'benchmark', mode: 'custom' },
  { label: 'Substat Rolls', view: 'rolls' },
  { label: 'None', view: 'none' },
]
const slotScoringOf = (view: ScoreView, mode: ScoringMode): SlotScoring => ({
  options: CHOICES.map(({ label }, index) => ({ value: String(index), label })),
  value: CHOICES.findIndex((choice) => choice.view === view && (choice.mode ?? mode) === mode) as ScoringType,
})

export type TeamMemberInfo = {
  name: string,
  icon?: string,
  art?: string,
  // For teams of three (TeamCutIn.tsx)
  color?: string,
  face?: Face,
}

export function TeamsView({ game, size, ids, saved, member, card, rosterOf, picker, loadCutOut }: {
  game: string,
  // Members per team (Genshin 4, ZZZ and WuWa 3)
  size: number,
  // Everyone who can be picked
  ids: string[],
  // Those with a build in the save: only they come along with the main DPS
  saved: string[],
  member: (id: string) => TeamMemberInfo,
  // Their card on the characters page
  card: (id: string) => ReactNode,
  // Their rank, weapon and worn set, to sync
  rosterOf: (id: string) => TeammateRoster | undefined,
  // The game's character picker, as a window
  picker: (props: { value: string, onChange: (id: string) => void, onClose: () => void }) => ReactNode,
  // Full art with a see-through background for the cut-in, when it isn't the member's art
  loadCutOut?: (id: string) => Promise<string | undefined>,
}) {
  const store = teamsStore(game)
  const teams = store((s) => s.teams)
  const working = store((s) => s.working)
  const modes = scoringStore(game)((s) => s.modes)
  const views = scoringStore(game)((s) => s.views)
  const custom = scoringStore(game)((s) => s.overrides.byCharacter)
  const interactions = useSlotInteractions()
  const { activeAction: shooting, trigger: shoot } = useScreenshotAction(GRID_ID, GRID_SIZE, ScreenshotLayout.TILED)

  const known = useMemo(() => new Set(ids), [ids])
  const toSlots = (members: TeamSlots) => slotsOf(members, size, (id) => known.has(id))
  const slots = toSlots(working.slots)
  const members = membersOf(slots)
  const full = members.length === size
  const synced = full ? working.synced : undefined
  const { setWorking } = store.getState()
  // The saved team on screen: the one picked last when several are the same
  const same = teams.filter((team) => sameSlots(team.members, slots) && JSON.stringify(team.synced) === JSON.stringify(synced))
  const active = same.find((team) => team.id === working.savedId) ?? (same.length === 1 ? same[0] : undefined)

  // Who comes along with the main DPS: the team of their Custom scoring setup, when they score with it
  function bringsAlong(id: string): string[] {
    const own = modes[id] === 'custom' ? custom[id]?.teammates : undefined
    return Array.isArray(own) ? (own as string[]).filter((mate) => known.has(mate) && saved.includes(mate)) : []
  }

  // Any other team is no longer the one that was synced
  const setSlot = (index: number, id: string | null) => setWorking({ slots: withSlot(slots, index, id, bringsAlong), name: working.name })

  // On the cut-in: the saved team's name, or one typed for a team that isn't saved yet
  const title = members.length > 0 ? active?.name ?? working.name : undefined

  function rename(name: string) {
    if (!active) setWorking({ ...working, name: name || undefined })
    // A saved team keeps its name when the box is emptied
    else if (name) store.getState().save({ ...active, name })
  }

  function save() {
    const team = { id: `team-${Date.now()}`, name: working.name ?? `Team ${teams.length + 1}`, members: slots, ...(synced ? { synced } : {}) }
    store.getState().save(team)
    setWorking({ slots, synced, savedId: team.id })
  }

  function load(team: SavedTeamEntry) {
    const loaded = toSlots(team.members)
    setWorking({ slots: loaded, synced: sameSlots(loaded, team.members) ? team.synced : undefined, savedId: team.id })
  }

  // Changes the saved team on screen too
  function sync() {
    const snapshot: TeammateOverrides = {}
    for (const id of members) {
      const roster = rosterOf(id)
      if (!roster?.weaponId) {
        Message.error(`${member(id).name} has no weapon selected`)
        return
      }
      snapshot[id] = { rank: roster.rank, weaponId: roster.weaponId, refinement: roster.refinement, fourPiece: roster.fourPiece ?? NO_SET }
    }
    if (active) store.getState().save({ ...active, synced: snapshot })
    setWorking({ slots, synced: snapshot, savedId: active?.id, name: working.name })
  }

  const busy = shooting !== null

  return (
    <>
      <div className={classes.columns}>
        <aside className={sidebar.panel}>
          <SavedTeamsActions
            canSyncBenchmarks={full}
            hasSyncedBenchmarks={synced !== undefined}
            hasTeam={members.length > 0}
            activeScreenshotAction={shooting}
            onSyncBenchmarks={sync}
            onClear={() => setWorking({ slots: [] })}
            onScreenshot={(action) => shoot(action, 'Team')}
          />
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
                onLoad={load}
                onDelete={(team) => store.getState().remove(team.id)}
                onRename={(team, name) => store.getState().save({ ...team, name })}
                onMove={(from, to) => store.getState().move(from, to)}
              />
            </div>
          </div>
        </aside>

        <div className={classes.scroller}>
          <div className={layout.gridMat}>
            <TeamGrid
              slots={slots}
              synced={synced}
              card={card}
              summary={size < COLUMNS * 2
                && (
                  <TeamCutIn
                    title={title}
                    members={slots.map((id) => (id === null ? null : cutInMember(id, member(id))))}
                    loadArt={loadCutOut}
                  />
                )}
              summaryControls={members.length > 0 && <TeamNameEditor key={active?.id} name={title} scale={DISPLAY_SCALE} onRename={rename} />}
              interactions={interactions}
              locked={busy}
              scoringOf={(id) => slotScoringOf(views[id] ?? 'benchmark', modes[id] ?? 'default')}
              onScoring={(id, { view, mode }) => {
                const { setMode, setView } = scoringStore(game).getState()
                if (mode) setMode(id, mode)
                setView(id, view)
              }}
              onReorder={(order) => setWorking({ ...working, slots: reordered(slots, order) })}
              onRemove={(index) => setSlot(index, null)}
            />
          </div>
        </div>
      </div>

      {interactions.pickerSlot !== null && picker({
        value: slots[interactions.pickerSlot] ?? '',
        onChange: (id) => setSlot(interactions.pickerSlot!, id),
        onClose: () => interactions.setPickerSlot(null),
      })}
    </>
  )
}

const cutInMember = (id: string, { name, art, color = '#4f6bd8', face = [0.5, 0.25, 0.25] }: TeamMemberInfo) => ({ id, name, art, color, face })

function TeamGrid({ slots, synced, card, summary, summaryControls, interactions, locked, scoringOf, onScoring, onReorder, onRemove }: {
  slots: TeamSlots,
  synced?: TeammateOverrides,
  card: (id: string) => ReactNode,
  summary: ReactNode,
  // Over the summary, not in the screenshot
  summaryControls: ReactNode,
  interactions: SlotInteractions,
  locked: boolean,
  scoringOf: (id: string) => SlotScoring,
  onScoring: (id: string, choice: CardChoice) => void,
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
                  ? <MemberCard teammates={membersOf(slots).filter((mate) => mate !== id)} synced={synced}>{card(id)}</MemberCard>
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
                  onScoringChange={(value) => id && onScoring(id, CHOICES[value] ?? CHOICES[0])}
                  onRemove={() => onRemove(index)}
                />
              </DragCell>
            ))}
            {summary && <div className={gridStyles.overlayCell}>{summaryControls}</div>}
          </div>
        )}
      </div>
    </DndContext>
  )
}

function MemberCard({ teammates, synced, children }: { teammates: string[], synced?: TeammateOverrides, children: ReactNode }) {
  const key = teammates.join()
  const value = useMemo<TeamCard>(() => (synced ? { synced: { teammates: key.split(','), overrides: synced } } : {}), [key, synced])
  return <TeamCardContext value={value}>{children}</TeamCardContext>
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
