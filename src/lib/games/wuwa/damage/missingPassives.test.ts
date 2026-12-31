import { resolveWuwaCombat } from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import {
  wuwaDamageDefaults,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { computeWuwaStats } from 'lib/games/wuwa/stats/computeStats'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Inherent Skills found missing on Dec 31 2026: Lingyang's Diligent Practice and Danjin's Crimson Light
const resonator = (charId: string): CharacterState => ({
  charId,
  level: 90,
  sequence: 0,
  weaponId: undefined,
  weaponLevel: 90,
  refinement: 1,
  minorFortes: true,
  echoIds: [null, null, null, null, null],
})
// How much more one line deals than without any line scale
const gain = (charId: string, line: string, settings: Record<string, boolean>) => {
  const { damageSetup } = wuwaDamageSetup(resonator(charId), wuwaDamageDefaults(charId), [], undefined, true, {
    characters: [resonator(charId)],
    echoes: [],
  })
  const { stats } = computeWuwaStats(resonator(charId), [])
  const hit = characterHits(charId).find(({ label }) => label.startsWith(line))!
  const one = { ...damageSetup, rotation: { ...damageSetup.rotation, counts: { [hit.key]: 1 } } }
  return rotationDamage(stats, { ...one, lineScale: resolveWuwaCombat(charId, 0, settings).lineScale }) / rotationDamage(stats, { ...one, lineScale: [] })
}

describe('Missing Inherent Skills', () => {
  it('Lingyang\'s Mountain Roamer deals 150% more, nothing else does', () => {
    expect(gain('lingyang', 'Mountain Roamer', {})).toBeCloseTo(2.5, 6)
    expect(gain('lingyang', 'Mountain Roamer', { 'lingyang-diligent-practice': false })).toBeCloseTo(1, 6)
    expect(gain('lingyang', 'Stormy Kicks', {})).toBeCloseTo(1, 6)
  })

  it('Danjin\'s Crimson Erosion deals 20% more, only once turned on', () => {
    expect(gain('danjin', 'Crimson Erosion Stage 1', {})).toBeCloseTo(1, 6)
    expect(gain('danjin', 'Crimson Erosion Stage 1', { 'danjin-crimson-light': true })).toBeCloseTo(1.2, 6)
    expect(gain('danjin', 'Sanguine Pulse Stage 1', { 'danjin-crimson-light': true })).toBeCloseTo(1, 6)
  })
})
