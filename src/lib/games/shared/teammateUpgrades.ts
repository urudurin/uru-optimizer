// Teammate set upgrades, after HSR's TeammateUpgrades (lib/tabs/tabOptimizer/analysis/TeammateUpgrades.tsx): the picked
// build's rotation damage with one teammate wearing a different squad 4-piece set, through each game's teammate
// overrides (shared/teammateOverrides.ts fourPiece). Each set's best swap, then every swap that changes the damage.

export type TeammateSetTry = {
  teammateId: string,
  teammateName: string,
  // The 4-piece the teammate counts as wearing now (undefined: none)
  from?: string,
  to: string,
  damage: number,
  // The teammate's own damage gained or lost by the swap, where it can be worked out
  own?: number,
}

export type TeammateUpgradeRow = TeammateSetTry & {
  // The build's own damage
  delta: number,
  percent: number,
  // With the teammate's own change: what the swaps are ranked by
  total: number,
}

export type TeammateUpgrades = {
  // The best swap to each set, most damage first
  bySet: TeammateUpgradeRow[],
  // Every swap that changes the damage, most first
  swaps: TeammateUpgradeRow[],
}

// Changes smaller than this share of the damage count as none (rounding)
const PRECISION = 1e-9

export function rankTeammateUpgrades(base: number, tries: TeammateSetTry[]): TeammateUpgrades {
  const rows = tries
    .map((t): TeammateUpgradeRow => ({
      ...t,
      delta: t.damage - base,
      percent: base > 0 ? ((t.damage - base) / base) * 100 : 0,
      total: t.damage - base + (t.own ?? 0),
    }))
    .filter((row) => Math.max(Math.abs(row.delta), Math.abs(row.own ?? 0)) > Math.abs(base) * PRECISION)
    .sort((a, b) => b.total - a.total)
  const best = new Map<string, TeammateUpgradeRow>()
  for (const row of rows) if (!best.has(row.to)) best.set(row.to, row)
  return { bySet: [...best.values()], swaps: rows }
}

// The tries for every teammate and each of the sets they would wear (their recommended ones): damageWith(teammateId, setId) is the build's damage with that teammate on that set
export function teammateSetTries(
  teammates: { id: string, name: string, fourPiece?: string, sets: string[] }[],
  damageWith: (teammateId: string, setId: string) => number,
  ownChange?: (teammateId: string, setId: string) => number | undefined,
): TeammateSetTry[] {
  return teammates.flatMap((mate) =>
    mate.sets.filter((set) => set !== mate.fourPiece).map((set) => ({
      teammateId: mate.id,
      teammateName: mate.name,
      from: mate.fourPiece,
      to: set,
      damage: damageWith(mate.id, set),
      own: ownChange?.(mate.id, set),
    }))
  )
}

// The sets a teammate would wear, from their metadata: every option of every role, named by pick (undefined: no set in it).
// Without a list, any set with team buffs
export function teammateSets(
  simulation: { sets: string[][], roles?: { sets: string[][] }[] } | undefined,
  pick: (option: string[]) => string | undefined,
  withTeamBuffs: string[],
): string[] {
  const options = [...simulation?.sets ?? [], ...(simulation?.roles ?? []).flatMap((role) => role.sets)]
  return options.length > 0 ? [...new Set(options.flatMap((option) => pick(option) ?? []))] : withTeamBuffs
}
