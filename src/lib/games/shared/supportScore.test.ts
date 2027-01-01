import type { GenshinImages } from 'lib/games/genshin/data/images'
import { MAX_MAIN_VALUE } from 'lib/games/genshin/data/mainStatOptions'
import { ratedAsSupport } from 'lib/games/genshin/data/metadata'
import { SUPPORT_AMOUNTS as GENSHIN_AMOUNTS } from 'lib/games/genshin/data/supportAmounts'
import { averageRoll } from 'lib/games/genshin/goodKeys'
import { genshinScoringDefaults } from 'lib/games/genshin/optimizer/damageSetup'
import { genshinScoreAnalysis } from 'lib/games/genshin/optimizer/scoreAnalysis'
import { genshinSupportScore } from 'lib/games/genshin/optimizer/supportScore'
import { genshinArtifactWeights } from 'lib/games/genshin/stats/artifactScore'
import {
  type Artifact,
  ARTIFACT_SLOTS,
  type GenshinCharacter,
  type GenshinStatKey,
} from 'lib/games/genshin/types'
import {
  amountOf,
  type SupportPart,
  supportScore,
} from 'lib/games/shared/supportScore'
import { isSupport as isWuwaSupport } from 'lib/games/wuwa/data/statPriorities'
import { SUPPORT_AMOUNTS as WUWA_AMOUNTS } from 'lib/games/wuwa/data/supportAmounts'
import {
  avgRollPct,
  maxRoll,
} from 'lib/games/wuwa/echoStats'
import { wuwaSupportScore } from 'lib/games/wuwa/optimizer/supportScore'
import type {
  CharacterState,
  Cost,
  Echo,
  StatKey,
  SubstatKey,
} from 'lib/games/wuwa/types'
import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
import { SUPPORT_AMOUNTS as ZZZ_AMOUNTS } from 'lib/games/zzz/data/supportAmounts'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import { zzzSupportScore } from 'lib/games/zzz/optimizer/supportScore'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'
import {
  type Disc,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'
import { sMainValue } from 'lib/games/zzz/ui/discKind'
import {
  afterEach,
  describe,
  expect,
  it,
} from 'vitest'

type Simple = { power: number, junk: number }
const PARAMS = {
  benchmark: { goal: 10, free: 1, maxPerSub: 8, deductionPerMain: 0, pieceSubstats: 0 },
  perfect: { goal: 10, free: 0, maxPerSub: 10, deductionPerMain: 0, pieceSubstats: 0 },
}
const simple = (parts: SupportPart<Simple>[], power: number) =>
  supportScore<string, Simple>({
    parts,
    pieces: ['x'],
    variants: [],
    params: PARAMS,
    stats: ['power', 'junk'],
    roll: () => 1,
    actual: { power, junk: 0 },
    mainOf: () => 'main',
    setsOf: () => 'set',
    statsWith: (_, extra) => ({ power: 5 + power + (extra.power ?? 0), junk: extra.junk ?? 0 }),
  })
const buff = (value: (stats: Simple) => number, label = 'Buff'): SupportPart<Simple> => ({ kind: 'buff', label, value })

describe('support score', () => {
  it('is 0% without substats and 100% at the benchmark, like the DPS score', () => {
    expect(simple([buff((s) => s.power)], 0)?.percent).toBe(0)
    // 8 of the 10 rolls fit on the one stat that helps
    expect(simple([buff((s) => s.power)], 8)).toMatchObject({ percent: 100, rating: 'SS', ofBenchmark: 100, measures: 'buffs' })
  })

  it('leaves out what gear stats never change, and has no score with nothing else', () => {
    expect(simple([buff(() => 20)], 4)).toBeUndefined()
    expect(simple([buff(() => 20, 'Fixed'), buff((s) => s.power, 'Grows')], 4)?.parts).toMatchObject([{ kind: 'buff', names: ['Grows'] }])
  })

  it('has the benchmark reach a threshold several rolls away', () => {
    const score = simple([buff((s) => Math.max(0, s.power - 9)), { kind: 'heal', label: 'Healing', value: (s) => 10 + s.junk }], 8)
    expect(score?.measures).toBe('buffs and healing')
    expect(score?.build.extra.power).toBeUndefined()
    expect(score?.parts.find((part) => part.kind === 'buff')?.ofBenchmark).toBe(100)
  })

  it('counts Healing Bonus on heals only', () => {
    expect(amountOf({ kind: 'heal', stat: 'hp', percent: 10, flat: 100 }, 1000, 50)).toBeCloseTo(300)
    expect(amountOf({ kind: 'shield', stat: 'hp', percent: 10, flat: 100 }, 1000, 50)).toBeCloseTo(200)
  })
})

describe('WuWa support scores', () => {
  const resonator = (charId: string): CharacterState => ({
    charId,
    level: 90,
    sequence: 0,
    weaponLevel: 90,
    refinement: 1,
    minorFortes: true,
    echoIds: [],
  })
  const echoes = (mains: StatKey[], subs: SubstatKey[]): Echo[] =>
    ([4, 3, 3, 1, 1] as Cost[]).map((cost, i) => ({
      id: `e${i}`,
      defId: `d${i}`,
      setId: 'rejuvenating-glow',
      cost,
      level: 25,
      mainStat: mains[i],
      substats: subs.map((stat) => ({ stat, value: maxRoll(stat) * avgRollPct(stat) })),
    }))
  const HEALER_SUBS: SubstatKey[] = ['energyRegen', 'hpPct', 'hpFlat', 'critRate', 'critDmg']

  it('rates Lily by her Energy Regen buffs and her healing', () => {
    const good = wuwaSupportScore(resonator('lily'), echoes(['healingBonus', 'energyRegen', 'energyRegen', 'hpPct', 'hpPct'], HEALER_SUBS))
    const wrong = wuwaSupportScore(
      resonator('lily'),
      echoes(['critRate', 'hpPct', 'hpPct', 'hpPct', 'hpPct'], ['critRate', 'critDmg', 'basicDmg', 'skillDmg', 'atkPct']),
    )
    expect(good?.measures).toBe('buffs and healing')
    expect(good?.percent).toBeGreaterThan(90)
    // Her buffs start at 190% Energy Regen
    expect(wrong?.parts.find((part) => part.kind === 'buff')?.ofBenchmark).toBe(0)
    expect(wrong?.percent).toBe(0)
  })

  it('leaves DPS Resonators, unfinished loadouts and Taoqi alone', () => {
    const worn = echoes(['healingBonus', 'energyRegen', 'energyRegen', 'hpPct', 'hpPct'], HEALER_SUBS)
    expect(wuwaSupportScore(resonator('jinhsi'), worn)).toBeUndefined()
    expect(wuwaSupportScore(resonator('lily'), worn.slice(0, 3))).toBeUndefined()
    expect(wuwaSupportScore(resonator('taoqi'), worn)).toBeUndefined()
  })
})

describe('Genshin support scores', () => {
  const character = (id: string, element: GenshinCharacter['element']): GenshinCharacter => ({
    id,
    name: id,
    element,
    level: 90,
    constellation: 0,
    weapon: { id: 'FavoniusSword', name: 'Favonius Sword', rarity: 4, level: 90, refinement: 1 },
    artifactIds: {},
    stats: {},
    statsDate: '',
  })
  const artifacts = (mains: GenshinStatKey[], sub: GenshinStatKey): Artifact[] =>
    ARTIFACT_SLOTS.map((slot, i) => ({
      id: slot,
      slot,
      setId: 'ViridescentVenerer',
      setName: 'Viridescent Venerer',
      rarity: 5,
      level: 20,
      main: { stat: mains[i], value: MAX_MAIN_VALUE[mains[i]] ?? 0 },
      substats: [{ stat: sub, value: averageRoll(sub) * 3, rolls: 3 }, { stat: 'energyRecharge', value: averageRoll('energyRecharge') * 3, rolls: 3 }],
    }))

  it('never calls CRIT Rate useless to a support holding a Favonius weapon', () => {
    const idle = (weapon: string) => {
      const giver = { ...character('Illuga', 'Geo'), weapon: { id: weapon, name: weapon, rarity: 4, level: 90, refinement: 1 } }
      const worn = artifacts(['hp', 'atk', 'elementalMastery', 'elementalMastery', 'elementalMastery'], 'critRate')
      const images = { characters: {}, weapons: {}, artifacts: {}, characterInfo: {} } as unknown as GenshinImages
      const analysis = genshinScoreAnalysis(giver, worn, genshinScoringDefaults('Illuga'), { characters: [giver], artifacts: worn }, images)!
      return analysis.idle.map((entry) => entry.stat as string)
    }
    expect(idle('BlackTassel')).toContain('critRate')
    expect(idle('FavoniusLance')).not.toContain('critRate')
  })

  it('rates Kazuha by his Elemental Mastery and Barbara by her HP and Healing Bonus', () => {
    const em: GenshinStatKey[] = ['hp', 'atk', 'elementalMastery', 'elementalMastery', 'elementalMastery']
    const hp: GenshinStatKey[] = ['hp', 'atk', 'hpPct', 'hpPct', 'healingBonus']
    const kazuha = character('KaedeharaKazuha', 'Anemo')
    const barbara = character('Barbara', 'Hydro')
    expect(genshinSupportScore(kazuha, artifacts(em, 'elementalMastery'))).toMatchObject({ measures: 'buffs' })
    expect(genshinSupportScore(kazuha, artifacts(em, 'elementalMastery'))!.percent)
      .toBeGreaterThan(genshinSupportScore(kazuha, artifacts(hp, 'hpPct'))!.percent)
    expect(genshinSupportScore(barbara, artifacts(hp, 'hpPct'))).toMatchObject({ measures: 'healing' })
    expect(genshinSupportScore(barbara, artifacts(hp, 'hpPct'))!.percent)
      .toBeGreaterThan(genshinSupportScore(barbara, artifacts(em, 'elementalMastery'))!.percent)
  })

  it('rates Danica as a support off the field only: ATK over CRIT, and Energy Recharge by the party\'s Electro', () => {
    const danica: GenshinCharacter = {
      ...character('Danica', 'Electro'),
      weapon: { id: 'TorrentsOfSpring', name: 'Torrents of Spring', rarity: 5, level: 90, refinement: 1 },
    }
    const atk = artifacts(['hp', 'atk', 'atkPct', 'atkPct', 'atkPct'], 'critDmg')
    const crit = artifacts(['hp', 'atk', 'atkPct', 'atkPct', 'critRate'], 'critDmg')
    const score = genshinSupportScore(danica, atk)!
    expect(score).toMatchObject({ measures: 'buffs', energy: { need: 150 } })
    expect(score.percent).toBeGreaterThan(genshinSupportScore(danica, crit)!.percent)
    const defaults = genshinScoringDefaults('Danica')
    expect(genshinSupportScore(danica, atk, { ...defaults, teammates: ['Bennett'] })!.energy).toMatchObject({ need: 225 })
    expect(genshinSupportScore(danica, atk, { ...defaults, onField: true })).toBeUndefined()
  })

  it('rates five more as supports off the field, and never tells them to trade that for CRIT or damage', () => {
    const builds: [string, GenshinCharacter['element'], GenshinStatKey, GenshinStatKey, string, number | undefined][] = [
      // The Favonius Sword they hold takes 15% off the Energy Recharge
      ['Vodyanitsa', 'Hydro', 'hpPct', 'hydroDmg', 'buffs', 180],
      ['Illuga', 'Geo', 'elementalMastery', 'geoDmg', 'buffs', 140],
      // Shields, healing and buffs from their Skills need no Burst
      ['Zhongli', 'Geo', 'hpPct', 'geoDmg', 'shields', undefined],
      ['Sigewinne', 'Hydro', 'hpPct', 'hydroDmg', 'buffs and healing', undefined],
      ['Jean', 'Anemo', 'atkPct', 'anemoDmg', 'healing', 130],
    ]
    for (const [id, element, main, damage, measures, need] of builds) {
      const giver = character(id, element)
      const settings = genshinScoringDefaults(id)
      const own = genshinSupportScore(giver, artifacts(['hp', 'atk', main, main, main], main), settings)!
      expect(own.measures, id).toBe(measures)
      expect(own.energy?.need, id).toBe(need)
      for (const mains of [[main, damage, main], [main, main, 'critRate']] as GenshinStatKey[][]) {
        expect(genshinSupportScore(giver, artifacts(['hp', 'atk', ...mains], main), settings)!.percent, `${id} ${mains.join()}`).toBeLessThan(own.percent)
      }
      expect(genshinSupportScore(giver, artifacts(['hp', 'atk', main, main, main], main), { ...settings, onField: true }), id).toBeUndefined()
      expect(genshinArtifactWeights({ ...giver, weapon: undefined }).critRate, id).toBeUndefined()
    }
  })

  it('asks for the Energy Recharge of their constellation and the weapons in the party', () => {
    const settings = genshinScoringDefaults('Illuga')
    const worn = artifacts(['hp', 'atk', 'elementalMastery', 'elementalMastery', 'elementalMastery'], 'elementalMastery')
    const need = (constellation: number, mates: { weapon?: string }[] = []) =>
      genshinSupportScore(
        { ...character('Illuga', 'Geo'), constellation, weapon: { id: 'BlackTassel', name: 'Black Tassel', rarity: 3, level: 90, refinement: 1 } },
        worn,
        settings,
        mates,
      )!.energy?.need
    expect([need(0), need(6)]).toEqual([165, 130])
    expect(need(0, [{ weapon: 'FavoniusSword' }, { weapon: 'FavoniusCodex' }])).toBe(145)
  })

  it('judges each of Xilonen\'s circlets against builds on the same one, CRIT Rate only with a Favonius weapon', () => {
    const giver = (weapon: string): GenshinCharacter => ({
      ...character('Xilonen', 'Geo'),
      weapon: { id: weapon, name: weapon, rarity: 4, level: 90, refinement: 1 },
    })
    const score = (weapon: string, circlet: GenshinStatKey) => {
      const worn = artifacts(['hp', 'atk', 'defPct', 'defPct', circlet], 'def')
      return genshinSupportScore(giver(weapon), worn, genshinScoringDefaults('Xilonen'))!.percent
    }
    for (const weapon of ['PeakPatrolSong', 'FavoniusSword']) {
      for (const circlet of ['healingBonus', 'defPct'] as const) {
        expect(score(weapon, circlet), `${weapon} ${circlet}`).toBeGreaterThan(score(weapon, 'critDmg') + 30)
      }
    }
    expect(score('FavoniusSword', 'critRate')).toBeGreaterThan(score('FavoniusSword', 'critDmg') + 30)
    expect(score('PeakPatrolSong', 'critRate')).toBe(score('PeakPatrolSong', 'critDmg'))
  })

  it('has no score when nothing a support gives grows with their stats', () => {
    expect(genshinSupportScore(character('Gorou', 'Geo'), artifacts(['hp', 'atk', 'defPct', 'defPct', 'defPct'], 'defPct'))).toBeUndefined()
  })
})

describe('ZZZ support scores', () => {
  // The supports' kits on another agent's base stats: agents load with the game data
  const ASTRA = '1311'
  const SETH = '1271'
  const ZHAO = '1341'
  afterEach(() => {
    for (const id of [ASTRA, SETH, ZHAO]) delete AGENTS[id]
  })

  const discs = (main: ZzzStatsValues, sub: ZzzStatsValues): Disc[] =>
    [ZzzStats.HP, ZzzStats.ATK, ZzzStats.DEF, main, main, main].map((stat, i) =>
      ({
        id: `d${i}`,
        slot: i + 1,
        setId: 'swing-jazz',
        setName: 'Swing Jazz',
        rarity: 'S',
        level: 15,
        main: { stat, value: sMainValue(stat, 15) },
        substats: [{ stat: sub, rolls: 4 }],
      }) as Disc
    )
  const support = (agentId: string, specialty: 'Support' | 'Defense') => {
    AGENTS[agentId] = { ...MIYABI, id: agentId, specialty }
    return { id: 'b', agentId, name: agentId, mindscapeLevel: 0, level: 60, discIds: {} } as unknown as ImportedBuild
  }

  it('rates a shielder by the ATK his shield grows with, and a healer by her HP', () => {
    const seth = support(SETH, 'Defense')
    expect(zzzSupportScore(seth, discs(ZzzStats.ATK_P, ZzzStats.ATK))).toMatchObject({ measures: 'shields' })
    expect(zzzSupportScore(seth, discs(ZzzStats.ATK_P, ZzzStats.ATK))!.percent)
      .toBeGreaterThan(zzzSupportScore(seth, discs(ZzzStats.DEF_P, ZzzStats.DEF))!.percent)
    const zhao = support(ZHAO, 'Defense')
    expect(zzzSupportScore(zhao, discs(ZzzStats.HP_P, ZzzStats.HP))!.measures).toContain('healing')
    expect(zzzSupportScore(zhao, discs(ZzzStats.HP_P, ZzzStats.HP))!.percent)
      .toBeGreaterThan(zzzSupportScore(zhao, discs(ZzzStats.ATK_P, ZzzStats.ATK))!.percent)
  })

  it('gives the in-game amounts at the agent\'s own levels', () => {
    const at = (id: string, stats: Partial<FinalStats>, levels = {}, mindscape = 0) =>
      ZZZ_AMOUNTS[id].value(stats as FinalStats, { ...TOP_SKILL_LEVELS, ...levels }, mindscape)
    expect(at('1121', { def: 1000 })).toBeCloseTo(850)
    expect(at('1121', { def: 1000 }, { core: 0 })).toBeCloseTo(250)
    expect(at(SETH, { atk: 2000 })).toBeCloseTo(1600)
    // The cap, 30% higher at Mindscape 1
    expect(at(SETH, { atk: 5000 })).toBeCloseTo(3000)
    expect(at(SETH, { atk: 5000 }, {}, 1)).toBeCloseTo(3900)
    // 1.72% and 1.6% of Max HP per second at skill level 12
    expect(at(ZHAO, { hp: 20000 })).toBeCloseTo(344 * 5)
    expect(at('1451', { hp: 20000 })).toBeCloseTo(320 * 8)
    expect(at('1661', { hp: 20000 })).toBeCloseTo(1600)
  })

  it('rates a buffer by the ATK her buff grows with', () => {
    const build = support(ASTRA, 'Support')
    const atk = zzzSupportScore(build, discs(ZzzStats.ATK_P, ZzzStats.ATK))
    const def = zzzSupportScore(build, discs(ZzzStats.DEF_P, ZzzStats.DEF))
    expect(atk).toMatchObject({ measures: 'buffs' })
    expect(atk!.percent).toBeGreaterThan(def!.percent)
    expect(zzzSupportScore({ ...build, agentId: MIYABI.id }, discs(ZzzStats.ATK_P, ZzzStats.ATK))).toBeUndefined()
  })
})

it('only has heals and shields for supports', () => {
  expect(Object.keys(WUWA_AMOUNTS).filter((id) => !isWuwaSupport(id))).toEqual([])
  expect(Object.keys(GENSHIN_AMOUNTS).filter((id) => !ratedAsSupport(id, false))).toEqual([])
})
