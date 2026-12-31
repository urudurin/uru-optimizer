import {
  defaultRotation,
  type Luminize,
  luminizeDamage,
  luminizeMultiplier,
  rotationDamage,
} from 'lib/games/zzz/damage/damage'
import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import {
  HAILSTORM_SHRINE,
  W_ENGINES,
} from 'lib/games/zzz/data/wEngines'
import { elementOf } from 'lib/games/zzz/importer/enkaParser'
import {
  type ZzzDamageSettings,
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import {
  defaultZzzBuild,
  zzzRoster,
} from 'lib/games/zzz/state/roster'
import {
  computeStats,
  type FinalStats,
} from 'lib/games/zzz/stats/computeStats'
import { STANDARD_BUILDS } from 'lib/games/zzz/team/standardSquad'
import {
  type Disc,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

// Every Anomaly agent but Miyabi, whose real data is always there; the others' comes from Enka's, not loaded in tests
const ELEMENTS: Record<string, string> = {
  '1171': 'Fire',
  '1181': 'Electric',
  '1221': 'Electric',
  '1261': 'Physical',
  '1281': 'Physical',
  '1331': 'Ether',
  '1401': 'Physical',
  '1501': 'Ether',
  '1541': 'Ice',
  '1561': 'Wind',
  '1581': 'Lumiflux',
  '1641': 'Fire',
  '1651': 'Electric',
}
const REMIELLE = '1581'
const engines = Object.keys(ELEMENTS).flatMap((id) => STANDARD_BUILDS[id]?.wEngineId ?? []).filter((id) => !W_ENGINES[id])

beforeAll(() => {
  for (const [id, element] of Object.entries(ELEMENTS)) {
    AGENTS[id] = { ...MIYABI, id, name: id, element, specialty: 'Anomaly', coreSkillStats: [] } as typeof MIYABI
  }
  for (const id of engines) W_ENGINES[id] = { ...HAILSTORM_SHRINE, id }
})
afterAll(() => {
  for (const id of Object.keys(ELEMENTS)) delete AGENTS[id]
  for (const id of engines) delete W_ENGINES[id]
})

const disc = (slot: number, setId: string, stat: ZzzStatsValues, value: number): Disc => ({
  id: `d${slot}`,
  slot: slot as Disc['slot'],
  setId,
  setName: setId,
  rarity: 'S',
  level: 15,
  main: { stat, value },
  substats: [],
  locked: false,
} as unknown as Disc)

function damageOf(id: string, change: Partial<ZzzDamageSettings> = {}, mindscape = 0) {
  const settings = { ...zzzScoringDefaults(id), ...change }
  const build = { ...defaultZzzBuild(AGENTS[id]), mindscapeLevel: mindscape }
  const roster = zzzRoster([build])
  const { combatEffects, damageSetup } = zzzDamageSetup(AGENTS[id], settings, { wEngineId: '', refinement: 1 }, true, { builds: roster, discs: [] })
  const discs = [
    disc(4, 'x', ZzzStats.ANOMALY_PROFICIENCY, 92),
    disc(6, 'x', ZzzStats.ATK_P, 30),
  ]
  const total = (extraStats: Partial<Record<ZzzStatsValues, number>> = {}) =>
    rotationDamage(
      computeStats({
        agent: AGENTS[id],
        wEngineRefinement: 1,
        coreSkillLevel: 6,
        discs,
        conditions: settings.conditions,
        teamEffects: combatEffects,
        extraStats,
      }).stats,
      damageSetup,
    )
  return { total, damageSetup }
}

describe('Remielle\'s Luminize', () => {
  const stats = (atk: number, anomalyProficiency: number) => ({ atk, anomalyProficiency }) as FinalStats
  const luminize: Luminize = {
    multiplier: 960,
    squad: [{ atk: 2000, factor: 10, weight: 1 }],
    atkShare: 0.4,
    atkShareMax: 1600,
    refringe: 0.1,
    refringePerAp: 0.0002,
    bonus: 0,
    bonusPerAp: 0.002,
  }

  it('is the squadmate\'s strength with her ATK share, times Refringe and her Anomaly Proficiency', () => {
    // 1,400 ATK with her own 40%: 1,000 initial, 400 shared
    expect(luminizeDamage(stats(1400, 500), luminize)).toBeCloseTo(9.6 * 2400 * 10 * 1.2 * 2, 3)
  })

  it('stops growing with her ATK at 4,000 initial', () => {
    const capped = luminizeDamage(stats(5600, 500), luminize)
    expect(luminizeDamage(stats(9000, 500), luminize)).toBeCloseTo(capped, 3)
    expect(luminizeDamage(stats(5000, 500), luminize)).toBeLessThan(capped)
  })

  it('counts three Voidflares per skill at its level, and her Basic Attacks twice at Mindscape 6', () => {
    const rotation = { ...defaultRotation(REMIELLE), counts: { 'anomaly:luminize:fleeting': 1, 'anomaly:luminize:ultimate': 1 } }
    const at12 = { ...rotation, levels: { basic: 12, chain: 12 } }
    expect(luminizeMultiplier(at12, 0)).toBeCloseTo(3 * (320 + 336), 6)
    expect(luminizeMultiplier({ ...at12, levels: { basic: 1, chain: 1 } }, 0)).toBeCloseTo(3 * (210 + 220.5), 6)
    expect(luminizeMultiplier(at12, 6)).toBeCloseTo(3 * (640 + 336), 6)
  })

  it('goes by her squadmates\' own builds, and by a typical one without a squad', () => {
    const { damageSetup } = damageOf(REMIELLE)
    expect(damageSetup.luminize?.squad).toHaveLength(2)
    expect(damageSetup.luminize).toMatchObject({ atkShare: 0.4, refringe: 0.1, bonus: 0, bonusPerAp: 0.002 })
    const solo = damageOf(REMIELLE, { teammates: [] }).damageSetup
    expect(solo.luminize?.squad.map((mate) => mate.atk)).toEqual([3200])
    expect(damageOf('1171').damageSetup.luminize).toBeUndefined()
  })

  it('gets stronger with Mindscapes 1, 2 and 4', () => {
    const [m0, m1, m2, m4] = [0, 1, 2, 4].map((mindscape) => damageOf(REMIELLE, {}, mindscape).damageSetup.luminize!)
    expect(m1.squad[0].factor).toBeGreaterThan(m0.squad[0].factor * 1.4)
    expect(m2.squad[0].factor).toBeGreaterThan(m1.squad[0].factor)
    expect(m2.refringe).toBeCloseTo(0.3, 6)
    expect(m4.bonus).toBe(0.12)
  })

  it('her attribute goes by its in-game name, which Feathered Fate\'s Lumiflux part needs', () => {
    expect(elementOf('unknown', ['Lumen'])).toBe('Lumiflux')
    const settings = zzzScoringDefaults(REMIELLE)
    const factorOf = (fourPieceSet?: string) =>
      zzzDamageSetup(AGENTS[REMIELLE], settings, { wEngineId: '', refinement: 1, fourPieceSet }, true, {
        builds: zzzRoster([defaultZzzBuild(AGENTS[REMIELLE])]),
        discs: [],
      }).damageSetup.luminize!.squad[0].factor
    expect(factorOf('feathered-fate') / factorOf()).toBeCloseTo(1.15, 4)
    // She can't Freeze
    expect(factorOf('notes-from-the-chained') / factorOf()).toBeCloseTo(1, 6)
  })
})

// The user (Dec 31 2026): only Miyabi among Anomaly agents prioritizes CRIT, the others want ATK and Anomaly Proficiency
describe('Anomaly agents and CRIT', () => {
  // One average roll of each
  const gains = (id: string) => {
    const { total } = damageOf(id)
    const base = total()
    const gain = (stat: ZzzStatsValues, value: number) => total({ [stat]: value }) / base - 1
    return {
      atk: gain(ZzzStats.ATK_P, 3),
      ap: gain(ZzzStats.ANOMALY_PROFICIENCY, 9),
      crit: Math.max(gain(ZzzStats.CRIT_RATE, 2.4), gain(ZzzStats.CRIT_DMG, 4.8)),
    }
  }

  it('is worth less than ATK% and Anomaly Proficiency to everyone but Miyabi', () => {
    for (const id of Object.keys(ELEMENTS)) {
      const { atk, ap, crit } = gains(id)
      expect(crit, `${id}: CRIT against ATK%`).toBeLessThan(atk)
      expect(crit, `${id}: CRIT against Anomaly Proficiency`).toBeLessThan(ap)
    }
  })

  it('is never a listed substat or main stat but for Miyabi', () => {
    const isCrit = (stat: string) => stat === ZzzStats.CRIT_RATE || stat === ZzzStats.CRIT_DMG
    for (const id of [...Object.keys(ELEMENTS), '1091']) {
      const { stats, parts } = zzzMetadata(AGENTS[id])
      const listed = [...Object.entries(stats).filter(([, weight]) => weight > 0).map(([stat]) => stat), ...Object.values(parts).flat()]
      expect(listed.some((stat) => isCrit(String(stat))), id).toBe(id === '1091')
    }
  })
})
