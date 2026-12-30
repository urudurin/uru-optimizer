import { AGENTS } from 'lib/games/zzz/data/agents'
import {
  zzzDamageDefaults,
  type ZzzDamageSettings,
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import {
  typicalSquadEffects,
  typicalSquadText,
} from 'lib/games/zzz/team/typicalSquad'
import {
  describe,
  expect,
  it,
} from 'vitest'

const SOURCE = 'Typical squad buffs'
const MIYABI = AGENTS['1091']

const counted = (settings: ZzzDamageSettings, byDamage = true) =>
  zzzDamageSetup(MIYABI, settings, { wEngineId: '', refinement: 1 }, byDamage, { builds: [], discs: [] })
    .combatEffects.filter((effect) => effect.source === SOURCE).length

describe('typical squad buffs', () => {
  it('go by what the specialty uses', () => {
    expect(typicalSquadText({ specialty: 'Attack' })).toBe('DMG +40%, ATK +1,000 and CRIT DMG +30%')
    expect(typicalSquadText({ specialty: 'Anomaly' })).toBe('DMG +40% and ATK +1,000')
    expect(typicalSquadText({ specialty: 'Armorer' })).toBe('DMG +40%')
    expect(typicalSquadEffects({ specialty: 'Support' })).toEqual([])
    expect(typicalSquadText({ specialty: 'Stun' })).toBeUndefined()
  })

  it('count in a DPS score without a squad, not in the optimizer', () => {
    const effects = typicalSquadEffects(MIYABI).length
    expect(effects).toBeGreaterThan(0)
    expect(counted({ ...zzzScoringDefaults(MIYABI.id), teammates: [] })).toBe(effects)
    expect(counted(zzzDamageDefaults(MIYABI.id))).toBe(0)
    expect(counted({ ...zzzScoringDefaults(MIYABI.id), teammates: [] }, false)).toBe(0)
  })

  it('give way to picked teammates and typed-in buffs', () => {
    expect(counted({ ...zzzScoringDefaults(MIYABI.id), standardTeam: false, teammates: ['1371'] })).toBe(0)
    expect(counted({ ...zzzScoringDefaults(MIYABI.id), teammates: [], extraBuffs: { ATK: 500 } })).toBe(0)
  })
})
