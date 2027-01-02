import { NO_SET } from 'lib/games/shared/teammateOverrides'
import { NOT_TRIGGERED } from 'lib/games/wuwa/damage/setTriggers'
import {
  ECHO_DEFINITIONS,
  SONATA_SETS,
} from 'lib/games/wuwa/data/gameData'
import {
  wuwaDamageDefaults,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { computeWuwaStats } from 'lib/games/wuwa/stats/computeStats'
import { SET_TEAM_BUFFS } from 'lib/games/wuwa/team/buffs'
import {
  wuwaTeamBuffsFor,
  type WuwaTeamSetup,
} from 'lib/games/wuwa/team/teamBuffs'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import { wuwaOverrideMembers } from 'lib/games/wuwa/ui/teammateOverrideMembers'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Team buffs from the full Sonata sets teammates wear, with the numbers of the set text

// A full set of different echoes; the sets these small tests use don't need a legal cost
function fullSet(setId: string, owner: string): Echo[] {
  const { fullPieces } = SONATA_SETS[setId]
  const defs = Object.values(ECHO_DEFINITIONS).filter((def) => def.setIds.includes(setId)).slice(0, fullPieces)
  expect(defs, setId).toHaveLength(fullPieces ?? 5)
  return defs.map((def, i) => ({ id: `${owner}-${i}`, defId: def.id, setId, cost: def.cost, level: 25, mainStat: 'atkPct', substats: [] }) as Echo)
}
const resonator = (charId: string, echoes: Echo[] = []): CharacterState => ({
  charId,
  level: 90,
  sequence: 0,
  weaponLevel: 90,
  refinement: 1,
  minorFortes: true,
  echoIds: [0, 1, 2, 3, 4].map((i) => echoes[i]?.id ?? null),
})

// What the receiver gets from teammates in these sets, only the sets' part
function fromSets(receiverId: string, team: Record<string, string>, settings: WuwaTeamSetup['settings'] = {}) {
  const worn = Object.entries(team).map(([id, setId]) => [id, fullSet(setId, id)] as const)
  const receiver = resonator(receiverId)
  const result = wuwaTeamBuffsFor(receiver, { teammates: Object.keys(team), settings }, {
    characters: [receiver, ...worn.map(([id, echoes]) => resonator(id, echoes))],
    echoes: worn.flatMap(([, echoes]) => echoes),
  })
  return { result, sets: result.applied.filter((entry) => entry.setId) }
}
const total = (receiverId: string, team: Record<string, string>, settings: WuwaTeamSetup['settings'] = {}) =>
  fromSets(receiverId, team, settings).sets.reduce((sum, entry) => sum + entry.value, 0)

describe('team buffs from full sets', () => {
  it('names only sets that exist, with ids used once', () => {
    const ids = Object.values(SET_TEAM_BUFFS).flat().map((buff) => buff.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(Object.keys(SET_TEAM_BUFFS).filter((id) => !SONATA_SETS[id])).toEqual([])
  })

  it('gives ATK to everyone', () => {
    expect(total('hsin', { verina: 'rejuvenating-glow' })).toBe(15)
    expect(total('hsin', { verina: 'moonlit-clouds' })).toBe(22.5)
    expect(total('hsin', { yinlin: 'empyrean-anthem' })).toBe(20)
    // Only the ATK of the text's first part, 0.2% per 1% of the 100% base rate, or 10% without Unison
    expect(total('hsin', { yinlin: 'pact-of-neonlight-leap' })).toBe(15)
    expect(total('hsin', { yinlin: 'pact-of-neonlight-leap' }, { 'yinlin:set-pact-of-neonlight-leap-tune': 50 })).toBe(30)
    expect(total('hsin', { verina: 'halo-of-starry-radiance' })).toBeCloseTo(20, 6)
    // Mornye's own Syntony Field takes the rate past the 125% that counts
    expect(total('hsin', { mornye: 'halo-of-starry-radiance' })).toBeCloseTo(25, 6)
    // The Unison part only for who gains Unison
    expect(total('hsin', { verina: 'flower-of-tinged-yearning' })).toBe(25)
    expect(total('jinhsi', { verina: 'flower-of-tinged-yearning' })).toBe(25)
    expect(total('calcharo', { verina: 'flower-of-tinged-yearning' })).toBe(10)
    expect(total('calcharo', { verina: 'flower-of-tinged-yearning' }, { 'verina:set-flower-of-tinged-yearning-unison': true })).toBe(25)
    expect(fromSets('hsin', { verina: 'moonlit-clouds' }, { 'verina:set-moonlit-clouds': false }).result.bonus.atkPct).toBe(20)
  })

  it('gives an element\'s DMG only to that element', () => {
    for (
      const [setId, value, helped, giver] of [
        ['midnight-veil', 15, 'camellya', 'danjin'],
        ['gusts-of-welkin', 15, 'jiyan', 'ciaccona'],
        ['flaming-clawprint', 15, 'changli', 'lupa'],
        ['chromatic-foam', 25, 'changli', 'denia'],
        ['flash-of-electric-reflection', 25, 'hsin', 'buling'],
      ] as const
    ) {
      expect(total(helped, { [giver]: setId }), setId).toBe(value)
      expect(total('jinhsi', { [giver]: setId }), setId).toBe(0)
    }
    // Snowfall: Lucilla and Suisui have no Resonance Liberation DMG to spend it on, so it goes to the next Resonator
    expect(total('hiyuki', { lucilla: 'wishes-of-quiet-snowfall' })).toBe(25)
    expect(total('hiyuki', { suisui: 'wishes-of-quiet-snowfall' })).toBe(25)
    expect(total('jinhsi', { lucilla: 'wishes-of-quiet-snowfall' })).toBe(0)
    // Hiyuki spends it herself unless switched on, and Sanhua can't inflict Glacio Chafe
    expect(total('carlotta', { sanhua: 'wishes-of-quiet-snowfall' })).toBe(0)
    expect(total('carlotta', { hiyuki: 'wishes-of-quiet-snowfall' })).toBe(0)
    expect(total('carlotta', { hiyuki: 'wishes-of-quiet-snowfall' }, { 'hiyuki:set-wishes-of-quiet-snowfall': true })).toBe(25)
  })

  it('gives Song of Feathered Trace\'s ATK from Energy Regen, on for Glacio wearers', () => {
    const echoes = fullSet('song-of-feathered-trace', 'suisui')
    const { energyRegen } = computeWuwaStats(resonator('suisui', echoes), echoes).stats
    expect(total('hsin', { suisui: 'song-of-feathered-trace' })).toBeCloseTo(Math.min(25, energyRegen / 10), 6)
    expect(total('hsin', { 'yangyang-xuanling': 'song-of-feathered-trace' })).toBe(0)
  })

  it('counts Echo Skill DMG for Echo Skill hits, 4% per stack', () => {
    const { result } = fromSets('hsin', { verina: 'law-of-harmony' }, { 'verina:set-law-of-harmony': 3 })
    expect(result.echoDmg).toBe(12)
    expect(result.bonus).toEqual({ atkPct: 20 })
    const echoes = fullSet('law-of-harmony', 'verina')
    const hsin = resonator('hsin')
    const data = { characters: [hsin, resonator('verina', echoes)], echoes }
    const settings = { ...wuwaDamageDefaults('hsin'), teammates: ['verina'] }
    expect(wuwaDamageSetup(hsin, settings, [], undefined, true, data).damageSetup.typeBonus).toEqual({ echo: 4 })
  })

  it('starts off when the teammate\'s kit can\'t trigger it, and can be switched on', () => {
    expect(total('hsin', { yinlin: 'rejuvenating-glow' })).toBe(0)
    expect(fromSets('hsin', { yinlin: 'rejuvenating-glow' }).sets[0]).toMatchObject({ counted: false, reason: NOT_TRIGGERED })
    expect(total('hsin', { yinlin: 'rejuvenating-glow' }, { 'yinlin:set-rejuvenating-glow': true })).toBe(15)
  })

  it('gives the same set from two teammates once', () => {
    const { result, sets } = fromSets('changli', { verina: 'moonlit-clouds', yinlin: 'moonlit-clouds' })
    // Verina's own 20% and one 22.5%
    expect(result.bonus.atkPct).toBe(42.5)
    expect(sets.filter((entry) => entry.counted)).toHaveLength(1)
    expect(total('changli', { verina: 'moonlit-clouds', buling: 'rejuvenating-glow' })).toBe(37.5)
    // Baizhi's Outro is for the incoming Resonator, as Moonlit Clouds is: only the last to leave gives theirs
    expect(total('changli', { verina: 'moonlit-clouds', baizhi: 'rejuvenating-glow' })).toBe(15)
  })

  it('takes a team-wide set effect off the Resonator\'s own copy of the set', () => {
    const bonusOf = (receiverId: string, team: Record<string, string>) => {
      const worn = Object.entries(team).map(([id, setId]) => [id, fullSet(setId, id)] as const)
      const receiver = resonator(receiverId)
      const data = { characters: [receiver, ...worn.map(([id, echoes]) => resonator(id, echoes))], echoes: worn.flatMap(([, echoes]) => echoes) }
      const settings = { ...wuwaDamageDefaults(receiverId), teammates: Object.keys(team) }
      return wuwaDamageSetup(receiver, settings, [], undefined, true, data).fullSetBonus!
    }
    expect(bonusOf('changli', {})['flaming-clawprint']).toEqual({ fusionDmg: 15, libDmg: 20 })
    expect(bonusOf('changli', { lupa: 'flaming-clawprint' })['flaming-clawprint']).toEqual({ fusionDmg: 0, libDmg: 20 })
    // The wearer's extra 15% stays
    expect(bonusOf('cartethyia', { ciaccona: 'gusts-of-welkin' })['gusts-of-welkin']).toEqual({ aeroDmg: 15 })
    expect(bonusOf('changli', { verina: 'rejuvenating-glow' })['rejuvenating-glow']).toBeUndefined()
    // Buffs for the incoming Resonator are separate from the wearer's
    expect(bonusOf('aemeath', { denia: 'chromatic-foam' })['chromatic-foam']).toEqual({ fusionDmg: 10 })
  })

  it('counts a picked set instead of the worn one, without needing echoes', () => {
    const echoes = fullSet('moonlit-clouds', 'verina')
    const hsin = resonator('hsin')
    const data = { characters: [hsin, resonator('verina', echoes), resonator('yinlin')], echoes }
    const atkOf = (overrides: WuwaTeamSetup['overrides'], teammates = ['verina']) =>
      wuwaTeamBuffsFor(hsin, { teammates, settings: {}, overrides }, data).bonus.atkPct
    // Verina's own 20% in each
    expect(atkOf({})).toBe(42.5)
    expect(atkOf({ verina: { rank: 2 } })).toBe(42.5)
    expect(atkOf({ verina: { fourPiece: 'rejuvenating-glow' } })).toBe(35)
    expect(atkOf({ verina: { fourPiece: NO_SET } })).toBe(20)
    expect(atkOf({ yinlin: { fourPiece: 'empyrean-anthem' } }, ['yinlin'])).toBe(20)
  })

  it('offers the worn set and every set with team buffs', () => {
    const echoes = fullSet('void-thunder', 'yinlin')
    const [yinlin, verina] = wuwaOverrideMembers('hsin', ['yinlin', 'verina'], [resonator('yinlin', echoes), resonator('verina')], echoes)
    expect(yinlin.roster.fourPiece).toBe('void-thunder')
    expect(yinlin.sets?.[0]).toEqual({ value: 'void-thunder', label: 'Void Thunder' })
    expect(verina.roster.fourPiece).toBeUndefined()
    expect(verina.sets).toHaveLength(Object.keys(SET_TEAM_BUFFS).length)
  })
})
