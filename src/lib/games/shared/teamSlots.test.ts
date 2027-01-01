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
  sameSlots,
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
  it('the main DPS of an empty team brings their teammates, once each', () => {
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
  it('keeps empty slots in place when loading and reordering', () => {
    expect(slotsOf(['a', 'gone', null, 'a'], 4, (id) => id !== 'gone')).toEqual(['a', null, null, null])
    expect(slotsOf([null, 'b'], 3, () => true)).toEqual([null, 'b', null])
    expect(sameSlots([null, 'b'], [null, 'b', null])).toBe(true)
    expect(sameSlots(['b'], [null, 'b'])).toBe(false)
    expect(reordered(['a', null, 'c'], [1, 2, 0])).toEqual([null, 'c', 'a'])
    expect(membersOf([null, 'c', 'a'])).toEqual(['c', 'a'])
  })
})

describe('saved teams', () => {
  it('keeps empty slots, what was synced, and the order', () => {
    const store = teamsStore('zzz')
    store.getState().save({ id: '1', name: 'One', members: [null, 'b'] })
    store.getState().save({ id: '2', name: 'Two', members: ['b', 'c'], synced: { b: { rank: 6 } } })
    store.getState().move(1, 0)
    expect(readTeams('zzz').map((team) => [team.id, team.members, team.synced])).toEqual([['2', ['b', 'c'], { b: { rank: 6 } }], ['1', [null, 'b'], undefined]])
    store.getState().move(0, 5)
    expect(readTeams('zzz').map((team) => team.id)).toEqual(['2', '1'])
    writeStorage('zzz-teams', '{}')
  })
})
