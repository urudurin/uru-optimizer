import {
  agentAtBuild,
  agentBaseStats,
  promotionOf,
  registerAvatar,
  unreadAvatarStats,
} from 'lib/games/zzz/data/agentLevels'
import { MIYABI } from 'lib/games/zzz/data/agents'
import {
  agentFromEnka,
  unreadWeaponStats,
  wEngineFromEnka,
} from 'lib/games/zzz/data/enkaGameData'
import { wEngineAtLevel } from 'lib/games/zzz/data/wEngineLevels'
import { HAILSTORM_SHRINE } from 'lib/games/zzz/data/wEngines'
import {
  computeStats,
  statScreenConditions,
  toDisplayStats,
} from 'lib/games/zzz/stats/computeStats'
import {
  type Disc,
  ZzzStats,
} from 'lib/games/zzz/types'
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

// Robin's entry, trimmed the same way: the first agent found whose Core Skill raises HP by a percentage
const ROBIN_ENTRY = {
  ProfessionType: 'Defense',
  ElementTypes: ['Ether'],
  BaseProps: { 11101: 704, 12101: 108, 12201: 90, 13101: 57, 20101: 500, 21101: 5000, 30501: 120, 31201: 95, 31401: 96 },
  GrowthProps: { 11101: 955238, 12101: 63517, 13101: 76993 },
  PromotionProps: [0, 1, 2, 3, 4, 5].map((n) => ({ 11101: 483 * n, 12101: [0, 39, 77, 116, 154, 193][n], 13101: 39 * n })),
  CoreEnhancementProps: [0, 600, 600, 1200, 1200, 1800, 1800].map((hp, n) => ({ 11102: hp, 12101: 25 * Math.floor(n / 2) })),
}

describe('Core Skills that raise a stat by a percentage', () => {
  const disc = (slot: number, setId: string, stat: Disc['main']['stat'], value: number, substats: [Disc['main']['stat'], number][]) =>
    ({
      id: `${slot}`,
      slot,
      setId,
      setName: setId,
      rarity: 'S',
      level: 15,
      main: { stat, value },
      substats: substats.map(([s, rolls]) => ({ stat: s, rolls })),
    }) as Disc

  it('gives the HP and ATK of Robin\'s stat screen', () => {
    const { HP, HP_P, ATK, DEF } = ZzzStats
    const discs = [
      disc(1, 'yunkui-tales', HP, 2200, [[HP_P, 3]]),
      disc(2, 'bunny-in-wonderland', ATK, 316, [[HP_P, 4], [HP, 2]]),
      disc(3, 'bunny-in-wonderland', DEF, 184, [[HP_P, 3], [HP, 1]]),
      disc(4, 'yunkui-tales', HP_P, 30, [[HP, 2]]),
      disc(5, 'bunny-in-wonderland', HP_P, 30, [[HP, 3], [ATK, 2]]),
      disc(6, 'bunny-in-wonderland', HP_P, 30, [[HP, 3], [ATK, 2]]),
    ]
    const hpAt = (coreSkillLevel: number) =>
      toDisplayStats(
        computeStats({
          agent: agentFromEnka('1661', ROBIN_ENTRY, 'Robin'),
          wEngineRefinement: 1,
          coreSkillLevel,
          discs,
          conditions: statScreenConditions(),
        }).stats,
      ).hp
    expect(hpAt(6)).toBe(26018)
    // What it was without the Core Skill's 18%
    expect(hpAt(0)).toBe(24443)
  })

  it('works the HP out at the build\'s level', () => {
    const robin = agentFromEnka('1661', ROBIN_ENTRY, 'Robin')
    registerAvatar('1661', ROBIN_ENTRY)
    // (704 + 95.5238 x 49 + 1932) x 12% = 877.9999
    expect(agentAtBuild(robin, { level: 50, coreSkillLevel: 3 }).coreEffects[3]).toMatchObject([{ stat: 'HP', value: 877 }])
  })

  it('reads ATK in percent and leaves agents with flat bonuses alone', () => {
    const sunna = { ...ROBIN_ENTRY, CoreEnhancementProps: [0, 700, 700, 1400, 1400, 2100, 2100].map((atk) => ({ 12102: atk })) }
    expect(agentFromEnka('1491', sunna, 'Sunna').coreEffects[6]).toMatchObject([{ stat: 'ATK%', value: 21 }])
    expect(agentFromEnka('1091', MIYABI_ENTRY, 'Miyabi').coreEffects[6]).toEqual([])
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

  // Dragonfire Mirage's entry
  const DRAGONFIRE = {
    Rarity: 4,
    ProfessionType: 'Armorer',
    MainStat: { PropertyId: 13101, PropertyValue: 30 },
    SecondaryStat: { PropertyId: 13102, PropertyValue: 1920 },
  }

  it('gives Armorer W-Engines base DEF, which counts as the agent\'s own', () => {
    const engine = wEngineFromEnka('14160', DRAGONFIRE, 'Dragonfire Mirage')!
    // 30 x 14.87
    expect(engine).toMatchObject({ baseAtk: 0, baseDef: 446, subStat: { stat: ZzzStats.DEF_P, value: 48 } })
    expect(wEngineAtLevel(engine, 0, 0)).toMatchObject({ baseAtk: 0, baseDef: 30 })
    const input = { agent: { ...MIYABI, coreEffects: {} }, wEngineRefinement: 1, coreSkillLevel: 6, discs: [], conditions: statScreenConditions() }
    const without = computeStats(input).stats
    const stats = computeStats({ ...input, wEngine: { ...engine, passive: () => [] } }).stats
    expect(stats.atk).toBe(without.atk)
    expect(stats.def).toBeCloseTo((MIYABI.base.def + 446) * 1.48, 6)
  })

  it('adds CRIT Rate from CRIT DMG for Sunbringer and Claret only, as their stat screens do', () => {
    const own = (id: string) => agentFromEnka(id, { ...MIYABI_ENTRY, ProfessionType: 'Armorer' }, 'Someone')
    const screen = (id: string, critDmg: number) =>
      toDisplayStats(
        computeStats({
          agent: { ...own(id), base: { ...own(id).base, critRate: 85, critDmg }, coreEffects: { 6: [] } },
          wEngineRefinement: 1,
          coreSkillLevel: 6,
          discs: [],
          conditions: statScreenConditions(),
        }).stats,
      ).critRate
    // The user's Sunbringer: 85% and 131.6% CRIT DMG show as 131.1%
    expect(screen('1601', 131.6)).toBe(131.1)
    expect(screen('1611', 98)).toBe(119.3)
    expect(screen('9999', 131.6)).toBe(85)
  })

  it('reads an Armorer\'s Laceration DMG and what fills in for Energy', () => {
    const own = (props: Record<string, number>, ProfessionType: string) =>
      agentFromEnka('9999', { ...MIYABI_ENTRY, ProfessionType, BaseProps: { ...MIYABI_ENTRY.BaseProps, ...props } }, 'Someone')
    expect(own({ 21301: 15000, 32401: 150 }, 'Armorer')).toMatchObject({ lacerationDmg: 150, autoRefill: 1.5 })
    expect(own({ 32001: 200 }, 'Rupture')).toMatchObject({ autoRefill: 2 })
    expect(own({}, 'Anomaly')).not.toHaveProperty('autoRefill')
  })

  it('names the stats nothing reads', () => {
    expect(unreadAvatarStats(MIYABI_ENTRY)).toEqual([])
    expect(
      unreadAvatarStats({ ...MIYABI_ENTRY, BaseProps: { ...MIYABI_ENTRY.BaseProps, 99901: 5, 99902: 0 }, CoreEnhancementProps: [{ 11102: 1800, 12202: 300 }] }),
    )
      .toEqual(['99901', '12202'])
    // A percentage in the base stats isn't read there
    expect(unreadAvatarStats({ BaseProps: { 11102: 1800 } })).toEqual(['11102'])
    expect(unreadWeaponStats(DRAGONFIRE)).toEqual([])
    expect(unreadWeaponStats({ MainStat: { PropertyId: 11101, PropertyValue: 1 }, SecondaryStat: { PropertyId: 21303, PropertyValue: 1 } })).toEqual([
      '11101',
      '21303',
    ])
  })
})
