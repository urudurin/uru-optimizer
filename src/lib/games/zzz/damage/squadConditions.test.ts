// @vitest-environment jsdom
import {
  KIT_EFFECTS,
  resolveZzzCombat,
} from 'lib/games/zzz/damage/combatEffects'
import { DAZE_KIT_EFFECTS } from 'lib/games/zzz/damage/dazeEffects'
import {
  abilityMet,
  ADDITIONAL_ABILITIES,
  type SquadAgent,
} from 'lib/games/zzz/data/additionalAbilities'
import { FACTIONS } from 'lib/games/zzz/data/factions'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
import { SQUADS } from 'lib/games/zzz/data/squads'
import {
  fightingConditions,
  type FinalStats,
  statScreenConditions,
} from 'lib/games/zzz/stats/computeStats'
import {
  AGENT_BUFFS,
  type SquadMember,
  type ZzzTeamBuff,
} from 'lib/games/zzz/team/buffs'
import { defaultSetting } from 'lib/games/zzz/team/teamBuffs'
import {
  describe,
  expect,
  it,
} from 'vitest'

// What counts only with a squad that can set it off (Jan 1 2027). Agents' data loads from Enka at runtime, so the attributes and
// specialties are written out here
const GROUPS: Record<string, string[]> = {
  'Electric Anomaly': ['1181', '1221', '1651'],
  'Electric Armorer': ['1611'],
  'Electric Attack': ['1111', '1201', '1381', '1461', '1521'],
  'Electric Defense': ['1271'],
  'Electric Stun': ['1011', '1251', '1361'],
  'Electric Support': ['1211'],
  'Ether Anomaly': ['1331', '1501'],
  'Ether Attack': ['1241', '1551'],
  'Ether Defense': ['1661'],
  'Ether Rupture': ['1371'],
  'Ether Stun': ['1511'],
  'Ether Support': ['1031', '1311', '1451'],
  'Fire Anomaly': ['1171', '1641'],
  'Fire Armorer': ['1601'],
  'Fire Attack': ['1041', '1301', '1321'],
  'Fire Defense': ['1121'],
  'Fire Rupture': ['1441', '1471'],
  'Fire Stun': ['1101', '1161', '1391', '1571'],
  'Fire Support': ['1151'],
  'Ice Anomaly': ['1091', '1541'],
  'Ice Attack': ['1191', '1291', '1591'],
  'Ice Defense': ['1341'],
  'Ice Rupture': ['1051'],
  'Ice Stun': ['1141'],
  'Ice Support': ['1131'],
  'Lumiflux Anomaly': ['1581'],
  'Physical Anomaly': ['1261', '1281', '1401'],
  'Physical Attack': ['1021', '1061', '1081', '1431'],
  'Physical Defense': ['1071', '1421'],
  'Physical Rupture': ['1531'],
  'Physical Stun': ['1351', '1481'],
  'Physical Support': ['1411', '1491'],
  'Wind Anomaly': ['1561'],
  'Wind Attack': ['1631'],
  'Wind Stun': ['1621'],
}
const AGENTS: Record<string, SquadAgent> = Object.fromEntries(
  Object.entries(GROUPS).flatMap(([group, ids]) => {
    const [element, specialty] = group.split(' ')
    return ids.map((id) => [id, { id, element, specialty }])
  }),
)
const squadOf = (ids: string[]) => ids.map((id) => AGENTS[id])
const ALL = Object.keys(AGENTS)
const settingsOf = (id: string, squad: string[], mindscape = 6, potential = 6) =>
  Object.fromEntries(
    resolveZzzCombat(id, mindscape, {}, undefined, false, squadOf(squad), TOP_SKILL_LEVELS, potential).applied.map((
      { effect, setting },
    ) => [effect.id, setting]),
  )

describe('Additional Abilities', () => {
  it('are listed for every agent, with their own attribute', () => {
    expect(Object.keys(FACTIONS).filter((id) => !AGENTS[id])).toEqual([])
    expect(Object.keys(FACTIONS).filter((id) => !ADDITIONAL_ABILITIES[id])).toEqual([])
    for (const [id, { element }] of Object.entries(ADDITIONAL_ABILITIES)) if (element) expect(element, id).toBe(AGENTS[id].element)
  })

  it('are met in every agent\'s default squad', () => {
    expect(Object.entries(SQUADS).filter(([id, squad]) => !abilityMet(id, squadOf(squad))).map(([id]) => id)).toEqual([])
  })

  it('need the right squadmate', () => {
    const met = (id: string, ...mates: string[]) => abilityMet(id, squadOf(mates))
    // Anby: Electric or Cunning Hares
    expect([met('1011', '1181'), met('1011', '1031'), met('1011', '1191', '1311')]).toEqual([true, true, false])
    // Caesar: Billy, Grace and Rina have an Evasive Assist, Lucy is from her faction
    expect([met('1071', '1081', '1181'), met('1071', '1211', '1151'), met('1071', '1011')]).toEqual([false, true, true])
    // Themself doesn't count
    expect(met('1501', '1501')).toBe(false)
  })

  it('every effect that says so goes by the squad', () => {
    const effects = [...Object.values(KIT_EFFECTS), ...Object.values(DAZE_KIT_EFFECTS)].flat()
    expect(effects.filter((effect) => effect.label.includes('Additional Ability') && !effect.byAbility && !effect.follows).map(({ id }) => id)).toEqual([])
    // Each can be switched on by hand
    expect(effects.filter((effect) => effect.byAbility && !effect.toggle).map(({ id }) => id)).toEqual([])
  })

  it('their effects start on with a squad that meets them or no squad, and off with one that doesn\'t', () => {
    for (const id of Object.keys(KIT_EFFECTS)) {
      const wrong = ALL.find((mate) => mate !== id && !abilityMet(id, squadOf([mate])))
      const own = [...KIT_EFFECTS[id], ...(DAZE_KIT_EFFECTS[id] ?? [])].filter((effect) => effect.byAbility)
      if (own.length === 0) continue
      expect(wrong, id).toBeDefined()
      const settings = settingsOf(id, [wrong!])
      for (const effect of own) if (effect.id in settings) expect(Number(settings[effect.id]), `${effect.id} with ${wrong}`).toBe(0)
      // Their own switch wins
      const byHand = resolveZzzCombat(id, 6, { [own[0].id]: true }, undefined, false, squadOf([wrong!])).applied
      expect(byHand.find(({ effect }) => effect.id === own[0].id)?.setting).toBe(true)
    }
    expect(settingsOf('1321', [])['evelyn-ability']).toBe(true)
    expect(settingsOf('1321', ['1161'])['evelyn-ability']).toBe(true)
    expect(settingsOf('1321', ['1041'])['evelyn-ability']).toBe(false)
  })

  it('their squad buffs need a squadmate too', () => {
    const member = ({ id, element, specialty }: SquadAgent): SquadMember => ({
      agentId: id,
      name: id,
      element,
      specialty,
      faction: FACTIONS[id],
      mindscape: 2,
      levels: TOP_SKILL_LEVELS,
      potential: 6,
    })
    const giverStats = {
      hp: 30000,
      atk: 4000,
      def: 2000,
      impact: 200,
      critRate: 100,
      anomalyMastery: 250,
      anomalyProficiency: 400,
      energyRegen: 3,
      penRatio: 30,
    } as FinalStats
    const givers = Object.entries(AGENT_BUFFS).filter(([id]) => AGENTS[id])
    const without = (buff: ZzzTeamBuff, id: string) => {
      const giver = member(AGENTS[id])
      return ALL.filter((receiver) => receiver !== id).flatMap((receiver) =>
        ALL.filter((third) => third !== id && third !== receiver && !abilityMet(id, squadOf([receiver, third]))).flatMap((third) => {
          const [to, other] = [member(AGENTS[receiver]), member(AGENTS[third])]
          const value = buff.value({ giver, giverStats, receiver: to, squad: [to, giver, other], refinement: 1, setting: defaultSetting(buff, giver) })
          // Dialyn's Mindscape 2 shares a line with the ability
          return value > (buff.id === 'dialyn-dmg' ? 15 : 0) ? [`${buff.id}: ${receiver} + ${third}`] : []
        })
      )
    }
    for (const [id, buffs] of givers) {
      for (const buff of buffs.filter((entry) => entry.label.startsWith('Additional Ability'))) expect(without(buff, id).slice(0, 3), buff.id).toEqual([])
    }
  })

  it('stats that come from them go by the squad', () => {
    const conditions = (...ids: string[]) => fightingConditions(squadOf(ids)).squadAbility
    expect([conditions('1381'), conditions('1381', '1361'), conditions('1381', '1461')]).toEqual([true, true, false])
    expect(statScreenConditions().squadAbility).toBe(false)
  })
})

describe('other effects that go by the squad', () => {
  const start = (id: string, effect: string, ...squad: string[]) => settingsOf(id, squad)[effect]

  it('Seed needs another Attack agent, her Vanguard', () => {
    expect([start('1461', 'seed-core-onslaught', '1301'), start('1461', 'seed-core-besiege', '1211', '1361')]).toEqual([true, false])
  })

  it('Remielle counts the Anomaly agents, Cissia the Electric ones', () => {
    expect([[], ['1641', '1561'], ['1641', '1311'], ['1311']].map((squad) => start('1581', 'remielle-squad-atk', ...squad))).toEqual([3, 3, 2, 0])
    expect([[], ['1461', '1361'], ['1461', '1311'], ['1311']].map((squad) => start('1521', 'daze-cissia-core', ...squad))).toEqual([1, 2, 2, 1])
  })

  it('Miyabi\'s Shimotsuki after a Disorder needs someone else\'s anomaly', () => {
    expect([['1221', '1311'], ['1511', '1411'], ['1131', '1311']].map((squad) => start('1091', 'miyabi-ability-res', ...squad))).toEqual([1, 1, 0])
  })

  it('Contamination needs a Wind agent and another attribute', () => {
    expect([[], ['1621'], ['1571']].map((squad) => start('1591', 'sigrid-ability-contamination', ...squad))).toEqual([false, true, false])
    expect([['1601'], ['1631']].map((squad) => start('1621', 'roxy-core-contamination', ...squad))).toEqual([true, false])
  })

  it('Yidhari raises her own Wellspring unless Lucia or Zhao does', () => {
    expect([['1481', '1451'], ['1481', '1341'], ['1481', '1311']].map((squad) => start('1051', 'yidhari-wellspring', ...squad))).toEqual([false, false, true])
  })
})
