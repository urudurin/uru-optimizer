// @vitest-environment jsdom
import type { GenshinImages } from 'lib/games/genshin/data/images'
import { MAX_MAIN_VALUE } from 'lib/games/genshin/data/mainStatOptions'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import { nameFromGoodKey } from 'lib/games/genshin/goodKeys'
import { genshinPieceOps } from 'lib/games/genshin/optimizer/analysis'
import {
  genshinDamageSetup,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import {
  genshinBiggestFix,
  genshinScoreAnalysis,
} from 'lib/games/genshin/optimizer/scoreAnalysis'
import {
  defaultGenshinCharacter,
  genshinRoster,
} from 'lib/games/genshin/state/roster'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { zzzPieceOps } from 'lib/games/zzz/optimizer/analysis'
import {
  type Disc,
  ZzzStats,
} from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const info = (name: string, element: string) => ({ name, element })
const IMAGES = {
  characters: {},
  weapons: {},
  weaponInfo: {},
  artifacts: {},
  characterInfo: {
    Sandrone: info('Sandrone', 'Cryo'),
    Odette: info('Odette', 'Cryo'),
    Qiqi: info('Qiqi', 'Cryo'),
    YaeMiko: info('Yae Miko', 'Electro'),
  },
} as unknown as GenshinImages

const sandrone: GenshinCharacter = {
  ...defaultGenshinCharacter('Sandrone', IMAGES),
  weapon: { id: 'ATeaspoonOfTranscendence', name: 'A Teaspoon of Transcendence', rarity: 5, level: 90, refinement: 1 },
}

// Good substats, with more CRIT Rate than the team leaves room for when the circlet is CRIT Rate too
const artifacts = (circlet: 'critRate' | 'critDmg'): Artifact[] =>
  ([['flower', 'hp'], ['plume', 'atk'], ['sands', 'atkPct'], ['goblet', 'atkPct'], ['circlet', circlet]] as const).map(([slot, stat]) => ({
    id: slot,
    slot,
    setId: 'DisenchantmentInDeepShadow',
    setName: 'Disenchantment in Deep Shadow',
    rarity: 5,
    level: 20,
    main: { stat, value: MAX_MAIN_VALUE[stat]! },
    substats: [
      { stat: stat === 'critRate' ? 'elementalMastery' as const : 'critRate' as const, value: stat === 'critRate' ? 40 : 9.7, rolls: 3 },
      { stat: stat === 'critDmg' ? 'elementalMastery' as const : 'critDmg' as const, value: stat === 'critDmg' ? 40 : 13.2, rolls: 2 },
      { stat: 'energyRecharge', value: 11, rolls: 2 },
      { stat: 'hp', value: 299, rolls: 1 },
    ],
  }))

const roster = { characters: genshinRoster([sandrone], IMAGES), artifacts: [] as Artifact[] }
const settings = genshinScoringDefaults('Sandrone')

describe('the line under a score that says what to change', () => {
  it('names CRIT Rate past 100% and the circlet that puts it right', () => {
    const fix = genshinBiggestFix(sandrone, artifacts('critRate'), settings, roster, IMAGES)!
    expect(fix.waste).toMatch(/^CRIT Rate reaches 1\d\d% in combat/)
    expect(fix.change?.label).toBe('Circlet: CRIT Rate ➔ CRIT DMG')
    expect(genshinBiggestFix(sandrone, artifacts('critDmg'), settings, roster, IMAGES)?.waste).toBeUndefined()
  })

  it('sees CRIT Rate past 100% on the hits a set raises, which the stat does not show', () => {
    const anastasya: GenshinCharacter = {
      ...defaultGenshinCharacter('Anastasya', IMAGES),
      element: 'Cryo',
      weapon: { id: 'Silverdawn', name: 'Silverdawn', rarity: 5, level: 90, refinement: 1 },
    }
    const party = { characters: genshinRoster([anastasya], IMAGES), artifacts: [] as Artifact[] }
    const wearing = (pieces: Artifact[]) =>
      genshinBiggestFix(
        anastasya,
        pieces.map((artifact) => ({ ...artifact, setId: 'EpochalAdvent' })),
        genshinScoringDefaults('Anastasya'),
        party,
        IMAGES,
      )
    expect(wearing(artifacts('critRate'))?.waste).toMatch(/^CRIT Rate reaches 1[1-9]\d% on \d+% of the damage/)
    // Without the circlet and substats nothing is past 100%
    const without = artifacts('critDmg').map((artifact) => ({ ...artifact, substats: artifact.substats.filter((sub) => sub.stat !== 'critRate') }))
    expect(wearing(without)?.waste).toBeUndefined()
  })

  it('says how many pieces of a set are worn when it is one short', () => {
    const three = artifacts('critDmg').map((artifact, i) => (i < 3 ? artifact : { ...artifact, setId: 'TenacityOfTheMillelith' }))
    expect(genshinBiggestFix(sandrone, three, settings, roster, IMAGES)?.change?.label).toBe('4pc Disenchantment In Deep Shadow (you wear 3)')
    expect(genshinBiggestFix(sandrone, artifacts('critDmg'), settings, roster, IMAGES)?.change?.label ?? '').not.toMatch(/4pc/)
  })

  it('keeps the recommended set when another is only a little ahead (Anastasya: Epochal Advent first, the user)', () => {
    const anastasya: GenshinCharacter = {
      ...defaultGenshinCharacter('Anastasya', IMAGES),
      element: 'Cryo',
      weapon: { id: 'Silverdawn', name: 'Silverdawn', rarity: 5, level: 90, refinement: 1 },
    }
    const party = { characters: genshinRoster([anastasya], IMAGES), artifacts: [] as Artifact[] }
    const analysisOf = (setId: string) => {
      const pieces = artifacts('critDmg').map((artifact) => ({ ...artifact, setId }))
      return genshinScoreAnalysis(anastasya, pieces, genshinScoringDefaults('Anastasya'), party, IMAGES)!
    }
    for (const worn of ['EpochalAdvent', 'DisenchantmentInDeepShadow']) {
      const analysis = analysisOf(worn)
      expect(analysis.builds.find((build) => build.key === 'benchmark')!.sets[0].id, worn).toBe('EpochalAdvent')
      expect(analysis.set, worn).toBeUndefined()
    }
    // A set that does nothing for them is still worth leaving
    expect(analysisOf('MaidenBeloved').set?.sets[0].id).toBe('EpochalAdvent')
  })

  it('does not tell a support to drop the set they wear for the team', () => {
    const analysisOf = (id: string, element: GenshinCharacter['element'], setId: string) => {
      const character: GenshinCharacter = {
        ...defaultGenshinCharacter(id, IMAGES),
        element,
        weapon: { id: 'Silverdawn', name: 'Silverdawn', rarity: 5, level: 90, refinement: 1 },
      }
      const party = { characters: genshinRoster([character], IMAGES), artifacts: [] as Artifact[] }
      const pieces = artifacts('critDmg').map((artifact) => ({ ...artifact, setId }))
      return genshinScoreAnalysis(character, pieces, genshinScoringDefaults(id), party, IMAGES)!
    }
    const benchmarkSet = (analysis: ReturnType<typeof analysisOf>) => analysis.builds.find((build) => build.key === 'benchmark')!.sets[0].id
    for (
      const [id, element, set] of [
        ['Vodyanitsa', 'Hydro', 'TenacityOfTheMillelith'],
        ['Xingqiu', 'Hydro', 'NoblesseOblige'],
        ['Mona', 'Hydro', 'NoblesseOblige'],
        ['Durin', 'Pyro', 'NoblesseOblige'],
      ] as const
    ) {
      const analysis = analysisOf(id, element, set)
      expect(benchmarkSet(analysis), id).toBe(set)
      expect(analysis.set, id).toBeUndefined()
      expect(analysis.notes?.[0], id).toMatch(/^Compared with builds in /)
    }
    // Bennett wears it in both Default teams
    expect(analysisOf('Xingqiu', 'Hydro', 'NoblesseOblige').notes?.[1]).toMatch(/only once/)
    expect(analysisOf('Vodyanitsa', 'Hydro', 'TenacityOfTheMillelith').notes).toHaveLength(1)
    // Not a listed set, or someone there for their own damage
    expect(benchmarkSet(analysisOf('Vodyanitsa', 'Hydro', 'Instructor'))).not.toBe('Instructor')
    const sandroneWearing = analysisOf('Sandrone', 'Cryo', 'HeartOfTheFurnace')
    expect(benchmarkSet(sandroneWearing)).toBe('DisenchantmentInDeepShadow')
    expect(sandroneWearing.notes).toBeUndefined()
  })

  it('says nothing of a change that still leaves the score at 0%', () => {
    const bare = artifacts('critRate').map((artifact) => ({ ...artifact, setId: 'x', level: 0, main: { stat: 'def' as const, value: 1 }, substats: [] }))
    expect(genshinBiggestFix(sandrone, bare, settings, roster, IMAGES)?.change).toBeUndefined()
  })

  it('writes set names that start with A', () => {
    expect(nameFromGoodKey('ADayCarvedFromRisingWinds')).toBe('A Day Carved From Rising Winds')
  })

  it('never makes a piece whose substat is its main stat', () => {
    const [, , , , circlet] = artifacts('critRate')
    const genshin = genshinPieceOps(genshinMetadata('Sandrone'))
    const swapped = genshin.swapMain!(circlet, 'critDmg')!
    expect(swapped.main.stat).toBe('critDmg')
    expect(swapped.substats.map((sub) => sub.stat)).toEqual(['elementalMastery', 'critRate', 'energyRecharge', 'hp'])
    // Roll for roll: CRIT Rate rolls are worth half of CRIT DMG's
    expect(swapped.substats[1].value).toBeCloseTo(6.6, 1)
    // Healing Bonus can't be a substat, so nothing takes the place
    const healing: Artifact = { ...circlet, main: { stat: 'healingBonus', value: 35.9 } }
    expect(genshin.swapMain!(healing, 'critDmg')!.substats).toHaveLength(3)

    const disc: Disc = {
      id: 'd',
      slot: 4,
      setId: 'woodpecker-electro',
      setName: '',
      rarity: 'S',
      level: 15,
      main: { stat: ZzzStats.CRIT_RATE, value: 24 },
      substats: [{ stat: ZzzStats.CRIT_DMG, rolls: 3 }, { stat: ZzzStats.ATK_P, rolls: 2 }],
      locked: false,
    }
    const zzz = zzzPieceOps(zzzMetadata(Object.values(AGENTS)[0]))
    expect(zzz.swapMain!(disc, ZzzStats.CRIT_DMG)!.substats).toEqual([{ stat: ZzzStats.CRIT_RATE, rolls: 3 }, { stat: ZzzStats.ATK_P, rolls: 2 }])
  })
})

describe('the Default team', () => {
  it('counts teammates the save doesn\'t have', () => {
    expect(settings.teammates).toEqual(['Odette', 'YaeMiko', 'Qiqi'])
    const { teamResult, teamBuffs } = genshinDamageSetup(sandrone, settings, undefined, roster)
    expect(teamResult.members).toHaveLength(3)
    expect(teamResult.resonance).toContain('Cryo')
    expect(teamBuffs.premod.critRate).toBe(15)
  })
})
