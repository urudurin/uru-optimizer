import { resolveZzzCombat } from 'lib/games/zzz/damage/combatEffects'
import type { Condition } from 'lib/games/zzz/data/dataTypes'
import { SETS } from 'lib/games/zzz/data/sets'
import {
  conditionsFor,
  withSquadConditions,
} from 'lib/games/zzz/optimizer/damageSetup'
import {
  fightingConditions,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import {
  describe,
  expect,
  it,
} from 'vitest'

// A 4-piece that needs an Anomaly only counts with an agent of its attribute in the squad

const squad = (...elements: string[]) => fightingConditions(elements.map((element, i) => ({ id: `agent-${i}`, element })))

describe('4-piece conditions', () => {
  it('go by the squad\'s attributes', () => {
    const byElement: [Condition, string][] = [['assault', 'Physical'], ['burning', 'Fire'], ['shocked', 'Electric'], ['corruption', 'Ether'], [
      'freezeOrShatter',
      'Ice',
    ]]
    for (const [condition, element] of byElement) {
      expect(squad(element)[condition], element).toBe(true)
      expect(squad('Wind', element)[condition], element).toBe(true)
      expect(squad('Wind')[condition], element).toBe(false)
    }
    expect([squad('Ether').mateExSpecial, squad('Ether', 'Ice').mateExSpecial]).toEqual([false, true])
  })

  it('are what the sets ask for', () => {
    const conditions = (set: string) => SETS[set].fourPiece.map((effect) => [effect.value, effect.when])
    expect(conditions('fanged-metal')).toEqual([[35, 'assault']])
    expect(conditions('inferno-metal')).toEqual([[28, 'burning']])
    expect(conditions('thunder-metal')).toEqual([[28, 'shocked']])
    expect(conditions('chaotic-metal')).toEqual([[20, 'onField'], [33, 'corruption']])
    expect(conditions('phaethons-melody')).toEqual([[45, 'onField'], [25, 'mateExSpecial']])
    expect(conditions('shadow-harmony')).toEqual([[12, 'aftershockOrDash'], [12, 'aftershockOrDash']])
  })

  it('Shadow Harmony: Soldier 0 - Anby\'s Aftershocks stack it, Yixuan has none', () => {
    expect([conditionsFor(['1381']).aftershockOrDash, conditionsFor(['1371']).aftershockOrDash]).toEqual([true, false])
  })

  it('Polar Metal\'s second half needs an Ice agent, the wearer included', () => {
    const second = (element: string, mates: string[]) => {
      const gear = { wEngineId: '', refinement: 1, sets: [{ setId: 'polar-metal', pieces: 4 as const }], specialty: 'Attack' as const, element }
      return resolveZzzCombat('none', 0, {}, gear, false, mates.map((element) => ({ id: element, element, specialty: 'Attack' }))).applied.find(({ effect }) =>
        effect.id === 'polar-metal-4-freeze'
      )?.setting
    }
    expect([second('Ice', []), second('Ice', ['Fire']), second('Fire', ['Ice']), second('Fire', ['Ether'])]).toEqual([true, true, true, false])
  })

  it('follow a changed squad, except the ones set by hand', () => {
    const MIYABI = '1091'
    const alone = { conditions: conditionsFor(['1381']), teammates: [] as string[] }
    expect([alone.conditions.shocked, alone.conditions.freezeOrShatter]).toEqual([true, false])
    const withIce = withSquadConditions('1381', alone, [MIYABI])
    expect(withIce.teammates).toEqual([MIYABI])
    expect([withIce.conditions.freezeOrShatter, withIce.conditions.mateExSpecial]).toEqual([true, true])
    expect(withSquadConditions('1381', withIce, []).conditions).toEqual(alone.conditions)
    const byHand = { ...alone, conditions: { ...alone.conditions, shocked: false, quickAssist: true } }
    expect(withSquadConditions('1381', byHand, [MIYABI]).conditions).toMatchObject({ shocked: false, quickAssist: true, freezeOrShatter: true })
    const screen = { ...alone, conditions: statScreenConditions() }
    expect(withSquadConditions('1381', screen, [MIYABI]).conditions).toEqual(statScreenConditions())
  })

  it('fill in what an older save doesn\'t have', () => {
    const old = { onField: true, inEtherVeil: false, veilTriggered: false, freezeOrShatter: false, quickAssist: false } as ReturnType<
      typeof statScreenConditions
    >
    expect(withSquadConditions('1381', { conditions: old, teammates: [] }).conditions).toEqual(conditionsFor(['1381']))
  })
})
