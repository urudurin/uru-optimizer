// @vitest-environment jsdom
import { scoringStore } from 'lib/games/shared/scoringOverrides'
import { useScoringSetup } from 'lib/games/shared/ui/CharacterScoring'
import {
  type TeamCard,
  TeamCardContext,
} from 'lib/games/shared/ui/teamCard'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import {
  expect,
  it,
} from 'vitest'

const defaults = { teammates: ['usual'], teammateOverrides: { usual: { fourPiece: 'Set' } }, standardTeam: true, enemy: 1 }

function settingsIn(team: TeamCard | null) {
  let settings: typeof defaults | undefined
  function Probe() {
    settings = useScoringSetup('zzz', 'someone', defaults, defaults).settings
    return null
  }
  // Not to static markup: that reads a store's starting state
  const root = createRoot(document.createElement('div'))
  flushSync(() =>
    root.render(
      <TeamCardContext value={team}>
        <Probe />
      </TeamCardContext>,
    )
  )
  root.unmount()
  return settings
}

it('scores a card on the Team Showcase tab with the synced members, without changing the saved setup', () => {
  expect(settingsIn(null)).toEqual(defaults)
  // Not synced
  expect(settingsIn({})).toEqual(defaults)
  const synced = { teammates: ['a', 'b'], overrides: { a: { rank: 6 } } }
  const together = { teammates: ['a', 'b'], teammateOverrides: { a: { rank: 6 } }, standardTeam: false }
  expect(settingsIn({ synced })).toEqual({ ...together, enemy: 1 })
  // On Custom, with that setup's enemy
  scoringStore('zzz').getState().setOverride('someone', { teammates: ['c'], enemy: 2 })
  scoringStore('zzz').getState().setMode('someone', 'custom')
  expect(settingsIn({ synced })).toEqual({ ...together, enemy: 2 })
  expect(scoringStore('zzz').getState().overrides.byCharacter.someone).toEqual({ teammates: ['c'], enemy: 2 })
})
