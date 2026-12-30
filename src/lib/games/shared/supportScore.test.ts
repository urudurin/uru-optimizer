import { MAX_MAIN_VALUE } from 'lib/games/genshin/data/mainStatOptions'
import { isSupport as isGenshinSupport } from 'lib/games/genshin/data/statPriorities'
import { SUPPORT_AMOUNTS as GENSHIN_AMOUNTS } from 'lib/games/genshin/data/supportAmounts'
import { averageRoll } from 'lib/games/genshin/goodKeys'
import { genshinSupportScore } from 'lib/games/genshin/optimizer/supportScore'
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
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import { zzzSupportScore } from 'lib/games/zzz/optimizer/supportScore'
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

  it('has no score when nothing a support gives grows with their stats', () => {
    expect(genshinSupportScore(character('Gorou', 'Geo'), artifacts(['hp', 'atk', 'defPct', 'defPct', 'defPct'], 'defPct'))).toBeUndefined()
  })
})

describe('ZZZ support scores', () => {
  // Astra Yao's buffs on another agent's base stats: agents load with the game data
  const ASTRA = '1311'
  afterEach(() => {
    delete AGENTS[ASTRA]
  })

  it('rates a buffer by the ATK her buff grows with', () => {
    AGENTS[ASTRA] = { ...MIYABI, id: ASTRA, specialty: 'Support' }
    const build = { id: 'b', agentId: ASTRA, name: 'Astra Yao', mindscapeLevel: 0, level: 60, discIds: {} } as unknown as ImportedBuild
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
    const atk = zzzSupportScore(build, discs(ZzzStats.ATK_P, ZzzStats.ATK))
    const def = zzzSupportScore(build, discs(ZzzStats.DEF_P, ZzzStats.DEF))
    expect(atk).toMatchObject({ measures: 'buffs' })
    expect(atk!.percent).toBeGreaterThan(def!.percent)
    expect(zzzSupportScore({ ...build, agentId: MIYABI.id }, discs(ZzzStats.ATK_P, ZzzStats.ATK))).toBeUndefined()
  })
})

it('only has heals and shields for supports', () => {
  expect(Object.keys(WUWA_AMOUNTS).filter((id) => !isWuwaSupport(id))).toEqual([])
  expect(Object.keys(GENSHIN_AMOUNTS).filter((id) => !isGenshinSupport(id))).toEqual([])
})
