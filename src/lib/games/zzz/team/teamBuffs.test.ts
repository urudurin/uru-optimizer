import { splitDamage } from 'lib/games/shared/damageBreakdown'
import {
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/zzz/damage/damage'
import {
  AGENTS,
  MIYABI,
  YIXUAN,
} from 'lib/games/zzz/data/agents'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
import {
  HAILSTORM_SHRINE,
  W_ENGINES,
} from 'lib/games/zzz/data/wEngines'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  zzzDamageDefaults,
  zzzDamageSetup,
} from 'lib/games/zzz/optimizer/damageSetup'
import {
  computeStats,
  type FinalStats,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import {
  AGENT_BUFFS,
  W_ENGINE_TEAM_BUFFS,
} from 'lib/games/zzz/team/buffs'
import { zzzTeamBuffsFor } from 'lib/games/zzz/team/teamBuffs'
import {
  type Disc,
  ZzzStats,
} from 'lib/games/zzz/types'
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest'

// Astra Yao and Soukaku stand-ins: Miyabi's numbers under their ids, enough to have a stat screen
const ASTRA = '1311'
const SOUKAKU = '1131'

const build = (agentId: string, name: string, mindscapeLevel = 0, discIds: ImportedBuild['discIds'] = {}): ImportedBuild => ({
  id: `b-${agentId}`,
  agentId,
  name,
  element: 'Ice',
  specialty: 'Support',
  level: 60,
  mindscapeLevel,
  wEngineId: HAILSTORM_SHRINE.id,
  wEngineRefinement: 1,
  discIds,
})

const swingJazz = (id: string, slot: Disc['slot']): Disc => ({
  id,
  slot,
  setId: 'swing-jazz',
  setName: 'Swing Jazz',
  rarity: 'S',
  level: 15,
  main: { stat: slot === 1 ? ZzzStats.HP : slot === 2 ? ZzzStats.ATK : ZzzStats.DEF, value: 0 },
  substats: [],
  locked: false,
})

describe('zzzTeamBuffsFor', () => {
  beforeAll(() => {
    AGENTS[ASTRA] = { ...MIYABI, id: ASTRA, name: 'Astra Yao', element: 'Ether', specialty: 'Support' }
    AGENTS[SOUKAKU] = { ...MIYABI, id: SOUKAKU, name: 'Soukaku', element: 'Ice', specialty: 'Support' }
  })
  afterAll(() => {
    delete AGENTS[ASTRA]
    delete AGENTS[SOUKAKU]
  })

  const discs = [swingJazz('s1', 1), swingJazz('s2', 2), swingJazz('s3', 3), { ...swingJazz('s4', 4), main: { stat: ZzzStats.ATK_P, value: 30 } }]
  const builds = [build(MIYABI.id, 'Miyabi'), build(ASTRA, 'Astra Yao', 0, { 1: 's1', 2: 's2', 3: 's3', 4: 's4' }), build(SOUKAKU, 'Soukaku')]

  it('gives Astra Yao\'s Idyllic Cadenza from her own ATK, capped at 1200, and her 4-piece', () => {
    const result = zzzTeamBuffsFor(MIYABI.id, { teammates: [ASTRA], settings: {} }, { builds, discs })
    const astraAtk = computeStats({
      agent: AGENTS[ASTRA],
      wEngine: HAILSTORM_SHRINE,
      wEngineRefinement: 1,
      coreSkillLevel: 6,
      discs,
      conditions: statScreenConditions(),
    }).stats.atk
    const byId = Object.fromEntries(result.applied.map((a) => [a.buff.id, a]))

    expect(byId['idyllic-atk'].value).toBeCloseTo(Math.min(1200, astraAtk * 0.35), 6)
    expect(byId['idyllic-crit-dmg'].value).toBe(25)
    expect(byId['idyllic-dmg'].value).toBe(20)
    expect(byId['swing-jazz'].counted).toBe(true)
    expect(result.effects.map((e) => e.stat)).toEqual([ZzzStats.ATK, ZzzStats.CRIT_DMG, ZzzStats.ELEMENT_DMG, ZzzStats.ELEMENT_DMG])
  })

  it('needs a third Ice or Section 6 member for Soukaku\'s Ice DMG, and respects toggles', () => {
    // Miyabi (Ice, Section 6) + Soukaku (Ice, Section 6): 4 counts, enough
    const withMiyabi = zzzTeamBuffsFor(MIYABI.id, { teammates: [SOUKAKU], settings: {} }, { builds, discs })
    expect(withMiyabi.applied.find((a) => a.buff.id === 'ability-ice-dmg')?.counted).toBe(true)

    // An Ether receiver doesn't get Ice DMG at all
    const forAstra = zzzTeamBuffsFor(ASTRA, { teammates: [SOUKAKU], settings: {} }, { builds, discs })
    expect(forAstra.applied.find((a) => a.buff.id === 'ability-ice-dmg')?.reason).toBe('Only for Ice agents')

    const off = zzzTeamBuffsFor(MIYABI.id, { teammates: [ASTRA], settings: { [`${ASTRA}:idyllic-crit-dmg`]: false } }, { builds, discs })
    expect(off.applied.find((a) => a.buff.id === 'idyllic-crit-dmg')).toMatchObject({ counted: false, reason: 'Turned off' })
  })

  it('leaves out a teammate\'s squad set when the agent wears the same 4-piece', () => {
    const same = zzzTeamBuffsFor(MIYABI.id, { teammates: [ASTRA], settings: {} }, { builds, discs }, 'swing-jazz')
    expect(same.applied.find((a) => a.buff.id === 'swing-jazz')).toMatchObject({ counted: false, reason: 'Doesn\'t stack with the same set on this agent' })
    const other = zzzTeamBuffsFor(MIYABI.id, { teammates: [ASTRA], settings: {} }, { builds, discs }, 'woodpecker-electro')
    expect(other.applied.find((a) => a.buff.id === 'swing-jazz')?.counted).toBe(true)
  })

  it('adds team effects to the stat calculator', () => {
    const input = { agent: MIYABI, wEngine: HAILSTORM_SHRINE, wEngineRefinement: 1, coreSkillLevel: 6, discs: [], conditions: statScreenConditions() }
    const alone = computeStats(input).stats
    const buffed = computeStats({ ...input, teamEffects: [{ stat: ZzzStats.CRIT_DMG, value: 25, source: 'test', confidence: 'sourced' }] }).stats
    expect(buffed.critDmg - alone.critDmg).toBe(25)
  })

  it('Kafka, Sunna, Cissia and Promeia: Disorder, ATK, Electric DEF ignore and Abloom for the squad', () => {
    const add = (id: string, element: string, specialty: 'Support' | 'Attack' | 'Anomaly') => {
      AGENTS[id] = { ...MIYABI, id, name: id, element, specialty }
    }
    add('1651', 'Electric', 'Anomaly')
    add('1491', 'Physical', 'Support')
    add('1521', 'Electric', 'Attack')
    add('1541', 'Ice', 'Anomaly')
    try {
      const all = ['1651', '1491', '1521', '1541'].map((id) => build(id, id, 1))
      const squad = (receiver: string, teammates: string[]) => zzzTeamBuffsFor(receiver, { teammates, settings: {} }, { builds: [...builds, ...all], discs })
      const initial =
        computeStats({ agent: MIYABI, wEngine: HAILSTORM_SHRINE, wEngineRefinement: 1, coreSkillLevel: 6, discs: [], conditions: statScreenConditions() }).stats

      expect(squad(MIYABI.id, ['1651']).anomalyBonus.disorder).toMatchObject({ buff: 25, stun: 35 })

      // Miyabi is an Anomaly agent: no stun multiplier until an Attack agent joins
      const sunna = squad(MIYABI.id, ['1491'])
      expect(sunna.applied.find((a) => a.buff.id === 'sunna-atk')?.value).toBeCloseTo(Math.min(1050, 0.3 * initial.atk), 6)
      expect(sunna.debuffs).toMatchObject({ defShred: 21, stunBonus: 0 })
      expect(squad(MIYABI.id, ['1491', '1521']).debuffs.stunBonus).toBe(30)

      const cissia = squad('1651', ['1521'])
      const ignore = Math.min(25, 6 + Math.max(0, initial.energyRegen - 1.4) / 0.12) * 1.4
      expect(cissia.debuffs.defShred).toBeCloseTo(ignore, 6)
      expect(cissia.debuffs.resShred).toBe(5)
      expect(squad(MIYABI.id, ['1521']).debuffs).toMatchObject({ defShred: 0, resShred: 0 })

      const promeia = squad(MIYABI.id, ['1541']).anomalyBonus.abloom
      expect(promeia?.defIgnore).toBe(60)
      expect(promeia?.buff).toBeCloseTo(0.35 * Math.max(0, initial.anomalyMastery - 150), 6)
    } finally {
      for (const id of ['1651', '1491', '1521', '1541']) delete AGENTS[id]
    }
  })

  it('Sunna: Cat\'s Gaze by who triggers it, her Mindscapes, and once in the damage breakdown', () => {
    AGENTS['1491'] = { ...MIYABI, id: '1491', name: 'Sunna', element: 'Physical', specialty: 'Support' }
    AGENTS['1591'] = { ...MIYABI, id: '1591', name: 'Sigrid', specialty: 'Attack' }
    try {
      const hits = (receiver: string, mindscape: number, settings = {}) =>
        zzzTeamBuffsFor(receiver, { teammates: ['1491'], settings }, { builds: [...builds, build('1491', 'Sunna', mindscape)], discs }).teamHits
      expect(hits('1591', 0)).toMatchObject([{ count: 4, multiplier: 1200, critRate: 0, critDmg: 0 }])
      expect(hits(MIYABI.id, 0)).toMatchObject([{ count: 4, multiplier: 1920, critRate: 100, critDmg: 150 }])
      // Mindscape 2: 6 x 500%; Mindscape 6: half again on 2 of them
      expect(hits('1591', 2)[0].multiplier).toBe(3000)
      expect(hits('1591', 6)[0].multiplier).toBe(3500)
      expect(hits('1591', 6, { '1491:sunna-gaze': 0 })).toEqual([])
      expect(hits(YIXUAN.id, 0)).toEqual([])

      const settings = { ...zzzDamageDefaults(MIYABI.id), teammates: ['1491'] }
      const setup = zzzDamageSetup(MIYABI, settings, { wEngineId: '', refinement: 1 }, true, { builds: [...builds, build('1491', 'Sunna')], discs })
      const stats: FinalStats = {
        ...computeStats({ agent: MIYABI, coreSkillLevel: 6, wEngineRefinement: 1, discs: [], conditions: statScreenConditions() }).stats,
        elementDmg: 0,
      }
      const parts = splitDamage(
        rotationLines(MIYABI.id, MIYABI.element, settings.rotation, setup.teamElements, setup.teamResult.teamHits),
        (line) => rotationDamage(stats, setup.setupFor(singleLineRotation(settings.rotation, line))),
      )
      expect(parts.reduce((sum, part) => sum + part.damage, 0)).toBeCloseTo(rotationDamage(stats, setup.damageSetup), 3)
      const gaze = parts.find((part) => part.key === 'team:cats-gaze')!
      expect(gaze.damage).toBeCloseTo(
        rotationDamage({ ...stats, critRate: 100, critDmg: stats.critDmg + 150 }, {
          ...setup.setupFor({ counts: {}, skillLevel: 12, only: 'none' }),
          multiplier: 1920,
          bonusMultiplier: 0,
        }),
        3,
      )
    } finally {
      delete AGENTS['1491']
      delete AGENTS['1591']
    }
  })

  it('Remielle: squad ATK by Anomaly agents in the squad, and Refringe on the receiver\'s anomalies', () => {
    const REMIELLE = '1581'
    AGENTS[REMIELLE] = { ...MIYABI, id: REMIELLE, name: 'Remielle', element: 'Lumiflux', specialty: 'Anomaly' }
    try {
      const withRemielle = [...builds, build(REMIELLE, 'Remielle')]
      const result = zzzTeamBuffsFor(MIYABI.id, { teammates: [REMIELLE], settings: {} }, { builds: withRemielle, discs })
      const giver = computeStats({
        agent: AGENTS[REMIELLE],
        wEngine: HAILSTORM_SHRINE,
        wEngineRefinement: 1,
        coreSkillLevel: 6,
        discs: [],
        conditions: statScreenConditions(),
      }).stats
      // Miyabi and Remielle: 2 Anomaly agents, 12% of her initial ATK
      expect(result.applied.find((a) => a.buff.id === 'remielle-squad-atk')?.value).toBeCloseTo(giver.atk * 0.12, 6)
      // Refringe: 0.02% of her Anomaly Proficiency as a multiplier on attribute anomalies, rotation damage only
      expect(result.anomalyBonus).toEqual({ anomaly: { buff: expect.closeTo(0.02 * giver.anomalyProficiency, 6) } })
      // Her squad ATK, and squad DMG after Phase Flow
      expect(result.effects.map((e) => e.stat)).toEqual([ZzzStats.ATK, ZzzStats.ELEMENT_DMG])
    } finally {
      delete AGENTS[REMIELLE]
    }
  })

  it('adds up stun multiplier bonuses from different teammates (Nangong Yu\'s Misstep, Sunna\'s), and their Ether Veil once', () => {
    const NANGONG = '1511'
    const SUNNA = '1491'
    AGENTS[NANGONG] = { ...MIYABI, id: NANGONG, name: 'Nangong Yu', element: 'Ether', specialty: 'Stun' }
    AGENTS[SUNNA] = { ...MIYABI, id: SUNNA, name: 'Sunna', element: 'Physical', specialty: 'Support' }
    try {
      const both = [...builds, build(NANGONG, 'Nangong Yu'), build(SUNNA, 'Sunna')]
      const result = zzzTeamBuffsFor(MIYABI.id, { teammates: [NANGONG, SUNNA], settings: {} }, { builds: both, discs })
      expect(result.debuffs.stunBonus).toBe(60)
      // Delusion Reprise from either: the same Ether Veil
      expect(result.applied.filter((a) => a.buff.nonStacking === 'delusion-reprise').map((a) => a.counted)).toEqual([true, false])
    } finally {
      delete AGENTS[NANGONG]
      delete AGENTS[SUNNA]
    }
  })

  it('counts a teammate\'s W-Engine at their refinement and specialty, and Aftershock DMG for rotation damage only', () => {
    // Dreamlit Hearth (Support) and Pulchra stand-ins
    const DREAMLIT = '14145'
    const PULCHRA = '1351'
    const SUNNA = '1491'
    AGENTS[SUNNA] = { ...AGENTS[ASTRA], id: SUNNA, name: 'Sunna' }
    W_ENGINES[DREAMLIT] = { ...HAILSTORM_SHRINE, id: DREAMLIT, name: 'Dreamlit Hearth', specialty: 'Support' }
    AGENTS[PULCHRA] = { ...MIYABI, id: PULCHRA, name: 'Pulchra', element: 'Physical', specialty: 'Stun' }
    try {
      const wearing = (id: string) => [...builds.filter((b) => b.agentId !== id), { ...build(id, id), wEngineId: DREAMLIT, wEngineRefinement: 5 }]
      const withEngine = wearing(ASTRA)
      const engineDmg = (id: string) =>
        zzzTeamBuffsFor(MIYABI.id, { teammates: [id], settings: {} }, { builds: wearing(id), discs }).applied.find((a) =>
          a.buff.id === 'dmg' && a.sourceName.endsWith('W-Engine')
        )
      expect(engineDmg(SUNNA)).toMatchObject({ value: 40, counted: true })
      // Astra Yao raises no Ether Veil
      expect(engineDmg(ASTRA)).toMatchObject({ value: 0, counted: false, reason: 'Only worn by agents who raise an Ether Veil' })

      // A Stun agent wearing it gives nothing
      AGENTS[ASTRA] = { ...AGENTS[ASTRA], specialty: 'Stun' }
      const stun = zzzTeamBuffsFor(MIYABI.id, { teammates: [ASTRA], settings: {} }, { builds: withEngine, discs })
      expect(stun.applied.find((a) => a.buff.id === 'dmg')?.reason).toBe('Only when a Support agent wears it')
      AGENTS[ASTRA] = { ...AGENTS[ASTRA], specialty: 'Support' }

      const pulchra = zzzTeamBuffsFor(MIYABI.id, { teammates: [PULCHRA], settings: {} }, { builds: [...builds, build(PULCHRA, 'Pulchra')], discs })
      // Her Additional Ability needs an Attack or Rupture agent, or one of her faction
      expect(pulchra.kindBonus).toEqual({})
      expect(pulchra.applied.find((a) => a.buff.id === 'ability-aftershock-dmg')?.reason).toBe(
        'Needs another Attack or Rupture agent or Sons of Calydon member',
      )
      AGENTS[MIYABI.id] = { ...MIYABI, specialty: 'Attack' }
      const attack = zzzTeamBuffsFor(MIYABI.id, { teammates: [PULCHRA], settings: {} }, { builds: [...builds, build(PULCHRA, 'Pulchra')], discs })
      expect(attack.kindBonus).toEqual({ aftershock: 30 })
      expect(attack.effects).toEqual([])
    } finally {
      AGENTS[MIYABI.id] = MIYABI
      delete W_ENGINES[DREAMLIT]
      delete AGENTS[PULCHRA]
      delete AGENTS[SUNNA]
    }
  })
  it('genshin-optimizer givers: Ju Fufu\'s Chain Attack and Ultimate DMG, Lighter only for Fire and Ice, Roxy\'s Contamination', () => {
    const JUFUFU = '1391'
    const LIGHTER = '1161'
    const ROXY = '1621'
    AGENTS[JUFUFU] = { ...MIYABI, id: JUFUFU, name: 'Ju Fufu', element: 'Fire', specialty: 'Stun' }
    AGENTS[LIGHTER] = { ...MIYABI, id: LIGHTER, name: 'Lighter', element: 'Fire', specialty: 'Stun' }
    AGENTS[ROXY] = { ...MIYABI, id: ROXY, name: 'Roxy', element: 'Wind', specialty: 'Stun' }
    try {
      const squad = [...builds, build(JUFUFU, 'Ju Fufu'), build(LIGHTER, 'Lighter'), build(ROXY, 'Roxy')]
      const jufufu = zzzTeamBuffsFor(MIYABI.id, { teammates: [JUFUFU], settings: {} }, { builds: squad, discs })
      expect(jufufu.kindBonus).toEqual({ chain: 20, ult: 40 })
      expect(jufufu.debuffs.stunBonus).toBe(0)

      // Miyabi is Ice: Lighter's RES shred counts; an Ether receiver gets nothing
      const lighter = zzzTeamBuffsFor(MIYABI.id, { teammates: [LIGHTER], settings: {} }, { builds: squad, discs })
      expect(lighter.debuffs.resShred).toBe(15)
      const forAstra = zzzTeamBuffsFor(ASTRA, { teammates: [LIGHTER], settings: {} }, { builds: squad, discs })
      expect(forAstra.applied.find((a) => a.buff.id === 'lighter-res')?.reason).toBe('Only for Fire and Ice agents')

      const giver =
        computeStats({ agent: AGENTS[ROXY], wEngine: HAILSTORM_SHRINE, wEngineRefinement: 1, coreSkillLevel: 6, discs: [], conditions: statScreenConditions() })
          .stats
      const roxy = zzzTeamBuffsFor(MIYABI.id, { teammates: [ROXY], settings: {} }, { builds: squad, discs })
      expect(roxy.applied.find((a) => a.buff.id === 'roxy-contamination')?.value).toBeCloseTo(Math.min(40, 0.4 * giver.critRate), 6)
      // Her stun bonus needs an Attack, Rupture or Armorer agent: Miyabi is Anomaly
      expect(roxy.debuffs.stunBonus).toBe(0)
    } finally {
      delete AGENTS[JUFUFU]
      delete AGENTS[LIGHTER]
      delete AGENTS[ROXY]
    }
  })
  it('Robin: Rousing Aria for everyone, Rhythmic Resonance ATK for Stun agents only', () => {
    const ROBIN = '1661'
    const NORMA = '1571'
    AGENTS[ROBIN] = { ...MIYABI, id: ROBIN, name: 'Robin', element: 'Ether', specialty: 'Defense' }
    AGENTS[NORMA] = { ...MIYABI, id: NORMA, name: 'Norma', element: 'Fire', specialty: 'Stun' }
    try {
      const squad = [...builds, build(ROBIN, 'Robin'), build(NORMA, 'Norma')]
      const setup = { teammates: [ROBIN], settings: {} }
      const forMiyabi = zzzTeamBuffsFor(MIYABI.id, setup, { builds: squad, discs })
      expect(forMiyabi.effects.map(({ stat, value }) => ({ stat, value }))).toEqual([{ stat: ZzzStats.ELEMENT_DMG, value: 20 }])
      expect(forMiyabi.applied.find((a) => a.buff.id === 'robin-rhythmic-resonance')?.reason).toBe('Only for Stun agents')

      const forNorma = zzzTeamBuffsFor(NORMA, setup, { builds: squad, discs })
      expect(forNorma.effects.find((e) => e.stat === ZzzStats.ATK)?.value).toBe(800)

      const off = zzzTeamBuffsFor(MIYABI.id, { ...setup, settings: { [`${ROBIN}:robin-rousing-aria`]: false } }, { builds: squad, discs })
      expect(off.effects).toEqual([])
    } finally {
      delete AGENTS[ROBIN]
      delete AGENTS[NORMA]
    }
  })
  it('Robin: Guardian Aria from her HP, Mindscape 6 Sharp DMG for Armorers and her W-Engine', () => {
    const aria = AGENT_BUFFS['1661'].find((buff) => buff.id === 'robin-guardian-aria')!
    const beat = AGENT_BUFFS['1661'].find((buff) => buff.id === 'robin-accent-beat')!
    const sharp = AGENT_BUFFS['1661'].find((buff) => buff.id === 'robin-m6')!
    const starsong = W_ENGINE_TEAM_BUFFS['14166']
    const robin = { agentId: '1661', name: 'Robin', element: 'Ether', specialty: 'Defense', mindscape: 6, levels: TOP_SKILL_LEVELS }
    const context = (hp: number, specialty: string) => ({
      giver: robin,
      giverStats: { hp } as FinalStats,
      receiver: { ...robin, agentId: 'x', specialty },
      squad: [],
      refinement: 5,
      setting: true,
    })
    expect([15000, 21000, 26000, 30000].map((hp) => aria.value(context(hp, 'Armorer')))).toEqual([0, 400, 800, 800])
    expect(beat.value(context(26000, 'Armorer'))).toBe(200)
    expect(sharp.value(context(26000, 'Armorer'))).toBe(15)
    expect(sharp.value(context(26000, 'Attack'))).toBe(0)
    expect(starsong.map((buff) => buff.value({ ...context(0, 'Armorer'), setting: buff.toggle?.kind === 'stacks' ? 2 : true }))).toEqual([24, 27.2])
  })
  it('Pan Yinhu\'s Sheer Force reaches a Rupture agent\'s stat calculator', () => {
    const PAN = '1421'
    AGENTS[PAN] = { ...MIYABI, id: PAN, name: 'Pan Yinhu', element: 'Physical', specialty: 'Defense' }
    try {
      const squad = [...builds, build(PAN, 'Pan Yinhu'), build(YIXUAN.id, 'Yixuan')]
      const giver =
        computeStats({ agent: AGENTS[PAN], wEngine: HAILSTORM_SHRINE, wEngineRefinement: 1, coreSkillLevel: 6, discs: [], conditions: statScreenConditions() })
          .stats
      const result = zzzTeamBuffsFor(YIXUAN.id, { teammates: [PAN], settings: {} }, { builds: squad, discs })
      const given = Math.min(540, giver.atk * 0.18)
      expect(result.effects.find((e) => e.stat === ZzzStats.SHEER_FORCE_FLAT)?.value).toBeCloseTo(given, 6)
      const input = { agent: YIXUAN, wEngine: HAILSTORM_SHRINE, wEngineRefinement: 1, coreSkillLevel: 6, discs: [], conditions: statScreenConditions() }
      expect(computeStats({ ...input, teamEffects: result.effects }).stats.sheerForce - computeStats(input).stats.sheerForce).toBeCloseTo(given, 6)
    } finally {
      delete AGENTS[PAN]
    }
  })
})
