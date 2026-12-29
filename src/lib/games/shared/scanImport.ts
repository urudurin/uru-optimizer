// Shared by the inventory file imports (zzz/importer/zodParser.ts, wuwa/importer/wutheringToolsScan.ts)

// "Phaethon's Melody", "PhaethonsMelody" and "phaethons-melody" are the same name
export function nameKey(name: string): string {
  return name.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '')
}

// Ids by name and by id, both as nameKey
export function nameIndex(entries: Record<string, { name: string }>): Map<string, string> {
  return new Map(Object.entries(entries).flatMap(([id, entry]) => [[nameKey(id), id], [nameKey(entry.name), id]]))
}

// Gives a file's pieces the ids they already have in the save, so importing again (or after another importer) doesn't add
// them twice and saved builds keep working. Pieces are the same when their id is, or when everything contentOf lists is;
// each saved piece is used once, since two pieces can have the same contents
export function keepSavedIds<T extends { id: string }>(incoming: T[], saved: T[], contentOf: (piece: T) => string): T[] {
  const incomingIds = new Set(incoming.map((piece) => piece.id))
  const savedIds = new Set(saved.map((piece) => piece.id))
  const free = new Map<string, string[]>()
  for (const piece of saved) {
    if (incomingIds.has(piece.id)) continue
    const content = contentOf(piece)
    const ids = free.get(content)
    if (ids) ids.push(piece.id)
    else free.set(content, [piece.id])
  }
  return incoming.map((piece) => {
    if (savedIds.has(piece.id)) return piece
    const id = free.get(contentOf(piece))?.shift()
    return id === undefined ? piece : { ...piece, id }
  })
}

export function listNames(names: Iterable<string>): string {
  return [...new Set(names)].sort((a, b) => a.localeCompare(b)).join(', ')
}
