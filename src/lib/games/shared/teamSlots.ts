// The Teams page's working team, after HSR's Team Showcase (lib/tabs/tabTeamShowcase/teamShowcaseModel.ts): one slot per
// member, empty ones kept in place, in saved teams (shared/savedTeams.ts) too.

export type TeamSlots = (string | null)[]

export const emptySlots = (size: number): TeamSlots => Array.from({ length: size }, () => null)

// A team's slots; members this game doesn't know (any more) and repeats leave theirs empty
export function slotsOf(members: TeamSlots, size: number, known: (id: string) => boolean): TeamSlots {
  return emptySlots(size).map((_, index) => {
    const id = members[index] ?? null
    return id !== null && known(id) && members.indexOf(id) === index ? id : null
  })
}

export const membersOf = (slots: TeamSlots): string[] => slots.filter((id): id is string => id !== null)

// Puts someone in a slot (null empties it), leaving any other slot they were in. The main DPS of an empty team brings the
// teammates given for them, as HSR's does
export function withSlot(slots: TeamSlots, index: number, id: string | null, teammatesOf: (id: string) => string[]): TeamSlots {
  const next = slots.map((current, i) => (i === index ? id : current === id ? null : current))
  if (id === null || index !== 0 || membersOf(slots).length > 0) return next
  const mates = [...new Set(teammatesOf(id))].filter((mate) => mate !== id)
  return next.map((current) => current ?? mates.shift() ?? null)
}

export const reordered = (slots: TeamSlots, order: number[]): TeamSlots => slots.map((_, position) => slots[order[position]] ?? null)

export const sameSlots = (a: TeamSlots, b: TeamSlots) =>
  Array.from({ length: Math.max(a.length, b.length) }, (_, index) => (a[index] ?? null) === (b[index] ?? null)).every(Boolean)
