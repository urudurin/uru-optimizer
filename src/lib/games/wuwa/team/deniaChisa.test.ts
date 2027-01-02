// @vitest-environment jsdom
import { resolveWuwaCombat } from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  defaultRotation,
} from 'lib/games/wuwa/damage/damage'
import { rotationModes } from 'lib/games/wuwa/damage/rotationModes'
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

// What Denia, Chisa and Mornye do for a team beyond plain stat buffs: Havoc Bane, status limits and Tune Strain - Interfered

const teamSetup = (charId: string, teammates: string[], sequence = 0) =>
  wuwaDamageSetup(
    { ...defaultWuwaCharacter(charId), sequence },
    { ...wuwaScoringDefaults(charId), teammates, teammateOverrides: {} },
    [],
    undefined,
    true,
    { characters: wuwaRoster([]), echoes: [] },
  )
const settingOf = (setup: ReturnType<typeof teamSetup>, id: string) => setup.kit.applied.find(({ effect }) => effect.id === id)?.setting

describe('Havoc Bane', () => {
  const ignored = (charId: string, teammates: string[], sequence = 0) => resolveWuwaCombat(charId, sequence, {}, teammates).defIgnore

  it('lowers DEF 2% per stack for everyone, up to 3 stacks, or 6 with Chisa', () => {
    expect(ignored('camellya', ['verina'])).toBe(0)
    expect(ignored('camellya', ['yangyang-xuanling'])).toBe(6)
    expect(ignored('camellya', ['chisa'])).toBe(12)
    // Once, not per Resonator who inflicts it
    expect(ignored('camellya', ['chisa', 'yangyang-xuanling'])).toBe(12)
    expect(ignored('lupa', ['yangyang-xuanling'])).toBe(6)
    // On top of Chisa's own Thread of Bane
    expect(ignored('chisa', [])).toBe(18 + 12)
  })

  it('can be set by hand', () => {
    expect(resolveWuwaCombat('camellya', 0, { 'havoc-bane': 1 }, ['chisa']).defIgnore).toBe(2)
  })

  it('feeds Yangyang: Xuanling\'s Unbroken Vow as far as the limit goes', () => {
    const vow = (teammates: string[], sequence = 0) => resolveWuwaCombat('yangyang-xuanling', sequence, {}, teammates).amplify.all
    expect(vow(['suisui'])).toBe(30)
    expect(vow(['chisa'])).toBe(36)
    expect(vow([], 3)).toBe(36)
  })

  it('has Yangyang: Xuanling consume it for Suisui\'s Ceaseless Landscape', () => {
    const given = (charId: string) => teamSetup(charId, ['suisui']).teamResult.applied.filter((a) => a.counted).map((a) => a.buff.id)
    expect(given('yangyang-xuanling')).toEqual(expect.arrayContaining(['ceaseless-landscape-def', 'ceaseless-landscape-res']))
    expect(given('camellya')).not.toContain('ceaseless-landscape-res')
  })
})

describe('Tune Strain - Interfered', () => {
  it('stacks once more per Resonator who responds', () => {
    expect(settingOf(teamSetup('qingxiao', []), 'qingxiao-tune-strain')).toBe(2)
    expect(settingOf(teamSetup('qingxiao', ['denia', 'verina']), 'qingxiao-tune-strain')).toBe(3)
    expect(settingOf(teamSetup('luuk-herssen', ['denia', 'mornye']), 'luuk-herssen-tune-strain')).toBe(4)
    // Nobody plays Tune Strain here
    expect(settingOf(teamSetup('mornye', ['aemeath', 'denia']), 'mornye-tune-strain')).toBe(0)
  })

  it('gets Tune Break Boost from Denia: 10, 20 with her Reel of Spliced Memories, and 40 more from Mornye\'s Off-Tune Buildup Rate', () => {
    const boost = (teammates: string[]) => teamSetup('qingxiao', teammates).teamResult.tuneBreakBoost
    expect(boost(['denia', 'verina'])).toBe(30)
    expect(boost(['denia', 'mornye'])).toBe(70)
  })

  it('counts Mornye\'s Interfered Marker for part of the time, for teams with Tune Rupture or Tune Strain', () => {
    const marker = (charId: string) => teamSetup(charId, ['mornye']).teamResult.applied.find(({ buff }) => buff.id === 'interfered-marker-uptime')!.setting
    expect(marker('qingxiao')).toBe(40)
    expect(marker('aemeath')).toBe(40)
    expect(marker('hsin')).toBe(0)
  })
})

describe('Denia', () => {
  it('plays Resonance Mode - Tune Strain with Qingxiao or Luuk Herssen, Fusion Burst otherwise', () => {
    expect(defaultRotation('denia', ['qingxiao', 'mornye']).counts['status:burst']).toBeUndefined()
    expect(defaultRotation('denia', ['aemeath']).counts['status:burst']).toBeGreaterThan(0)
    const strain = teamSetup('denia', ['qingxiao', 'mornye'])
    expect(strain.kit.tuneBreakBoost).toBe(50)
    expect(strain.kit.bonus.fusionDmg).toBeUndefined()
    // The same as her mode button gives
    const mode = rotationModes('denia', ['qingxiao', 'mornye']).find(({ id }) => id === 'tune-strain')!
    for (const id of ['denia-tune-strain', 'denia-tune-rate', 'denia-tune-boost', 'denia-etched-colors']) {
      expect(settingOf(strain, id), id).toBe(mode.combatSettings[id])
    }
    expect(teamSetup('denia', ['aemeath']).kit).toMatchObject({ tuneStrain: 0, tuneBreakBoost: 0, bonus: { fusionDmg: 30 } })
  })

  it('counts her Breakdown Form attacks as Resonance Liberation DMG with Void Particle', () => {
    const { retype } = resolveWuwaCombat('denia', 0, {})
    const labels = characterHits('denia').map((hit) => hit.label)
    const starts = retype.flatMap(({ labelStart }) => labelStart ?? [])
    expect(retype.every(({ to }) => to === 'liberation')).toBe(true)
    for (const start of starts) expect(labels.some((label) => label.startsWith(start)), start).toBe(true)
    expect(resolveWuwaCombat('denia', 0, { 'denia-void-particle': false }).retype).toEqual([])
  })
})
