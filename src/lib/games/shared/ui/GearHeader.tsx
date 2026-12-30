import {
  Badge,
  Group,
  Text,
} from '@mantine/core'
import gear from 'lib/games/shared/ui/GearCard.module.css'
import { useState } from 'react'

const ICON_SIZE = 50
const SET_ICON_SIZE = 28

// The top of a gear card, after HSR's relic cards (tabRelics/RelicPreview.tsx): the set's icon with its name on hover, the
// level and the slot in one row. Without an icon (not loaded yet, or its image failed) the name is written out instead
// set: for WuWa, whose icon is the echo's own, so its set gets a second one
export function GearHeader({ icon, name, slot, level, set }: {
  icon?: string,
  name: string,
  slot: string,
  level: string,
  set?: { icon?: string, name: string },
}) {
  // The address that failed, so another piece's icon in the same card is tried again
  const [failed, setFailed] = useState<string>()
  const works = (address: string | undefined) => address !== undefined && address !== failed
  const shown = works(icon) && (!set || works(set.icon))
  const badge = <Badge size='sm' variant='light' radius='sm' style={{ flexShrink: 0 }}>{slot}</Badge>
  const levelText = <Text size='xs' c='dimmed'>{level}</Text>
  if (shown) {
    return (
      <Group justify='space-between' gap={6} wrap='nowrap'>
        <img
          src={icon}
          alt={name}
          title={name}
          width={ICON_SIZE}
          height={ICON_SIZE}
          style={{ objectFit: 'contain', flexShrink: 0 }}
          onError={() => setFailed(icon)}
        />
        {set && (
          <img
            src={set.icon}
            alt={set.name}
            title={set.name}
            width={SET_ICON_SIZE}
            height={SET_ICON_SIZE}
            style={{ objectFit: 'contain', flexShrink: 0 }}
            onError={() => setFailed(set.icon)}
          />
        )}
        {levelText}
        {badge}
      </Group>
    )
  }
  return (
    <>
      <Group justify='space-between' gap={6} wrap='nowrap'>
        {badge}
        {levelText}
      </Group>
      <div className={gear.title} title={name}>{name}</div>
      {set && <div className={gear.subtitle}>{set.name}</div>}
    </>
  )
}
