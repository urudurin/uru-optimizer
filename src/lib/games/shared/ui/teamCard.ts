import {
  createContext,
  useContext,
} from 'react'

// Set around a character's card on the Teams page (shared/ui/TeamsView.tsx): the card is a picture there, without its
// controls. teammates: score it with these members as they are saved, after HSR's Sync benchmark teams; nothing is saved to
// the character's own scoring setup
export type TeamCard = { teammates?: string[] }

export const TeamCardContext = createContext<TeamCard | null>(null)

export const useTeamCard = () => useContext(TeamCardContext)
