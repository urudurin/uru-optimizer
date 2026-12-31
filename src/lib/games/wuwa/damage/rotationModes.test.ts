import {
  KIT_EFFECTS,
  resolveWuwaCombat,
  SET_FULL_EFFECTS,
} from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  type DamageSetup,
  DEFAULT_ENEMY,
  defaultRotation,
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/wuwa/damage/damage'
import {
  MODE_RESONATORS,
  modeRotation,
  rotationModes,
} from 'lib/games/wuwa/damage/rotationModes'
import {
  electroRageFactor,
  fixedLines,
  statusMultiplier,
} from 'lib/games/wuwa/damage/statusDamage'
import {
  wuwaDamageDefaults,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import type { WuwaStats } from 'lib/games/wuwa/stats/computeStats'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const stats: WuwaStats = {
  hp: 20000,
  atk: 2000,
  def: 1000,
  critRate: 60,
  critDmg: 250,
  energyRegen: 130,
  healingBonus: 0,
  elementDmg: 70,
  basicDmg: 20,
  heavyDmg: 20,
  skillDmg: 20,
  libDmg: 20,
}

// Level 90 against level 100 with 10% RES
const ENEMY = 1520 / 3112 * 0.9
const FLARE = 3674 * statusMultiplier('flare', 10) / 100 * ENEMY
const BURST = 3674 * 5.75 * ENEMY

const mode = (charId: string, id: string) => rotationModes(charId).find((entry) => entry.id === id)!
const setup = (charId: string, more: Partial<DamageSetup>): DamageSetup => ({
  charId,
  characterLevel: 90,
  rotation: { counts: {}, skillLevel: 10 },
  enemy: DEFAULT_ENEMY,
  ...more,
})
// The hits a mode's own effects add, and nothing else
const extraDamage = (charId: string, id: string, sequence = 0) => {
  const { combatSettings, rotation } = mode(charId, id)
  const { extraHits } = resolveWuwaCombat(charId, sequence, combatSettings)
  return rotationDamage(stats, setup(charId, { extraHits, rotation: { counts: {}, skillLevel: 10, statusStacks: rotation.statusStacks } }))
}

describe('rotation modes', () => {
  it('name lines and toggles that exist, the same toggles in every mode', () => {
    for (const charId of MODE_RESONATORS) {
      const modes = rotationModes(charId)
      expect(modes.length, charId).toBe(2)
      const lines = new Set([...characterHits(charId), ...fixedLines(charId)].map((line) => line.key))
      const effects = new Set(
        [...resolveWuwaCombat(charId, 6, {}).applied.map(({ effect }) => effect), ...Object.values(SET_FULL_EFFECTS).flat()].map(({ id }) => id),
      )
      for (const { id, rotation, combatSettings } of modes) {
        expect(Object.keys(rotation.counts).filter((key) => !lines.has(key)), `${charId} ${id}`).toEqual([])
        expect(Object.keys(combatSettings).filter((key) => !effects.has(key)), `${charId} ${id}`).toEqual([])
        expect(Object.keys(combatSettings).sort()).toEqual(Object.keys(modes[0].combatSettings).sort())
        expect(Object.keys(rotation.counts).filter((key) => key.startsWith('intro:')).length, `${charId} ${id}`).toBe(1)
      }
    }
    expect(rotationModes('verina')).toEqual([])
    expect(KIT_EFFECTS.verina).toBeDefined()
  })

  it('start in the first mode', () => {
    for (const charId of MODE_RESONATORS) {
      const [first] = rotationModes(charId)
      expect(first.rotation.counts, charId).toEqual(defaultRotation(charId).counts)
      // Sequence 1: what every new Resonator's toggles do matches the button
      for (const sequence of [0, 1]) {
        const { applied: _a, ...untouched } = resolveWuwaCombat(charId, sequence, {})
        const { applied: _b, ...picked } = resolveWuwaCombat(charId, sequence, first.combatSettings)
        expect(JSON.stringify(picked), charId).toBe(JSON.stringify(untouched))
      }
    }
  })

  it('swap the lines that go with the mode', () => {
    const confession = mode('phoebe', 'confession').rotation.counts
    expect(confession).toMatchObject({ 'forte:Utter Confession DMG': 1, 'status:frazzle': 8 })
    expect(confession['forte:Absolution Litany DMG']).toBeUndefined()
    expect(Object.keys(mode('aemeath', 'fusion-burst').rotation.counts).some((key) => key.includes('Tune Rupture'))).toBe(false)
    expect(mode('denia', 'tune-strain').rotation.counts['status:burst']).toBeUndefined()
    // Skill level and main echo stay
    const kept = { counts: {}, skillLevel: 6, echo: { id: 'x', counts: {} } }
    expect(modeRotation(mode('phoebe', 'confession'), kept)).toMatchObject({ skillLevel: 6, echo: kept.echo, statusStacks: { frazzle: 8 } })
  })

  it('count the hits Hsin\'s Electro Flare mode adds', () => {
    // 35% per Heart of Thunder; Sequence 1: 42%, at least 50; Sequence 3: 1,500% more
    expect(extraDamage('hsin', 'electro-flare')).toBeCloseTo(FLARE * 0.35 * 20)
    expect(extraDamage('hsin', 'electro-flare', 1)).toBeCloseTo(FLARE * 0.42 * 50)
    expect(extraDamage('hsin', 'electro-flare', 3)).toBeCloseTo(FLARE * (0.42 * 50 + 15))
    expect(extraDamage('hsin', 'unison', 3)).toBe(0)
  })

  it('count the Fusion Bursts Aemeath and Denia set off', () => {
    // Three Duets, +200% on two of them and 10 Fusion Trail on one
    expect(extraDamage('aemeath', 'fusion-burst')).toBeCloseTo(BURST * (3 + 2 + 2 + 1))
    expect(extraDamage('aemeath', 'fusion-burst', 2)).toBeCloseTo(BURST * (3 + 4 + 4 + 1.5))
    expect(extraDamage('denia', 'fusion-burst', 6)).toBeCloseTo(BURST * 3)
    expect(extraDamage('denia', 'tune-strain', 6)).toBe(0)
  })

  it('raises Electro Flare ticks by 10% per Electro Rage', () => {
    const rotation = { counts: { 'status:flare': 2 }, skillLevel: 10, statusStacks: { flare: 10 } }
    expect(electroRageFactor()).toBe(1)
    expect(rotationDamage(stats, setup('buling', { rotation }))).toBeCloseTo(2 * FLARE)
    expect(rotationDamage(stats, setup('buling', { rotation: { ...rotation, electroRage: 5 } }))).toBeCloseTo(3 * FLARE)
  })

  it('splits into breakdown lines that add up in every mode', () => {
    for (const charId of MODE_RESONATORS) {
      for (const entry of rotationModes(charId)) {
        const kit = resolveWuwaCombat(charId, 6, entry.combatSettings)
        const full = setup(charId, { ...kit, rotation: modeRotation(entry, { counts: {}, skillLevel: 10 }) })
        const lines = rotationLines(charId, full.rotation, full.extraHits).filter((line) => line.count > 0)
        const sum = lines.reduce((total, line) => total + rotationDamage(stats, { ...full, rotation: singleLineRotation(full.rotation, line) }), 0)
        expect(sum / rotationDamage(stats, full), `${charId} ${entry.id}`).toBeCloseTo(1)
      }
    }
  })
})

describe('Tune Break Boost from a full set', () => {
  it('counts like Tune Break Boost from anywhere else', () => {
    for (const charId of ['lynae', 'luuk-herssen', 'aemeath', 'verina']) {
      const kit = resolveWuwaCombat(charId, 2, {})
      const base = setup(charId, { ...kit, rotation: defaultRotation(charId) })
      const fromKit = rotationDamage(stats, { ...base, tuneBreakBoost: kit.tuneBreakBoost + 20 })
      expect(rotationDamage({ ...stats, tuneBreakBoost: 20 }, base), charId).toBeCloseTo(fromKit, 3)
    }
  })

  it('is on for Resonators who inflict Tune Rupture or Tune Strain', () => {
    const bonus = (charId: string) => {
      const character = { charId, level: 90, sequence: 0, weaponId: null, refinement: 1, minorFortes: true, echoIds: [] } as unknown as CharacterState
      const { fullSetBonus } = wuwaDamageSetup(character, wuwaDamageDefaults(charId), [], undefined, true, { characters: [], echoes: [] })
      return fullSetBonus?.['reel-of-spliced-memories']
    }
    expect(bonus('lynae')).toEqual({ tuneBreakBoost: 20 })
    expect(bonus('lucy')).toBeUndefined()
  })
})
