// Who wears what after an import, the same for every game (shared/gearStore.ts runs it on each one), after the clean-up HSR
// ends its imports with (lib/services/persistenceService.ts): a piece is on one character, and only pieces that exist are worn.

// The owner of each worn piece. Claims come in order of who wins: the import's characters before the saved ones it doesn't have
export function claimGear(claims: { owner: string, ids: (string | null | undefined)[] }[], exists: (id: string) => boolean): Map<string, string> {
  const owners = new Map<string, string>()
  for (const { owner, ids } of claims) {
    for (const id of ids) if (id && exists(id) && !owners.has(id)) owners.set(id, owner)
  }
  return owners
}

type WornPiece = { id: string, slot: string | number, equippedBy?: string }
type Slots = Partial<Record<string | number, string>>
// spare: another saved build of someone already in the list (ZZZ). It keeps every piece that still exists, since it isn't worn now
export type SavedLoadout = { owner: string, slots: Slots, spare?: boolean }

// For games whose pieces also say who wears them (Genshin, ZZZ). stated: pieces whose equippedBy the import just gave, believed
// when that character has nothing in the slot; otherwise a saved character wears exactly their loadout. Someone the save doesn't
// have keeps what the source says they wear
export function settleGear<P extends WornPiece>(pieces: P[], loadouts: SavedLoadout[], stated: ReadonlySet<string>): { pieces: P[], slots: Slots[] } {
  const existing = new Set(pieces.map((piece) => piece.id))
  const worn = loadouts.filter((loadout) => !loadout.spare)
  const owners = claimGear(
    [...worn, ...loadouts.filter((loadout) => loadout.spare)].map(({ owner, slots }) => ({ owner, ids: Object.values(slots) })),
    (id) => existing.has(id),
  )
  const slots = loadouts.map(({ owner, slots, spare }) => {
    const kept = Object.entries(slots).filter(([, id]) => id && existing.has(id) && (spare || owners.get(id) === owner))
    return kept.length === Object.keys(slots).length ? slots : Object.fromEntries(kept)
  })
  const wornSlots = new Map(loadouts.flatMap((loadout, i) => (loadout.spare ? [] : [[loadout.owner, slots[i]] as const])))

  const settled = pieces.map((piece) => {
    const theirs = piece.equippedBy === undefined ? undefined : wornSlots.get(piece.equippedBy)
    const believed = theirs === undefined || (stated.has(piece.id) && !theirs[piece.slot])
    const owner = owners.get(piece.id) ?? (believed ? piece.equippedBy : undefined)
    if (owner === piece.equippedBy) return piece
    const { equippedBy: _, ...rest } = piece
    return (owner ? { ...rest, equippedBy: owner } : rest) as P
  })
  return { pieces: settled, slots }
}
