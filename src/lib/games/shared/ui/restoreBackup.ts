import {
  type BackupKind,
  backupKindOf,
  restoreBackupSettings,
} from 'lib/games/shared/backup'
import { saveStatus } from 'lib/games/shared/storage'
import { confirmAction } from 'lib/games/shared/ui/confirm'

export type RestoreOutcome = { ok: boolean, text: string }

// Restores a backup file the same way in every game: the save becomes exactly what the backup has, with its settings, after
// asking when there is something to lose. Undefined when the text isn't this game's backup
export async function restoreBackup<Data>({ game, kind, version, text, hasData, read, replaceAll, describe, afterSettings }: {
  game: string,
  kind: BackupKind,
  version: number,
  text: string,
  hasData: boolean,
  read: (text: string) => Data | undefined,
  replaceAll: (data: Data) => void,
  // "12 characters and 300 artifacts"
  describe: (data: Data) => string,
  // Brings restored settings from an older version up to date
  afterSettings?: () => void,
}): Promise<RestoreOutcome | undefined> {
  if (backupKindOf(text) !== kind) return undefined
  const data = read(text)
  if (!data || saveStatus(text, version) !== 'ok') {
    return { ok: false, text: 'This backup is damaged or from a newer version of the site. Nothing was changed' }
  }
  const question = `This replaces everything you have saved for this game with the backup: ${
    describe(data)
  }. Save a backup first if you want to keep what is here.`
  if (hasData && !await confirmAction('Restore a backup', question, { danger: true, confirmLabel: 'Restore' })) {
    return { ok: false, text: 'Nothing was changed' }
  }
  replaceAll(data)
  const settings = restoreBackupSettings(game, text)
  if (settings) afterSettings?.()
  return { ok: true, text: `Restored a backup with ${describe(data)}${settings ? ' and your optimizer settings' : ''}` }
}
