import { resolveWuwaCombat } from 'lib/games/wuwa/damage/combatEffects'
import { rotationModes } from 'lib/games/wuwa/damage/rotationModes'
import {
  differentEchoSkills,
  isFlareTeam,
} from 'lib/games/wuwa/damage/setTriggers'
import {
  wuwaDamageDefaults,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Kits, Sequences and team buffs only start counted in a team that can set them off

const resonator = (charId: string, sequence: number): CharacterState => ({
  charId,
  level: 90,
  sequence,
  weaponId: undefined,
  weaponLevel: 90,
  refinement: 1,
  minorFortes: true,
  echoIds: [null, null, null, null, null],
})

const starts = (charId: string, mates: string[], sequence = 6) =>
  Object.fromEntries(resolveWuwaCombat(charId, sequence, {}, mates).applied.map(({ effect, setting }) => [effect.id, setting]))
const own = (effect: string, charId: string, mates: string[], sequence = 6) => starts(charId, mates, sequence)[effect]

// How a teammate's buff starts for this Resonator
function given(buff: string, charId: string, mates: string[], sequence = 6) {
  const characters = [charId, ...mates].map((id) => resonator(id, sequence))
  const settings = { ...wuwaDamageDefaults(charId), teammates: mates }
  return wuwaDamageSetup(characters[0], settings, [], undefined, true, { characters, echoes: [] }).teamResult.applied.find((entry) => entry.buff.id === buff)
    ?.setting
}

describe('WuWa kit conditions', () => {
  it('Lupa\'s Glory counts the other Fusion Resonators, and gives 3% with none', () => {
    expect([['verina', 'mortefi'], ['changli', 'verina'], ['changli', 'brant']].map((mates) => {
      const combat = resolveWuwaCombat('lupa', 0, {}, mates)
      return [own('lupa-glory', 'lupa', mates), combat.resShred]
    })).toEqual([[1, 6], [1, 6], [2, 15]])
    expect(own('lupa-glory', 'lupa', ['verina', 'jinhsi'])).toBe(0)
    expect(resolveWuwaCombat('lupa', 0, {}, ['verina', 'jinhsi']).resShred).toBe(3)
    expect(resolveWuwaCombat('lupa', 0, {}).resShred).toBe(15)
  })

  it('Hiyuki\'s Snow Rust gets one more stack from Sequence 3', () => {
    expect([0, 2, 3].map((sequence) => own('hiyuki-snow-rust', 'hiyuki', ['verina', 'mortefi'], sequence))).toEqual([1, 1, 2])
  })

  it('Hsin plays Electro Flare with teammates who never gain Unison', () => {
    expect(
      [['verina', 'buling'], ['verina', 'the-shorekeeper'], ['verina', 'jinhsi'], ['verina', 'suoming'], []].map((mates) => isFlareTeam(['hsin', ...mates])),
    )
      .toEqual([true, true, false, false, false])
  })

  it('Echo Skill stacks count the different ones the team casts', () => {
    expect(differentEchoSkills(['sigrika', 'verina', 'mortefi'])).toBe(3)
    expect(differentEchoSkills(['sigrika', 'qiuyuan', 'verina'])).toBe(6)
    // Lucilla's Oblivions only in her Echo mode
    expect(differentEchoSkills(['lucilla', 'hiyuki', 'verina'])).toBe(3)
    expect(own('sigrika-blessing-of-runes', 'sigrika', ['verina', 'mortefi'])).toBe(3)
    expect(own('sigrika-soliskin-vitality', 'sigrika', ['verina', 'mortefi'])).toBe(1)
    expect(own('sigrika-soliskin-vitality', 'sigrika', ['qiuyuan', 'verina'])).toBe(2)
    expect(given('blessing-of-runes', 'ciaccona', ['sigrika', 'verina'])).toBe(3)
    for (const effect of ['galbrena-afterflame', 'galbrena-s1', 'galbrena-s6-2']) {
      expect([['verina', 'mortefi'], ['qiuyuan', 'the-shorekeeper']].map((mates) => own(effect, 'galbrena', mates)), effect).toEqual([24, 40])
    }
  })

  it('Jinhsi, Zani and Denia start lower without the teammates they need', () => {
    expect(own('jinhsi-incandescence', 'jinhsi', ['verina', 'the-shorekeeper'])).toBe(50)
    expect(own('jinhsi-incandescence', 'jinhsi', ['the-shorekeeper', 'brant'])).toBe(30)
    expect(own('zani-beacon', 'zani', ['phoebe', 'verina'])).toBe(10)
    expect(own('zani-beacon', 'zani', ['verina', 'mortefi'])).toBe(1)
    expect(own('zani-blaze', 'zani', ['verina', 'mortefi'], 0)).toBe(20)
    const strain = ['qingxiao', 'mornye']
    expect([own('denia-s2', 'denia', strain), own('denia-s6-burst', 'denia', strain)]).toEqual([false, false])
    expect(own('denia-s2', 'denia', ['aemeath', 'mornye'])).toBe(true)
  })

  it('Lucilla starts in Resonance Mode - Echo next to an Echo Skill dealer, as its button sets it', () => {
    const echo = rotationModes('lucilla', ['galbrena']).find(({ id }) => id === 'echo')!
    expect(starts('lucilla', ['galbrena'])).toMatchObject({ 'lucilla-echo-mode': true, 'lucilla-clear-as-day': false })
    for (const [id, setting] of Object.entries(starts('lucilla', ['galbrena']))) {
      if (id in echo.combatSettings) expect(setting, id).toBe(echo.combatSettings[id])
    }
  })

  it('team buffs ask for what the receiver does', () => {
    const list = (buff: string, giver: string, receivers: string[], sequence = 6) => receivers.map((id) => given(buff, id, [giver, 'verina'], sequence))
    expect(list('rebecca-s2-2', 'rebecca', ['lucy', 'jinhsi'])).toEqual([true, false])
    expect(list('qingxiao-s4', 'qingxiao', ['lynae', 'jinhsi'])).toEqual([true, false])
    // Chisa only inflicts Havoc Bane; Xuanling consumes it
    expect(list('suisui-s2', 'suisui', ['yangyang-xuanling', 'hiyuki', 'zani', 'chisa', 'jinhsi'])).toEqual([true, true, true, false, false])
  })

  it('team buffs go by the giver\'s Sequence', () => {
    const at = (buff: string, charId: string, mates: string[]) => [0, 1].map((sequence) => given(buff, charId, mates, sequence))
    expect(at('interfered-marker-uptime', 'jinhsi', ['mornye', 'verina'])).toEqual([0, 40])
    expect(at('heartforge-synchrony', 'jinhsi', ['lucielle', 'verina'])).toEqual([false, true])
    expect(at('dream-aroma', 'jinhsi', ['lily', 'verina'])).toEqual([2, 4])
    expect(at('undulating-mist', 'hiyuki', ['suisui', 'verina'])).toEqual([false, true])
    expect(at('undulating-mist', 'jinhsi', ['suisui', 'verina'])).toEqual([false, false])
  })
})
