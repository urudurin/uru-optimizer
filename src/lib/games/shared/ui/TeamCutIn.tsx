import { IconPencil } from '@tabler/icons-react'
import {
  cardTotalW,
  parentH,
} from 'lib/constants/constantsUi'
import classes from 'lib/games/shared/ui/TeamCutIn.module.css'
import {
  type CSSProperties,
  useEffect,
  useState,
} from 'react'

// The fourth place of a three-member team: a comic "cut-in" of the members, close up in slanted panels in their element's
// colour, with the team's name on a slash at the bottom. The look is our own take on the cut-ins of stylish action RPGs,
// nothing of theirs is used. The first slot gets the big panel. It's in the team's screenshot too, so only plain images,
// gradients and clip paths (lib/utils/screenshotUtils.ts)

// The middle of the face (x, y) and the width of the head, as shares of the picture's width
export type Face = [x: number, y: number, head: number]

export type CutInMember = {
  id: string,
  name: string,
  color: string,
  // Full art with a see-through background
  art?: string,
  face: Face,
}

type Point = [x: number, y: number]
type Panel = {
  // Corners, the middle of the face and the width of the head, in percent of the tile (the head: of its width)
  corners: Point[],
  face: Point,
  head: number,
  // Where the name tag starts, its tilt in degrees
  tag: CSSProperties,
  tilt: number,
}

const PANELS: Panel[] = [
  { corners: [[0, 0], [57, 0], [44, 100], [0, 100]], face: [25, 42], head: 35, tag: { left: '3%', top: '4%' }, tilt: -4 },
  { corners: [[58.6, 0], [100, 0], [100, 43], [52.6, 53]], face: [79, 26], head: 23, tag: { right: '2.5%', top: '33.5%' }, tilt: -9 },
  { corners: [[52.2, 55.6], [100, 45.6], [100, 100], [45.8, 100]], face: [74, 71.5], head: 23, tag: { right: '2.5%', top: '50%' }, tilt: -9 },
]

const polygon = (corners: Point[]) => `polygon(${corners.map(([x, y]) => `${x}% ${y}%`).join(', ')})`

// loadArt: for games whose cut-out art is looked up one character at a time (WuWa)
export function TeamCutIn({ title, members, loadArt }: {
  // The team's name, if it has one
  title?: string,
  // By slot, with the empty ones
  members: (CutInMember | null)[],
  loadArt?: (id: string) => Promise<string | undefined>,
}) {
  // Teammates of one element get shades of its colour
  const shade = (index: number) => members.slice(0, index).filter((other) => other?.color === members[index]?.color).length
  return (
    <div className={classes.tile} style={{ height: parentH }}>
      {PANELS.map((panel, index) => {
        const member = members[index]
        return (
          <div
            key={index}
            className={classes.panel}
            style={{
              'clipPath': polygon(panel.corners),
              '--cut-color': member ? `color-mix(in srgb, ${member.color} ${100 - shade(index) * 24}%, #10131f)` : '#232a3f',
              '--cut-x': `${panel.face[0]}%`,
              '--cut-y': `${panel.face[1]}%`,
            } as CSSProperties}
          >
            <div className={classes.rays} />
            <div className={classes.dots} />
            {member && <Portrait key={member.id} member={member} panel={panel} loadArt={loadArt} />}
          </div>
        )
      })}
      <svg className={classes.ink} viewBox={`0 0 ${cardTotalW} ${parentH}`} aria-hidden>
        {PANELS.map((panel, index) => <polygon key={index} points={panel.corners.map(([x, y]) => `${x / 100 * cardTotalW},${y / 100 * parentH}`).join(' ')} />)}
      </svg>
      {members.slice(0, PANELS.length).map((member, index) =>
        member && (
          <div key={member.id} className={classes.tag} style={{ ...PANELS[index].tag, rotate: `${PANELS[index].tilt}deg` }}>
            <span className={classes.tagColor} style={{ background: member.color }} />
            {member.name}
          </div>
        )
      )}
      {title && (
        <div className={classes.slash}>
          <span className={classes.title} style={{ fontSize: titleSize(title) }}>{title}</span>
        </div>
      )}
    </div>
  )
}

// Long names get smaller before they're cut off
const titleSize = (title: string) => Math.max(34, Math.min(96, Math.round(1500 / Math.max(1, title.length))))

// Click the name to change it. On the grid's layer of controls, so it's at the size on screen (scale) and not in pictures
export function TeamNameEditor({ name, scale, onRename }: { name?: string, scale: number, onRename: (name: string) => void }) {
  // The name being typed; undefined while not renaming
  const [draft, setDraft] = useState<string>()

  function commit() {
    if (draft !== undefined && draft.trim() !== (name ?? '')) onRename(draft.trim())
    setDraft(undefined)
  }

  if (draft === undefined) {
    return (
      <button
        type='button'
        className={classes.rename}
        data-empty={!name}
        aria-label={name ? `Rename ${name}` : 'Name this team'}
        onClick={() => setDraft(name ?? '')}
      >
        {!name && 'Name this team'}
        <IconPencil size={18} />
      </button>
    )
  }
  return (
    <input
      className={classes.nameInput}
      style={{ fontSize: titleSize(draft || NAME_HINT) * scale, paddingLeft: 48 * scale }}
      autoFocus
      aria-label='Team name'
      placeholder={NAME_HINT}
      maxLength={40}
      value={draft}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit()
        if (event.key === 'Escape') setDraft(undefined)
      }}
    />
  )
}

const NAME_HINT = 'Team name'

function Portrait({ member, panel, loadArt }: { member: CutInMember, panel: Panel, loadArt?: (id: string) => Promise<string | undefined> }) {
  const [loaded, setLoaded] = useState<string>()
  useEffect(() => {
    let live = true
    void loadArt?.(member.id).then((art) => {
      if (live) setLoaded(art)
    })
    return () => {
      live = false
    }
  }, [member.id, loadArt])
  const art = loadArt ? loaded : member.art
  if (!art) return null
  const [x, y, head] = member.face
  const width = (panel.head / 100 * cardTotalW) / head
  return (
    <img
      src={art}
      alt=''
      draggable={false}
      className={classes.art}
      style={{ width, left: panel.face[0] / 100 * cardTotalW - x * width, top: panel.face[1] / 100 * parentH - y * width }}
    />
  )
}
