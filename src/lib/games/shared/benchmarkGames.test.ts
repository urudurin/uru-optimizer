import { MAX_MAIN_VALUE } from 'lib/games/genshin/data/mainStatOptions'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import { genshinSampleData } from 'lib/games/genshin/data/sampleData'
import {
  GENSHIN_SCORE_PARAMS,
  genshinBenchmarkVariants,
  genshinDamageScore,
  genshinScoreInputs,
} from 'lib/games/genshin/optimizer/analysis'
import {
  genshinDamageSetup,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import type { Artifact } from 'lib/games/genshin/types'
import { benchmarkBuilds } from 'lib/games/shared/damageScore'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'
import { mainEchoBonus } from 'lib/games/wuwa/damage/damage'
import { ECHO_DEFINITIONS } from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { wuwaSampleData } from 'lib/games/wuwa/data/sampleData'
import {
  wuwaBenchmarkVariants,
  wuwaDamageScore,
} from 'lib/games/wuwa/optimizer/analysis'
import {
  wuwaBenchmarkFor,
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { withFullSets } from 'lib/games/wuwa/optimizer/echoOptimizer'
import type { Echo } from 'lib/games/wuwa/types'
import { buildCoreSkill } from 'lib/games/zzz/data/agentLevels'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { zzzSampleData } from 'lib/games/zzz/data/sampleData'
import { wEngineAtBuild } from 'lib/games/zzz/data/wEngineLevels'
import {
  zzzBenchmarkVariants,
  zzzDamageScore,
} from 'lib/games/zzz/optimizer/analysis'
import {
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import { wornSets } from 'lib/games/zzz/optimizer/discWeights'
import type { Disc } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// The benchmark must not get worse with the wearer's gear: the wrong sets or main stats lower the score, not the bar
describe('the benchmark never copies the wearer\'s mistakes', () => {
  it('Genshin', () => {
    const { characters, artifacts } = genshinSampleData()
    const xiangling = characters.find((c) => c.id === 'Xiangling')!
    const settings = genshinScoringDefaults(xiangling.id, xiangling.constellation)
    const subs: Artifact['substats'] = [{ stat: 'critRate', value: 7, rolls: 2 }, { stat: 'critDmg', value: 14, rolls: 2 }, {
      stat: 'atkPct',
      value: 10,
      rolls: 2,
    }, {
      stat: 'energyRecharge',
      value: 11,
      rolls: 2,
    }]
    const build = (setId: (i: number) => string, goblet: 'pyroDmg' | 'hpPct'): Artifact[] =>
      ([['flower', 'hp'], ['plume', 'atk'], ['sands', 'atkPct'], ['goblet', goblet], ['circlet', 'critRate']] as const).map(([slot, stat], i) => ({
        id: slot,
        slot,
        setId: setId(i),
        setName: setId(i),
        rarity: 5,
        level: 20,
        main: { stat, value: MAX_MAIN_VALUE[stat]! },
        substats: subs,
      }))
    const setupFor = (pieces: Artifact[]) => genshinDamageSetup(xiangling, settings, fourPieceSetsOf(pieces.map((a) => a.setId))[0], { characters, artifacts })
    const metadata = genshinMetadata(xiangling.id)
    const score = (pieces: Artifact[]) => {
      const setup = setupFor(pieces)
      const variants = genshinBenchmarkVariants(pieces, metadata)
      return genshinDamageScore(xiangling, pieces, { kind: 'damage', setup: setup.damageSetup }, setup.teamBuffs, setup.combat, variants, setupFor)!
    }
    const good = score(build(() => 'EmblemOfSeveredFate', 'pyroDmg'))
    const wrongMain = score(build(() => 'EmblemOfSeveredFate', 'hpPct'))
    const noSets = score(build((i) => `None${i}`, 'pyroDmg'))
    expect(wrongMain.benchmark).toBeCloseTo(good.benchmark, 3)
    expect(noSets.benchmark).toBeCloseTo(good.benchmark, 3)
    expect(wrongMain.percent).toBeLessThan(good.percent)
    expect(noSets.percent).toBeLessThan(good.percent)

    // The perfect build is one five real artifacts can have: four different substats each
    const pieces = build(() => 'EmblemOfSeveredFate', 'pyroDmg')
    const setup = setupFor(pieces)
    const inputs = genshinScoreInputs(
      xiangling,
      pieces,
      { kind: 'damage', setup: setup.damageSetup },
      setup.teamBuffs,
      setup.combat,
      genshinBenchmarkVariants(pieces, metadata),
      setupFor,
    )!
    const { perfect, mains } = benchmarkBuilds(inputs.input, GENSHIN_SCORE_PARAMS, inputs.variants)
    const slots = Object.entries(perfect.rolls).reduce((sum, [stat, rolls]) => sum + Math.min(rolls, mains.filter((main) => main !== stat).length), 0)
    const left = 45 - Object.values(perfect.rolls).reduce((a, b) => a + b, 0)
    expect(slots + left).toBeGreaterThanOrEqual(20)
  })

  it('WuWa, for a Resonator without curated sets', () => {
    const { characters, echoes } = wuwaSampleData()
    const hsin = characters[0]
    const settings = wuwaScoringDefaults(hsin.charId)
    const usual = (setId: (i: number) => string, threeCost: 'spectroDmg' | 'defPct' | 'own'): Echo[] =>
      ([4, 3, 3, 1, 1] as const).map((cost, i) => ({
        id: `e${i}`,
        defId: `d${i}`,
        cost,
        setId: setId(i),
        mainStat: cost === 4
          ? 'critRate'
          : cost === 3
          ? (threeCost === 'own' ? wuwaMetadata(hsin.charId).parts[3][0] as Echo['mainStat'] : threeCost)
          : 'atkPct',
        level: 25,
        substats: [{ stat: 'critRate', value: 8 }, { stat: 'critDmg', value: 16 }, { stat: 'atkPct', value: 9 }, { stat: 'atkFlat', value: 40 }, {
          stat: 'energyRegen',
          value: 9,
        }],
      }))
    const setup = wuwaDamageSetup(hsin, settings, [], undefined, true, { characters, echoes })
    const bonusFor = (list: Echo[]) => withFullSets(setup.combatBonus, list, setup.fullSetBonus)
    const score = (list: Echo[]) =>
      wuwaDamageScore(
        hsin,
        list,
        { kind: 'damage', setup: setup.damageSetup },
        bonusFor(list),
        wuwaBenchmarkVariants(list, wuwaMetadata(hsin.charId)),
        bonusFor,
      )
    const setId = wuwaBenchmarkVariants(usual(() => '', 'own'), wuwaMetadata(hsin.charId))[0][0].setId
    const good = score(usual(() => setId, 'own'))!
    const wrongMain = score(usual(() => setId, 'defPct'))!
    const noSets = score(usual((i) => `none${i}`, 'own'))!
    expect(wrongMain.benchmark).toBeCloseTo(good.benchmark, 3)
    expect(noSets.benchmark).toBeCloseTo(good.benchmark, 3)
    expect(wrongMain.percent).toBeLessThan(good.percent)
    expect(noSets.percent).toBeLessThan(good.percent)
    // Nor with the main echo: one that gives nothing lowers the score, not the bar
    const withMain = (defId: string) => {
      const worn = usual(() => setId, 'own').map((echo, i) => (i === 0 ? { ...echo, defId } : echo))
      const own = wuwaDamageSetup(hsin, settings, [], defId, true, { characters, echoes })
      const bonus = (list: Echo[]) => withFullSets(own.combatBonus, list, own.fullSetBonus)
      const target = { kind: 'damage' as const, setup: own.damageSetup }
      const variants = wuwaBenchmarkVariants(worn, wuwaMetadata(hsin.charId))
      return wuwaDamageScore(hsin, worn, target, bonus(worn), variants, bonus, wuwaBenchmarkFor(hsin, own, undefined, defId))!
    }
    const plain = withMain('no-such-echo')
    const boosted = Object.entries(ECHO_DEFINITIONS).filter(([id, echo]) =>
      echo.cost === 4 && echo.setIds.includes(setId) && Object.keys(mainEchoBonus(id, hsin.charId).stats).length > 0
    ).map(([id]) => withMain(id))
    expect(boosted.length).toBeGreaterThan(0)
    for (const one of boosted) expect(one.benchmark).toBeCloseTo(plain.benchmark, 3)
    expect(Math.max(...boosted.map((one) => one.percent))).toBeGreaterThan(plain.percent)
    // An unfinished loadout has no DPS score
    expect(score(usual(() => setId, 'own').slice(0, 3))).toBeUndefined()
  })

  it('ZZZ, with each set\'s own effects', () => {
    const { builds, discs } = zzzSampleData()
    const build = builds[0]
    const agent = AGENTS[build.agentId]
    const settings = zzzScoringDefaults(agent.id)
    const setupFor = (list: Disc[]) =>
      zzzDamageSetup(agent, settings, { wEngineId: build.wEngineId ?? '', refinement: 1, ...wornSets(list) }, true, { builds, discs })
    const own = [1, 2, 3, 4, 5, 6].map((slot) => discs.find((d) => d.slot === slot)!)
    const score = (list: Disc[]) => {
      const setup = setupFor(list)
      const input = {
        agent,
        wEngine: wEngineAtBuild(build),
        wEngineRefinement: 1,
        coreSkillLevel: buildCoreSkill(build),
        conditions: settings.conditions,
        teamEffects: setup.combatEffects,
        discs: list,
      }
      return zzzDamageScore(input, setup.damageSetup, zzzBenchmarkVariants(list, zzzMetadata(agent)), setupFor)!
    }
    const [four, two] = zzzMetadata(agent).simulation!.sets[0]
    const inSets = own.map((d, i) => ({ ...d, setId: i < 4 ? four : two ?? four }))
    const good = score(inSets)
    const wrongMain = score(inSets.map((d) => (d.slot === 5 ? { ...d, main: { stat: 'DEF%' as const, value: 48 } } : d)))
    const noSets = score(own.map((d, i) => ({ ...d, setId: `none${i}` })))
    expect(wrongMain.benchmark).toBeCloseTo(good.benchmark, 3)
    expect(noSets.benchmark).toBeCloseTo(good.benchmark, 3)
    expect(wrongMain.percent).toBeLessThan(good.percent)
    expect(noSets.percent).toBeLessThan(good.percent)
  })
})
