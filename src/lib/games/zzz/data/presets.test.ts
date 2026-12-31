import { AGENTS } from 'lib/games/zzz/data/agents'
import { zzzDefaultRank } from 'lib/games/zzz/data/metadata'
import {
  type BuildPreset,
  getPreset,
  needsReview,
  PEN_SLOT5,
  PRESETS,
  REVIEW_INTERVAL_DAYS,
  withCaesarMains,
  withKitMains,
  withPenSlot5,
  withStunKitMains,
} from 'lib/games/zzz/data/presets'
import { SETS } from 'lib/games/zzz/data/sets'
import { MAIN_STATS_BY_SLOT } from 'lib/games/zzz/discStats'
import type { MainStatSlot } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

describe('presets', () => {
  it('has a preset for every agent with hand-written data', () => {
    expect(Object.keys(PRESETS)).toEqual(expect.arrayContaining(Object.keys(AGENTS)))
  })

  it('ranks agents without skill data by their preset (Robin: HP), CRIT DMG without one', () => {
    expect(zzzDefaultRank('1661')).toBe('hp')
    expect(zzzDefaultRank('1431')).toBe('damage')
    expect(zzzDefaultRank('no such agent')).toBe('critDmg')
  })

  it('only uses sets that have set data', () => {
    for (const preset of Object.values(PRESETS)) {
      for (const choice of preset.sets) {
        expect(SETS[choice.fourPiece], choice.fourPiece).toBeDefined()
        if (choice.twoPiece) expect(SETS[choice.twoPiece], choice.twoPiece).toBeDefined()
      }
    }
  })

  it('has a build with sets for the December agents, and ranks Sunna by the ATK she shares', () => {
    for (const id of ['1651', '1491', '1591', '1521', '1541', '1531']) expect(PRESETS[id]?.sets.length, id).toBeGreaterThan(0)
    expect(zzzDefaultRank('1491')).toBe('atk')
    expect(zzzDefaultRank('1651')).toBe('damage')
  })

  it('only uses main stats each slot can roll', () => {
    for (const [agentId, preset] of Object.entries(PRESETS)) {
      for (const slot of [4, 5, 6] as MainStatSlot[]) {
        expect(preset.mainStats[slot].length, `${agentId} slot ${slot}`).toBeGreaterThan(0)
        for (const stat of preset.mainStats[slot]) expect(MAIN_STATS_BY_SLOT[slot], `${agentId} slot ${slot}`).toContain(stat)
      }
    }
  })

  it('has a readable review date on every preset', () => {
    for (const preset of Object.values(PRESETS)) expect(Number.isNaN(Date.parse(preset.reviewed))).toBe(false)
  })

  it('falls back to a generic preset for the specialty', () => {
    const newAgent = { ...AGENTS['1381'], id: '9999', name: 'Someone New', specialty: 'Anomaly' as const }
    const preset = getPreset(newAgent)

    expect(preset.sets).toEqual([])
    expect(preset.rankBy).toBe('anomalyProficiency')
    expect(preset.mainStats[4]).toEqual(['Anomaly Proficiency'])
    expect(preset.notes).toBe('No preset for Someone New yet, this is a generic Anomaly starting point')
  })

  it('lists PEN Ratio in slot 5 where it wins, after Element DMG', () => {
    const agent = (id: string, specialty: 'Attack' | 'Armorer' | 'Anomaly') => ({ ...AGENTS['1381'], id, specialty })
    expect(getPreset(agent('1191', 'Attack')).mainStats[5]).toEqual(['Element DMG%', 'PEN Ratio', 'ATK%'])
    expect(getPreset(agent('1611', 'Armorer')).mainStats[5]).toEqual(['Element DMG%', 'PEN Ratio', 'DEF%'])
    expect(getPreset(agent('1171', 'Anomaly')).mainStats[5]).toEqual(['Element DMG%', 'PEN Ratio', 'ATK%'])
    expect(getPreset(agent('1241', 'Attack')).mainStats[5]).toEqual(['Element DMG%', 'ATK%'])
    for (const id of PEN_SLOT5) expect(PRESETS[id], `${id} has its own list`).toBeUndefined()
  })

  it('gives supports the stat their kit grows with, and their discs its weights', () => {
    const agent = (id: string, specialty: 'Support' | 'Defense') => ({ ...AGENTS['1381'], id, specialty })
    for (
      const [id, specialty, stat] of [['1341', 'Defense', 'HP'], ['1451', 'Support', 'HP'], ['1271', 'Defense', 'ATK'], ['1421', 'Defense', 'ATK']] as const
    ) {
      const preset = getPreset(agent(id, specialty))
      expect(preset.mainStats, id).toEqual({ 4: [`${stat}%`], 5: [`${stat}%`], 6: [`${stat}%`, 'Energy Regen'] })
      expect(preset.substatPriority, id).toEqual([`${stat}%`, stat])
      expect(preset.notes, id).toContain(`grows with ${stat}`)
    }
    // Ben's shield does grow with DEF
    expect(getPreset(agent('1121', 'Defense')).mainStats[4]).toEqual(['DEF%'])
  })

  it('moves a saved main stat filter off the old default only', () => {
    const old = { 4: ['DEF%'], 5: ['DEF%'], 6: ['Impact', 'DEF%'] }
    expect(withKitMains('1341', { mainStats: old, sortBy: 'hp' })).toEqual({ mainStats: { 4: ['HP%'], 5: ['HP%'], 6: ['HP%', 'Energy Regen'] }, sortBy: 'hp' })
    const changed = { mainStats: { ...old, 6: ['Impact'] } }
    expect(withKitMains('1341', changed)).toBe(changed)
    expect(withKitMains('1121', { mainStats: old })).toEqual({ mainStats: old })
    expect(withKitMains('1341', {})).toEqual({})
    // Nangong Yu and Ju Fufu, later
    const stun = { 4: ['CRIT Rate', 'CRIT DMG'], 5: ['Element DMG%', 'PEN Ratio', 'ATK%'], 6: ['Impact'] }
    expect(withStunKitMains('1511', { mainStats: stun })).toEqual({
      mainStats: { 4: ['Anomaly Proficiency'], 5: ['Element DMG%', 'PEN Ratio', 'ATK%'], 6: ['Anomaly Mastery', 'Impact'] },
    })
    expect(withStunKitMains('1391', { mainStats: { ...stun, 5: ['Element DMG%', 'ATK%'] } })).toEqual({
      mainStats: { 4: ['CRIT Rate', 'CRIT DMG'], 5: ['ATK%', 'Element DMG%'], 6: ['Impact'] },
    })
    const picked = { mainStats: { ...stun, 6: ['ATK%'] } }
    expect(withStunKitMains('1511', picked)).toBe(picked)
    expect(withStunKitMains('1341', { mainStats: old })).toEqual({ mainStats: old })
    // And Caesar, later still
    expect(withStunKitMains('1071', { mainStats: old })).toEqual({ mainStats: old })
    expect(withCaesarMains('1071', { mainStats: old })).toEqual({ mainStats: { 4: ['CRIT Rate', 'CRIT DMG'], 5: ['Element DMG%', 'ATK%'], 6: ['Impact'] } })
  })

  it('adds PEN Ratio to a saved slot 5 filter on the old default only', () => {
    const saved = (five: string[]) => ({ mainStats: { 4: ['CRIT DMG'], 5: five } })
    expect(withPenSlot5('1191', saved(['Element DMG%', 'ATK%']))).toEqual(saved(['Element DMG%', 'ATK%', 'PEN Ratio']))
    expect(withPenSlot5('1191', saved(['Element DMG%']))).toEqual(saved(['Element DMG%']))
    expect(withPenSlot5('1191', saved([]))).toEqual(saved([]))
    // Burnice's default had it already, so without it the list was changed by hand
    expect(withPenSlot5('1171', saved(['Element DMG%', 'ATK%']))).toEqual(saved(['Element DMG%', 'ATK%']))
    expect(withPenSlot5('1191', {})).toEqual({})
  })

  it(`asks for a review after ${REVIEW_INTERVAL_DAYS} days`, () => {
    const preset = { reviewed: '2026-10-25' } as BuildPreset

    expect(needsReview(preset, new Date(2026, 10, 14))).toBe(false)
    expect(needsReview(preset, new Date(2026, 10, 15))).toBe(true)
    expect(needsReview({ reviewed: 'not a date' } as BuildPreset, new Date(2026, 10, 1))).toBe(true)
  })
})
