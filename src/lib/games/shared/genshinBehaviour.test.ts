import { hasTalentData } from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import type { GenshinImages } from 'lib/games/genshin/data/images'
import { MAX_MAIN_VALUE } from 'lib/games/genshin/data/mainStatOptions'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import { EQUAL_SETS } from 'lib/games/genshin/data/recommendations'
import { isSupport } from 'lib/games/genshin/data/statPriorities'
import {
  genshinBenchmarkVariants,
  genshinDamageScore,
} from 'lib/games/genshin/optimizer/analysis'
import {
  genshinDamageSetup,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import {
  GENSHIN_ROSTER_IDS,
  genshinRoster,
} from 'lib/games/genshin/state/roster'
import { SET_4PC_BUFFS } from 'lib/games/genshin/team/buffs'
import type {
  Artifact,
  GenshinCharacter,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import {
  type DamageScore,
  SCORE_VERSION,
} from 'lib/games/shared/damageScore'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'
import {
  describe,
  expect,
  it,
} from 'vitest'

// What must hold for every character, whatever the numbers: a new character whose kit, set or weapon isn't wired up shows here

const GENSHIN_SUBS: Artifact['substats'] = ([['critRate', 7], ['critDmg', 14], ['atkPct', 10], ['energyRecharge', 11]] as const).map(([stat, value]) => ({
  stat,
  value,
  rolls: 2,
}))

const IMAGES = { characterInfo: Object.fromEntries(GENSHIN_ROSTER_IDS.map((id) => [id, { element: elementOfCharacter(id) }])) } as unknown as GenshinImages

function genshinScore(id: string, setId: string): DamageScore {
  const parts = genshinMetadata(id).parts as Record<string, GenshinStatKey[] | undefined>
  const character: GenshinCharacter = {
    id,
    name: id,
    element: elementOfCharacter(id),
    level: 90,
    constellation: 0,
    weapon: { id: 'PrototypeRancour', name: 'Prototype Rancour', rarity: 4, level: 90, refinement: 1 },
    artifactIds: {},
    stats: {},
    statsDate: '',
  }
  const mains = [['flower', 'hp'], ['plume', 'atk'], ['sands', parts.sands?.[0] ?? 'atkPct'], ['goblet', parts.goblet?.[0] ?? 'atkPct'], [
    'circlet',
    parts.circlet?.[0] ?? 'critRate',
  ]] as [Artifact['slot'], GenshinStatKey][]
  const pieces = mains.map(([slot, stat]): Artifact => ({
    id: slot,
    slot,
    setId,
    setName: setId,
    rarity: 5,
    level: 20,
    main: { stat, value: MAX_MAIN_VALUE[stat]! },
    substats: GENSHIN_SUBS,
  }))
  const settings = genshinScoringDefaults(id, 0)
  // Everyone, as in the app: teammates who aren't in the roster give nothing
  const roster = genshinRoster([character], IMAGES)
  const setupFor = (list: Artifact[]) =>
    genshinDamageSetup(character, settings, fourPieceSetsOf(list.map((a) => a.setId))[0], { characters: roster, artifacts: pieces })
  const setup = setupFor(pieces)
  const variants = genshinBenchmarkVariants(pieces, genshinMetadata(id))
  return genshinDamageScore(character, pieces, { kind: 'damage', setup: setup.damageSetup }, setup.teamBuffs, setup.combat, variants, setupFor)!
}

describe('every damage dealer', () => {
  it('Genshin: their listed set beats no set, and the benchmark stays the same without it', () => {
    const problems: string[] = []
    const skipped: Record<string, string[]> = { 'support': [], 'no talent numbers': [], 'no listed set': [] }
    for (const id of GENSHIN_ROSTER_IDS) {
      // In their usual role
      const listed = genshinMetadata(id).simulation?.sets.find((option) => option.length === 1)?.[0]
      const reason = isSupport(id) ? 'support' : !hasTalentData(id) ? 'no talent numbers' : !listed ? 'no listed set' : undefined
      if (reason || !listed) {
        skipped[reason!].push(id)
        continue
      }
      const [worn, bare] = [genshinScore(id, listed), genshinScore(id, 'NoSet')]
      if (!(worn.damage > 0)) problems.push(`${id}: no damage`)
      else if (worn.damage <= bare.damage * 1.001) problems.push(`${id}: ${listed} adds nothing`)
      // A team set is judged against builds in the same set (wornTeamSet), and one of several equally good ones too (EQUAL_SETS)
      const forTeam = SET_4PC_BUFFS[listed]?.length > 0
      if (!forTeam && !EQUAL_SETS.has(id) && Math.abs(worn.benchmark / bare.benchmark - 1) > 0.001) problems.push(`${id}: the benchmark follows the worn set`)
    }
    expect(problems).toEqual([])
    // Nobody leaves this check unnoticed. A new support belongs here: update it with `npx vitest --run -u` on this file
    expect(skipped).toMatchInlineSnapshot(`
      {
        "no listed set": [],
        "no talent numbers": [
          "Somnia",
        ],
        "support": [
          "Barbara",
          "Bennett",
          "Qiqi",
          "Diona",
          "Sucrose",
          "KaedeharaKazuha",
          "Thoma",
          "Sayu",
          "SangonomiyaKokomi",
          "Gorou",
          "KujouSara",
          "Kirara",
          "Shenhe",
          "YunJin",
          "KukiShinobu",
          "Dori",
          "Nilou",
          "Candace",
          "Layla",
          "Faruzan",
          "Yaoyao",
          "Dehya",
          "Mika",
          "Kaveh",
          "Baizhu",
          "Charlotte",
          "Chevreuse",
          "Xianyun",
          "Xilonen",
          "Citlali",
          "LanYan",
          "Iansan",
          "Ifa",
          "Dahlia",
          "Lauma",
          "Aino",
          "Jahoda",
          "Nicole",
          "Prune",
          "Valeriy",
          "TravelerAnemo",
        ],
      }
    `)
  }, 60_000)

  it('Varesa: compared with builds in the set worn, either of her two', () => {
    const metadata = genshinMetadata('Varesa')
    const setsOf = (setId: string) => {
      const pieces = ([['flower', 'hp'], ['plume', 'atk'], ['sands', 'atkPct'], ['goblet', 'electroDmg'], ['circlet', 'critRate']] as const).map((
        [slot, stat],
      ): Artifact => ({
        id: slot,
        slot,
        setId,
        setName: setId,
        rarity: 5,
        level: 20,
        main: { stat, value: MAX_MAIN_VALUE[stat]! },
        substats: GENSHIN_SUBS,
      }))
      return [...new Set(genshinBenchmarkVariants(pieces, metadata).flatMap((variant) => fourPieceSetsOf(variant.map((piece) => piece.setId))))]
    }
    expect(setsOf('ObsidianCodex')).toEqual(['ObsidianCodex'])
    expect(setsOf('LongNightsOath')).toEqual(['LongNightsOath'])
    expect(setsOf('GladiatorsFinale')).toEqual(expect.arrayContaining(['LongNightsOath', 'ObsidianCodex']))
  })
})

// Scores of a few fixed builds. They may change, but not by accident: when one does and you meant it, raise SCORE_VERSION
// (shared/damageScore.ts, so remembered scores are worked out again) and update them with `npx vitest --run -u` on this file
describe('pinned scores', () => {
  it('stay the same within a SCORE_VERSION', () => {
    const round = ({ percent }: DamageScore) => Number(percent.toFixed(1))
    const builds = [
      ['Xiangling', 'EmblemOfSeveredFate'],
      ['HuTao', 'CrimsonWitchOfFlames'],
      ['Neuvillette', 'MarechausseeHunter'],
      ['Alhaitham', 'GildedDreams'],
    ]
    expect({ version: SCORE_VERSION, ...Object.fromEntries(builds.map(([id, set]) => [id, round(genshinScore(id, set))])) }).toMatchInlineSnapshot(`
      {
        "Alhaitham": 98,
        "HuTao": 73.7,
        "Neuvillette": 64.4,
        "Xiangling": 109.7,
        "version": 86,
      }
    `)
  })
})
