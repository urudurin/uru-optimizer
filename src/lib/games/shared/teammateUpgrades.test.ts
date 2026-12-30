import { NO_SET } from 'lib/games/shared/teammateOverrides'
import {
  betterSwaps,
  rankTeammateUpgrades,
  setsAfterSwap,
  teammateSets,
  teammateSetTries,
} from 'lib/games/shared/teammateUpgrades'
import {
  describe,
  expect,
  it,
} from 'vitest'

describe('teammate set upgrades', () => {
  const mates = [{ id: 'a', name: 'A', fourPiece: 'x', sets: ['x', 'y', 'z'] }, { id: 'b', name: 'B', sets: ['x', 'y', 'z'] }]
  const damage: Record<string, number> = { 'a:y': 110, 'a:z': 95, 'b:x': 100, 'b:y': 120, 'b:z': 105 }

  it('tries every set but the one a teammate already wears', () => {
    const tries = teammateSetTries(mates, (id, set) => damage[`${id}:${set}`])
    expect(tries.map((t) => `${t.teammateId}:${t.to}`)).toEqual(['a:y', 'a:z', 'b:x', 'b:y', 'b:z'])
    expect(tries[0]).toMatchObject({ teammateName: 'A', from: 'x', damage: 110 })
    expect(tries[2].from).toBeUndefined()
  })

  it('ranks swaps by damage gained, best swap per set, and drops swaps that change nothing', () => {
    const ranked = rankTeammateUpgrades(100, teammateSetTries(mates, (id, set) => damage[`${id}:${set}`]))
    expect(ranked.swaps.map((r) => `${r.teammateId}:${r.to}`)).toEqual(['b:y', 'a:y', 'b:z', 'a:z'])
    expect(ranked.bySet.map((r) => `${r.teammateId}:${r.to}`)).toEqual(['b:y', 'b:z'])
    expect(ranked.swaps[0]).toMatchObject({ delta: 20, percent: 20 })
    expect(ranked.swaps[3]).toMatchObject({ delta: -5, percent: -5 })
  })

  it('tries only the sets a teammate would wear', () => {
    expect(teammateSetTries([{ id: 'a', name: 'A', sets: ['y'] }], () => 110).map((t) => t.to)).toEqual(['y'])
    const first = (option: string[]) => option[0]
    expect(teammateSets({ sets: [['x']], roles: [{ sets: [['x'], ['y']] }] }, first, ['z'])).toEqual(['x', 'y'])
    expect(teammateSets(undefined, first, ['z'])).toEqual(['z'])
  })

  it('counts what the teammate loses in their own damage', () => {
    const ranked = rankTeammateUpgrades(100, teammateSetTries(mates, (id, set) => damage[`${id}:${set}`], (id) => (id === 'b' ? -30 : 0)))
    expect(ranked.swaps[0]).toMatchObject({ teammateId: 'a', to: 'y', total: 10 })
    expect(ranked.swaps.find((r) => r.teammateId === 'b' && r.to === 'y')).toMatchObject({ delta: 20, own: -30, total: -10 })
    expect(betterSwaps(ranked).swaps.map((r) => `${r.teammateId}:${r.to}`)).toEqual(['a:y'])
  })

  it('changes the 4-piece and keeps the other pieces', () => {
    expect(setsAfterSwap(['a', 'a', 'a', 'a', 'b', 'b'], 'c')).toEqual(['c', 'c', 'c', 'c', 'b', 'b'])
    // The new set was the 2-piece: they trade places
    expect(setsAfterSwap(['a', 'a', 'a', 'a', 'b', 'b'], 'b')).toEqual(['b', 'b', 'b', 'b', 'a', 'a'])
    expect(setsAfterSwap(['a', 'a', 'x', 'a', 'a'], 'c')).toEqual(['c', 'c', 'x', 'c', 'c'])
    expect(setsAfterSwap(['a', 'a', 'b', 'b', 'x'], 'c').filter((set) => set === 'c')).toHaveLength(4)
    expect(setsAfterSwap(['a', 'a', 'a', 'a', 'b'], NO_SET)).toEqual(['', '', '', '', 'b'])
    expect(setsAfterSwap(['a', 'a', 'a', 'a', 'b'], 'a')).toEqual(['a', 'a', 'a', 'a', 'b'])
  })
})
