import { Alert } from '@mantine/core'
import { IconAlertTriangle } from '@tabler/icons-react'
import { loadZzzGameData } from 'lib/games/zzz/data/enkaGameData'
import {
  useEffect,
  useState,
} from 'react'

// Shown when Enka's game data has a stat this app doesn't read, usually after a game update: those agents' numbers would be
// wrong without anything else saying so
export function UnreadStatsNotice() {
  const [unread, setUnread] = useState<string[]>([])
  useEffect(() => {
    let live = true
    void loadZzzGameData().then((result) => {
      if (live && result) setUnread(result.unread)
    })
    return () => {
      live = false
    }
  }, [])
  if (unread.length === 0) return null
  return (
    <Alert color='yellow' variant='light' mb='md' icon={<IconAlertTriangle size={18} />} title='Some stats are missing from the numbers here'>
      The game data has stats this app doesn&apos;t know yet, so these may be off:{' '}
      {unread.join(', ')}. The numbers are Enka&apos;s stat ids, needed to add them.
    </Alert>
  )
}
