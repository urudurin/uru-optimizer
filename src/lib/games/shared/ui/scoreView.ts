import type { ScoreView } from 'lib/games/shared/scoringOverrides'
import type { ShowcaseBreakdown } from 'lib/games/shared/ui/Showcase'
import {
  createContext,
  useContext,
} from 'react'

// What a showcase card shows under its stats, after HSR's DPS Benchmark / Substat Rolls / None switch under the card: the
// score with its team, or the sets and substat rolls. None leaves out the gear cards' scores too. The card sets it
// (shared/ui/Showcase.tsx); without one (the showcase lookup, the optimizer's preview) it is always the score
export type CardScoreView = {
  view: ScoreView,
  breakdown?: ShowcaseBreakdown,
  // The scoring panel's name for its score ('Heal Benchmark'), for the switch
  onTitle: (title: string) => void,
}

export const CardScoreViewContext = createContext<CardScoreView | null>(null)

export const useCardScoreView = () => useContext(CardScoreViewContext)
