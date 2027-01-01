// @vitest-environment jsdom
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import stats from 'lib/games/genshin/data/generated/stats.json'
import {
  GENSHIN_RECOMMENDATIONS,
  OFF_FIELD,
} from 'lib/games/genshin/data/recommendations'
import {
  genshinDamageDefaults,
  genshinDamageSetup,
  genshinRole,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import { computeGenshinStats } from 'lib/games/genshin/stats/computeStats'
import { SET_4PC_BUFFS } from 'lib/games/genshin/team/buffs'
import {
  STANDARD_WEAPONS,
  withStandardTeam,
} from 'lib/games/genshin/team/standardTeammates'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import { currentScoringSettings } from 'lib/games/shared/buildWeights'
import {
  customDefaults,
  scoringStore,
} from 'lib/games/shared/scoringOverrides'
import {
  afterEach,
  describe,
  expect,
  it,
} from 'vitest'

const character = (id: string, extra: Partial<GenshinCharacter> = {}): GenshinCharacter => ({
  id,
  name: id,
  level: 90,
  constellation: 0,
  artifactIds: {},
  stats: {},
  statsDate: '',
  ...extra,
})

const diluc = character('Diluc', { element: 'Pyro' })
const mates = (extra: Partial<GenshinCharacter> = {}) => [
  character('Bennett', { element: 'Pyro', ...extra }),
  character('Furina', { element: 'Hydro', ...extra }),
  character('Xianyun', { element: 'Anemo', ...extra }),
]
const buffsOf = (settings: ReturnType<typeof genshinScoringDefaults>, team: GenshinCharacter[]) =>
  genshinDamageSetup(diluc, settings, undefined, { characters: [diluc, ...team], artifacts: [] }).teamBuffs

describe('standard builds for the Default team', () => {
  afterEach(() => {
    localStorage.clear()
    scoringStore('genshin').getState().reload()
  })

  it('has a real weapon for every recommended teammate', () => {
    const weapons = stats.weapons as Record<string, { rarity: number } | undefined>
    for (const { teammates = [] } of Object.values(GENSHIN_RECOMMENDATIONS)) {
      for (const { id } of teammates) expect(STANDARD_WEAPONS[id], id).toBeDefined()
    }
    for (const [id, [weapon, rarity]] of Object.entries(STANDARD_WEAPONS)) expect(weapons[weapon]?.rarity, id).toBe(rarity)
  })

  it('has no two default teammates in the same team set', () => {
    // The user's own Zibai team keeps its sets
    const problems = Object.keys(GENSHIN_RECOMMENDATIONS).filter((id) => id !== 'Zibai').flatMap((id) => {
      const settings = genshinScoringDefaults(id)
      const roster = { characters: settings.teammates.map((mate) => character(mate, { element: elementOfCharacter(mate) })), artifacts: [] }
      const buffs = genshinRole(settings, roster, id).teamSets.filter((set) => SET_4PC_BUFFS[set])
      return new Set(buffs).size === buffs.length ? [] : [`${id}: ${buffs.join(', ')}`]
    })
    expect(problems).toEqual([])
  })

  it('gives the same buffs whatever the save has', () => {
    const settings = genshinScoringDefaults('Diluc')
    expect(settings.teammates).toEqual(['Bennett', 'Furina', 'Xianyun'])
    const unsaved = buffsOf(settings, mates())
    const saved = buffsOf(settings, mates({ level: 40, constellation: 6, weapon: { id: 'DullBlade', name: 'Dull Blade', rarity: 1, level: 1, refinement: 1 } }))
    expect(saved).toEqual(unsaved)
    // Bennett: base ATK of 191 + Skyward Blade's 608
    expect(unsaved.total.atk).toBeGreaterThan(700)
  })

  it('uses the saved teammates in Custom and in the optimizer', () => {
    const defaults = genshinScoringDefaults('Diluc')
    expect(genshinDamageDefaults('Diluc').standardTeam).toBe(false)
    expect(currentScoringSettings('genshin', 'Diluc', defaults).standardTeam).toBe(true)
    scoringStore('genshin').getState().setMode('Diluc', 'custom')
    const custom = currentScoringSettings('genshin', 'Diluc', defaults)
    expect(custom).toEqual({ ...defaults, standardTeam: false })
    expect(buffsOf(custom, mates()).total.atk).toBeLessThan(200)
    expect(customDefaults({ teammates: [] })).toEqual({ teammates: [] })
  })

  it('gives the main damage dealers a full team, with the reactions their kit needs', () => {
    const teamOf = (id: string) => genshinScoringDefaults(id).teammates
    for (
      const id of ['Skirk', 'Kinich', 'Varesa', 'Nahida', 'YumemizukiMizuki', 'Razor', 'Ningguang', 'Sethos', 'ShikanoinHeizou', 'Freminet']
        .concat('Sandrone', 'Odette', 'Lohen', 'Vesna', 'TravelerCryo')
    ) {
      expect(new Set(teamOf(id)).size, id).toBe(3)
      expect(teamOf(id), id).not.toContain(id)
    }
    // The user's team for Dehya
    expect(teamOf('Dehya')).toEqual(['Kinich', 'Emilie', 'Bennett'])
    // Skirk only works with Hydro and Cryo teammates, Vesna's Spirit Blades need a Cryo one
    expect(teamOf('Skirk').every((id) => ['Hydro', 'Cryo'].includes(elementOfCharacter(id) ?? ''))).toBe(true)
    expect(teamOf('Vesna').some((id) => elementOfCharacter(id) === 'Cryo')).toBe(true)
  })

  it('leaves on-field buffs out for characters who fight off the field', () => {
    const settings = genshinScoringDefaults('Ororon')
    expect(settings).toMatchObject({ onField: false, teammates: ['Chasca', 'Furina', 'Bennett'] })
    const ororon = character('Ororon', { element: 'Electro' })
    const roster = { characters: [ororon, character('Chasca', { element: 'Anemo' }), ...mates()], artifacts: [] }
    const atk = (onField: boolean) => genshinDamageSetup(ororon, { ...settings, onField }, undefined, roster).teamBuffs.total.atk ?? 0
    expect(atk(false)).toBe(0)
    expect(atk(true)).toBeGreaterThan(700)
    // Pyronado keeps Bennett's ATK from when it was cast
    expect(genshinScoringDefaults('Xiangling').onField).toBe(true)
    for (const id of OFF_FIELD) expect(GENSHIN_RECOMMENDATIONS[id], id).toBeDefined()
  })

  it('counts a set buff once when the character and a teammate wear the same set', () => {
    const settings = (fourPiece: string) => ({
      ...genshinDamageDefaults('Diluc'),
      teammates: ['Bennett'],
      teammateOverrides: { Bennett: { fourPiece } },
    })
    const atk = (mateSet: string, ownSet: string) => {
      const setup = genshinDamageSetup(diluc, settings(mateSet), ownSet, { characters: [diluc, ...mates()], artifacts: [] })
      return (setup.teamBuffs.premod.atkPct ?? 0) + (setup.resolvedCombat.premod.atkPct ?? 0)
    }
    for (const set of ['NoblesseOblige', 'TenacityOfTheMillelith']) {
      const none = atk('none', 'GladiatorsFinale')
      expect(atk(set, 'GladiatorsFinale') - none, set).toBe(20)
      expect(atk('none', set) - none, set).toBe(20)
      expect(atk(set, set) - none, set).toBe(20)
    }
    // Two different sets still add up
    expect(atk('NoblesseOblige', 'TenacityOfTheMillelith')).toBe(atk('none', 'GladiatorsFinale') + 40)

    // Heart of the Furnace: the wearer's own ATK stays, the party's Stellar DMG counts once
    const sandrone = character('Sandrone', { element: 'Cryo' })
    const stellar = (mateSet: string, ownSet: string) =>
      genshinDamageSetup(
        sandrone,
        { ...genshinDamageDefaults('Sandrone'), teammates: ['Anastasya'], teammateOverrides: { Anastasya: { fourPiece: mateSet } } },
        ownSet,
        { characters: [sandrone, character('Anastasya', { element: 'Cryo' })], artifacts: [] },
      )
    const bonus = (mateSet: string, ownSet: string) => stellar(mateSet, ownSet).damageSetup.reactionBonus?.stellarconduct ?? 0
    const furnace = 'HeartOfTheFurnace'
    expect(bonus(furnace, furnace)).toBe(bonus('none', furnace))
    expect(bonus(furnace, furnace)).toBe(bonus(furnace, 'BlizzardStrayer'))
    expect(bonus(furnace, furnace) - bonus('none', 'BlizzardStrayer')).toBe(50)
    expect(stellar(furnace, furnace).resolvedCombat.premod.atkPct).toBe(stellar('none', furnace).resolvedCombat.premod.atkPct)
  })

  it('gives an off-field Raiden full Elemental Mastery in Hyperbloom teams only', () => {
    const mains = (characterId: string, ...teammates: string[]) => {
      const roster = { characters: teammates.map((mate) => character(mate, { element: elementOfCharacter(mate) })), artifacts: [] as Artifact[] }
      const settings = { teammates, teammateOverrides: {}, onField: true, standardTeam: true }
      const { artifacts } = withStandardTeam(settings, roster, characterId)
      return artifacts.filter((a) => a.id.startsWith('standard-RaidenShogun')).map((a) => a.main.stat)
    }
    expect(mains('Eula', 'RaidenShogun', 'Rosaria')).not.toContain('elementalMastery')
    expect(mains('Nahida', 'RaidenShogun', 'Xingqiu').filter((stat) => stat === 'elementalMastery')).toHaveLength(3)
  })

  it('makes full builds, keeps what the team names and leaves everyone else alone', () => {
    const settings = genshinScoringDefaults('Diluc')
    const roster = { characters: [diluc, ...mates(), character('Zhongli')], artifacts: [] as Artifact[] }
    const { characters, artifacts } = withStandardTeam(settings, roster, 'XX')
    expect(characters.map((c) => c.id)).toEqual(roster.characters.map((c) => c.id))
    expect(characters[0]).toBe(diluc)
    expect(characters[4]).toBe(roster.characters[4])
    expect(artifacts).toHaveLength(15)
    const bennett = characters[1]
    const worn = artifacts.filter((a) => Object.values(bennett.artifactIds).includes(a.id))
    expect(worn).toHaveLength(5)
    // 40 average rolls, none matching its artifact's main stat
    expect(worn.flatMap((a) => a.substats).reduce((sum, sub) => sum + sub.rolls, 0)).toBe(40)
    expect(worn.some((a) => a.substats.some((sub) => sub.stat === a.main.stat))).toBe(false)
    expect(computeGenshinStats(bennett, worn).stats.hp).toBeGreaterThan(20000)
    expect(genshinRole(settings, roster, 'XX').teamSets).toContain('NoblesseOblige')
    const c6 = { ...settings, teammateOverrides: { ...settings.teammateOverrides, Bennett: { rank: 6 } } }
    expect(buffsOf(c6, mates()).total.atk).toBeGreaterThan(buffsOf(settings, mates()).total.atk ?? 0)
  })
})
