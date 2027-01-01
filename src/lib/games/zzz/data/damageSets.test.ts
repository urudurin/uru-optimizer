import {
  AFTERSHOCK_HITS,
  defaultRotation,
} from 'lib/games/zzz/damage/damage'
import { DEFAULT_ROTATIONS } from 'lib/games/zzz/damage/defaultRotations'
import {
  DAMAGE_SETS,
  PRESETS,
  SQUAD_SETS,
} from 'lib/games/zzz/data/presets'
import { SETS } from 'lib/games/zzz/data/sets'
import {
  describe,
  expect,
  it,
} from 'vitest'

describe('ZZZ damage dealer sets', () => {
  it('are real sets, for agents without another list', () => {
    for (const [id, sets] of Object.entries(DAMAGE_SETS)) {
      expect(PRESETS[id] ?? SQUAD_SETS[id], id).toBeUndefined()
      for (const { fourPiece, twoPiece } of sets) {
        expect(SETS[fourPiece], fourPiece).toBeDefined()
        expect(SETS[twoPiece!], twoPiece).toBeDefined()
        expect(twoPiece).not.toBe(fourPiece)
      }
    }
  })

  it('Sunbringer: Monument of the Star with Woodpecker Electro first (the user)', () => {
    expect(DAMAGE_SETS['1601'].map((set) => set.twoPiece)).toEqual(['woodpecker-electro', 'inferno-metal', 'thorned-rose'])
    expect(DAMAGE_SETS['1601'].every((set) => set.fourPiece === 'monument-of-the-star')).toBe(true)
  })

  it('cover every damage dealer with a default rotation but Miyabi, Sunna and Remielle (own presets); Stun, Support and Defense agents have squad sets', () => {
    expect(Object.keys(DEFAULT_ROTATIONS).filter((id) => !DAMAGE_SETS[id] && !SQUAD_SETS[id])).toEqual(['1091', '1491', '1581'])
  })

  it('Shadow Harmony only for agents whose rotation has Aftershocks or Dash Attacks', () => {
    for (const [id, sets] of Object.entries(DAMAGE_SETS)) {
      if (!sets.some((set) => set.fourPiece === 'shadow-harmony')) continue
      const keys = Object.keys(defaultRotation(id).counts)
      expect(keys.some((key) => key.startsWith('DashAttack') || AFTERSHOCK_HITS[id]?.includes(key)), id).toBe(true)
    }
  })
})
