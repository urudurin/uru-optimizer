import { MantineProvider } from '@mantine/core'
import type { GenshinImages } from 'lib/games/genshin/data/images'
import { genshinSampleData } from 'lib/games/genshin/data/sampleData'
import { genshinScoringDefaults } from 'lib/games/genshin/optimizer/damageSetup'
import {
  genshinPageScore,
  genshinScoreAnalysis,
} from 'lib/games/genshin/optimizer/scoreAnalysis'
import type { ScoreAnalysis } from 'lib/games/shared/scoreAnalysis'
import { rulerPosition } from 'lib/games/shared/ui/GradeRuler'
import {
  ScoreAnalysisPanel,
  scoreNotes,
} from 'lib/games/shared/ui/ScoreAnalysisPanel'
import { wuwaSampleData } from 'lib/games/wuwa/data/sampleData'
import {
  avgRollPct,
  maxRoll,
} from 'lib/games/wuwa/echoStats'
import { wuwaScoringDefaults } from 'lib/games/wuwa/optimizer/damageSetup'
import {
  wuwaPageScore,
  wuwaScoreAnalysis,
} from 'lib/games/wuwa/optimizer/scoreAnalysis'
import {
  type CharacterState,
  type Cost,
  type Echo,
  type StatKey,
  statLabel,
  type SubstatKey,
} from 'lib/games/wuwa/types'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { zzzSampleData } from 'lib/games/zzz/data/sampleData'
import { wEngineAtBuild } from 'lib/games/zzz/data/wEngineLevels'
import { zzzScoringDefaults } from 'lib/games/zzz/optimizer/damageSetup'
import {
  zzzPageScore,
  zzzScoreAnalysis,
} from 'lib/games/zzz/optimizer/scoreAnalysis'
import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  describe,
  expect,
  it,
} from 'vitest'

const IMAGES: GenshinImages = { characters: {}, weapons: {}, artifacts: {}, characterInfo: {}, weaponInfo: {} }

// What holds for every score: the character's column is the scored build, and the simulated ones are the score's own
function expectConsistent(analysis: ScoreAnalysis) {
  const [baseline, character, benchmark, perfect] = analysis.builds
  expect(character.damage).toBeCloseTo(analysis.score.damage, 3)
  expect(benchmark.damage).toBeCloseTo(analysis.score.benchmark, 3)
  expect(baseline.damage).toBeLessThan(benchmark.damage)
  expect(perfect.damage).toBeGreaterThan(benchmark.damage)
  for (const { damageBy, damage } of analysis.builds) {
    if (damageBy) expect(damageBy.reduce((sum, part) => sum + part.damage, 0) / damage).toBeCloseTo(1, 3)
  }
  expect(analysis.substats[0].gain).toBeGreaterThan(0)
  for (const rows of [analysis.substats, analysis.mains]) {
    for (let i = 1; i < rows.length; i++) expect(rows[i].scoreChange).toBeLessThanOrEqual(rows[i - 1].scoreChange)
  }
}

const echoes = (setId: string, mains: StatKey[], subs: SubstatKey[]): Echo[] =>
  ([4, 3, 3, 1, 1] as Cost[]).map((cost, i) => ({
    id: `e${i}`,
    defId: `d${i}`,
    setId,
    cost,
    level: 25,
    mainStat: mains[i],
    substats: subs.map((stat) => ({ stat, value: maxRoll(stat) * avgRollPct(stat) })),
  }))
const resonator = (charId: string, weaponId?: string): CharacterState => ({
  charId,
  weaponId,
  level: 90,
  sequence: 0,
  weaponLevel: 90,
  refinement: 1,
  minorFortes: true,
  echoIds: [],
})
const label = (stat: string) => statLabel(stat as StatKey)

describe('why a score is what it is', () => {
  it('fits the page\'s score in all three games', () => {
    const genshin = genshinSampleData()
    const xiangling = genshin.characters.find((c) => c.id === 'Xiangling')!
    const pieces = (['flower', 'plume', 'sands', 'goblet', 'circlet'] as const).map((slot) => genshin.artifacts.find((a) => a.slot === slot)!)
    const settings = genshinScoringDefaults('Xiangling', xiangling.constellation)
    const page = genshinPageScore(xiangling, pieces, settings, genshin)
    const analysis = genshinScoreAnalysis(xiangling, pieces, settings, genshin, IMAGES)!
    expect(analysis.score.percent).toBe(page.score!.percent)
    expectConsistent(analysis)
    // A fifth piece of a set does nothing
    expect(analysis.builds.every((column) => column.sets.every(({ count }) => count <= 4))).toBe(true)
    expect(analysis.mains.every((row) => /^(Sands|Goblet|Circlet): /.test(row.label))).toBe(true)

    const zzz = zzzSampleData()
    const build = zzz.builds[0]
    const discs = [1, 2, 3, 4, 5, 6].map((slot) => zzz.discs.find((d) => d.slot === slot)!)
    const scored = { agent: AGENTS[build.agentId], wEngine: wEngineAtBuild(build), build }
    const zzzSettings = zzzScoringDefaults(build.agentId)
    const zzzAnalysis = zzzScoreAnalysis(scored, discs, zzzSettings, zzz)!
    expect(zzzAnalysis.score.percent).toBe(zzzPageScore(scored, discs, zzzSettings, zzz).score!.percent)
    expectConsistent(zzzAnalysis)
    expect(zzzAnalysis.mains.every((row) => /^Slot [456]: /.test(row.label))).toBe(true)

    const wuwa = wuwaSampleData()
    const hsin = wuwa.characters[0]
    const worn = ([4, 3, 3, 1, 1] as Cost[]).reduce<Echo[]>((list, cost) => [...list, wuwa.echoes.find((e) => e.cost === cost && !list.includes(e))!], [])
    const wuwaSettings = wuwaScoringDefaults(hsin.charId)
    // The order the echoes are worn in doesn't matter for the comparison
    const reversed = [worn[0], ...worn.slice(1).reverse()]
    const wuwaAnalysis = wuwaScoreAnalysis(hsin, reversed, wuwaSettings, wuwa)!
    expect(wuwaAnalysis.score.percent).toBe(wuwaPageScore(hsin, reversed, wuwaSettings, wuwa).score!.percent)
    expectConsistent(wuwaAnalysis)
  })

  it('names Crit Rate past 100%, the better main stat and the rolls that do nothing', () => {
    const aemeath = resonator('aemeath', 'everbright-polestar')
    const roster = { characters: [aemeath], echoes: [] }
    const settings = wuwaScoringDefaults('aemeath')
    const subs: SubstatKey[] = ['critRate', 'critDmg', 'atkPct', 'energyRegen', 'defFlat']
    const over = wuwaScoreAnalysis(aemeath, echoes('trailblazing-star', ['critRate', 'fusionDmg', 'fusionDmg', 'atkPct', 'atkPct'], subs), settings, roster)!
    expect(over.critOver).toBeGreaterThan(0)
    expect(over.mains[0].label).toBe(`Cost 4: ${label('critRate')} ➔ ${label('critDmg')}`)
    // Not Energy Regen: she needs 120%
    expect(over.idle.map((row) => row.stat)).toEqual(['defFlat'])
    expect(over.substats.find((row) => row.key === 'critRate')?.gain).toBe(0)
    const notes = scoreNotes(over, label, () => '')
    expect(notes[0]).toMatch(/^Crit Rate reaches 1\d\d/)

    // The swap it names gives the score it says
    const swapped = wuwaPageScore(aemeath, echoes('trailblazing-star', ['critDmg', 'fusionDmg', 'fusionDmg', 'atkPct', 'atkPct'], subs), settings, roster)
    expect(swapped.score!.percent).toBeCloseTo(over.mains[0].score, 1)
  })

  it('says what a support gives, which the card leaves to the analysis', () => {
    const aemeath = resonator('aemeath', 'everbright-polestar')
    const roster = { characters: [aemeath], echoes: [] }
    const worn = echoes('trailblazing-star', ['critDmg', 'fusionDmg', 'fusionDmg', 'atkPct', 'atkPct'], ['critRate'])
    const analysis = wuwaScoreAnalysis(aemeath, worn, wuwaScoringDefaults('aemeath'), roster)!
    const parts = [{ kind: 'buff', names: [], ofBenchmark: 109.1 }, { kind: 'shield', names: [], ofBenchmark: 103.4 }]
    const support = { ...analysis, kind: 'support' as const, score: { ...analysis.score, parts } }
    expect(scoreNotes(support, label, () => '').join()).toContain('buffs 109.1%, shields 103.4%')
  })

  it('goes by the worn full set for the Energy Regen goal (Zhezhi, Aalto)', () => {
    const goal = (charId: string, weaponId: string, set: string) => {
      const worn = echoes(set, ['critRate', 'atkPct', 'atkPct', 'atkPct', 'atkPct'], ['critRate', 'critDmg', 'atkPct'])
      const own = resonator(charId, weaponId)
      return wuwaPageScore(own, worn, wuwaScoringDefaults(charId), { characters: [own], echoes: [] }).score!.energy?.need
    }
    expect([goal('zhezhi', 'cosmic-ripples', 'moonlit-clouds'), goal('zhezhi', 'cosmic-ripples', 'empyrean-anthem')]).toEqual([116, 128])
    expect([goal('aalto', 'static-mist', 'moonlit-clouds'), goal('aalto', 'static-mist', 'sierra-gale')]).toEqual([160, undefined])
  })

  it('offers the benchmark\'s sets when they beat the worn ones', () => {
    const aemeath = resonator('aemeath', 'everbright-polestar')
    const worn = echoes('rejuvenating-glow', ['critDmg', 'fusionDmg', 'fusionDmg', 'atkPct', 'atkPct'], ['critRate', 'critDmg', 'atkPct', 'libDmg', 'atkFlat'])
    const analysis = wuwaScoreAnalysis(aemeath, worn, wuwaScoringDefaults('aemeath'), { characters: [aemeath], echoes: [] })!
    expect(analysis.set?.scoreChange).toBeGreaterThan(0)
    expect(analysis.set?.sets).toEqual(analysis.builds[2].sets)
  })

  it('explains a support\'s score by what they give', () => {
    const lily = resonator('lily', 'variation')
    const worn = echoes('rejuvenating-glow', ['critRate', 'energyRegen', 'energyRegen', 'hpPct', 'hpPct'], [
      'energyRegen',
      'hpPct',
      'hpFlat',
      'critRate',
      'critDmg',
    ])
    const analysis = wuwaScoreAnalysis(lily, worn, wuwaScoringDefaults('lily'), { characters: [lily], echoes: [] })!
    expect(analysis.kind).toBe('support')
    expect(analysis.mains[0].label).toBe(`Cost 4: ${label('critRate')} ➔ ${label('healingBonus')}`)
    expect(analysis.builds[1].combat).toBeUndefined()
  })

  it('shows the missing weapon instead of an analysis, and the whole panel with one', () => {
    const names = { statLabel: label, slotLabel: (s: string) => s, setName: (s: string) => s, setIcon: () => undefined }
    const render = (panel: ReactNode) => renderToStaticMarkup(<MantineProvider>{panel}</MantineProvider>)
    const aemeath = resonator('aemeath', 'everbright-polestar')
    const worn = echoes('trailblazing-star', ['critRate', 'fusionDmg', 'fusionDmg', 'atkPct', 'atkPct'], ['critRate', 'critDmg', 'atkPct', 'defPct', 'defFlat'])
    const analysis = wuwaScoreAnalysis(aemeath, worn, wuwaScoringDefaults('aemeath'), { characters: [aemeath], echoes: [] })
    const missing = render(<ScoreAnalysisPanel {...names} analysis={analysis} noWeapon='W-Engine'>roll quality</ScoreAnalysisPanel>)
    expect(missing).toContain('No W-Engine saved')
    expect(missing).not.toContain('Substat upgrades')
    // The pieces' own section needs no weapon
    expect(missing).toContain('roll quality')
    const full = render(<ScoreAnalysisPanel {...names} analysis={analysis} />)
    for (const part of ['DPS Benchmark Calculations', 'Substat upgrades', 'No change from', 'Main stat and set upgrades', 'Damage by type']) {
      expect(full).toContain(part)
    }
  })

  it('places grades on the ruler', () => {
    expect([0, 50, 100, 150, 200, 260].map((percent) => rulerPosition(percent, 60))).toEqual([0, 30, 60, 80, 100, 100])
  })
})
