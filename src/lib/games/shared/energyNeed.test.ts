import { estimatedEnergyRecharge } from 'lib/games/genshin/damage/energy'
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
  energyRegenNeed,
  estimatedEnergyRegen,
  rotationEnergy,
} from 'lib/games/wuwa/damage/energy'
import skills from 'lib/games/wuwa/data/generated/skills.json'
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
