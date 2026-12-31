// @vitest-environment jsdom
import { currentScoringSettings } from 'lib/games/shared/buildWeights'
import { scoringStore } from 'lib/games/shared/scoringOverrides'
import { hasSkillData } from 'lib/games/wuwa/damage/damage'
import {
  CHARACTERS,
  SONATA_SETS,
  WEAPONS,
} from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { ROLE_SETS } from 'lib/games/wuwa/data/recommendations'
import { isSupport } from 'lib/games/wuwa/data/statPriorities'
import {
  ENTERS_AFTER,
  TEAMS,
} from 'lib/games/wuwa/data/teams'
import {
  type WuwaDamageSettings,
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { wuwaSupportScore } from 'lib/games/wuwa/optimizer/supportScore'
import {
  defaultWuwaCharacter,
  wuwaRoster,
} from 'lib/games/wuwa/state/roster'
import { computeWuwaStats } from 'lib/games/wuwa/stats/computeStats'
import { SET_TEAM_BUFFS } from 'lib/games/wuwa/team/buffs'
import {
  STANDARD_WEAPONS,
  withStandardTeam,
} from 'lib/games/wuwa/team/standardTeammates'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import {
  afterEach,
  describe,
  expect,
  it,
} from 'vitest'

const noEchoes: Echo[] = []
const setupOf = (charId: string, settings: WuwaDamageSettings, saved: CharacterState[] = []) =>
  wuwaDamageSetup(defaultWuwaCharacter(charId), settings, [], undefined, true, { characters: wuwaRoster(saved), echoes: noEchoes })
const buffs = (charId: string, settings = wuwaScoringDefaults(charId)) =>
  Object.fromEntries(setupOf(charId, settings).teamResult.applied.map((entry) => [entry.key, entry.value]))

describe('standard builds for the Default team', () => {
  afterEach(() => {
    localStorage.clear()
    scoringStore('wuwa').getState().reload()
  })

  it('has a team for every damage dealer, and a weapon of the right type for every teammate', () => {
    // Buling heals; she just has no stat priorities yet
    const dealers = Object.keys(CHARACTERS).filter((id) => hasSkillData(id) && !isSupport(id) && id !== 'buling')
    // Rover (Aero) is a healer whose team the user named
    expect(Object.keys(TEAMS).sort()).toEqual([...dealers, 'rover-aero'].sort())
    expect(isSupport('rover-aero')).toBe(true)
    for (const [id, mates] of Object.entries(TEAMS)) {
      expect(new Set([id, ...mates.map((mate) => mate.id)]).size, id).toBe(3)
      for (const mate of mates) {
        expect(WEAPONS[STANDARD_WEAPONS[mate.id]]?.weaponType, mate.id).toBe(CHARACTERS[mate.id].weaponType)
        if (mate.fourPiece) expect(SONATA_SETS[mate.fourPiece], mate.fourPiece).toBeDefined()
      }
    }
  })

  it('gives the same buffs whatever the save has, and only in Default', () => {
    const settings = wuwaScoringDefaults('carlotta')
    const shorekeeper = { ...defaultWuwaCharacter('the-shorekeeper'), level: 20, sequence: 6 }
    expect(setupOf('carlotta', settings, [shorekeeper]).damageSetup).toEqual(setupOf('carlotta', settings).damageSetup)
    // Full from 250% Energy Regen
    expect(buffs('carlotta')).toMatchObject({ 'the-shorekeeper:inner-stellarealm': 12.5, 'the-shorekeeper:supernal-stellarealm': 25 })

    scoringStore('wuwa').getState().setMode('carlotta', 'custom')
    const custom = currentScoringSettings('wuwa', 'carlotta', settings)
    expect(custom).toEqual({ ...settings, standardTeam: false })
    expect(buffs('carlotta', custom)['the-shorekeeper:supernal-stellarealm']).toBeLessThan(25)
  })

  it('makes five full echoes, enough Energy Regen for healers, and different sets for two teammates', () => {
    const roster = { characters: wuwaRoster([]), echoes: noEchoes }
    const healers = ['the-shorekeeper', 'lily']
    const { characters, echoes } = withStandardTeam({ teammates: healers, teammateOverrides: {}, standardTeam: true }, roster)
    expect(echoes).toHaveLength(10)
    const sets = healers.map((id) => {
      const mate = characters.find((c) => c.charId === id)!
      const worn = echoes.filter((echo) => mate.echoIds.includes(echo.id))
      expect(worn.reduce((sum, echo) => sum + echo.cost, 0)).toBe(12)
      for (const echo of worn) expect(new Set(echo.substats.map((sub) => sub.stat)).size).toBe(5)
      expect(computeWuwaStats(mate, worn).stats.energyRegen).toBeGreaterThanOrEqual(260)
      return worn[0].setId
    })
    expect(new Set(sets).size).toBe(2)
    expect(withStandardTeam({ teammates: healers, teammateOverrides: {}, standardTeam: false }, roster)).toBe(roster)
  })

  it('lets two teammates wear a set that only helps its wearer', () => {
    const [first] = wuwaMetadata('carlotta').simulation!.sets
    expect(first.some((setId) => SET_TEAM_BUFFS[setId])).toBe(false)
    const { echoes } = withStandardTeam({
      teammates: ['the-shorekeeper', 'carlotta'],
      teammateOverrides: { 'the-shorekeeper': { fourPiece: first[0] } },
      standardTeam: true,
    }, { characters: wuwaRoster([]), echoes: noEchoes })
    expect(echoes.filter((echo) => echo.id.startsWith('standard-carlotta-') && echo.setId === first[0]).length).toBeGreaterThan(0)
  })

  it('scores Rover (Aero) by their healing, with the user\'s team', () => {
    expect(wuwaScoringDefaults('rover-aero').teammates).toEqual(['ciaccona', 'cartethyia'])
    const roster = withStandardTeam({ teammates: ['rover-aero'], teammateOverrides: {}, standardTeam: true }, { characters: wuwaRoster([]), echoes: noEchoes })
    const rover = roster.characters.find((c) => c.charId === 'rover-aero')!
    expect(roster.echoes.map((echo) => echo.setId)).toEqual(Array(5).fill('rejuvenating-glow'))
    const worn = roster.echoes.map((echo) => (echo.cost === 3 ? { ...echo, mainStat: 'atkPct' as const } : echo))
    expect(wuwaSupportScore(rover, worn)).toMatchObject({ measures: 'healing' })
    expect(wuwaSupportScore(rover, worn)!.percent).toBeGreaterThan(70)
  })

  it('leaves the main DPS\'s Outro out for whoever is played for them, unless it is switched on', () => {
    const outros = (charId: string, settings = wuwaScoringDefaults(charId)) =>
      setupOf(charId, settings).teamResult.applied.filter((entry) => entry.buff.incoming)
    for (const [id, mates] of Object.entries(TEAMS)) {
      if (!ROLE_SETS[id]?.[0].team || ENTERS_AFTER[id]) continue
      const main = mates.map((mate) => mate.id).filter((mate) => !isSupport(mate) && !ROLE_SETS[mate]?.[0].team)
      expect(main, id).toHaveLength(1)
      expect(outros(id).filter((entry) => entry.counted && main.includes(entry.giver.charId)).map((entry) => entry.key), id).toEqual([])
    }
    const entries = outros('yangyang')
    expect(entries.map((entry) => entry.giver.charId)).toContain('changli')
    const on = Object.fromEntries(entries.map((entry) => [entry.key, true]))
    expect(
      outros('yangyang', { ...wuwaScoringDefaults('yangyang'), teamSettings: on }).some((entry) => entry.giver.charId === 'changli' && entry.counted),
    ).toBe(true)
    // Roccia opens Phrolova's next rotation, Cantarella comes in after Roccia
    const helping = (id: string) => [...new Set(outros(id).filter((entry) => entry.counted).map((entry) => entry.giver.charId))]
    expect(helping('roccia')).toEqual(['phrolova'])
    expect(helping('cantarella')).toEqual(['roccia'])
    // Main damage dealers still get each other's
    expect(outros('brant').some((entry) => entry.counted)).toBe(true)
  })

  it('keeps the user\'s Unison team as they play it', () => {
    expect(buffs('hsin')).toMatchObject({
      'suoming:aligned-seals': 70,
      'lily:set-flower-of-tinged-yearning': 10,
      'lily:set-flower-of-tinged-yearning-unison': 15,
    })
  })

  it('has Denia in Tune Strain mode for Qingxiao and Luuk Herssen', () => {
    for (const id of ['qingxiao', 'luuk-herssen']) {
      expect(buffs(id)).toMatchObject({
        'denia:outro-all': 15,
        'denia:outro-more': 25,
        'denia:etched-colors-tune': 10,
        'denia:etched-colors-tune-rate': 40,
        'denia:etched-colors': 0,
      })
    }
    expect(buffs('aemeath', { ...wuwaScoringDefaults('aemeath'), teammates: ['denia'] })).toMatchObject({ 'denia:etched-colors-tune': 0 })
  })

  it('has Phoebe in Confession for Zani only, and counts the Fusion Resonators Lupa has', () => {
    expect(buffs('zani')).toMatchObject({ 'phoebe:outro-res': 10, 'phoebe:confession-frazzle': 100 })
    expect(buffs('rover-spectro', { ...wuwaScoringDefaults('rover-spectro'), teammates: ['phoebe'] })).toMatchObject({ 'phoebe:outro-res': 0 })
    expect(buffs('encore')['lupa:glory-res']).toBe(6)
    expect(buffs('changli')['lupa:glory-res']).toBe(15)
  })
})
