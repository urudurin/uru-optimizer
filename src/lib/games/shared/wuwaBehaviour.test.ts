import {
  type DamageScore,
  SCORE_VERSION,
} from 'lib/games/shared/damageScore'
import { setOptionPieces } from 'lib/games/wuwa/data/gameData'
import skills from 'lib/games/wuwa/data/generated/skills.json'
import {
  setsInUse,
  wuwaMetadata,
} from 'lib/games/wuwa/data/metadata'
import { ROLE_SETS } from 'lib/games/wuwa/data/recommendations'
import { isSupport as isWuwaSupport } from 'lib/games/wuwa/data/statPriorities'
import {
  wuwaBenchmarkVariants,
  wuwaDamageScore,
} from 'lib/games/wuwa/optimizer/analysis'
import {
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { withFullSets } from 'lib/games/wuwa/optimizer/echoOptimizer'
import { wuwaRoster } from 'lib/games/wuwa/state/roster'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// What must hold for every character, whatever the numbers: a new character whose kit, set or weapon isn't wired up shows here

const WUWA_SUBS: Echo['substats'] = [
  { stat: 'critRate', value: 8 },
  { stat: 'critDmg', value: 16 },
  { stat: 'atkPct', value: 9 },
  { stat: 'atkFlat', value: 40 },
  { stat: 'energyRegen', value: 9 },
]

function wuwaScore(charId: string, option: string[]): DamageScore {
  const character = { charId, level: 90, sequence: 0 } as CharacterState
  const { parts } = wuwaMetadata(charId)
  // Which set each echo is from: 5 of one, or 3 + 2 and so on
  const setIds = setOptionPieces(option, 5).flatMap((pieces, i) => Array.from({ length: pieces }, () => option[i]))
  const echoes = ([4, 3, 3, 1, 1] as const).map((cost, i): Echo => ({
    id: `e${i}`,
    defId: `d${i}`,
    cost,
    setId: setIds[i] ?? 'no-set',
    mainStat: parts[cost][0] as Echo['mainStat'],
    level: 25,
    substats: WUWA_SUBS,
  }))
  const setup = wuwaDamageSetup(character, wuwaScoringDefaults(charId), [], undefined, true, { characters: wuwaRoster([character]), echoes })
  const bonusFor = (list: Echo[]) => withFullSets(setup.combatBonus, list, setup.fullSetBonus)
  const variants = wuwaBenchmarkVariants(echoes, wuwaMetadata(charId))
  return wuwaDamageScore(character, echoes, { kind: 'damage', setup: setup.damageSetup }, bonusFor(echoes), variants, bonusFor)!
}

describe('every damage dealer', () => {
  it('WuWa: their listed set beats no set, and the benchmark stays the same without it', () => {
    const problems: string[] = []
    const skipped: Record<string, string[]> = { 'support': [], 'no listed set': [] }
    for (const id of Object.keys(skills.characters)) {
      // Sets worn for the others don't raise their own damage, and are judged against themselves
      const forTeam = (ROLE_SETS[id] ?? []).flatMap((role) => (role.team ? role.sets : [])).map((option) => option.join())
      const sets = setsInUse(wuwaMetadata(id).simulation)
      const ownSet = sets.find((option) => !forTeam.includes(option.join()))
      // With only sets for the others (Lynae, Rebecca), just that they deal damage in one
      const listed = ownSet ?? sets[0]
      if (isWuwaSupport(id) || !listed) {
        skipped[isWuwaSupport(id) ? 'support' : 'no listed set'].push(id)
        continue
      }
      const [worn, bare] = [wuwaScore(id, listed), wuwaScore(id, ['no-set'])]
      if (!(worn.damage > 0)) problems.push(`${id}: no damage`)
      else if (ownSet && worn.damage <= bare.damage * 1.001) problems.push(`${id}: ${listed.join(' + ')} adds nothing`)
      if (ownSet && Math.abs(worn.benchmark / bare.benchmark - 1) > 0.001) problems.push(`${id}: the benchmark follows the worn set`)
    }
    expect(problems).toEqual([])
    // Nobody leaves this check unnoticed. A new support belongs here: update it with `npx vitest --run -u` on this file
    expect(skipped).toMatchInlineSnapshot(`
      {
        "no listed set": [],
        "support": [
          "baizhi",
          "buling",
          "lily",
          "lucielle",
          "mornye",
          "rover-aero",
          "suisui",
          "taoqi",
          "the-shorekeeper",
          "verina",
          "youhu",
        ],
      }
    `)
  }, 60_000)
})

// Scores of a few fixed builds. They may change, but not by accident: when one does and you meant it, raise SCORE_VERSION
// (shared/damageScore.ts, so remembered scores are worked out again) and update them with `npx vitest --run -u` on this file
describe('pinned scores', () => {
  it('stay the same within a SCORE_VERSION', () => {
    const round = ({ percent }: DamageScore) => Number(percent.toFixed(1))
    const builds = ['jinhsi', 'camellya', 'hsin', 'cartethyia'].map((id) => [id, wuwaMetadata(id).simulation?.sets[0].slice(0, 1) ?? []] as const)
    expect({ version: SCORE_VERSION, ...Object.fromEntries(builds.map(([id, set]) => [id, round(wuwaScore(id, set))])) }).toMatchInlineSnapshot(`
      {
        "camellya": 114.1,
        "cartethyia": 64.5,
        "hsin": 118.7,
        "jinhsi": 112.9,
        "version": 86,
      }
    `)
  })
})
