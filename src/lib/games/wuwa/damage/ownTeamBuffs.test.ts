import { resolveWuwaCombat } from 'lib/games/wuwa/damage/combatEffects'
import { rotationModes } from 'lib/games/wuwa/damage/rotationModes'
import { dealsStatus } from 'lib/games/wuwa/damage/statusDamage'
import { STATUS_TEAM_BUFFS } from 'lib/games/wuwa/team/statusBuffs'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Team buffs that reach the Resonator who gives them too: in their own kit as well as in team/statusBuffs.ts

const amplify = (id: string, mates: string[] = [], sequence = 0, settings = {}) => resolveWuwaCombat(id, sequence, settings, mates).amplify
const mode = (id: string, name: string, mates: string[] = []) => rotationModes(id, mates).find((one) => one.id === name)!.combatSettings

describe('Team buffs on their giver', () => {
  it('Outros that amplify a status count for their own', () => {
    expect(amplify('ciaccona').erosion).toBe(100)
    expect(amplify('denia').burst).toBe(60)
    expect([0, 2].map((sequence) => amplify('lucilla', [], sequence).chafe)).toEqual([60, 140])
  })

  it('only in the mode that gives them', () => {
    expect(amplify('lucilla', ['galbrena'], 2).chafe ?? 0).toBe(0)
    expect(amplify('lucilla', [], 2, mode('lucilla', 'echo')).chafe ?? 0).toBe(0)
    expect(amplify('phoebe').frazzle ?? 0).toBe(0)
    expect([0, 2].map((sequence) => amplify('phoebe', [], sequence, mode('phoebe', 'confession')).frazzle)).toEqual([100, 220])
  })

  it('Unison Boon from their own Unison Response only when the other isn\'t there to give it', () => {
    expect(amplify('suoming', ['jinhsi', 'verina']).all).toBe(3)
    expect(amplify('suoming', ['jinhsi', 'verina'], 6).all).toBe(4.5)
    expect(amplify('hsin', ['jinhsi', 'verina']).all).toBe(6)
    for (const mates of [['hsin', 'lily'], ['verina', 'mortefi']]) expect(amplify('suoming', mates).all ?? 0).toBe(0)
  })

  it('Everyone who amplifies a status they deal themselves has it in their own kit', () => {
    const missing = Object.entries(STATUS_TEAM_BUFFS).flatMap(([id, buffs]) =>
      buffs.filter(({ stat }) => stat.startsWith('amplify:')).map(({ stat }) => [id, stat.slice('amplify:'.length)] as const)
    ).filter(([id, kind]) => {
      if (!dealsStatus(id, kind as never)) return false
      const settings = Object.fromEntries(resolveWuwaCombat(id, 6, {}).applied.map(({ effect }) => [effect.id, effect.toggle?.kind === 'stacks' ? 1 : true]))
      return !(amplify(id, [], 6, settings) as Record<string, number>)[kind]
    })
    expect(missing).toEqual([])
  })
})
