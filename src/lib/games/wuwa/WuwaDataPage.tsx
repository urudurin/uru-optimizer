import {
  Button,
  FileInput,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
} from '@mantine/core'
import {
  IconDownload,
  IconFileImport,
} from '@tabler/icons-react'
import {
  backupFileName,
  backupSettings,
  downloadTextFile,
  recordBackup,
} from 'lib/games/shared/backup'
import { formatNumber } from 'lib/games/shared/format'
import { readImportChoice } from 'lib/games/shared/importChoice'
import { todayString } from 'lib/games/shared/importedPresets'
import type { ImportMode } from 'lib/games/shared/storage'
import { confirmAction } from 'lib/games/shared/ui/confirm'
import {
  Notices,
  PageHeader,
  Panel,
  StatGrid,
} from 'lib/games/shared/ui/GameLayout'
import { ImportChoiceControl } from 'lib/games/shared/ui/ImportChoiceControl'
import { restoreBackup } from 'lib/games/shared/ui/restoreBackup'
import { parseWuwaUserDataJson } from 'lib/games/wuwa/importer/userDataParser'
import {
  isWutheringToolsScan,
  parseWutheringToolsScan,
} from 'lib/games/wuwa/importer/wutheringToolsScan'
import { renameOldWuwaLines } from 'lib/games/wuwa/state/migrations'
import {
  createWuwaBackup,
  readWuwaBackup,
  WUWA_BACKUP_KIND,
  WUWA_STATE_VERSION,
} from 'lib/games/wuwa/state/wuwaState'
import { useWuwaStore } from 'lib/games/wuwa/state/wuwaStore'
import { Message } from 'lib/interactions/message'
import { useState } from 'react'

// The file's JSON, or undefined. Never throws
function readJson(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return undefined
  }
}

export function WuwaDataPage({ onSetup }: { onSetup: () => void }) {
  const echoes = useWuwaStore((s) => s.echoes)
  const characters = useWuwaStore((s) => s.characters)
  const teams = useWuwaStore((s) => s.teams)
  const priority = useWuwaStore((s) => s.priority)
  const warnings = useWuwaStore((s) => s.lastWarnings)
  const importParsed = useWuwaStore((s) => s.importParsed)
  const replaceAll = useWuwaStore((s) => s.replaceAll)
  const clear = useWuwaStore((s) => s.clear)
  const [mode, setMode] = useState<ImportMode>('merge')
  const [pasted, setPasted] = useState('')
  const [restored, setRestored] = useState<string | null>(null)

  async function handleFile(file: File | null) {
    if (file) await importText(await file.text())
  }

  function handlePaste() {
    void importText(pasted)
    setPasted('')
  }

  async function importText(text: string) {
    // A backup saved from this page replaces the save, a WaveScan or WutheringTools echo scan is a whole inventory, anything else is read as
    // a WuwaEchoScorer user-data file
    const backup = await restoreBackup({
      game: 'wuwa',
      kind: WUWA_BACKUP_KIND,
      version: WUWA_STATE_VERSION,
      text,
      hasData,
      read: readWuwaBackup,
      replaceAll,
      describe: (data) => `${data.echoes.length} echoes and ${data.characters.length} Resonators`,
      afterSettings: renameOldWuwaLines,
    })
    const json = backup ? undefined : readJson(text)
    if (backup) {
      setRestored(backup.text)
    } else if (isWutheringToolsScan(json)) {
      const parsed = parseWutheringToolsScan(json, { echoes, characters, teams, priority }, mode)
      importParsed(parsed, mode, readImportChoice('wuwa'))
      const scanned = new Set(parsed.echoes.map((echo) => echo.id))
      const wearers = parsed.characters.filter((c) => c.echoIds.some((id) => id && scanned.has(id))).length
      setRestored(
        parsed.echoes.length > 0
          ? `Echoes read: ${formatNumber(parsed.echoes.length)}. Resonators wearing them: ${formatNumber(wearers)}`
          : null,
      )
    } else {
      importParsed(parseWuwaUserDataJson(text), mode, readImportChoice('wuwa'))
      setRestored(null)
    }
  }

  function handleSave() {
    const savedAt = todayString(new Date())
    downloadTextFile(backupFileName('wuwa', savedAt), createWuwaBackup({ echoes, characters, teams, priority }, savedAt, backupSettings('wuwa')))
    Message.success('Saved a backup')
    recordBackup('wuwa', savedAt)
  }

  async function handleClear() {
    if (!await confirmAction('Clear data', 'Remove all stored WuWa echoes and Resonators from this browser?', { danger: true, confirmLabel: 'Clear data' })) {
      return
    }
    clear()
    Message.success('Cleared data')
  }

  const hasData = echoes.length > 0 || characters.length > 0
  const unarmed = characters.filter((c) => !c.weaponId).length

  return (
    <Stack gap='lg'>
      <PageHeader
        title='Import / Save'
        description='Your echoes and Resonators are kept in this browser only. Nothing is uploaded. Save a backup to keep a copy or move them to another browser.'
      />

      <SimpleGrid cols={{ base: 1, md: 2, xl: 3 }} spacing='lg'>
        <ImportChoiceControl game='wuwa' gearNoun='Echoes' characterNoun='Resonators' />

        <Panel
          title='Import'
          description='An echo scan from WaveScan or the WutheringTools scanner, the user-data file exported from WuwaEchoScorer, or a backup saved here. A backup replaces everything.'
        >
          <Stack gap='sm'>
            <FileInput
              size='sm'
              leftSection={<IconFileImport size={16} />}
              placeholder='Choose a .json file'
              accept='application/json,.json'
              clearable
              onChange={handleFile}
            />
            <Textarea
              size='sm'
              label='Or paste a scan'
              description='In WaveScan, press "Copy scan only" on the Review screen and paste it here.'
              placeholder='{"format":"WutheringToolsScan", ...}'
              rows={3}
              value={pasted}
              onChange={(event) => setPasted(event.currentTarget.value)}
            />
            <SegmentedControl
              value={mode}
              onChange={(value) => setMode(value === 'replace' ? 'replace' : 'merge')}
              data={[
                { value: 'merge', label: 'Merge with what is here' },
                { value: 'replace', label: 'Replace everything' },
              ]}
            />
            {pasted.trim() && <Button leftSection={<IconFileImport size={16} />} onClick={handlePaste}>Import pasted scan</Button>}
            <Text size='xs' c='dimmed'>
              Echoes that break a game rule are skipped and listed below, so stats never use impossible gear. For a new scan pick Replace, so echoes you
              levelled or recycled since aren't left behind; Resonators keep their weapon, level and Sequence either way.
            </Text>
            {restored && <Text size='xs' c='teal'>{restored}</Text>}
          </Stack>
        </Panel>

        <Panel title='Save a backup' description='Downloads your echoes and Resonators as a .json file. Import it here to restore them.'>
          <Stack gap='sm'>
            <Button leftSection={<IconDownload size={16} />} onClick={handleSave} disabled={!hasData}>
              Save a backup
            </Button>
            <Text size='xs' c='dimmed'>{hasData ? `${echoes.length} echoes and ${characters.length} Resonators.` : 'Nothing to save yet.'}</Text>
          </Stack>
        </Panel>

        <Panel
          title='In this browser'
          actions={hasData ? <Button size='xs' variant='subtle' color='red' onClick={handleClear}>Clear data</Button> : undefined}
        >
          <StatGrid
            stats={[
              { key: 'echoes', label: 'Echoes', value: formatNumber(echoes.length) },
              { key: 'characters', label: 'Resonators', value: formatNumber(characters.length) },
            ]}
          />
          {unarmed > 0 && (
            <Stack gap={6} mt='sm'>
              <Text size='xs' c='dimmed'>
                {`${unarmed} ${unarmed === 1 ? 'Resonator has' : 'Resonators have'} no weapon, so they get no DPS or support score yet.`}
              </Text>
              <Button size='xs' variant='default' onClick={onSetup}>Quick setup</Button>
            </Stack>
          )}
        </Panel>
      </SimpleGrid>

      <Notices title={`${warnings.length} note${warnings.length === 1 ? '' : 's'} from the last import`} messages={warnings} max={8} />
    </Stack>
  )
}
