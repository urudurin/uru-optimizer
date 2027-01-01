// @vitest-environment jsdom
import {
  readTeams,
  teamsStore,
} from 'lib/games/shared/savedTeams'
import { writeStorage } from 'lib/games/shared/storage'
import {
  emptySlots,
  membersOf,
  reordered,
  slotsOf,
  withSlot,
} from 'lib/games/shared/teamSlots'
import {
  describe,
  expect,
  it,
} from 'vitest'

const mates = (id: string) => (id === 'a' ? ['b', 'a', 'b', 'c', 'd', 'e'] : [])

describe('team slots', () => {
  it('the first pick of an empty team brings their teammates, once each', () => {
    expect(withSlot(emptySlots(4), 0, 'a', mates)).toEqual(['a', 'b', 'c', 'd'])
    expect(withSlot(emptySlots(3), 0, 'a', mates)).toEqual(['a', 'b', 'c'])
    // Not from another slot, or into a team that has someone
    expect(withSlot(emptySlots(3), 1, 'a', mates)).toEqual([null, 'a', null])
    expect(withSlot([null, 'x', null], 0, 'a', mates)).toEqual(['a', 'x', null])
  })
  it('nobody is in two slots', () => {
    expect(withSlot(['a', 'b', 'c'], 2, 'a', mates)).toEqual([null, 'b', 'a'])
    expect(withSlot(['a', 'b', 'c'], 1, null, mates)).toEqual(['a', null, 'c'])
  })
  it('loads the members it knows and reorders with empty slots', () => {
    expect(slotsOf(['a', 'gone', 'b', 'a'], 3, (id) => id !== 'gone')).toEqual(['a', 'b', null])
    expect(reordered(['a', null, 'c'], [1, 2, 0])).toEqual([null, 'c', 'a'])
    expect(membersOf([null, 'c', 'a'])).toEqual(['c', 'a'])
  })
})

describe('saved teams', () => {
  it('keeps whether a team is scored together, and its order', () => {
    const store = teamsStore('zzz')
    store.getState().save({ id: '1', name: 'One', members: ['a', 'b'] })
    store.getState().save({ id: '2', name: 'Two', members: ['b', 'c'], scoredTogether: true })
    store.getState().move(1, 0)
    expect(readTeams('zzz').map((team) => [team.id, team.scoredTogether])).toEqual([['2', true], ['1', undefined]])
    store.getState().move(0, 5)
    expect(readTeams('zzz').map((team) => team.id)).toEqual(['2', '1'])
    writeStorage('zzz-teams', '{}')
  })
})
