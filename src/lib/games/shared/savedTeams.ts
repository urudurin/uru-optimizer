import {
  readStorage,
  writeStorage,
} from 'lib/games/shared/storage'
import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import type { TeamSlots } from 'lib/games/shared/teamSlots'
import {
  create,
  type StoreApi,
  type UseBoundStore,
} from 'zustand'

// Saved teams, after HSR's Team Showcase on the Characters tab (lib/tabs/tabTeamShowcase/savedTeams/useSavedTeams.ts): named
// teams of 3 or 4 characters. Kept per game in <game>-teams { teams: SavedTeamEntry[] } (in backups).

// synced: each member's rank, weapon and 4-piece set when Sync benchmark teams was pressed, which the other members are
// scored with (HSR's benchmarkSnapshot). Members can be null for an empty slot
export type SavedTeamEntry = { id: string, name: string, members: TeamSlots, synced?: TeammateOverrides }

// The team on the Team Showcase tab, and the saved team it was loaded from or saved as; kept while the site is open.
// name: typed before it was saved
export type WorkingTeam = { slots: TeamSlots, name?: string, synced?: TeammateOverrides, savedId?: string }

const isObject = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value)

const teamsKey = (game: string) => `${game}-teams`

export function readTeams(game: string): SavedTeamEntry[] {
  try {
    const parsed: unknown = JSON.parse(readStorage(teamsKey(game)) ?? '{}')
    const teams = parsed && typeof parsed === 'object' && 'teams' in parsed ? (parsed as { teams: unknown }).teams : []
    return (Array.isArray(teams) ? teams : []).filter((team): team is SavedTeamEntry =>
      isObject(team) && typeof team.id === 'string' && typeof team.name === 'string' && Array.isArray(team.members)
      && team.members.every((member: unknown) => member === null || typeof member === 'string')
      && (team.synced === undefined || (isObject(team.synced) && Object.values(team.synced).every(isObject)))
    )
  } catch {
    return []
  }
}

type TeamsStore = {
  teams: SavedTeamEntry[],
  save: (team: SavedTeamEntry) => void,
  remove: (id: string) => void,
  // Moves a team to another place in the list
  move: (from: number, to: number) => void,
  working: WorkingTeam,
  setWorking: (working: WorkingTeam) => void,
  reload: () => void,
}

const stores = new Map<string, UseBoundStore<StoreApi<TeamsStore>>>()

export function teamsStore(game: string): UseBoundStore<StoreApi<TeamsStore>> {
  let store = stores.get(game)
  if (!store) {
    const write = (teams: SavedTeamEntry[]) => writeStorage(teamsKey(game), JSON.stringify({ teams }))
    store = create<TeamsStore>()((set, get) => ({
      teams: readTeams(game),
      save: (team) => {
        const teams = get().teams.some((t) => t.id === team.id) ? get().teams.map((t) => (t.id === team.id ? team : t)) : [...get().teams, team]
        write(teams)
        set({ teams })
      },
      remove: (id) => {
        const teams = get().teams.filter((t) => t.id !== id)
        write(teams)
        set({ teams })
      },
      move: (from, to) => {
        const teams = [...get().teams]
        if (!teams[from] || !teams[to] || from === to) return
        teams.splice(to, 0, ...teams.splice(from, 1))
        write(teams)
        set({ teams })
      },
      working: { slots: [] },
      setWorking: (working) => set({ working }),
      reload: () => set({ teams: readTeams(game) }),
    }))
    stores.set(game, store)
  }
  return store
}

export function reloadTeams(game: string) {
  stores.get(game)?.getState().reload()
}
