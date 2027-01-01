// @vitest-environment jsdom
import { currentScoringSettings } from 'lib/games/shared/buildWeights'
import { scoringStore } from 'lib/games/shared/scoringOverrides'
import { resolveZzzCombat } from 'lib/games/zzz/damage/combatEffects'
import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
import { FACTIONS } from 'lib/games/zzz/data/factions'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { DAMAGE_SETS } from 'lib/games/zzz/data/presets'
import { SQUADS } from 'lib/games/zzz/data/squads'
import {
  HAILSTORM_SHRINE,
  W_ENGINES,
} from 'lib/games/zzz/data/wEngines'
import {
  zzzDamageDefaults,
  type ZzzDamageSettings,
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import { zzzTeammateChange } from 'lib/games/zzz/optimizer/teammateChange'
import {
  defaultZzzBuild,
  zzzRoster,
} from 'lib/games/zzz/state/roster'
import {
  STANDARD_BUILDS,
  withStandardSquad,
} from 'lib/games/zzz/team/standardSquad'
import type { Disc } from 'lib/games/zzz/types'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

const [YANAGI, ASTRA, SOUKAKU] = ['1221', '1311', '1131']
const ENGINES = [YANAGI, ASTRA, SOUKAKU].map((id) => STANDARD_BUILDS[id].wEngineId)

const setupOf = (settings: ZzzDamageSettings, roster = { builds: zzzRoster([]), discs: [] as Disc[] }) =>
  zzzDamageSetup(MIYABI, settings, { wEngineId: HAILSTORM_SHRINE.id, refinement: 1 }, true, roster)
const typicalCounted = (settings: ZzzDamageSettings) => setupOf(settings).combatEffects.some((effect) => effect.source === 'Typical squad buffs')

describe('standard builds for the Default squad', () => {
  // Miyabi's numbers under their ids, enough for a stat screen
  const addSquad = () => {
    AGENTS[YANAGI] = { ...MIYABI, id: YANAGI, name: 'Yanagi', element: 'Electric' }
    AGENTS[ASTRA] = { ...MIYABI, id: ASTRA, name: 'Astra Yao', element: 'Ether', specialty: 'Support' }
    AGENTS[SOUKAKU] = { ...MIYABI, id: SOUKAKU, name: 'Soukaku', specialty: 'Support' }
    for (const id of ENGINES) W_ENGINES[id] = { ...HAILSTORM_SHRINE, id }
  }
  const removeSquad = () => {
    for (const id of [YANAGI, ASTRA, SOUKAKU]) delete AGENTS[id]
    for (const id of ENGINES) delete W_ENGINES[id]
  }
  beforeAll(addSquad)
  afterAll(removeSquad)
  afterEach(() => {
    localStorage.clear()
    scoringStore('zzz').getState().reload()
  })

  it('has a squad for every damage dealer with sets, and a W-Engine for every squadmate', () => {
    for (const id of Object.keys(DAMAGE_SETS)) expect(SQUADS[id], id).toBeDefined()
    for (const [id, squad] of Object.entries(SQUADS)) {
      expect(new Set([id, ...squad]).size, id).toBe(3)
      for (const mate of squad) {
        expect(STANDARD_BUILDS[mate]?.wEngineId, mate).toMatch(/^1[34]\d{3}$/)
        expect(mate === '1661' || FACTIONS[mate], mate).toBeTruthy()
      }
    }
  })

  it('gives the same buffs whatever the save has, and only in Default', () => {
    const settings = zzzScoringDefaults(MIYABI.id)
    expect(settings.teammates).toEqual([YANAGI, ASTRA])
    const saved = zzzRoster([{ ...defaultZzzBuild(AGENTS[ASTRA]), level: 20, mindscapeLevel: 6 }])
    expect(setupOf(settings, { builds: saved, discs: [] }).combatEffects).toEqual(setupOf(settings).combatEffects)
    expect(typicalCounted(settings)).toBe(false)

    expect(zzzDamageDefaults(MIYABI.id).standardTeam).toBe(false)
    scoringStore('zzz').getState().setMode(MIYABI.id, 'custom')
    const custom = currentScoringSettings('zzz', MIYABI.id, settings)
    expect(custom).toEqual({ ...settings, standardTeam: false })
    const atk = (of: ZzzDamageSettings) => setupOf(of).teamResult.applied.find((a) => a.buff.id === 'idyllic-atk')!.value
    expect(atk(custom)).toBeLessThan(atk(settings))
  })

  it('makes full builds, with a different 4-piece on each squadmate', () => {
    const roster = { builds: zzzRoster([]), discs: [] as Disc[] }
    const { builds, discs } = withStandardSquad({
      teammates: [ASTRA, SOUKAKU],
      teammateOverrides: { [ASTRA]: { fourPiece: 'moonlight-lullaby' } },
      standardTeam: true,
    }, roster)
    expect(discs).toHaveLength(12)
    for (const id of [ASTRA, SOUKAKU]) {
      const worn = discs.filter((disc) => Object.values(builds.find((b) => b.agentId === id)!.discIds).includes(disc.id))
      expect(worn).toHaveLength(6)
      for (const disc of worn) {
        expect(new Set([disc.main.stat, ...disc.substats.map((sub) => sub.stat)]).size).toBe(5)
        expect(disc.main.value).toBeGreaterThan(0)
      }
      // The first choice the squad doesn't already have: Astra's named set is taken
      const free = zzzMetadata(AGENTS[id]).simulation!.sets.find(([four]) => four !== 'moonlight-lullaby')!
      expect(worn.filter((disc) => disc.setId === free[0]).length).toBeGreaterThanOrEqual(4)
    }
    expect(builds.find((b) => b.agentId === MIYABI.id)).toBe(roster.builds.find((b) => b.agentId === MIYABI.id))
    expect(withStandardSquad({ teammates: [ASTRA], teammateOverrides: {}, standardTeam: false }, roster)).toBe(roster)
  })

  it('lets two squadmates wear a set that only helps its wearer', () => {
    // Yanagi's first choice, which gives the squad nothing
    const [first] = zzzMetadata(AGENTS[YANAGI]).simulation!.sets
    const { discs } = withStandardSquad({
      teammates: [ASTRA, YANAGI],
      teammateOverrides: { [ASTRA]: { fourPiece: first[0] } },
      standardTeam: true,
    }, { builds: zzzRoster([]), discs: [] as Disc[] })
    expect(discs.filter((disc) => disc.id.startsWith(`standard-${YANAGI}-`) && disc.setId === first[0])).toHaveLength(4)
  })

  it('knows what another set changes for a standard squadmate', () => {
    const change = zzzTeammateChange(MIYABI.id, zzzScoringDefaults(MIYABI.id), { builds: zzzRoster([]), discs: [] })
    expect(change(ASTRA, 'astral-voice')).toBeTypeOf('number')
  })

  it('counts Severian\'s bonus for another Wind agent only with one in the squad', () => {
    const wind = (squad: string[], settings = {}) =>
      resolveZzzCombat('1631', 0, settings, undefined, false, squad.map((element) => ({ id: element, element, specialty: 'Attack' }))).applied.find((
        { effect },
      ) => effect.id === 'severian-core-wind')!.setting
    expect(wind(['Fire', 'Ether'])).toBe(false)
    expect(wind(['Wind', 'Ether'])).toBe(true)
    // No squad picked yet, or the user's own switch
    expect(wind([])).toBe(true)
    expect(wind(['Fire', 'Ether'], { 'severian-core-wind': true })).toBe(true)
  })

  it('counts typical squad buffs while the squad\'s data hasn\'t loaded', () => {
    const settings = zzzScoringDefaults(MIYABI.id)
    removeSquad()
    expect(typicalCounted(settings)).toBe(true)
    expect(typicalCounted({ ...settings, standardTeam: false })).toBe(false)
    addSquad()
  })
})
