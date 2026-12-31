import { resolveZzzCombat } from 'lib/games/zzz/damage/combatEffects'
import {
  AFTERSHOCK_HITS,
  agentHits,
  DEFAULT_ENEMY,
  defaultRotation,
  hitKey,
  NO_DEBUFFS,
  rotationDamage,
  rotationSkills,
  withFinalDmg,
} from 'lib/games/zzz/damage/damage'
import { dazeSetup } from 'lib/games/zzz/damage/daze'
import { MIYABI } from 'lib/games/zzz/data/agents'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
import { W_ENGINE_PASSIVES } from 'lib/games/zzz/data/wEnginePassives'
import {
  computeStats,
  type FinalStats,
} from 'lib/games/zzz/stats/computeStats'
import {
  AGENT_BUFFS,
  type SquadMember,
  W_ENGINE_TEAM_BUFFS,
  type ZzzBuffContext,
} from 'lib/games/zzz/team/buffs'
import {
  describe,
  expect,
  it,
} from 'vitest'

// What the squad buff comparison with ZztIsolation/zzz_calculator found (Dec 31 2026), each checked against the in-game text

const member = (agentId: string, element: string, specialty: string, more: Partial<SquadMember> = {}): SquadMember => ({
  agentId,
  name: agentId,
  element,
  specialty,
  mindscape: 0,
  levels: TOP_SKILL_LEVELS,
  ...more,
})
const ANBY0 = member('1381', 'Electric', 'Attack')
const TRIGGER = member('1361', 'Electric', 'Stun')
const YANAGI = member('1221', 'Electric', 'Anomaly')
const SEED = member('1461', 'Electric', 'Attack')
const GRACE = member('1181', 'Electric', 'Anomaly', { faction: 'BelebogHeavyIndustries' })
const LIGHTER = member('1161', 'Fire', 'Stun', { faction: 'SonsOfCalydon' })
const EVELYN = member('1321', 'Fire', 'Attack')
const JANE = member('1261', 'Physical', 'Anomaly')
const ALICE = member('1401', 'Physical', 'Anomaly')
const ARIA = member('1501', 'Ether', 'Anomaly', { faction: 'AngelsOfDelusion' })
const NANGONG = member('1511', 'Ether', 'Stun', { faction: 'AngelsOfDelusion' })
const SUNNA = member('1491', 'Physical', 'Support', { faction: 'AngelsOfDelusion' })
const NORMA = member('1571', 'Fire', 'Stun')
const ZHAO = member('1341', 'Ice', 'Defense')
const JUFUFU = member('1391', 'Fire', 'Stun')
const PROMEIA = member('1541', 'Ice', 'Anomaly')
const BURNICE = member('1171', 'Fire', 'Anomaly', { faction: 'SonsOfCalydon' })
const RINA = member('1211', 'Electric', 'Support', { faction: 'VictoriaHousekeepingCo' })
const MIYABI_MEMBER = member('1091', 'Ice', 'Anomaly')
const BEN = member('1121', 'Fire', 'Defense')

const STATS = computeStats({ agent: MIYABI, wEngineRefinement: 1, coreSkillLevel: 6, discs: [] } as unknown as Parameters<typeof computeStats>[0]).stats

const context = (giver: SquadMember, receiver: SquadMember, third: SquadMember, more: Partial<ZzzBuffContext> = {}): ZzzBuffContext => ({
  giver,
  giverStats: STATS,
  receiver,
  squad: [receiver, giver, third],
  refinement: 1,
  setting: true,
  ...more,
})
const buffOf = (giver: SquadMember, id: string) => AGENT_BUFFS[giver.agentId].find((buff) => buff.id === id)!
const valueOf = (giver: SquadMember, id: string, receiver: SquadMember, third: SquadMember, more?: Partial<ZzzBuffContext>) =>
  buffOf(giver, id).value(context(giver, receiver, third, more))
const kit = (id: string, mindscape = 0, potential = 0) => resolveZzzCombat(id, mindscape, {}, undefined, false, [], TOP_SKILL_LEVELS, [], potential)

describe('Squad buffs checked against zzz_calculator', () => {
  it('Weeping Cradle and Unfettered Game Ball count for the squad, like for their wearer', () => {
    const [cradle] = W_ENGINE_TEAM_BUFFS['14121']
    const [ball] = W_ENGINE_TEAM_BUFFS['14002']
    expect(cradle.value(context(RINA, SEED, ANBY0))).toBe(20.2)
    expect(cradle.value(context(RINA, SEED, ANBY0, { refinement: 5 }))).toBe(39.8)
    expect(ball.value(context(RINA, SEED, ANBY0, { refinement: 5 }))).toBe(20)
    expect(cradle.value(context(TRIGGER, SEED, ANBY0))).toBe(0)
    // The same numbers as the wearer's own passive
    for (const [id, buff] of [['14121', cradle], ['14002', ball]] as const) {
      for (const refinement of [1, 2, 3, 4, 5]) {
        expect(buff.value(context(RINA, SEED, ANBY0, { refinement })), id).toBe(W_ENGINE_PASSIVES[id](refinement)[0].value)
      }
    }
  })

  it('counts Delusion Reprise once, and not for those who open it themselves', () => {
    const ids = [[SUNNA, 'sunna-veil-atk'], [NANGONG, 'nangong-veil-atk'], [ARIA, 'aria-veil-atk']] as const
    for (const [giver, id] of ids) {
      expect(valueOf(giver, id, SEED, ANBY0), id).toBe(50)
      expect(buffOf(giver, id).nonStacking, id).toBe('delusion-reprise')
      for (const [receiver] of ids) if (receiver !== giver) expect(valueOf(giver, id, receiver, SEED), id).toBe(0)
      expect(kit(giver.agentId).statEffects.some((e) => e.stat === 'ATK' && e.value === 50), id).toBe(true)
    }
  })

  it('Soldier 0 - Anby gives Aftershock agents CRIT DMG and DMG', () => {
    expect(valueOf(ANBY0, 'anby0-aftershock-crit', TRIGGER, SEED, { giverStats: { ...STATS, critDmg: 200 } })).toBeCloseTo(70)
    expect(valueOf(ANBY0, 'anby0-aftershock-crit', SEED, TRIGGER)).toBe(0)
    expect(valueOf(ANBY0, 'anby0-aftershock-dmg', TRIGGER, SEED)).toBe(25)
    expect(valueOf({ ...ANBY0, potential: 6 }, 'anby0-aftershock-dmg', TRIGGER, SEED)).toBe(50)
    // No Stun or Support agent
    const ORPHIE = member('1301', 'Fire', 'Attack')
    expect(valueOf(ANBY0, 'anby0-aftershock-dmg', ORPHIE, SEED)).toBe(0)
  })

  it('the squad\'s Aftershock CRIT DMG counts for Aftershocks only, with and without a group of their own', () => {
    const rotation = defaultRotation('1361')
    const stats: FinalStats = { ...STATS, atk: 2000, critRate: 50, critDmg: 100 }
    const enemy = { ...DEFAULT_ENEMY, stunned: false }
    const damage = (critDmg: number, defIgnore = 0) =>
      rotationDamage(stats, {
        ...rotationSkills('1361', rotation, {}, {}, { critDmgFromCritDmg: 0, defIgnore, critDmg }),
        scaling: 'atk',
        agentLevel: 60,
        enemy,
        debuffs: NO_DEBUFFS,
      })
    const only = (critDmg: number, keep: boolean) =>
      Object.fromEntries(Object.entries(rotation.counts).filter(([key]) => AFTERSHOCK_HITS['1361'].includes(key) === keep && critDmg >= 0))
    const part = (keep: boolean, critDmg: number, defIgnore = 0) =>
      rotationDamage(stats, {
        ...rotationSkills('1361', { ...rotation, counts: only(critDmg, keep) }, {}, {}, { critDmgFromCritDmg: 0, defIgnore, critDmg }),
        scaling: 'atk',
        agentLevel: 60,
        enemy,
        debuffs: NO_DEBUFFS,
      })
    // 1 + 0.5 x 1 becomes 1 + 0.5 x 1.7
    expect(part(true, 70) / part(true, 0)).toBeCloseTo(1.85 / 1.5, 6)
    expect(part(true, 70, 25) / part(true, 0, 25)).toBeCloseTo(1.85 / 1.5, 6)
    expect(part(false, 70)).toBeCloseTo(part(false, 0), 6)
    expect(damage(70)).toBeGreaterThan(damage(0))
  })

  it('Grace\'s next Shock and Jane\'s Mindscapes 2 and 4 count for the squad', () => {
    expect(valueOf(GRACE, 'grace-shock', YANAGI, SEED, { setting: 2 })).toBe(36)
    expect(valueOf(GRACE, 'grace-shock', EVELYN, LIGHTER, { setting: 2 })).toBe(0)
    expect(buffOf(GRACE, 'grace-shock').anomalies?.(36, GRACE, [])).toEqual({ shock: { dmg: 36 } })
    const jane = { ...JANE, mindscape: 4 }
    expect(valueOf({ ...JANE, mindscape: 1 }, 'jane-squad-m2', ALICE, SEED)).toBe(0)
    expect(valueOf(jane, 'jane-squad-m2', ALICE, SEED)).toBe(15)
    expect(buffOf(jane, 'jane-squad-m2').anomalies?.(15, jane, [])).toEqual({ assault: { defIgnore: 15 } })
    expect(buffOf(jane, 'jane-squad-m4').anomalies?.(18, jane, [])).toEqual({ anomaly: { buff: 18 } })
    expect(kit('1261', 4).anomalyBonus.anomaly).toMatchObject({ buff: 18 })
  })

  it('Lighter\'s Mindscape 2 makes Elation 120% of itself, 90% at most', () => {
    const at = (mindscape: number, impact: number) => valueOf({ ...LIGHTER, mindscape }, 'lighter-elation', EVELYN, SEED, { giverStats: { ...STATS, impact } })
    expect([at(0, 170), at(0, 900), at(2, 170), at(2, 900)].map((v) => Math.round(v * 1000) / 1000)).toEqual([25, 75, 30, 90])
    const own = kit('1161', 2).statEffects.filter((e) => e.source.includes('Fire and Ice DMG'))
    expect(own.map((e) => e.fromStat?.max ?? e.value)).toEqual([30, 60])
  })

  it('longer anomalies count in Disorder too, for the agent and the squad', () => {
    expect(kit('1171').anomalyBonus).toMatchObject({ burn: { add: 300 }, disorder: { add: 300 } })
    expect(buffOf(BURNICE, 'burnice-burn').anomalies?.(300, BURNICE, [])).toEqual({ burn: { add: 300 }, disorder: { add: 300 } })
    expect(buffOf(RINA, 'ability-shock-longer').anomalies?.(375, RINA, [])).toEqual({ shock: { add: 375 }, disorder: { add: 375 } })
    expect(kit('1501').anomalyBonus).toMatchObject({ corruption: { add: 375 }, disorder: { add: 375 } })
    expect(valueOf(ARIA, 'aria-corruption', member('1331', 'Ether', 'Anomaly'), SEED)).toBe(375)
    expect(valueOf(PROMEIA, 'promeia-frostbite', member('1191', 'Ice', 'Attack'), YANAGI)).toBeCloseTo(22.5)
    // Her Frostburn is another anomaly
    expect(valueOf(PROMEIA, 'promeia-frostbite', MIYABI_MEMBER, YANAGI)).toBe(0)
  })

  it('Additional Abilities need their squadmates', () => {
    expect(valueOf(ZHAO, 'zhao-dmg', EVELYN, BEN)).toBeGreaterThan(0)
    expect(valueOf(ZHAO, 'zhao-dmg', TRIGGER, BEN)).toBe(0)
    expect(valueOf(NANGONG, 'nangong-misstep', YANAGI, SEED)).toBe(30)
    expect(valueOf(NANGONG, 'nangong-misstep', SUNNA, SEED)).toBe(30)
    expect(valueOf(NANGONG, 'nangong-misstep', EVELYN, SEED)).toBe(0)
    for (const [id, setting, value] of [['norma-tech-divide', 10, 30], ['norma-barrage-dmg', true, 20]] as const) {
      expect(valueOf(NORMA, id, EVELYN, BEN, { setting }), id).toBe(value)
      expect(valueOf(NORMA, id, YANAGI, BEN, { setting }), id).toBe(0)
    }
    expect(buffOf(NORMA, 'norma-barrage-dmg').blockedBy?.(context(NORMA, YANAGI, BEN))).toContain('Needs another')
  })

  it('Ju Fufu\'s Awakened Potential: stun multiplier from level 1, final DMG from level 2', () => {
    const at = (potential: number, id: string, receiver = EVELYN) => valueOf({ ...JUFUFU, potential }, id, receiver, BEN)
    expect([at(0, 'jufufu-potential-stun'), at(1, 'jufufu-potential-stun'), at(1, 'jufufu-potential-stun', YANAGI)]).toEqual([0, 20, 0])
    expect([at(1, 'jufufu-potential-chain'), at(2, 'jufufu-potential-chain'), at(6, 'jufufu-potential-chain')]).toEqual([0, 3, 10])
    expect([at(1, 'jufufu-potential-ult'), at(2, 'jufufu-potential-ult'), at(6, 'jufufu-potential-ult')]).toEqual([0, 8, 25])
    const own = kit('1391', 0, 6)
    expect(own.hitScale).toEqual({ chain: 1.1, ult: 1.25 })
    expect(own.stunBonus - kit('1391').stunBonus).toBe(20)
    const impact = (potential: number, atk: number) => dazeSetup(kit('1391', 0, potential).daze, STATS, { ...STATS, atk }, 100).impact
    expect(impact(1, 3000) - impact(0, 3000)).toBeCloseTo(6.8)
    expect(impact(1, 9000) - impact(0, 9000)).toBeCloseTo(20)
  })

  it('final DMG multiplies a hit\'s own scale', () => {
    const scale = withFinalDmg('1321', { ult: 2 }, { chain: 10, ult: 25 })
    const hits = agentHits('1321')
    const of = (kind: string) => scale[hitKey(hits.find((hit) => hit.kind === kind)!)]
    expect([of('ult'), of('chain'), of('basic')].map((v) => Math.round(v * 1000) / 1000)).toEqual([2.5, 1.1, 1])
    expect(withFinalDmg('1321', { ult: 2 }, { chain: 0, ult: 0 })).toEqual({ ult: 2 })
  })
})
