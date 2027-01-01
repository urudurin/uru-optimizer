import { DEFAULT_PRIORITY } from 'lib/games/genshin/data/statPriorities'
import {
  genshinArtifactWeights,
  kqmsBenchmark,
  scoreArtifact,
  weightsFromPriority,
} from 'lib/games/genshin/stats/artifactScore'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import { scoreBuild } from 'lib/games/shared/gearScore'
import { DEFAULT_PRIORITY as WUWA_DEFAULT_PRIORITY } from 'lib/games/wuwa/data/statPriorities'
import {
  scoreEcho,
  standardBenchmark,
  weightsFromPriority as wuwaWeightsFromPriority,
  wuwaEchoWeights,
} from 'lib/games/wuwa/stats/echoScore'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import { MIYABI } from 'lib/games/zzz/data/agents'
import {
  scoreDisc,
  zzzDiscWeights,
} from 'lib/games/zzz/stats/discScore'
import type { Disc } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

describe('gear scores per game', () => {
  it('ZZZ: discs follow the agent\'s fixed weights, S-rank only', () => {
    const weights = zzzDiscWeights(MIYABI)
    const disc = (substats: Disc['substats'], rarity: Disc['rarity'] = 'S'): Disc => ({
      id: 'd',
      slot: 1,
      setId: 'x',
      setName: 'X',
      rarity,
      level: 15,
      main: { stat: 'HP', value: 2200 },
      substats,
      locked: false,
    })
    const crit = scoreDisc(
      disc([{ stat: 'CRIT Rate', rolls: 4 }, { stat: 'CRIT DMG', rolls: 3 }, { stat: 'ATK%', rolls: 1 }, { stat: 'DEF', rolls: 1 }]),
      weights,
      MIYABI,
    )
    const junk = scoreDisc(disc([{ stat: 'DEF', rolls: 4 }, { stat: 'HP%', rolls: 3 }, { stat: 'DEF%', rolls: 1 }, { stat: 'HP', rolls: 1 }]), weights, MIYABI)

    expect(crit!.percent).toBeGreaterThan(60)
    expect(junk?.percent ?? 0).toBeLessThan(crit!.percent)
    expect(scoreDisc(disc([{ stat: 'CRIT Rate', rolls: 6 }], 'A'), weights, MIYABI)).toBeUndefined()
  })

  it('Genshin: fixed weights per character, so crit beats DEF and Furina wants HP, not ATK', () => {
    const character = (id: string): GenshinCharacter => ({ id, name: id, level: 90, ascension: 6, constellation: 0, artifactIds: {}, stats: {}, statsDate: '' })
    const artifact = (substats: Artifact['substats']): Artifact => ({
      id: 'a',
      slot: 'flower',
      setId: 'x',
      setName: 'X',
      rarity: 5,
      level: 20,
      main: { stat: 'hp', value: 4780 },
      substats,
    })
    const anastasya = genshinArtifactWeights(character('Anastasya'))
    const crit = scoreArtifact(
      artifact([{ stat: 'critRate', value: 3.89 * 4, rolls: 4 }, { stat: 'critDmg', value: 7.77 * 3, rolls: 3 }]),
      anastasya,
      'Anastasya',
    )
    const def = scoreArtifact(artifact([{ stat: 'def', value: 23.15 * 4, rolls: 4 }, { stat: 'defPct', value: 7.29 * 3, rolls: 3 }]), anastasya, 'Anastasya')
    expect(anastasya).toMatchObject({ critRate: 1, critDmg: 1, atkPct: 0.8, atk: 0.32 })
    expect(crit!.percent).toBeGreaterThan(80)
    expect(def?.rating ?? '?').toBe('?')

    const furina = genshinArtifactWeights(character('Furina'))
    expect(furina).toMatchObject({ critRate: 1, critDmg: 1, hpPct: 0.8, hp: 0.32, energyRecharge: 0.9 })
    expect(furina.atkPct).toBeUndefined()
    // Supports without crits: their scaling stat is the top weight
    expect(genshinArtifactWeights(character('KaedeharaKazuha'))).toEqual({ elementalMastery: 1, energyRecharge: 0.8 })
  })

  it('Genshin: a KQM Standards build rates 100%, a perfect one 200%', () => {
    const weights = weightsFromPriority(DEFAULT_PRIORITY)
    const benchmark = kqmsBenchmark(weights)
    // 40 average rolls against 5 perfect artifacts (9 max rolls each, mostly on the best stats)
    expect(benchmark).toBeGreaterThan(50)
    expect(benchmark).toBeLessThan(62)
    const piece = (percent: number) => ({ percent, rating: '' })
    expect(scoreBuild([1, 2, 3, 4, 5].map(() => piece(benchmark)), 5, benchmark)?.percent).toBeCloseTo(100, 0)
    expect(scoreBuild([1, 2, 3, 4, 5].map(() => piece(100)), 5, benchmark)?.percent).toBe(200)
  })

  it('WuWa: fixed weights per Resonator; their wanted stats at top rolls score 100', () => {
    const hsin: CharacterState = {
      charId: 'hsin',
      level: 90,
      sequence: 0,
      weaponId: 'blooming-jadehaven',
      weaponLevel: 90,
      refinement: 1,
      minorFortes: true,
      echoIds: [],
    }
    const weights = wuwaEchoWeights({ ...hsin, charId: 'jiyan' })
    expect(weights).toMatchObject({ critRate: 1, critDmg: 1, atkPct: 0.5, heavyDmg: 0.4, energyRegen: 0.5 })
    expect(wuwaEchoWeights({ ...hsin, charId: 'the-shorekeeper' })).toEqual({ hpPct: 1, hpFlat: 0.33, energyRegen: 1.25 })
    const echo: Echo = {
      id: 'e',
      defId: 'd',
      cost: 4,
      setId: 's',
      mainStat: 'critRate',
      level: 25,
      substats: [
        { stat: 'critRate', value: 10.5 },
        { stat: 'critDmg', value: 21 },
        { stat: 'atkPct', value: 11.6 },
        { stat: 'heavyDmg', value: 11.6 },
        { stat: 'energyRegen', value: 12.4 },
      ],
    }
    // Jiyan's five best stats at top rolls
    expect(scoreEcho(echo, weights, 'jiyan')).toEqual({ percent: 100, rating: 'WTF+' })
  })

  it('WuWa: a standard build rates 100%, a perfect one 200%', () => {
    const benchmark = standardBenchmark(wuwaWeightsFromPriority(WUWA_DEFAULT_PRIORITY))
    expect(benchmark).toBeGreaterThan(50)
    expect(benchmark).toBeLessThan(75)
    const piece = (percent: number) => ({ percent, rating: '' })
    expect(scoreBuild([1, 2, 3, 4, 5].map(() => piece(benchmark)), 5, benchmark)?.percent).toBeCloseTo(100, 0)
    expect(scoreBuild([1, 2, 3, 4, 5].map(() => piece(100)), 5, benchmark)?.percent).toBe(200)
  })

  it('a main stat the character has no use for gets "?" and keeps its percent (HSR)', () => {
    const goblet = (stat: 'hpPct' | 'pyroDmg' | 'atkPct'): Artifact => ({
      id: 'a',
      slot: 'goblet',
      setId: 'x',
      setName: 'X',
      rarity: 5,
      level: 20,
      main: { stat, value: 46.6 },
      substats: [{ stat: 'critRate', value: 10.5, rolls: 3 }, { stat: 'critDmg', value: 21, rolls: 3 }],
    })
    const weights = { critRate: 1, critDmg: 1, atkPct: 0.75 }
    const wrong = scoreArtifact(goblet('hpPct'), weights, 'Xiangling')!
    const right = scoreArtifact(goblet('pyroDmg'), weights, 'Xiangling')!
    expect(right.rating).not.toBe('?')
    expect(wrong).toEqual({ percent: right.percent, rating: '?' })
    // Not listed, but worth something: a grade
    expect(scoreArtifact(goblet('atkPct'), weights, 'Xiangling')!.rating).not.toBe('?')
  })

  it('ZZZ: a specialty\'s usual main stats don\'t call a disc wrong, an agent\'s own preset does', () => {
    const disc: Disc = {
      id: 'd',
      slot: 5,
      setId: 'x',
      setName: 'X',
      rarity: 'S',
      level: 15,
      main: { stat: 'DEF%', value: 48 },
      substats: [{ stat: 'CRIT Rate', rolls: 4 }],
      locked: false,
    }
    const weights = { 'CRIT Rate': 1 }
    expect(scoreDisc(disc, weights, MIYABI)!.rating).toBe('?')
    expect(scoreDisc(disc, weights, { ...MIYABI, id: 'no-preset' })!.rating).not.toBe('?')
  })
})
