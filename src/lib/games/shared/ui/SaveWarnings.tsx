import {
  Alert,
  Button,
  Group,
  Text,
} from '@mantine/core'
import { IconAlertTriangle } from '@tabler/icons-react'
import {
  downloadTextFile,
} from 'lib/games/shared/backup'
import {
  forgetKeptSave,
  useSaveHealth,
} from 'lib/games/shared/saveHealth'
import {
  readStorage,
  removeStorage,
} from 'lib/games/shared/storage'
import { confirmAction } from 'lib/games/shared/ui/confirm'

// Above every page while something is wrong with saving (shared/saveHealth.ts)
export function SaveWarnings({ game }: { game: string }) {
  const failing = useSaveHealth((s) => s.failed.length > 0)
  const allKept = useSaveHealth((s) => s.kept)

  async function remove(key: string) {
    if (!await confirmAction('Remove the old save', 'Delete the kept copy from this browser? Download it first if you still need it.', { danger: true })) return
    removeStorage(key)
    forgetKeptSave(key)
  }

  return (
    <>
      {failing && (
        <Alert color='red' variant='light' icon={<IconAlertTriangle size={18} />} title='Your changes aren&apos;t being saved' mb='md'>
          <Text size='sm'>
            This browser&apos;s storage is full or blocked, so your latest changes will be gone after a reload. Save a backup on the Import / Save page now.
          </Text>
        </Alert>
      )}
      {allKept.filter((save) => save.game === game).map(({ key }) => (
        <Alert key={key} color='yellow' variant='light' icon={<IconAlertTriangle size={18} />} title='An older save couldn&apos;t be read' mb='md'>
          <Group justify='space-between' gap='sm'>
            <Text size='sm'>It is damaged or from a newer version of the site. A copy is kept in this browser.</Text>
            <Group gap='xs'>
              <Button
                size='xs'
                variant='light'
                onClick={() =>
                  downloadTextFile(`${key}.json`, readStorage(key) ?? '')}
              >
                Download
              </Button>
              <Button
                size='xs'
                variant='subtle'
                color='gray'
                onClick={() =>
                  void remove(key)}
              >
                Remove
              </Button>
            </Group>
          </Group>
        </Alert>
      ))}
    </>
  )
}
