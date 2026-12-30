// @vitest-environment jsdom
import stats from 'lib/games/genshin/data/generated/stats.json'
import { GENSHIN_RECOMMENDATIONS } from 'lib/games/genshin/data/recommendations'
import {
  genshinDamageDefaults,
  genshinDamageSetup,
  genshinRole,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import { computeGenshinStats } from 'lib/games/genshin/stats/computeStats'
import {
  STANDARD_WEAPONS,
  withStandardTeam,
} from 'lib/games/genshin/team/standardTeammates'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import { currentScoringSettings } from 'lib/games/shared/damageWeights'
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

  it('makes full builds, keeps what the team names and leaves everyone else alone', () => {
    const settings = genshinScoringDefaults('Diluc')
    const roster = { characters: [diluc, ...mates(), character('Zhongli')], artifacts: [] as Artifact[] }
    const { characters, artifacts } = withStandardTeam(settings, roster)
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
    expect(genshinRole(settings, roster).teamSets).toContain('NoblesseOblige')
    const c6 = { ...settings, teammateOverrides: { ...settings.teammateOverrides, Bennett: { rank: 6 } } }
    expect(buffsOf(c6, mates()).total.atk).toBeGreaterThan(buffsOf(settings, mates()).total.atk ?? 0)
  })
})
