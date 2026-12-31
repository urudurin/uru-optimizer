// @vitest-environment jsdom
import { resolveWuwaCombat } from 'lib/games/wuwa/damage/combatEffects'
import {
  ANNA_CONCORD_LINE,
  ANNA_RUPTURE_LINE,
  defaultRotation,
} from 'lib/games/wuwa/damage/damage'
import { rotationModes } from 'lib/games/wuwa/damage/rotationModes'
import { SET_TRIGGERS } from 'lib/games/wuwa/damage/setTriggers'
import {
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import {
  defaultWuwaCharacter,
  wuwaRoster,
} from 'lib/games/wuwa/state/roster'
import {
  describe,
  expect,
  it,
} from 'vitest'

// The Resonance Modes Hsin and Anna play for their team, and what that gives Rover: Electro and the others

const teamSetup = (charId: string, teammates: string[]) =>
  wuwaDamageSetup(
    defaultWuwaCharacter(charId),
    { ...wuwaScoringDefaults(charId), teammates, teammateOverrides: {} },
    [],
    undefined,
    true,
    { characters: wuwaRoster([]), echoes: [] },
  )
const given = (charId: string, teammates: string[]) =>
  Object.fromEntries(teamSetup(charId, teammates).teamResult.applied.filter((a) => a.counted).map((a) => [a.key, a.value]))

describe('Hsin in Resonance Mode - Electro Flare', () => {
  it('is what she plays with Rover: Electro or Buling, unless Suoming is there', () => {
    const ticks = (team: string[]) => defaultRotation('hsin', team).counts['status:flare']
    expect(ticks([])).toBeUndefined()
    expect(ticks(['suoming', 'rover-electro'])).toBeUndefined()
    expect(ticks(['rover-electro', 'suisui'])).toBe(5)
    expect(ticks(['buling', 'verina'])).toBe(5)
  })

  it('starts with the same toggles as her mode button', () => {
    const team = ['rover-electro', 'suisui']
    const settings = Object.fromEntries(resolveWuwaCombat('hsin', 0, {}, team).applied.map((a) => [a.effect.id, a.setting]))
    const mode = rotationModes('hsin', team).find(({ id }) => id === 'electro-flare')!
    for (const id of ['hsin-tides-atk', 'hsin-tides-electro', 'hsin-tides-rover', 'hsin-heart-of-thunder']) {
      expect(settings[id], id).toBe(mode.combatSettings[id])
    }
    expect(defaultRotation('hsin', team)).toMatchObject(mode.rotation)
    // 25% for herself and for Rover, 20% for Rover's Intro Skill
    expect(resolveWuwaCombat('hsin', 0, {}, team).bonus.electroDmg).toBe(70)
    expect(resolveWuwaCombat('hsin', 0, {}, ['suoming', 'lily']).bonus.electroDmg).toBeUndefined()
  })

  it('gives Rover: Electro 20% Electro DMG and 20% Electro DMG Amplified', () => {
    expect(given('rover-electro', ['hsin', 'suisui'])).toMatchObject({ 'hsin:tides-rover': 20, 'hsin:outro-flare': 20 })
    // Unison mode with Suoming
    expect(given('rover-electro', ['hsin', 'suoming'])).not.toHaveProperty('hsin:tides-rover')
    expect(given('suoming', ['hsin', 'lily'])).toHaveProperty('hsin:outro-all')
    expect(given('suoming', ['hsin', 'lily'])).not.toHaveProperty('hsin:outro-flare')
  })
})

describe('Electro Flare stacks', () => {
  it('go to 10, and 3 more each with Chisa and Suisui', () => {
    const stacks = (charId: string, team: string[]) => defaultRotation(charId, team).statusStacks?.flare
    expect(stacks('buling', [])).toBe(10)
    expect(stacks('buling', ['suisui'])).toBe(13)
    expect(stacks('hsin', ['rover-electro', 'chisa'])).toBe(13)
    expect(stacks('hsin', ['rover-electro', 'chisa', 'suisui'])).toBe(16)
    // They run down, unless Hsin keeps them up
    expect(stacks('rover-electro', ['suisui'])).toBe(6)
    expect(stacks('rover-electro', ['hsin', 'suisui'])).toBe(13)
  })
})

describe('Anna\'s Resonance Modes', () => {
  it('Tune Concord for a team without Tune Rupture, with five responses instead of one', () => {
    for (const team of [[], ['lynae', 'mornye'], ['aemeath', 'mornye']]) {
      expect(defaultRotation('anna', team).counts[ANNA_RUPTURE_LINE], team.join()).toBe(1)
      expect(defaultRotation('anna', team).counts[ANNA_CONCORD_LINE], team.join()).toBeUndefined()
    }
    const { counts } = defaultRotation('anna', ['suoming', 'mornye'])
    expect(counts[ANNA_RUPTURE_LINE]).toBeUndefined()
    expect(counts[ANNA_CONCORD_LINE]).toBe(5)
  })

  it('hold the Bloodthirst one rotation gives: 40 from her Liberation and 10 per Resonator who responds', () => {
    const thirst = (team: string[], sequence = 0) =>
      resolveWuwaCombat('anna', sequence, {}, team).applied.find(({ effect }) => effect.id === 'anna-bloodthirst')!.setting
    expect(thirst([])).toBe(50)
    expect(thirst(['suoming', 'mornye'])).toBe(50)
    expect(thirst(['lynae', 'mornye'])).toBe(70)
    expect(thirst([], 3)).toBe(70)
  })

  it('decide what their Outro gives', () => {
    expect(given('suoming', ['anna', 'mornye'])).toMatchObject({ 'anna:outro-all': 15, 'anna:outro-basic': 25 })
    // Tune Rupture for Aemeath: 40% in all, and Tune Break Boost from Mornye's Off-Tune Buildup Rate. Mornye's Outro is team-wide
    const aemeath = teamSetup('aemeath', ['anna', 'mornye']).teamResult.applied.filter((a) => a.key.startsWith('anna:'))
    const setting = (id: string) => aemeath.find((a) => a.key === `anna:${id}`)?.setting
    expect(setting('outro-basic')).toBe(false)
    expect(setting('outro-rupture')).toBe(true)
    expect(setting('bloodbathed-tune')).toBe(40)
  })

  it('leave out what only Tune Rupture sets off', () => {
    expect(SET_TRIGGERS['set-trailblazing-star']('anna', [])).toBe(true)
    expect(SET_TRIGGERS['set-trailblazing-star']('anna', ['suoming', 'mornye'])).toBe(false)
    expect(given('anna', ['suoming', 'mornye'])).not.toHaveProperty('mornye:interfered-marker-uptime')
    expect(given('anna', ['lynae', 'mornye'])).toHaveProperty('mornye:interfered-marker-uptime')
  })
})
