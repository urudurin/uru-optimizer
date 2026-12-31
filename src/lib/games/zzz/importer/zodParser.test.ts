import { AGENTS } from 'lib/games/zzz/data/agents'
import {
  isZodFile,
  parseZod,
} from 'lib/games/zzz/importer/zodParser'
import { filterPools } from 'lib/games/zzz/optimizer/discOptimizer'
import {
  computeStats,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import {
  describe,
  expect,
  it,
} from 'vitest'

const disc = (uid: number, slotKey: string, mainStatKey: string, over: object = {}) => ({
  setKey: 'BranchBladeSong',
  slotKey,
  level: 15,
  rarity: 'S',
  mainStatKey,
  location: 'Miyabi',
  lock: true,
  trash: false,
  substats: [{ key: 'crit_', upgrades: 3 }, { key: 'atk', upgrades: 1 }, { key: 'hp_', upgrades: 2 }, { key: 'pen', upgrades: 2 }],
  uid,
  ...over,
})
const file = (discs: object[], over: object = {}) => ({
  format: 'ZOD',
  version: 1,
  source: 'Test',
  characters: [{ key: 'Miyabi', level: 60, mindscape: 2, core: 6, wengineKey: 'HailstormShrine', wenginePhase: 3 }],
  discs,
  wengines: [],
  ...over,
})
const empty = { discs: [], builds: [] }

describe('ZOD import', () => {
  it('recognizes the format', () => {
    expect(isZodFile(file([]))).toBe(true)
    expect(isZodFile({ format: 'GOOD' })).toBe(false)
    expect(parseZod(null, empty).warnings).toHaveLength(1)
  })

  it('reads discs, the agent and their W-Engine', () => {
    const { discs, builds, warnings } = parseZod(file([disc(1, '1', 'hp'), disc(2, '5', 'ice_dmg_')]), empty)
    expect(warnings).toEqual([])
    expect(discs[0]).toMatchObject({ id: 'zod-1', slot: 1, setId: 'branch-blade-song', main: { stat: 'HP', value: 2200 }, locked: true, equippedBy: '1091' })
    expect(discs[0].substats).toContainEqual({ stat: 'CRIT Rate', rolls: 3 })
    expect(discs[1].main).toEqual({ stat: 'Element DMG%', value: 30, element: 'Ice' })
    expect(builds).toEqual([expect.objectContaining({
      id: 'zod-1091',
      agentId: '1091',
      mindscapeLevel: 2,
      wEngineId: '14109',
      wEngineRefinement: 3,
      discIds: { 1: 'zod-1', 5: 'zod-2' },
    })])
  })

  it('keeps the agent\'s level, promotion, Core Skill and skill levels', () => {
    const { builds, warnings } = parseZod(file([], { characters: [{ key: 'Miyabi', level: 50, promotion: 4, core: 2, basic: 3, special: 7 }] }), empty)
    expect(builds[0]).toMatchObject({ level: 50, promotion: 4, coreSkillLevel: 2, skillLevels: { basic: 3, special: 7 } })
    expect(warnings).toEqual([])
  })

  it('reads Awakened Potential, and a 0 keeps the level set by hand', () => {
    const read = (key: string, potential: number, saved = empty as Parameters<typeof parseZod>[1]) =>
      parseZod(file([], { characters: [{ key, level: 60, potential }] }), saved).builds[0]
    // The agents' data loads in the app; tests only have a few
    AGENTS['1021'] = { ...AGENTS['1091'], id: '1021', name: 'Nekomata' }
    const nekomata = read('Nekomata', 3)
    expect(nekomata.potential).toBe(3)
    expect(read('Nekomata', 0).potential).toBeUndefined()
    expect(read('Nekomata', 0, { discs: [], builds: [nekomata] }).potential).toBe(3)
    // Miyabi has none
    expect(read('Miyabi', 3).potential).toBeUndefined()
    delete AGENTS['1021']
  })

  it('takes the W-Engine from the list when the agent has none, and scales A-rank main stats', () => {
    const input = file([disc(1, '5', 'atk_', { rarity: 'A', level: 12, substats: [] })], {
      characters: [{ key: 'Miyabi', level: 60, core: 6 }],
      wengines: [{ key: 'HailstormShrine', level: 20, modification: 1, phase: 2, location: 'Miyabi' }],
    })
    const { discs, builds } = parseZod(input, empty)
    expect(discs[0].main.value).toBe(20)
    expect(builds[0]).toMatchObject({ wEngineId: '14109', wEngineRefinement: 2, wEngineLevel: 20, wEngineModification: 1 })
  })

  it('keeps saved ids for the same disc and build, once each', () => {
    const [first] = parseZod(file([disc(1, '1', 'hp')]), empty).discs
    const saved = { discs: [{ ...first, id: '77' }], builds: [{ ...parseZod(file([]), empty).builds[0], id: 'mine' }] }
    const again = parseZod(file([disc(1, '1', 'hp'), disc(2, '1', 'hp', { location: '' })]), saved)
    expect(again.discs.map((d) => d.id)).toEqual(['77', 'zod-2'])
    expect(again.builds[0]).toMatchObject({ id: 'mine', discIds: { 1: '77' } })
  })

  it('skips what it does not know and says so', () => {
    const { discs, warnings } = parseZod(
      file([disc(1, '1', 'hp', { setKey: 'NewSet' }), disc(2, '1', 'crit_'), disc(3, '9', 'hp'), disc(4, '2', 'atk', { location: 'Nobody' })]),
      empty,
    )
    expect(discs.map((d) => d.id)).toEqual(['zod-4'])
    expect(discs[0].equippedBy).toBeUndefined()
    expect(warnings.map((w) => w.message).join(' ')).toMatch(/2 discs.*NewSet.*Nobody/)
  })

  it('another element\'s DMG disc gives an agent nothing and is left out of searches', () => {
    const { discs } = parseZod(file([disc(1, '5', 'ice_dmg_', { substats: [] }), disc(2, '5', 'fire_dmg_', { substats: [] })]), empty)
    const agent = AGENTS['1091']
    const dmg = (d: typeof discs) =>
      computeStats({ agent, wEngineRefinement: 1, coreSkillLevel: 6, discs: d, conditions: statScreenConditions() }).stats.elementDmg
    expect(dmg([discs[0]])).toBe(30)
    expect(dmg([discs[1]])).toBe(0)
    expect(filterPools({ agent, discs, filters: { mainStats: {}, excludeEquippedByOthers: false } })[4].map((d) => d.id)).toEqual(['zod-1'])
  })
})
