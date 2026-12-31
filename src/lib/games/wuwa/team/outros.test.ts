// @vitest-environment jsdom
import { resolveWuwaCombat } from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  DEFAULT_ENEMY,
  defaultRotation,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import { OUTRO_HITS } from 'lib/games/wuwa/damage/outroHits'
import { rotationModes } from 'lib/games/wuwa/damage/rotationModes'
import { TEAMS } from 'lib/games/wuwa/data/teams'
import { computeWuwaStats } from 'lib/games/wuwa/stats/computeStats'
import {
  OUTRO_BUFFS,
  RESONATOR_BUFFS,
} from 'lib/games/wuwa/team/buffs'
import { wuwaTeamBuffsFor } from 'lib/games/wuwa/team/teamBuffs'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const resonator = (charId: string, sequence = 0): CharacterState => ({
  charId,
  level: 90,
  sequence,
  weaponId: '',
  refinement: 1,
  minorFortes: true,
  echoIds: [null, null, null, null, null],
} as unknown as CharacterState)

const team = (receiver: string, mates: string[], settings: Record<string, boolean | number> = {}) =>
  wuwaTeamBuffsFor(resonator(receiver), { teammates: mates, settings }, { characters: [receiver, ...mates].map((id) => resonator(id)), echoes: [] })
const entry = (result: ReturnType<typeof team>, key: string) => result.applied.find((applied) => applied.key === key)!

describe('Outros for the incoming Resonator', () => {
  it('count for one of two teammates, the other on request', () => {
    const start = team('brant', ['changli', 'lupa'])
    const counted = start.applied.filter((applied) => applied.buff.incoming && applied.counted)
    expect(new Set(counted.map((applied) => applied.giver.charId)).size).toBe(1)
    const other = counted[0].giver.charId === 'lupa' ? 'changli' : 'lupa'
    expect(entry(start, `${other}:outro-element`)).toMatchObject({ counted: false, setting: false })
    // Switched on by hand, it takes the other one's place
    const swapped = team('brant', ['changli', 'lupa'], { [`${other}:outro-element`]: true })
    expect(entry(swapped, `${other}:outro-element`).counted).toBe(true)
    expect(entry(swapped, `${counted[0].key}`).counted).toBe(false)
    // Turning the first one's off leaves the other
    const off = Object.fromEntries(counted.map((applied) => [applied.key, false]))
    expect(entry(team('brant', ['changli', 'lupa'], off), `${other}:outro-element`).counted).toBe(true)
  })

  it('leave team-wide Outros alone', () => {
    const { amplify } = team('jiyan', ['mortefi', 'the-shorekeeper'])
    expect(amplify).toEqual({ all: 15, heavy: 38 })
  })

  it('never let a Default team count two', () => {
    for (const [id, mates] of Object.entries(TEAMS)) {
      const givers = team(id, mates.map((mate) => mate.id)).applied.filter((applied) => applied.buff.incoming && applied.counted)
      expect(new Set(givers.map((applied) => applied.giver.charId)).size, id).toBeLessThan(2)
    }
  })
})

describe('team buffs from the kit review', () => {
  it('Pack Hunt, for others and Lupa', () => {
    expect(team('brant', ['changli', 'lupa']).bonus).toMatchObject({ atkPct: 18, fusionDmg: 20 })
    expect(team('encore', ['lupa', 'the-shorekeeper']).bonus).toMatchObject({ atkPct: 18, fusionDmg: 10 })
    // 12% more from her Wildfire Banner
    expect(resolveWuwaCombat('lupa', 0, {}, ['changli', 'brant']).bonus).toMatchObject({ atkPct: 30, fusionDmg: 20 })
    expect(resolveWuwaCombat('lupa', 0, {}, ['anna', 'the-shorekeeper']).applied.find(({ effect }) => effect.id === 'lupa-pack-hunt-fusion')?.setting)
      .toBe(1)
  })

  it('grow with the giver\'s Crit Rate above 50%', () => {
    const buff = (id: string, buffId: string) => RESONATOR_BUFFS[id].find((one) => one.id === buffId)!
    const value = (id: string, buffId: string, critRate: number) => buff(id, buffId).value({ giverStats: { critRate }, setting: true } as never)
    expect([50, 60, 70, 90].map((rate) => value('roccia', 'commedia-improvviso', rate))).toEqual([0, 100, 200, 200])
    expect([40, 55, 65, 90].map((rate) => value('qiuyuan', 'sundering-strike', rate))).toEqual([0, 10, 30, 30])
  })

  it('start on only for whoever can use them', () => {
    expect(entry(team('augusta', ['iuno']), 'iuno:wan-light').value).toBe(40)
    expect(entry(team('jiyan', ['iuno']), 'iuno:wan-light').counted).toBe(false)
    expect(team('hsin', ['suoming']).applied.find(({ buff }) => buff.id === 'unison-boon')?.value).toBe(6)
    expect(entry(team('jinhsi', ['suoming']), 'suoming:unison-boon').counted).toBe(false)
    expect(entry(team('rebecca', ['lucy']), 'lucy:outro-all').value).toBe(20)
    expect(entry(team('jinhsi', ['lucy']), 'lucy:outro-all').counted).toBe(false)
    expect(entry(team('lynae', ['aemeath']), 'aemeath:outro-more').counted).toBe(true)
    expect(entry(team('jinhsi', ['aemeath']), 'aemeath:outro-more').counted).toBe(false)
    expect(entry(team('cartethyia', ['chisa']), 'chisa:thread-of-bane').value).toBe(18)
    expect(entry(team('jinhsi', ['chisa']), 'chisa:thread-of-bane').counted).toBe(false)
    expect(entry(team('chisa', ['yangyang-xuanling']), 'yangyang-xuanling:outro-element').counted).toBe(true)
    expect(entry(team('danjin', ['yangyang-xuanling']), 'yangyang-xuanling:outro-element').counted).toBe(false)
    expect(entry(team('phrolova', ['rover-electro']), 'rover-electro:outro-all').counted).toBe(false)
  })

  it('have unique ids per giver', () => {
    for (const id of Object.keys({ ...RESONATOR_BUFFS, ...OUTRO_BUFFS })) {
      const ids = [...(RESONATOR_BUFFS[id] ?? []), ...(OUTRO_BUFFS[id] ?? [])].map((buff) => buff.id)
      expect(new Set(ids).size, id).toBe(ids.length)
    }
  })
})

describe('Outro Skill damage', () => {
  const damage = (charId: string, counts: Record<string, number>, sequence = 0, settings: Record<string, boolean | number> = {}) => {
    const kit = resolveWuwaCombat(charId, sequence, settings)
    return rotationDamage(computeWuwaStats(resonator(charId), []).stats, {
      charId,
      characterLevel: 90,
      rotation: { counts, skillLevel: 10 },
      enemy: DEFAULT_ENEMY,
      lineScale: kit.lineScale,
      lineBuffs: kit.lineBuffs,
    })
  }

  it('is a line of its own, counted in every default rotation', () => {
    for (const [id, hits] of Object.entries(OUTRO_HITS)) {
      const { counts } = defaultRotation(id)
      const keys = characterHits(id).map((hit) => hit.key)
      expect(new Set(keys).size, id).toBe(keys.length)
      for (const { label } of hits) expect(counts[`outro:${label}`], `${id}: ${label}`).toBeGreaterThan(0)
      for (const mode of rotationModes(id)) for (const { label } of hits) expect(mode.rotation.counts[`outro:${label}`], `${id} ${mode.id}`).toBeGreaterThan(0)
    }
  })

  it('takes the kit\'s and the Sequences\' boosts', () => {
    const phoebe = { 'outro:Attentive Heart': 1 }
    const plain = damage('phoebe', phoebe, 0, { 'phoebe-absolution-liberation': false })
    expect(damage('phoebe', phoebe) / plain).toBeCloseTo(3.55, 6)
    const zani = { 'outro:Beacon For the Future': 1 }
    expect(damage('zani', zani, 0, { 'zani-beacon': 60 }) / damage('zani', zani, 0, { 'zani-beacon': 0 })).toBeCloseTo(7, 6)
    const jiyan = { 'outro:Discipline Coordinated Attack, up to 2': 2 }
    expect(damage('jiyan', jiyan, 5) / damage('jiyan', jiyan, 4)).toBeCloseTo(433.4 / 313.4, 6)
    const xiangli = { 'outro:Chain Rule, up to 3': 3 }
    expect(damage('xiangli-yao', xiangli, 5) / damage('xiangli-yao', xiangli, 4)).toBeCloseTo(3.22, 6)
  })

  it('takes Youhu\'s Coordinated Attack amplification', () => {
    expect(team('jiyan', ['youhu']).amplify).toEqual({ coordinated: 100 })
  })
})
