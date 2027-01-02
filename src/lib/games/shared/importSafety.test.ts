import {
  characterHits,
  migrateRotationCounts,
} from 'lib/games/genshin/damage/damage'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import { fetchEnkaProfile } from 'lib/games/shared/enka'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  equipZzzDiscs,
  zzzPiecesTaken,
} from 'lib/games/zzz/state/zzzState'
import { ZzzStats } from 'lib/games/zzz/types'
import type { Disc } from 'lib/games/zzz/types'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

// Imports and saves that must not lose gear, in the real stores of all three games. Made-up data

const storage = new Map<string, string>()
let full = false

beforeEach(() => {
  storage.clear()
  full = false
  vi.resetModules()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (full) throw new Error('QuotaExceededError')
      storage.set(key, value)
    },
    removeItem: (key: string) => storage.delete(key),
    key: (index: number) => [...storage.keys()][index] ?? null,
    get length() {
      return storage.size
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

const artifact = (id: string, more: Partial<Artifact> = {}): Artifact => ({
  id,
  slot: 'flower',
  setId: 'GildedDreams',
  setName: 'Gilded Dreams',
  rarity: 5,
  level: 0,
  main: { stat: 'hp', value: 717 },
  substats: [{ stat: 'critRate', value: 3.5, rolls: 1 }, { stat: 'critDmg', value: 7, rolls: 1 }, { stat: 'atk', value: 18, rolls: 1 }],
  ...more,
})
const character = (id: string, artifactIds: GenshinCharacter['artifactIds'] = {}) =>
  ({ id, name: id, element: 'Pyro', level: 90, ascension: 6, constellation: 0, artifactIds, stats: {}, statsDate: '' }) as GenshinCharacter
const genshin = async () => (await import('lib/games/genshin/state/genshinStore')).useGenshinStore

const disc = (id: string, more: Partial<Disc> = {}): Disc => ({
  id,
  slot: 1,
  setId: 'chaos-jazz',
  setName: 'Chaos Jazz',
  rarity: 'S',
  level: 0,
  main: { stat: ZzzStats.HP, value: 550 },
  substats: [{ stat: ZzzStats.CRIT_RATE, rolls: 1 }, { stat: ZzzStats.ATK, rolls: 1 }, { stat: ZzzStats.DEF, rolls: 1 }],
  locked: false,
  ...more,
})
const build = (id: string, agentId: string, discIds: ImportedBuild['discIds']) =>
  ({ id, agentId, name: agentId, element: 'Ice', specialty: 'Anomaly', level: 60, mindscapeLevel: 0, wEngineRefinement: 1, discIds }) as ImportedBuild
const zzz = async () => (await import('lib/games/zzz/state/zzzStore')).useZzzStore

const echo = (id: string, more: Partial<Echo> = {}) =>
  ({ id, defId: 'crownless', setId: 'havoc-eclipse', cost: 4, level: 10, mainStat: 'critRate', substats: [{ stat: 'atkPct', value: 8.6 }], ...more }) as Echo
const resonator = (charId: string, main: string | null) =>
  ({ charId, level: 90, sequence: 0, echoIds: [main, null, null, null, null] }) as unknown as CharacterState
const wuwa = async () => (await import('lib/games/wuwa/state/wuwaStore')).useWuwaStore

describe('One wearer per piece after an import', () => {
  it('takes a piece off the saved character when the import has it on another', async () => {
    const g = await genshin()
    g.getState().importParsed(
      { artifacts: [artifact('a', { equippedBy: 'Bennett' })], characters: [character('Bennett', { flower: 'a' })], warnings: [] },
      'replace',
    )
    g.getState().importParsed(
      { artifacts: [artifact('a', { equippedBy: 'Xiangling' })], characters: [character('Xiangling', { flower: 'a' })], warnings: [] },
      'merge',
    )
    expect(g.getState().characters.map((c) => c.artifactIds)).toEqual([{}, { flower: 'a' }])

    const z = await zzz()
    z.getState().importParsed({ discs: [disc('a', { equippedBy: '1' }), disc('b')], builds: [build('x', '1', { 1: 'a' })], warnings: [] }, 'replace')
    z.getState().importParsed({ discs: [disc('a', { equippedBy: '2' })], builds: [build('y', '2', { 1: 'a' })], warnings: [] }, 'merge')
    expect(z.getState().builds.map((b) => b.discIds)).toEqual([{}, { 1: 'a' }])
    // Taken off in the next import: nobody's, so "exclude worn" doesn't hide it
    z.getState().importParsed({ discs: [], builds: [build('y', '2', {})], warnings: [] }, 'merge')
    expect(z.getState().discs.find((d) => d.id === 'a')?.equippedBy).toBeUndefined()

    const w = await wuwa()
    const nothing = { teams: [], priority: [], warnings: [] }
    w.getState().importParsed({ echoes: [echo('a')], characters: [resonator('jiyan', 'a')], ...nothing }, 'replace')
    w.getState().importParsed({ echoes: [echo('a')], characters: [resonator('aalto', 'a')], ...nothing }, 'merge')
    expect(w.getState().characters.map((c) => c.echoIds[0])).toEqual([null, 'a'])
  })

  it('"gear only" keeps what everyone wears, except pieces that are gone', async () => {
    const g = await genshin()
    g.getState().importParsed({
      artifacts: [artifact('a', { equippedBy: 'Bennett' }), artifact('gone', { slot: 'plume', equippedBy: 'Bennett' })],
      characters: [character('Bennett', { flower: 'a', plume: 'gone' }), character('Xiangling')],
      warnings: [],
    }, 'replace')
    g.getState().importParsed(
      { artifacts: [artifact('a', { equippedBy: 'Xiangling' })], characters: [character('Xiangling', { flower: 'a' })], warnings: [] },
      'replace',
      'gear',
    )
    expect(g.getState().characters.map((c) => c.artifactIds)).toEqual([{ flower: 'a' }, {}])
    expect(g.getState().artifacts.map((a) => a.equippedBy)).toEqual(['Bennett'])

    const z = await zzz()
    z.getState().importParsed({ discs: [disc('a', { equippedBy: '1' })], builds: [build('x', '1', { 1: 'a' })], warnings: [] }, 'replace')
    z.getState().importParsed({ discs: [disc('a'), disc('b', { slot: 2 })], builds: [], warnings: [] }, 'replace', 'gear')
    expect(z.getState().builds[0].discIds).toEqual({ 1: 'a' })
    expect(z.getState().discs[0].equippedBy).toBe('1')

    const w = await wuwa()
    const nothing = { teams: [], priority: [], warnings: [] }
    w.getState().importParsed({ echoes: [echo('a')], characters: [resonator('jiyan', 'a')], ...nothing }, 'replace')
    w.getState().importParsed({ echoes: [echo('a')], characters: [], ...nothing }, 'replace', 'gear')
    expect(w.getState().characters[0].echoIds[0]).toBe('a')
  })
})

describe('A piece levelled since the last import', () => {
  it('keeps its id in Genshin, and builds keep wearing it', async () => {
    const g = await genshin()
    const levelled = (id: string, critDmg: number, level = 8) =>
      artifact(id, {
        level,
        substats: [
          { stat: 'critRate', value: 3.5, rolls: 1 },
          { stat: 'critDmg', value: critDmg, rolls: 2 },
          { stat: 'atk', value: 18, rolls: 1 },
          { stat: 'hp', value: 239, rolls: 1 },
        ],
      })
    g.getState().importParsed({ artifacts: [artifact('old')], characters: [], warnings: [] }, 'replace')
    g.getState().importParsed({ artifacts: [levelled('new', 14)], characters: [character('Bennett', { flower: 'new' })], warnings: [] }, 'merge')
    expect(g.getState().artifacts.map((a) => [a.id, a.level])).toEqual([['old', 8]])
    expect(g.getState().characters[0].artifactIds).toEqual({ flower: 'old' })
    // The same contents again, under the source's own name
    g.getState().importParsed({ artifacts: [levelled('new', 14)], characters: [], warnings: [] }, 'merge')
    expect(g.getState().artifacts).toHaveLength(1)
    // A smaller substat, or no new roll for its level: another artifact
    g.getState().importParsed({ artifacts: [levelled('smaller', 7, 12), levelled('same-rolls', 14, 16)], characters: [], warnings: [] }, 'merge')
    expect(g.getState().artifacts).toHaveLength(3)
  })

  it('keeps its id in ZZZ and WuWa', async () => {
    const z = await zzz()
    z.getState().importParsed({ discs: [disc('zod-1')], builds: [], warnings: [] }, 'replace')
    const rolled = { level: 3, substats: [...disc('').substats, { stat: ZzzStats.PEN, rolls: 1 }] }
    z.getState().importParsed({ discs: [disc('enka-9', rolled)], builds: [build('x', '1', { 1: 'enka-9' })], warnings: [] }, 'merge')
    expect(z.getState().discs.map((d) => [d.id, d.level])).toEqual([['zod-1', 3]])
    expect(z.getState().builds[0].discIds).toEqual({ 1: 'zod-1' })
    z.getState().importParsed({ discs: [disc('enka-10', { ...rolled, level: 6 })], builds: [], warnings: [] }, 'merge')
    expect(z.getState().discs).toHaveLength(2)

    const w = await wuwa()
    const nothing = { characters: [], teams: [], priority: [], warnings: [] }
    w.getState().importParsed({ echoes: [echo('a')], ...nothing }, 'replace')
    w.getState().importParsed(
      { echoes: [echo('b', { level: 15, substats: [{ stat: 'atkPct', value: 8.6 }, { stat: 'critRate', value: 6.3 }] })], ...nothing },
      'merge',
    )
    expect(w.getState().echoes.map((e) => [e.id, e.level])).toEqual([['a', 15]])
    w.getState().importParsed({ echoes: [echo('c', { level: 20, substats: [{ stat: 'atkPct', value: 9.4 }] })], ...nothing }, 'merge')
    expect(w.getState().echoes).toHaveLength(2)
  })
})

describe('Saving', () => {
  it('keeps a copy of a save it can\'t read before writing over it', async () => {
    for (const [key, text] of [['genshin-state', '{"version":2,"artifacts":[{"id":"precious"}]}'], ['zzz-state', '{"version":1,"discs":[{"id":"pre']]) {
      storage.set(key, text)
    }
    const [g, z] = [await genshin(), await zzz()]
    const { useSaveHealth } = await import('lib/games/shared/saveHealth')
    g.getState().saveGear(artifact('new'))
    z.getState().saveGear(disc('new'))
    expect(storage.get('genshin-state-unreadable')).toContain('precious')
    expect(storage.get('zzz-state-unreadable')).toContain('"pre')
    expect(storage.get('genshin-state')).toContain('"new"')
    expect(useSaveHealth.getState().kept.map((save) => save.game)).toEqual(['genshin', 'zzz'])
  })

  it('doesn\'t write over an unreadable save when it can\'t be copied', async () => {
    storage.set('genshin-state', '{"version":2,"artifacts":[{"id":"precious"}]}')
    full = true
    const g = await genshin()
    full = false
    g.getState().saveGear(artifact('new'))
    expect(storage.get('genshin-state')).toContain('precious')
  })

  it('says when a change couldn\'t be saved, until a save works again', async () => {
    const g = await genshin()
    const { useSaveHealth } = await import('lib/games/shared/saveHealth')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    full = true
    g.getState().saveGear(artifact('new'))
    expect(useSaveHealth.getState().failed).toEqual(['genshin-state'])
    full = false
    g.getState().saveGear(artifact('newer'))
    expect(useSaveHealth.getState().failed).toEqual([])
  })

  it('restores a backup exactly, and nothing from a newer version', async () => {
    const g = await genshin()
    const { restoreBackup } = await import('lib/games/shared/ui/restoreBackup')
    const state = await import('lib/games/genshin/state/genshinState')
    g.getState().saveGear(artifact('mine'))
    const text = state.createGenshinBackup({ artifacts: [artifact('backed-up')], characters: [] }, '2027-01-01')
    const restore = (file: string) =>
      restoreBackup({
        game: 'genshin',
        kind: state.GENSHIN_BACKUP_KIND,
        version: state.GENSHIN_STATE_VERSION,
        text: file,
        hasData: false,
        read: state.readGenshinBackup,
        replaceAll: g.getState().replaceAll,
        describe: (data) => `${data.artifacts.length} artifacts`,
      })
    expect(await restore('{"format":"GOOD"}')).toBeUndefined()
    expect((await restore(text.replace('"version": 1', '"version": 2')))?.ok).toBe(false)
    expect(g.getState().artifacts.map((a) => a.id)).toEqual(['mine'])
    expect(await restore(text)).toEqual({ ok: true, text: 'Restored a backup with 1 artifacts' })
    expect(g.getState().artifacts.map((a) => a.id)).toEqual(['backed-up'])
  })
})

describe('Several saved builds for one ZZZ agent', () => {
  const data = {
    discs: [disc('a', { equippedBy: '1' }), disc('b'), disc('c', { equippedBy: '2' }), disc('d')],
    builds: [build('one', '1', { 1: 'a' }), build('two', '1', { 1: 'b' }), build('three', '2', { 1: 'c' }), build('four', '2', { 1: 'd' })],
  }
  const agent = { id: '1', name: '1', element: 'Ice', specialty: 'Anomaly', level: 60 }

  it('equips onto the first and leaves the others alone', () => {
    const { builds, discs } = equipZzzDiscs(data, agent, { id: '', refinement: 1 }, [data.discs[2]])
    expect(builds.map((b) => b.discIds[1])).toEqual(['c', 'b', 'a', 'd'])
    expect(discs.map((d) => d.equippedBy)).toEqual(['2', undefined, '1', undefined])
    // A disc only in a spare build isn't worn
    expect(zzzPiecesTaken(data, '1', [data.discs[3]])).toEqual([])
    expect(zzzPiecesTaken(data, '1', [data.discs[2]])).toEqual(['2'])
  })
})

describe('Renamed rotation lines', () => {
  it('reach optimizer settings, Custom setups and named rotations, and running again changes nothing', async () => {
    const { renameOldGenshinLines } = await import('lib/games/genshin/state/migrations')
    const rotation = { counts: { 'skill:Lunar Phase Shift 3-Hit DMG': 3 } }
    const old = { byCharacter: { Zibai: { rotation } }, migrations: ['rotation-name-keys'] }
    storage.set('genshin-optimizer-settings', JSON.stringify(old))
    storage.set('genshin-scoring-overrides', JSON.stringify(old))
    storage.set('genshin-saved-rotations', JSON.stringify({ Zibai: [{ name: 'mine', rotation }] }))
    renameOldGenshinLines()
    const today = { 'skill:Lunar Phase Shift 3-Hit DMG (1)': 3, 'skill:Lunar Phase Shift 3-Hit DMG (2)': 3 }
    const read = (key: string) => JSON.parse(storage.get(key)!)
    expect(read('genshin-optimizer-settings').byCharacter.Zibai.rotation.counts).toEqual(today)
    expect(read('genshin-scoring-overrides').byCharacter.Zibai.rotation.counts).toEqual(today)
    expect(read('genshin-saved-rotations').Zibai[0].rotation.counts).toEqual(today)
    const before = [...storage]
    renameOldGenshinLines()
    expect([...storage]).toEqual(before)
    const keys = new Set(characterHits('Zibai').map((hit) => hit.key))
    expect(Object.keys(migrateRotationCounts('Zibai', rotation.counts)).filter((key) => !keys.has(key))).toEqual([])
  })
})

describe('Enka', () => {
  it('says so when the answer is cut off', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"uid": "6000', { headers: { 'content-type': 'application/json' } }))
    expect(await fetchEnkaProfile('/api/uid/600000000')).toMatchObject({ ok: false, reason: expect.stringContaining('incomplete') })
  })
})
