import { rotationDamage } from 'lib/games/wuwa/damage/damage'
import {
  modeInUse,
  modeRotation,
  rotationModes,
} from 'lib/games/wuwa/damage/rotationModes'
import {
  SET_TEAM_TRIGGERS,
  SET_TRIGGERS,
  setEffectStarts,
  TWO_MODES,
  usualMode,
} from 'lib/games/wuwa/damage/setTriggers'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { wuwaBenchmarkVariants } from 'lib/games/wuwa/optimizer/analysis'
import {
  wuwaDamageDefaults,
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { wuwaRoster } from 'lib/games/wuwa/state/roster'
import type { WuwaStats } from 'lib/games/wuwa/stats/computeStats'
import { withStandardTeam } from 'lib/games/wuwa/team/standardTeammates'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

describe('sets that depend on the team or the build', () => {
  it('Anna: Thorns of Ambition in Concord mode, Pact of Neonlight Leap in Rupture mode (the user)', () => {
    const first = (...teammates: string[]) => wuwaMetadata('anna', usualMode('anna', teammates)).simulation!.sets[0]
    expect(first('suoming', 'mornye')).toEqual(['thorns-of-ambition'])
    expect(first('aemeath', 'mornye')).toEqual(['pact-of-neonlight-leap'])
    expect(first('lynae', 'mornye')).toEqual(['pact-of-neonlight-leap'])
    // Her Default team is a Concord one
    expect(wuwaMetadata('anna').simulation!.sets).toEqual([['thorns-of-ambition'], ['pact-of-neonlight-leap']])
    // Thorns of Ambition needs Tune Concord
    expect(SET_TEAM_TRIGGERS['set-thorns-of-ambition']('anna', ['suoming'])).toBe(true)
    expect(SET_TEAM_TRIGGERS['set-thorns-of-ambition']('anna', ['aemeath'])).toBe(false)
  })

  it('Anna as a standard teammate wears the one for that team', () => {
    const worn = (charId: string) => {
      const settings = { teammates: ['anna'], teammateOverrides: {}, standardTeam: true }
      return [...new Set(withStandardTeam(settings, { characters: wuwaRoster([]), echoes: [] as Echo[] }, charId).echoes.map((echo) => echo.setId))]
    }
    expect(worn('aemeath')).toEqual(['pact-of-neonlight-leap'])
    expect(worn('suoming')).toEqual(['thorns-of-ambition'])
  })

  it('reads the Resonance Mode from the Rotation card\'s buttons, and from the team without one', () => {
    for (const id of TWO_MODES) {
      // Lynae has no button: her mode follows the team
      if (id !== 'lynae') expect(rotationModes(id).length, id).toBe(2)
      for (const mode of rotationModes(id)) {
        const settings = { ...wuwaDamageDefaults(id), teammates: [], combatSettings: mode.combatSettings }
        expect(modeInUse(id, { ...settings, rotation: modeRotation(mode, settings.rotation) }), id).toBe(mode.id)
      }
      // The Default score's rotation and team say the same
      const scoring = wuwaScoringDefaults(id)
      expect(modeInUse(id, scoring), id).toBe(usualMode(id, scoring.teammates))
    }
    expect(usualMode('lynae', ['luuk-herssen', 'mornye'])).toBe('tune-strain')
    expect(usualMode('verina', ['hsin'])).toBeUndefined()
  })

  it('Denia and Lily: sets by mode and by team (the user)', () => {
    const clawprint = ['flaming-clawprint']
    const mates = ['aemeath', 'lupa']
    expect(wuwaMetadata('denia', undefined, { teammates: mates }).simulation!.sets[0]).toEqual(clawprint)
    expect(wuwaMetadata('denia', undefined, { teammates: mates, setOf: () => 'flaming-clawprint' }).simulation!.sets[0]).toEqual(['chromatic-foam'])
    expect(wuwaMetadata('denia', undefined, { teammates: ['aemeath', 'mornye'] }).simulation!.sets[0]).toEqual(['chromatic-foam'])
    // Standard builds follow it, unless Lupa's set was changed
    const worn = (id: string, teammateOverrides = {}) => {
      const settings = { teammates: ['denia', 'lupa'], teammateOverrides, standardTeam: true }
      const { echoes } = withStandardTeam(settings, { characters: wuwaRoster([]), echoes: [] as Echo[] }, 'aemeath')
      return echoes.find((echo) => echo.id.startsWith(`standard-${id}-`))!.setId
    }
    expect([worn('denia'), worn('lupa')]).toEqual(['flaming-clawprint', 'moonlit-clouds'])
    expect(worn('denia', { lupa: { fourPiece: 'flaming-clawprint' } })).toBe('chromatic-foam')

    const lily = (...teammates: string[]) => wuwaMetadata('lily', undefined, { teammates }).simulation!.sets[0]
    expect(lily('hsin', 'suoming')).toEqual(['flower-of-tinged-yearning'])
    expect(lily('hsin', 'rover-electro')).toEqual(['rejuvenating-glow'])
    expect(lily('galbrena', 'qiuyuan')).toEqual(['rejuvenating-glow'])
  })

  it('Suoming: Heart of Sworn Vigil in a Unison team; Suisui keeps her Song next to Xuanling (the user)', () => {
    const suoming = (...teammates: string[]) => wuwaMetadata('suoming', undefined, { teammates }).simulation!.sets[0]
    expect(suoming('hsin', 'lily')).toEqual(['heart-of-sworn-vigil'])
    expect(suoming('denia', 'mornye')).toEqual(['moonlit-clouds'])
    const settings = { teammates: ['yangyang-xuanling', 'suisui'], teammateOverrides: {}, standardTeam: true }
    const { echoes } = withStandardTeam(settings, { characters: wuwaRoster([]), echoes: [] as Echo[] }, 'chisa')
    expect([...new Set(echoes.map((echo) => echo.setId))]).toEqual(['song-of-feathered-trace'])
  })

  it('takes the set for the mode as the benchmark, not one for the other mode', () => {
    const sets = (
      mode: 'fusion-burst' | 'tune-strain',
    ) => [...new Set(wuwaBenchmarkVariants([], wuwaMetadata('denia', mode)).flat().map((echo) => echo.setId).filter((setId) => setId !== ''))]
    expect(sets('fusion-burst')).toEqual(['chromatic-foam'])
    expect(sets('tune-strain')).toEqual(['reel-of-spliced-memories'])
  })

  it('Denia: no Fusion Burst in Tune Strain mode, so other sets', () => {
    const sets = (mode: 'fusion-burst' | 'tune-strain') => wuwaMetadata('denia', mode).simulation!.sets[0]
    expect(sets('fusion-burst')).toEqual(['chromatic-foam'])
    expect(sets('tune-strain')).toEqual(['reel-of-spliced-memories'])
    for (const id of ['set-trailblazing-star', 'set-chromatic-foam']) {
      expect(SET_TRIGGERS[id]('denia', ['aemeath'])).toBe(true)
      expect(SET_TRIGGERS[id]('denia', ['qingxiao'])).toBe(false)
    }
    // A mode picked by hand wins over the team's
    expect(setEffectStarts('denia', ['qingxiao'], 'fusion-burst')).not.toHaveProperty('set-trailblazing-star')
    expect(setEffectStarts('denia', ['qingxiao'])).toMatchObject({ 'set-trailblazing-star': false })
  })

  it('Lucilla: Wishes of Quiet Snowfall first in Glacio Chafe mode (the user), Dream of the Lost in Echo mode', () => {
    const roles = (mode: 'glacio-chafe' | 'echo') => wuwaMetadata('lucilla', mode).simulation!.roles!
    expect(roles('glacio-chafe')[0]).toMatchObject({ sets: [['wishes-of-quiet-snowfall'], ['moonlit-clouds']], active: true })
    expect(roles('echo')[0]).toMatchObject({ sets: [['freezing-frost', 'dream-of-the-lost']], active: true })
  })

  it('Tidebreaking Courage: its 30% DMG starts at 250% Energy Regen', () => {
    const brant = { charId: 'brant', level: 90, sequence: 0 } as CharacterState
    const { damageSetup, fullSetBonus } = wuwaDamageSetup(brant, wuwaDamageDefaults('brant'), [], undefined, true, {
      characters: wuwaRoster([brant]),
      echoes: [],
    })
    const bonus = fullSetBonus!['tidebreaking-courage'].dmgAt250Er!
    expect(bonus).toBe(30)
    const gain = (energyRegen: number) => {
      const stats = { atk: 2000, hp: 20000, def: 1000, critRate: 50, critDmg: 200, energyRegen, elementDmg: 40 } as WuwaStats
      return rotationDamage({ ...stats, dmgAt250Er: bonus }, damageSetup) / rotationDamage(stats, damageSetup)
    }
    expect(gain(249)).toBe(1)
    // 30 points on at least 140% from Fusion DMG and his kit
    expect(gain(250)).toBeGreaterThan(1.1)
    expect(gain(250)).toBeLessThanOrEqual(1 + 30 / 140 + 1e-9)
  })
})
