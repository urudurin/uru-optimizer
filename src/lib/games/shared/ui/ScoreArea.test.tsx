// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import {
  type ScoreView,
  scoringStore,
} from 'lib/games/shared/scoringOverrides'
import { scoringTeammates } from 'lib/games/shared/ui/CharacterScoring'
import { GearScoreLine } from 'lib/games/shared/ui/GearScoreLine'
import {
  ScoreArea,
  shownRolls,
} from 'lib/games/shared/ui/ScoreArea'
import { CardScoreViewContext } from 'lib/games/shared/ui/scoreView'
import {
  type ShowcaseBreakdown,
  sumRolls,
} from 'lib/games/shared/ui/Showcase'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'

vi.stubGlobal(
  'matchMedia',
  () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }),
)

const weights = { 'CRIT Rate': 1, 'ATK%': 0.5, 'HP%': 0 }
const rolls = sumRolls(
  [{ stat: 'CRIT Rate', rolls: 2.7, total: 3 }, { stat: 'CRIT Rate', rolls: 0.9, total: 1 }, { stat: 'HP%', rolls: 5, total: 6 }],
  (stat) => stat,
  weights,
)

describe('substat rolls on the card', () => {
  it('adds up rolls and how good they are, wanted stats without one too', () => {
    expect(rolls).toEqual([
      { stat: 'CRIT Rate', label: 'CRIT Rate', rolls: 3.6, total: 4, weight: 1 },
      { stat: 'ATK%', label: 'ATK%', rolls: 0, total: 0, weight: 0.5 },
      { stat: 'HP%', label: 'HP%', rolls: 5, total: 6, weight: 0 },
    ])
  })

  it('shows six, never an unwanted one in place of a wanted one', () => {
    const roll = (stat: string, count: number, weight: number) => ({ stat, label: stat, rolls: count, total: count, weight })
    const many = [...'abcde'].map((stat, i) => roll(stat, i, 1)).concat(roll('x', 9, 0), roll('y', 8, 0))
    expect(shownRolls(many).map(({ stat }) => stat)).toEqual(['x', 'e', 'd', 'c', 'b', 'a'])
  })
})

describe('the switch under the card', () => {
  const breakdown: ShowcaseBreakdown = { pieces: [], rolls, rollUnit: 'rolls', sets: [{ id: 's', name: 'Some Set', count: 4 }] }
  const show = (view: ScoreView) => {
    const host = document.createElement('div')
    const root = createRoot(host)
    flushSync(() =>
      root.render(
        <MantineProvider>
          <CardScoreViewContext value={{ view, breakdown, onTitle: () => {} }}>
            <ScoreArea>The score</ScoreArea>
            <GearScoreLine score={{ percent: 50, rating: 'A' }} />
          </CardScoreViewContext>
        </MantineProvider>,
      )
    )
    const text = host.textContent ?? ''
    root.unmount()
    return { score: text.includes('The score'), rolls: text.includes('Some Set') && text.includes('Substat Rolls'), gear: text.includes('50.0 (A)') }
  }

  it('swaps the score for sets and rolls, and None hides the gear scores', () => {
    expect(show('benchmark')).toEqual({ score: true, rolls: false, gear: true })
    expect(show('rolls')).toEqual({ score: false, rolls: true, gear: true })
    expect(show('none')).toEqual({ score: false, rolls: true, gear: false })
  })

  it('is kept per character', () => {
    scoringStore('zzz').getState().setView('1091', 'rolls')
    expect(JSON.parse(localStorage.getItem('zzz-score-view')!)).toEqual({ 1091: 'rolls' })
    scoringStore('zzz').getState().reload()
    expect(scoringStore('zzz').getState().views).toEqual({ 1091: 'rolls' })
  })
})

it('shows teammates with the gear they count with: the setup\'s changes over their own', () => {
  const named = (id: string) => ({ name: id.toUpperCase() })
  const member = { name: 'A', weapons: [], recommended: [] }
  const members = [
    { ...member, id: 'a', roster: { rank: 2, weaponId: 'sword', refinement: 3, fourPiece: 'set' } },
    { ...member, id: 'b', roster: { rank: 0, refinement: 1 } },
  ]
  const team = { teammates: ['a', 'b', 'c'], teammateOverrides: { a: { rank: 6, fourPiece: 'none' } } }
  expect(scoringTeammates(team, members, 'C', { mate: named, weapon: named, set: named })).toEqual([
    { id: 'a', name: 'A', rank: 'C6', weapon: { name: 'SWORD', refinement: 3 } },
    { id: 'b', name: 'B', rank: 'C0' },
    { id: 'c', name: 'C' },
  ])
})
