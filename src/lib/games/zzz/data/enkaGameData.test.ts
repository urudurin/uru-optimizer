import {
  agentAtBuild,
  agentBaseStats,
  promotionOf,
  registerAvatar,
} from 'lib/games/zzz/data/agentLevels'
import { MIYABI } from 'lib/games/zzz/data/agents'
import {
  agentFromEnka,
  wEngineFromEnka,
} from 'lib/games/zzz/data/enkaGameData'
import { HAILSTORM_SHRINE } from 'lib/games/zzz/data/wEngines'
import { ZzzStats } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Miyabi's and Hailstorm Shrine's entries from Enka's store files (avatars.json, weapons.json), trimmed to what's read
const MIYABI_ENTRY = {
  ProfessionType: 'Anomaly',
  ElementTypes: ['FireFrost', 'Ice'],
  BaseProps: { 11101: 617, 12101: 127, 12201: 86, 13101: 49, 20101: 500, 21101: 5000, 30501: 120, 31201: 148, 31401: 116 },
  GrowthProps: { 11101: 837238, 12101: 76728, 13101: 66203 },
  PromotionProps: [
    { 11101: 0, 12101: 0, 13101: 0 },
    { 11101: 423, 12101: 45, 13101: 33 },
    { 11101: 847, 12101: 90, 13101: 67 },
    { 11101: 1270, 12101: 136, 13101: 100 },
    { 11101: 1694, 12101: 181, 13101: 134 },
    { 11101: 2117, 12101: 226, 13101: 167 },
  ],
  CoreEnhancementProps: [
    { 12101: 0, 31201: 0 },
    { 12101: 0, 31201: 30 },
    { 12101: 25, 31201: 30 },
    { 12101: 25, 31201: 60 },
    { 12101: 50, 31201: 60 },
    { 12101: 50, 31201: 90 },
    { 12101: 75, 31201: 90 },
  ],
}

describe('agents at their own level and Core Skill', () => {
  it('works out base stats at level 50 with Core Skill B', () => {
    const base = agentBaseStats(MIYABI_ENTRY, 50, 2)
    // 617 + 83.7238 x 49 + 1694
    expect(base.hp).toBeCloseTo(6413.4662, 4)
    // 127 + 7.6728 x 49 + 181 + 25 = 708.97
    expect(base.atk).toBe(708)
    expect(base.anomalyProficiency).toBe(178)
    // Not enhanced: no Core Skill part
    expect(agentBaseStats(MIYABI_ENTRY, 60, 0)).toMatchObject({ atk: 805, anomalyProficiency: 148 })
  })

  it('counts promotions from the level, or the known one at a level cap', () => {
    expect([1, 10, 11, 50, 51, 60].map((level) => promotionOf(level))).toEqual([0, 0, 1, 4, 5, 5])
    expect(promotionOf(50, 5)).toBe(5)
    // A promotion the level can't have
    expect(promotionOf(45, 5)).toBe(4)
    expect(promotionOf(60, 2)).toBe(5)
  })

  it('leaves level 60 with Core Skill F alone and keeps a hand-fitted base\'s offset below it', () => {
    const fitted = { ...MIYABI, id: 'fitted', base: { ...MIYABI.base, hp: MIYABI.base.hp + 0.5 } }
    expect(agentAtBuild(fitted, { level: 50 })).toBe(fitted)
    registerAvatar('fitted', MIYABI_ENTRY)
    expect(agentAtBuild(fitted, { level: 60 })).toBe(fitted)
    expect(agentAtBuild(fitted, undefined)).toBe(fitted)
    const real = agentAtBuild(fitted, { level: 50, coreSkillLevel: 2 })
    expect(real.level).toBe(50)
    expect(real.base.hp).toBeCloseTo(6413.9662, 4)
    expect(real.base).toMatchObject({ atk: 708, anomalyProficiency: 178, critDmg: 50 })
  })
})

describe('ZZZ game data from Enka', () => {
  it('gives Miyabi the base stats her stat screen confirmed', () => {
    const miyabi = agentFromEnka('1091', MIYABI_ENTRY, 'Miyabi')
    expect(miyabi.base).toEqual(MIYABI.base)
    expect(miyabi).toMatchObject({ element: 'Ice', specialty: 'Anomaly', level: 60 })
  })

  it('gives Banyue, Manato and Yidhari Sheer Force from HP, other Rupture agents none', () => {
    const rupture = { ...MIYABI_ENTRY, ProfessionType: 'Rupture' }
    expect(agentFromEnka('1471', rupture, 'Banyue').sheerForce).toEqual({ fromAtk: 0.3, fromHp: 0.1 })
    expect(agentFromEnka('9999', rupture, 'Someone').sheerForce).toEqual({ fromAtk: 0.3, fromHp: 0 })
  })

  it('gives Hailstorm Shrine its level 60 base ATK and CRIT Rate', () => {
    const engine = wEngineFromEnka(
      '14109',
      { Rarity: 4, ProfessionType: 'Anomaly', MainStat: { PropertyId: 12101, PropertyValue: 50 }, SecondaryStat: { PropertyId: 20103, PropertyValue: 960 } },
      'Hailstorm Shrine',
    )
    expect(engine).toMatchObject({ rarity: 'S', baseAtk: HAILSTORM_SHRINE.baseAtk, subStat: { stat: ZzzStats.CRIT_RATE, value: 24 } })
    expect(engine?.passive(1)).toEqual([])
  })
})
