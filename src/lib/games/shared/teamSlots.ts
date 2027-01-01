// The Teams page's working team, after HSR's Team Showcase (lib/tabs/tabTeamShowcase/teamShowcaseModel.ts): one slot per
// member, empty ones kept in place. Saved teams (shared/savedTeams.ts) keep the members only.

export type TeamSlots = (string | null)[]

export const emptySlots = (size: number): TeamSlots => Array.from({ length: size }, () => null)

// A saved team's members in their slots. Members this game doesn't know (any more) and repeats are left out
export function slotsOf(members: string[], size: number, known: (id: string) => boolean): TeamSlots {
  const kept = [...new Set(members)].filter(known).slice(0, size)
  return emptySlots(size).map((_, index) => kept[index] ?? null)
}

export const membersOf = (slots: TeamSlots): string[] => slots.filter((id): id is string => id !== null)

// Puts someone in a slot (null empties it), leaving any other slot they were in. The first pick of an empty team brings the
// teammates of that character's scoring setup, as HSR's does
export function withSlot(slots: TeamSlots, index: number, id: string | null, teammatesOf: (id: string) => string[]): TeamSlots {
  const next = slots.map((current, i) => (i === index ? id : current === id ? null : current))
  if (id === null || index !== 0 || membersOf(slots).length > 0) return next
  const mates = [...new Set(teammatesOf(id))].filter((mate) => mate !== id)
  return next.map((current) => current ?? mates.shift() ?? null)
}

export const reordered = (slots: TeamSlots, order: number[]): TeamSlots => slots.map((_, position) => slots[order[position]] ?? null)

export const sameMembers = (a: string[], b: string[]) => a.length === b.length && a.every((id, index) => id === b[index])
