import { formatNumber } from 'lib/games/shared/format'
import { readImportChoice } from 'lib/games/shared/importChoice'
import type { ImportMode } from 'lib/games/shared/storage'
import { loadZzzGameData } from 'lib/games/zzz/data/enkaGameData'
import type { FetchResult } from 'lib/games/zzz/importer/enkaClient'
import { parseZod } from 'lib/games/zzz/importer/zodParser'
import { useZzzStore } from 'lib/games/zzz/state/zzzStore'

// Converts a ZOD file and saves it. Returns a one-line summary
export async function importZodFile(data: unknown, mode: ImportMode): Promise<FetchResult<string>> {
  // Most agents and W-Engines come from Enka's data; without it they would all count as unknown
  if (!await loadZzzGameData()) return { ok: false, reason: 'The agent list couldn\'t be loaded, check your connection and import the file again' }

  const { discs, builds, importParsed } = useZzzStore.getState()
  const parsed = parseZod(data, { discs, builds })
  // A file with discs but no agents keeps the saved builds, with the discs the file still has
  const found = new Set(parsed.discs.map((disc) => disc.id))
  const kept = builds.map((b) => ({ ...b, discIds: Object.fromEntries(Object.entries(b.discIds).filter(([, id]) => id && found.has(id))) }))
  const agents = parsed.builds.length === 0 && parsed.discs.length > 0 && mode === 'replace' ? kept : parsed.builds
  importParsed({ ...parsed, builds: agents }, mode, readImportChoice('zzz'))
  if (parsed.discs.length === 0 && parsed.builds.length === 0) {
    return { ok: false, reason: parsed.warnings[0]?.message ?? 'The ZOD file has no discs or agents' }
  }
  const worn = parsed.discs.filter((disc) => disc.equippedBy).length
  return {
    ok: true,
    data: `Read ${formatNumber(parsed.discs.length)} discs (${formatNumber(worn)} equipped) and ${parsed.builds.length} agents${
      parsed.source ? ` from ${parsed.source}` : ''
    }`,
  }
}
