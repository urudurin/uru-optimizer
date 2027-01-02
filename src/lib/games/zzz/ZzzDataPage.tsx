import {
  Button,
  FileInput,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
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
import { useZzzGameData } from 'lib/games/zzz/data/enkaGameData'
import { importEnkaZzzProfile } from 'lib/games/zzz/importer/enkaImport'
import { isEnkaZzzResponse } from 'lib/games/zzz/importer/enkaParser'
import { importZodFile } from 'lib/games/zzz/importer/zodImport'
import { isZodFile } from 'lib/games/zzz/importer/zodParser'
import { parseZzzBuildsExportJson } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  createZzzBackup,
  readZzzBackup,
  ZZZ_BACKUP_KIND,
  ZZZ_STATE_VERSION,
} from 'lib/games/zzz/state/zzzState'
import { useZzzStore } from 'lib/games/zzz/state/zzzStore'
import { isSupportedBuild } from 'lib/games/zzz/stats/resolveBuild'
import { ZzzEnkaImportPanel } from 'lib/games/zzz/ZzzEnkaImportPanel'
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

export function ZzzDataPage() {
  const discs = useZzzStore((s) => s.discs)
  const builds = useZzzStore((s) => s.builds)
  useZzzGameData()
  const warnings = useZzzStore((s) => s.lastWarnings)
  const importParsed = useZzzStore((s) => s.importParsed)
  const replaceAll = useZzzStore((s) => s.replaceAll)
  const clear = useZzzStore((s) => s.clear)
  const [mode, setMode] = useState<ImportMode>('merge')
  const [restored, setRestored] = useState<string | null>(null)

  async function handleFile(file: File | null) {
    if (!file) return
    const text = await file.text()
    // A backup saved from this page replaces the save, a saved Enka profile merges in, a ZOD file is a whole inventory, anything
    // else is a builds export
    const backup = await restoreBackup({
      game: 'zzz',
      kind: ZZZ_BACKUP_KIND,
      version: ZZZ_STATE_VERSION,
      text,
      hasData,
      read: readZzzBackup,
      replaceAll,
      describe: (data) => `${data.discs.length} discs and ${data.builds.length} builds`,
    })
    const json = backup ? undefined : readJson(text)
    if (backup) {
      setRestored(backup.text)
    } else if (isEnkaZzzResponse(json) || isZodFile(json)) {
      const outcome = isZodFile(json) ? await importZodFile(json, mode) : await importEnkaZzzProfile(json)
      setRestored(outcome.ok ? outcome.data : outcome.reason)
    } else {
      importParsed(parseZzzBuildsExportJson(text), mode, readImportChoice('zzz'))
      setRestored(null)
    }
  }

  function handleSave() {
    const savedAt = todayString(new Date())
    downloadTextFile(backupFileName('zzz', savedAt), createZzzBackup({ discs, builds }, savedAt, backupSettings('zzz')))
    Message.success('Saved a backup')
    recordBackup('zzz', savedAt)
  }

  async function handleClear() {
    if (!await confirmAction('Clear data', 'Remove all stored ZZZ discs and builds from this browser?', { danger: true, confirmLabel: 'Clear data' })) return
    clear()
    Message.success('Cleared data')
  }

  const supported = builds.filter(isSupportedBuild).length
  const hasData = discs.length > 0 || builds.length > 0

  return (
    <Stack gap='lg'>
      <PageHeader
        title='Import / Save'
        description='Your discs and builds are kept in this browser only. Nothing is uploaded. Save a backup to keep a copy or move them to another browser.'
      />

      <SimpleGrid cols={{ base: 1, md: 2 }} spacing='lg'>
        <ZzzEnkaImportPanel />

        <ImportChoiceControl game='zzz' gearNoun='Discs' characterNoun='agents' />

        <Panel
          title='Import'
          description='A ZOD file (.json) from a scanner or packet capture tool, a builds export from your ZZZ optimizer tool, a saved Enka.Network profile, or a backup saved here. A backup replaces everything.'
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
            <SegmentedControl
              value={mode}
              onChange={(value) => setMode(value === 'replace' ? 'replace' : 'merge')}
              data={[
                { value: 'merge', label: 'Merge with what is here' },
                { value: 'replace', label: 'Replace everything' },
              ]}
            />
            <Text size='xs' c='dimmed'>
              Merge keeps your current discs and updates any that appear in the file again. Replace starts over from the file: pick it for a new ZOD file, so
              discs you levelled or recycled since aren't left behind.
            </Text>
            {restored && <Text size='xs' c='teal'>{restored}</Text>}
          </Stack>
        </Panel>

        <Panel title='Save a backup' description='Downloads your discs and builds as a .json file. Import it here to restore them.'>
          <Stack gap='sm'>
            <Button leftSection={<IconDownload size={16} />} onClick={handleSave} disabled={!hasData}>
              Save a backup
            </Button>
            <Text size='xs' c='dimmed'>
              {hasData ? `${discs.length} discs and ${builds.length} builds. Imported presets aren't included.` : 'Nothing to save yet.'}
            </Text>
          </Stack>
        </Panel>

        <Panel
          title='In this browser'
          actions={hasData ? <Button size='xs' variant='subtle' color='red' onClick={handleClear}>Clear data</Button> : undefined}
        >
          <StatGrid
            stats={[
              { key: 'discs', label: 'Discs', value: formatNumber(discs.length) },
              { key: 'builds', label: 'Saved builds', value: formatNumber(builds.length) },
              { key: 'supported', label: 'Builds with stat data', value: formatNumber(supported) },
            ]}
          />
        </Panel>
      </SimpleGrid>

      <Notices title={`${warnings.length} note${warnings.length === 1 ? '' : 's'} from the last import`} messages={warnings.map((w) => w.message)} max={8} />
    </Stack>
  )
}
