import {
  closestCenter,
  DndContext,
  type DragEndEvent,
} from '@dnd-kit/core'
import { restrictToVerticalAxis } from '@dnd-kit/modifiers'
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  ActionIcon,
  TextInput,
  Tooltip,
  UnstyledButton,
} from '@mantine/core'
import {
  IconPencil,
  IconTrash,
} from '@tabler/icons-react'
import type { SavedTeamEntry } from 'lib/games/shared/savedTeams'
import classes from 'lib/games/shared/ui/TeamsView.module.css'
import {
  POINTER_DRAG_ACCESSIBILITY,
  usePointerDragSensors,
} from 'lib/tabs/tabTeamShowcase/pointerDragSensors'
import styles from 'lib/tabs/tabTeamShowcase/savedTeams/SavedTeamsList.module.css'
import { OVERLAY_SCROLLBAR_OPTIONS } from 'lib/ui/selectors/selectConstants'
import { OverlayScrollbarsComponent } from 'overlayscrollbars-react'
import {
  useRef,
  useState,
} from 'react'

// The Team Showcase tab's gallery, after HSR's (lib/tabs/tabTeamShowcase/savedTeams/SavedTeamsList.tsx, whose styles it uses): click a
// team to show it, drag to reorder, rename and delete

const DRAG_MODIFIERS = [restrictToVerticalAxis]

type TileProps = {
  team: SavedTeamEntry,
  size: number,
  active: boolean,
  art: (id: string) => string | undefined,
  onLoad: () => void,
  onDelete: () => void,
  onRename: (name: string) => void,
}

export function SavedTeamsGallery({ teams, activeId, size, art, onLoad, onDelete, onRename, onMove }: {
  teams: SavedTeamEntry[],
  activeId?: string,
  size: number,
  art: (id: string) => string | undefined,
  onLoad: (team: SavedTeamEntry) => void,
  onDelete: (team: SavedTeamEntry) => void,
  onRename: (team: SavedTeamEntry, name: string) => void,
  onMove: (from: number, to: number) => void,
}) {
  const sensors = usePointerDragSensors()
  // The click that ends a drag isn't one on the team
  const dragged = useRef(false)
  const release = () => window.setTimeout(() => (dragged.current = false), 0)

  function drop({ active, over }: DragEndEvent) {
    release()
    if (!over || active.id === over.id) return
    onMove(teams.findIndex((team) => team.id === active.id), teams.findIndex((team) => team.id === over.id))
  }

  return (
    <OverlayScrollbarsComponent className={styles.scroll} options={OVERLAY_SCROLLBAR_OPTIONS} defer>
      {teams.length === 0
        ? <div className={styles.empty}>No saved teams yet</div>
        : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={DRAG_MODIFIERS}
            accessibility={POINTER_DRAG_ACCESSIBILITY}
            onDragStart={() => {
              dragged.current = true
            }}
            onDragEnd={drop}
            onDragCancel={release}
          >
            <SortableContext items={teams.map((team) => team.id)} strategy={verticalListSortingStrategy}>
              {teams.map((team) => (
                <Tile
                  key={team.id}
                  team={team}
                  size={size}
                  active={team.id === activeId}
                  art={art}
                  onLoad={() => !dragged.current && onLoad(team)}
                  onDelete={() => onDelete(team)}
                  onRename={(name) => onRename(team, name)}
                />
              ))}
            </SortableContext>
          </DndContext>
        )}
    </OverlayScrollbarsComponent>
  )
}

function Tile({ team, size, active, art, onLoad, onDelete, onRename }: TileProps) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: team.id })
  // The name being typed; undefined while not renaming
  const [draft, setDraft] = useState<string>()

  function commit() {
    const name = draft?.trim()
    setDraft(undefined)
    if (name && name !== team.name) onRename(name)
  }

  return (
    <div
      ref={setNodeRef}
      className={styles.tile}
      data-active={active}
      data-dragging={isDragging}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <UnstyledButton className={styles.cover} aria-label={team.name} aria-current={active || undefined} onClick={onLoad} {...listeners}>
        <span className={styles.mosaic} style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
          {Array.from({ length: size }, (_, slot) => {
            const image = team.members[slot] && art(team.members[slot])
            return (
              <span key={slot} className={styles.cell}>
                {image && <img className={classes.galleryArt} src={image} alt='' draggable={false} loading='lazy' />}
              </span>
            )
          })}
        </span>
        {draft === undefined && (
          <>
            <span className={styles.scrim} />
            <span className={styles.name} title={team.name}>{team.name}</span>
          </>
        )}
      </UnstyledButton>
      {draft === undefined
        ? (
          <div className={styles.tools}>
            <Tooltip label='Rename'>
              <ActionIcon className={styles.toolButton} variant='default' size='sm' aria-label={`Rename ${team.name}`} onClick={() => setDraft(team.name)}>
                <IconPencil size={14} />
              </ActionIcon>
            </Tooltip>
            <Tooltip label='Delete team'>
              <ActionIcon className={styles.toolButton} variant='default' size='sm' aria-label={`Delete ${team.name}`} onClick={onDelete}>
                <IconTrash size={14} />
              </ActionIcon>
            </Tooltip>
          </div>
        )
        : (
          <div className={styles.editor}>
            <TextInput
              size='xs'
              autoFocus
              aria-label='Team name'
              value={draft}
              onChange={(event) => setDraft(event.currentTarget.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commit()
                if (event.key === 'Escape') setDraft(undefined)
              }}
            />
          </div>
        )}
    </div>
  )
}
