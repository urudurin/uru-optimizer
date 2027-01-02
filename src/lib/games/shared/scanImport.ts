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

// Finds the saved piece each imported one is, when its id isn't in the save: the same contents, or the same piece levelled since
// (after HSR's findRelicMatch). baseOf: what never changes (set, slot, main stat...). growth: how many substat rolls the saved
// one would have gained, undefined when it can't have become the imported one. Each saved piece is used once, the one needing
// the fewest rolls first. Returns imported id -> saved id
export function savedIdsOf<T extends { id: string }>(
  incoming: T[],
  saved: T[],
  baseOf: (piece: T) => string,
  growth: (saved: T, imported: T) => number | undefined,
): Map<string, string> {
  const incomingIds = new Set(incoming.map((piece) => piece.id))
  const savedIds = new Set(saved.map((piece) => piece.id))
  const byBase = new Map<string, T[]>()
  for (const piece of saved) {
    if (!incomingIds.has(piece.id)) byBase.set(baseOf(piece), [...(byBase.get(baseOf(piece)) ?? []), piece])
  }
  const pairs = incoming.flatMap((piece) =>
    savedIds.has(piece.id) ? [] : (byBase.get(baseOf(piece)) ?? []).flatMap((old) => {
      const rolls = growth(old, piece)
      return rolls === undefined ? [] : [{ from: piece.id, to: old.id, rolls }]
    })
  ).sort((a, b) => a.rolls - b.rolls)
  const ids = new Map<string, string>()
  const used = new Set<string>()
  for (const { from, to } of pairs) {
    if (ids.has(from) || used.has(to)) continue
    ids.set(from, to)
    used.add(to)
  }
  return ids
}

export function listNames(names: Iterable<string>): string {
  return [...new Set(names)].sort((a, b) => a.localeCompare(b)).join(', ')
}
