import {
  Badge,
  Group,
  Text,
} from '@mantine/core'
import gear from 'lib/games/shared/ui/GearCard.module.css'
import { useState } from 'react'

const ICON_SIZE = 50

// The top of a gear card, after HSR's relic cards (tabRelics/RelicPreview.tsx): the set's icon with its name on hover, the
// level and the slot in one row. Without an icon (not loaded yet, or its image failed) the name is written out instead
export function GearHeader({ icon, name, slot, level }: { icon?: string, name: string, slot: string, level: string }) {
  // The address that failed, so another piece's icon in the same card is tried again
  const [failed, setFailed] = useState<string>()
  const shown = icon !== undefined && icon !== failed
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
    </>
  )
}
