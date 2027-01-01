import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import {
  createContext,
  useContext,
} from 'react'

// Set around a character's card on the Team Showcase tab (shared/ui/TeamsView.tsx): the card is a picture there, without its
// controls. synced: score it with these teammates, after HSR's Sync benchmark teams; nothing is saved to
// the character's own scoring setup
export type TeamCard = { synced?: { teammates: string[], overrides: TeammateOverrides } }

export const TeamCardContext = createContext<TeamCard | null>(null)

export const useTeamCard = () => useContext(TeamCardContext)
