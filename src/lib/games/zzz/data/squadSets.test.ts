import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import {
  getPreset,
  PRESETS,
  SQUAD_SETS,
} from 'lib/games/zzz/data/presets'
import { SETS } from 'lib/games/zzz/data/sets'
import {
  SET_4PC_BUFFS,
  type SquadMember,
} from 'lib/games/zzz/team/buffs'
import { defaultSetting } from 'lib/games/zzz/team/teamBuffs'
import {
  describe,
  expect,
  it,
} from 'vitest'

const DEFENSE = ['1071', '1121', '1271', '1341', '1421', '1661']
const giver = (agentId: string, specialty: string): SquadMember => ({ agentId, name: agentId, element: 'Ice', specialty, mindscape: 0 } as SquadMember)

const STUN = ['1011', '1101', '1141', '1161', '1251', '1351', '1361', '1391', '1481', '1511', '1571', '1621']

function squadDmg(setId: string, wearer: SquadMember, critRate = 5, receiverSpecialty = 'Attack'): number {
  const [buff] = SET_4PC_BUFFS[setId]
  const receiver = giver('1191', receiverSpecialty)
  const context = { giver: wearer, receiver, squad: [receiver, wearer], refinement: 1, giverStats: { critRate }, setting: defaultSetting(buff, wearer) }
  return buff.value(context as Parameters<typeof buff.value>[0])
}

describe('ZZZ squad sets', () => {
  it('lists real sets, each 4-piece giving this agent\'s squad something, best first', () => {
    for (const [id, sets] of [...Object.entries(SQUAD_SETS), ['1491', PRESETS['1491'].sets] as const]) {
      if (STUN.includes(id)) continue
      const wearer = giver(id, DEFENSE.includes(id) ? 'Defense' : 'Support')
      const values = sets.map((set) => {
        expect(SETS[set.fourPiece], set.fourPiece).toBeDefined()
        expect(SETS[set.twoPiece!], set.twoPiece).toBeDefined()
        expect(set.twoPiece).not.toBe(set.fourPiece)
        return squadDmg(set.fourPiece, wearer)
      })
      expect(Math.min(...values), id).toBeGreaterThan(0)
      expect([...values].sort((a, b) => b - a), id).toEqual(values)
    }
  })

  it('Stun agents: every set gives the squad something, King of the Summit twice as much from 50% CRIT Rate', () => {
    for (const id of STUN) {
      const wearer = giver(id, 'Stun')
      for (const { fourPiece, twoPiece } of SQUAD_SETS[id]) {
        expect(SETS[twoPiece!], twoPiece).toBeDefined()
        expect(twoPiece).not.toBe(fourPiece)
        expect(squadDmg(fourPiece, wearer, 50, fourPiece === 'bloodwing-nocturne' ? 'Armorer' : 'Attack'), `${id} ${fourPiece}`).toBeGreaterThan(0)
      }
    }
    expect(squadDmg('king-of-the-summit', giver('1361', 'Stun'), 49)).toBe(15)
    expect(squadDmg('king-of-the-summit', giver('1361', 'Stun'), 50)).toBe(30)
    // Her Anomaly teams
    expect(SQUAD_SETS['1511'][0].fourPiece).toBe('swing-jazz')
  })

  it('Astral Voice starts full for Astra Yao only, and Proto Punk gives the whole squad 15%', () => {
    expect(squadDmg('astral-voice', giver('1311', 'Support'))).toBe(24)
    expect(squadDmg('astral-voice', giver('1031', 'Support'))).toBe(8)
    expect(squadDmg('proto-punk', giver('1071', 'Defense'))).toBe(15)
    // The wearer's only
    expect(SET_4PC_BUFFS['yunkui-tales']).toBeUndefined()
  })

  it('a listed agent without a preset keeps every main stat open on the benchmark', () => {
    const nicole = { id: '1031', name: 'Nicole', element: 'Ether', specialty: 'Support' } as AgentData
    expect(getPreset(nicole).sets[0].fourPiece).toBe('moonlight-lullaby')
    expect(zzzMetadata(nicole).simulation).toMatchObject({ sets: [['moonlight-lullaby', 'swing-jazz'], ['swing-jazz', 'moonlight-lullaby']], parts: {} })
  })
})
