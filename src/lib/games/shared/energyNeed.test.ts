import {
  defaultEnergyRecharge,
  estimatedEnergyRecharge,
} from 'lib/games/genshin/damage/energy'
import { ENERGY_TARGETS as GENSHIN_TARGETS } from 'lib/games/genshin/data/energyTargets'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import {
  damageScore,
  type DamageScoreInput,
  type DamageScoreParams,
} from 'lib/games/shared/damageScore'
import {
  damageShare,
  energyFactor,
  energyNeedOf,
  estimatedNeed,
} from 'lib/games/shared/energyNeed'
import {
  characterHits,
  defaultRotation,
} from 'lib/games/wuwa/damage/damage'
import {
  defaultEnergyRegen,
  energyRegenNeed,
  estimatedEnergyRegen,
  rotationEnergy,
} from 'lib/games/wuwa/damage/energy'
import { ENERGY_TARGETS as WUWA_TARGETS } from 'lib/games/wuwa/data/energyTargets'
import skills from 'lib/games/wuwa/data/generated/skills.json'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { wuwaScoreInputs } from 'lib/games/wuwa/optimizer/analysis'
import {
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import { MIYABI } from 'lib/games/zzz/data/agents'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { suitsSlot6 } from 'lib/games/zzz/data/presets'
import { zzzBenchmarkVariants } from 'lib/games/zzz/optimizer/analysis'
import { ZzzStats } from 'lib/games/zzz/types'
import type { Disc } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

describe('energy need', () => {
  it('takes the missing part off the Burst\'s share of the damage only', () => {
    expect(energyFactor(135, 150, 1)).toBeCloseTo(0.9, 9)
    expect(energyFactor(135, 150, 0.4)).toBeCloseTo(0.96, 9)
    expect(energyFactor(135, 150, 0)).toBe(1)
    expect(energyFactor(300, 150, 1)).toBe(1)
    expect(energyFactor(100, undefined, 1)).toBe(1)
    const sum = (setup: { rotation: { counts: Record<string, number> } }) => Object.values(setup.rotation.counts).reduce((a, b) => a + b, 0)
    expect(damageShare({ rotation: { counts: { 'burst:a': 3, 'skill:b': 1 } } }, (key) => key.startsWith('burst:'), sum)).toBe(0.75)
  })

  it('is the cost over the energy made, to the nearest 5, and none at 100% or less', () => {
    expect(estimatedNeed({ cost: 80, scaled: 50 })).toBe(160)
    expect(estimatedNeed({ cost: 90, scaled: 40, flat: 24 })).toBe(165)
    expect(estimatedNeed({ cost: 60, scaled: 60 })).toBeUndefined()
    expect(estimatedNeed({ cost: 80, scaled: 1 })).toBe(220)
    expect(energyNeedOf(140, 165)).toBe(140)
    expect(energyNeedOf(0, 165)).toBeUndefined()
    expect(energyNeedOf(undefined, 165)).toBe(165)
  })

  it('lowers the score of a build short on energy, and lets the benchmark take the energy', () => {
    const params: DamageScoreParams = {
      benchmark: { goal: 10, free: 0, maxPerSub: 10, deductionPerMain: 0, pieceSubstats: 1 },
      perfect: { goal: 14, free: 0, maxPerSub: 14, deductionPerMain: 0, pieceSubstats: 1 },
    }
    const build = (atk: number, er: number, need?: number): DamageScoreInput => {
      const damage = (extra: Record<string, number>) => 100 + atk + (extra.atk ?? 0)
      const have = (extra: Record<string, number>) => 100 + er + (extra.er ?? 0)
      return {
        stats: ['atk', 'er'],
        roll: (stat) => (stat === 'er' ? 10 : 5),
        actual: { atk, er },
        mains: ['hp'],
        damage,
        score: (extra) => damage(extra) * energyFactor(have(extra), need, 1),
        ...(need ? { energy: { stat: 'er', label: 'ER', have: have({}), need } } : {}),
      }
    }
    // All ATK is perfect without a need, and falls behind the energy build with one
    expect(damageScore(build(50, 0), params)!.percent).toBe(100)
    const short = damageScore(build(50, 0, 200), params)!
    const ready = damageScore(build(0, 100, 200), params)!
    expect(short.percent).toBeLessThan(100)
    expect(short.damage).toBe(150)
    expect(short.energy).toMatchObject({ have: 100, need: 200 })
    expect(ready.percent).toBe(100)
  })
})

describe('WuWa Energy Regen', () => {
  it('adds up the energy of the rotation\'s lines', () => {
    const hits = characterHits('brant')
    const ashes = hits.find((hit) => hit.label.startsWith('Returned from Ashes'))!
    const skill = hits.find((hit) => hit.section === 'skill')!
    expect(rotationEnergy('brant', { [ashes.key]: 1, [skill.key]: 2 })).toBeCloseTo(30 + 2 * 7.18, 6)
  })

  it('gives every Resonator a believable need, more with teammates who make less energy', () => {
    for (const id of Object.keys(skills.characters)) {
      const need = estimatedEnergyRegen(id, defaultRotation(id), [])
      if (need !== undefined) expect(need, id).toBeGreaterThan(100)
      expect(need ?? 100, id).toBeLessThanOrEqual(220)
    }
    const rotation = defaultRotation('jinhsi')
    expect(estimatedEnergyRegen('jinhsi', rotation, ['baizhi', 'the-shorekeeper'])!).toBeGreaterThan(
      estimatedEnergyRegen('jinhsi', rotation, ['lupa', 'lynae']) ?? 100,
    )
  })

  it('needs nothing without a Liberation in the rotation or one that costs nothing', () => {
    expect(estimatedEnergyRegen('jinhsi', { counts: {}, skillLevel: 10 }, [])).toBeUndefined()
    expect(estimatedEnergyRegen('phrolova', defaultRotation('phrolova'), [])).toBeUndefined()
    expect(energyRegenNeed('phrolova', { ...defaultRotation('phrolova'), energyTarget: 130 }, [])).toBe(130)
  })
})

describe('Genshin Energy Recharge', () => {
  const rotation = (id: string) => genshinMetadata(id, 0).rotation
  it('depends on the Burst\'s cost and the team\'s elements', () => {
    const alone = estimatedEnergyRecharge('Xiangling', rotation('Xiangling'), ['Xingqiu', 'Sucrose', 'Zhongli'], true)!
    const battery = estimatedEnergyRecharge('Xiangling', rotation('Xiangling'), ['Bennett', 'Xingqiu', 'Sucrose'], true)!
    expect(battery).toBeLessThan(alone)
    expect(battery).toBeGreaterThan(150)
    expect(estimatedEnergyRecharge('Xiao', { ...rotation('Xiao'), counts: { 'skill:Skill DMG': 2 } }, [], true)).toBeUndefined()
    // Flins's Thunderous Symphony costs 30 a cast, his full Burst 80
    const flins = (counts: Record<string, number>) =>
      estimatedEnergyRecharge('Flins', { ...rotation('Flins'), counts }, ['Sucrose', 'Bennett', 'Xingqiu'], true)
    expect(flins({ 'burst:Thunderous Symphony DMG': 2, 'burst:Thunderous Symphony Additional DMG': 2 })).toBeLessThan(flins({ 'burst:Initial Skill DMG': 1 })!)
    expect(flins({ 'burst:Thunderous Symphony DMG': 1 })).toBeUndefined()
    // Not in our particle table: no need of their own
    expect(estimatedEnergyRecharge('Varka', rotation('Varka'), [], true)).toBeUndefined()
  })
})

describe('Genshin Energy Recharge of newer characters', () => {
  // Around what theorycrafters ask for in the same kind of team
  it.each([
    ['Chiori', ['AratakiItto', 'Gorou', 'Zhongli'], 120, 150],
    ['Illuga', ['Zibai', 'Linnea', 'Columbina'], 150, 180],
    ['Dahlia', ['Xingqiu', 'Bennett', 'Sucrose'], 170, 230],
    ['Durin', ['Bennett', 'Xingqiu', 'Sucrose'], 100, 150],
  ])('%s', (id, team, low, high) => {
    const { counts } = genshinMetadata(id, 0).rotation
    const need = estimatedEnergyRecharge(id, { counts } as never, team, false)!
    expect(need).toBeGreaterThanOrEqual(low)
    expect(need).toBeLessThanOrEqual(high)
  })
})

describe('ZZZ slot 6 stats the damage doesn\'t count', () => {
  it('keeps the benchmark on it only when the agent may want it and wears it', () => {
    const discs = (main: string) =>
      [1, 2, 3, 4, 5, 6].map((slot) => ({
        id: `d${slot}`,
        slot,
        setId: 'x',
        setName: 'X',
        rarity: 'S',
        level: 15,
        main: { stat: slot === 6 ? main : 'HP', value: 1 },
        substats: [],
        locked: false,
      })) as unknown as Disc[]
    const metadata = (stats: string[]) => ({ ...zzzMetadata(MIYABI), simulation: undefined, parts: { ...zzzMetadata(MIYABI).parts, 6: stats } })
    const slot6 = (stats: string[], worn: string) => [...new Set(zzzBenchmarkVariants(discs(worn), metadata(stats)).map((v) => v[5].main.stat))]
    const both = [ZzzStats.ATK_P, ZzzStats.ENERGY_REGEN]
    expect(slot6(both, ZzzStats.ENERGY_REGEN)).toEqual([ZzzStats.ENERGY_REGEN])
    expect(slot6(both, ZzzStats.ATK_P)).toEqual(both)
    expect(slot6([ZzzStats.ATK_P], ZzzStats.ENERGY_REGEN)).toEqual([ZzzStats.ATK_P])
    expect(slot6([ZzzStats.ANOMALY_MASTERY, ZzzStats.ATK_P], ZzzStats.ANOMALY_MASTERY)).toEqual([ZzzStats.ANOMALY_MASTERY])
    expect(slot6([ZzzStats.IMPACT], ZzzStats.IMPACT)).toEqual([ZzzStats.IMPACT])
    expect(slot6([ZzzStats.ATK_P], ZzzStats.IMPACT)).toEqual([ZzzStats.ATK_P])
  })

  it('counts what suits the kit or role as well as what is listed', () => {
    expect(suitsSlot6('1411', 'Support', ZzzStats.ANOMALY_MASTERY, [ZzzStats.ENERGY_REGEN])).toBe(true)
    // Nicole's kit doesn't use it
    expect(suitsSlot6('1031', 'Support', ZzzStats.ANOMALY_MASTERY, [ZzzStats.ENERGY_REGEN])).toBe(false)
    // Damage counts ATK%, so it never needs this
    expect(suitsSlot6('1411', 'Support', ZzzStats.ATK_P, [ZzzStats.ATK_P])).toBe(false)
    expect(suitsSlot6(MIYABI.id, MIYABI.specialty, ZzzStats.ENERGY_REGEN, [ZzzStats.ATK_P])).toBe(false)
    // Zhao is a Defense agent: Energy Regen suits her role
    expect(suitsSlot6('1341', 'Defense', ZzzStats.ENERGY_REGEN, [ZzzStats.DEF_P])).toBe(true)
    expect(suitsSlot6('1341', 'Defense', ZzzStats.ANOMALY_MASTERY, [ZzzStats.DEF_P])).toBe(false)
  })
})

describe('the games\' DPS scores', () => {
  it('lose damage below the need, and none at 0', () => {
    const at = (energyTarget: number) => {
      const worn = plainEchoes()
      const character = { charId: 'carlotta', level: 90, sequence: 0, refinement: 1, minorFortes: true, echoIds: [] } as unknown as CharacterState
      const settings = wuwaScoringDefaults('carlotta')
      const { damageSetup } = wuwaDamageSetup(character, { ...settings, rotation: { ...settings.rotation, energyTarget } }, [], undefined, true, {
        characters: [character],
        echoes: worn,
      })
      return wuwaScoreInputs(character, worn, { kind: 'damage', setup: damageSetup })!.input
    }
    const plainEchoes = () =>
      [4, 3, 3, 1, 1].map((cost, i) => ({
        id: `e${i}`,
        defId: `d${i}`,
        cost,
        setId: 'freezing-frost',
        mainStat: 'atkPct',
        level: 25,
        substats: [],
      })) as unknown as Echo[]
    const [none, short] = [at(0), at(200)]
    expect(none.energy).toBeUndefined()
    expect(none.score({})).toBeCloseTo(none.damage!({}), 6)
    expect(short.energy).toMatchObject({ have: 100, need: 200 })
    expect(short.damage!({})).toBeCloseTo(none.damage!({}), 6)
    // Half the energy: half of her Liberation's damage, which isn't everything she does
    expect(short.score({})).toBeLessThan(none.score({}))
    expect(short.score({})).toBeGreaterThan(none.score({}) / 2)
    expect(short.score({ energyRegen: 100 })).toBeCloseTo(none.score({}), 6)
  })
})

describe('energy targets and the substat ratings agree', () => {
  it('asks Vesna for no Energy Recharge: she Bursts every other rotation instead', () => {
    expect(defaultEnergyRecharge('Vesna', genshinMetadata('Vesna').rotation, ['Odette', 'Vodyanitsa', 'TravelerCryo'], true)).toBeUndefined()
  })

  it('asks Valeriy for less Energy Recharge the more Electro the party has', () => {
    const at = (constellation: number) => (...team: string[]) =>
      defaultEnergyRecharge('Valeriy', genshinMetadata('Valeriy').rotation, team, false, { party: [], constellation })
    const need = at(0)
    expect(need('Mitya', 'Sucrose', 'Odette')).toBe(190)
    expect(need('Mitya', 'YaeMiko', 'Odette')).toBe(150)
    // Alone, or with more than three: the nearest number known
    expect(need('Bennett', 'Sucrose', 'Odette')).toBe(190)
    expect(need('Mitya', 'YaeMiko', 'Fischl')).toBe(150)
    for (const c of [1, 6]) expect([at(c)('Mitya', 'Sucrose', 'Odette'), at(c)('Cyno', 'YaeMiko', 'Odette')]).toEqual([145, 115])
  })

  it('reads Anastasya\'s table: role, Cryo count, Silverdawn and the party\'s Favonius weapons', () => {
    const [triple, double, solo] = [['Odette', 'KamisatoAyaka', 'Danica'], ['Odette', 'Danica', 'Mitya'], ['Danica', 'Mitya', 'Sucrose']]
    const need = (team: string[], onField: boolean, own?: string, ...mates: string[]) =>
      defaultEnergyRecharge('Anastasya', genshinMetadata('Anastasya').rotation, team, onField, { own, party: [own, ...mates] })
    expect([triple, double].map((team) => need(team, true))).toEqual([105, 130])
    expect([triple, double, solo].map((team) => need(team, false))).toEqual([125, 140, 180])
    expect([double, solo].map((team) => need(team, false, 'Silverdawn'))).toEqual([110, 140])
    expect(need(solo, false, 'Silverdawn', 'FavoniusGreatsword')).toBe(128)
    // Nothing left to ask for
    expect(need(double, true, 'Silverdawn')).toBeUndefined()
  })

  it('asks Mitya for Energy Recharge on the field at C0 only, by the Electro in the party', () => {
    const need = (team: string[], constellation: number, onField = true) =>
      defaultEnergyRecharge('Mitya', genshinMetadata('Mitya').rotation, team, onField, { party: [], constellation })
    expect(need(['YaeMiko', 'Odette', 'Valeriy'], 0)).toBe(125)
    expect(need(['Odette', 'Valeriy', 'Sucrose'], 0)).toBe(160)
    expect(need(['Odette', 'Valeriy', 'Sucrose'], 1)).toBeUndefined()
    // None off the field
    for (const c of [0, 1]) expect(need(['Odette', 'Valeriy', 'Sucrose'], c, false)).toBeUndefined()
  })

  it('reads Danica\'s table: Electro count, C1, Alyosha and the party\'s Favonius weapons', () => {
    const need = (team: string[], constellation = 0, ...party: string[]) =>
      defaultEnergyRecharge('Danica', genshinMetadata('Danica').rotation, team, false, { own: party[0], party, constellation })
    const solo = ['Anastasya', 'Odette', 'Bennett']
    const [mitya, alyosha, triple] = [['Anastasya', 'Mitya', 'Odette'], ['Anastasya', 'Alyosha', 'Odette'], ['Mitya', 'YaeMiko', 'Odette']]
    expect([solo, mitya, alyosha, triple].map((team) => need(team))).toEqual([225, 150, 140, 110])
    expect([solo, mitya, alyosha, triple].map((team) => need(team, 1))).toEqual([155, undefined, undefined, undefined])
    expect([solo, mitya].map((team) => need(team, 0, 'FavoniusGreatsword'))).toEqual([205, 140])
    expect(need(solo, 1, 'FavoniusGreatsword', 'FavoniusCodex')).toBe(115)
  })

  describe('constellations and Favonius weapons', () => {
    const need = (id: string, constellation = 0, { own, mates = [], onField = false }: { own?: string, mates?: string[], onField?: boolean } = {}) =>
      defaultEnergyRecharge(id, genshinMetadata(id).rotation, [], onField, { own, party: [own, ...mates], constellation })

    it('take the guide\'s number for the constellation reached', () => {
      expect([0, 1, 6].map((c) => need('Illuga', c))).toEqual([165, 130, 130])
      expect([0, 1, 5, 6].map((c) => need('Prune', c))).toEqual([195, 160, 160, 150])
      expect([3, 4].map((c) => need('Furina', c))).toEqual([180, 130])
      // Flins gets a third Burst at C1, so he needs more
      expect(need('Flins', 1, { onField: true })).toBeGreaterThan(need('Flins', 0, { onField: true })!)
      // Nothing left to ask for, and nothing until C2
      expect(need('Layla', 2)).toBeUndefined()
      expect([0, 1, 2].map((c) => need('Wanderer', c, { onField: true }))).toEqual([undefined, undefined, 200])
    })

    it('take what the constellation gives back off the Burst\'s cost without one', () => {
      // 15 of 80 Energy
      expect([3, 4].map((c) => need('Thoma', c))).toEqual([215, 175])
      expect([0, 1].map((c) => need('Diona', c))).toEqual([180, 145])
      // Only what she does on the field
      expect(estimatedEnergyRecharge('Ganyu', genshinMetadata('Ganyu').rotation, [], false, 1))
        .toBe(estimatedEnergyRecharge('Ganyu', genshinMetadata('Ganyu').rotation, [], false))
    })

    it('ask for less with a Favonius weapon of their own, or more than one in the party', () => {
      expect(need('Alyosha', 0, { own: 'FavoniusLance' })).toBe(135)
      expect(need('Alyosha', 0, { mates: ['FavoniusSword'] })).toBe(160)
      expect(need('Alyosha', 0, { mates: ['FavoniusSword', 'FavoniusCodex'] })).toBe(140)
      // His number is for one already
      expect(need('Xingqiu', 0, { own: 'FavoniusSword' })).toBe(190)
    })

    it('keep the user\'s own numbers as they are', () => {
      expect(need('Valeriy', 1, { own: 'FavoniusLance' })).toBe(need('Valeriy', 1))
    })
  })

  it('asks Jinhsi for Energy Regen without Zhezhi only', () => {
    const need = (...team: string[]) => defaultEnergyRegen('jinhsi', defaultRotation('jinhsi'), team)
    expect(need('zhezhi', 'the-shorekeeper')).toBeUndefined()
    expect(need('yinlin', 'the-shorekeeper')).toBe(125)
  })

  it('asks Zhezhi for less Energy Regen on Moonlit Clouds', () => {
    const need = (...sets: string[]) => defaultEnergyRegen('zhezhi', defaultRotation('zhezhi'), ['carlotta', 'the-shorekeeper'], sets)
    expect([need('moonlit-clouds'), need('empyrean-anthem'), need()]).toEqual([116, 128, 128])
  })

  it('asks Aalto for Energy Regen as a support only, less with Iuno', () => {
    const need = (mate: string, set: string) => defaultEnergyRegen('aalto', defaultRotation('aalto'), [mate, 'the-shorekeeper'], [set])
    expect([need('jiyan', 'moonlit-clouds'), need('iuno', 'moonlit-clouds')]).toEqual([160, 145])
    expect(need('jiyan', 'sierra-gale')).toBeUndefined()
  })

  // A target nobody's rating counts makes good pieces look bad (Cyno at 180% with a weight of 0.55)
  it.each(
    [
      ['Genshin', GENSHIN_TARGETS, (id: string) => genshinMetadata(id).stats.energyRecharge, [130, 170]],
      ['WuWa', WUWA_TARGETS, (id: string) => wuwaMetadata(id).stats.energyRegen, [130, 150]],
    ] as const,
  )('%s', (_, targets, weight, [some, much]) => {
    const low = Object.entries(targets).filter(([id, { need }]) => (weight(id) ?? 0) < (need >= much ? 0.75 : need >= some ? 0.5 : 0))
    expect(low.map(([id, { need }]) => `${id}: ${need}% at ${weight(id)}`)).toEqual([])
  })

  it('a Genshin target of 170% or more allows an Energy Recharge sands', () => {
    const without = Object.entries(GENSHIN_TARGETS).filter(([id, { need }]) => {
      const sands = genshinMetadata(id).parts.sands
      return need >= 170 && sands && !sands.includes('energyRecharge')
    })
    expect(without.map(([id]) => id)).toEqual([])
  })
})
