import {
  type DamageScore,
  SCORE_VERSION,
} from 'lib/games/shared/damageScore'
import skills from 'lib/games/wuwa/data/generated/skills.json'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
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

function wuwaScore(charId: string, setId: string): DamageScore {
  const character = { charId, level: 90, sequence: 0 } as CharacterState
  const { parts } = wuwaMetadata(charId)
  const echoes = ([4, 3, 3, 1, 1] as const).map((cost, i): Echo => ({
    id: `e${i}`,
    defId: `d${i}`,
    cost,
    setId,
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
    for (const id of Object.keys(skills.characters)) {
      // Sets worn for the others don't raise their own damage, and are judged against themselves
      const forTeam = (ROLE_SETS[id] ?? []).flatMap((role) => (role.team ? role.sets : [])).map((option) => option.join())
      const listed = wuwaMetadata(id).simulation?.sets.find((option) => option.length === 1 && !forTeam.includes(option[0]))?.[0]
      if (isWuwaSupport(id) || !listed) continue
      const [worn, bare] = [wuwaScore(id, listed), wuwaScore(id, 'no-set')]
      if (!(worn.damage > 0)) problems.push(`${id}: no damage`)
      else if (worn.damage <= bare.damage * 1.001) problems.push(`${id}: ${listed} adds nothing`)
      if (Math.abs(worn.benchmark / bare.benchmark - 1) > 0.001) problems.push(`${id}: the benchmark follows the worn set`)
    }
    expect(problems).toEqual([])
  }, 60_000)
})

// Scores of a few fixed builds. They may change, but not by accident: when one does and you meant it, raise SCORE_VERSION
// (shared/damageScore.ts, so remembered scores are worked out again) and update them with `npx vitest --run -u` on this file
describe('pinned scores', () => {
  it('stay the same within a SCORE_VERSION', () => {
    const round = ({ percent }: DamageScore) => Number(percent.toFixed(1))
    const builds = ['jinhsi', 'camellya', 'hsin', 'cartethyia'].map((id) => [id, wuwaMetadata(id).simulation?.sets[0][0] ?? ''])
    expect({ version: SCORE_VERSION, ...Object.fromEntries(builds.map(([id, set]) => [id, round(wuwaScore(id, set))])) }).toMatchInlineSnapshot(`
      {
        "camellya": 114.3,
        "cartethyia": 64.5,
        "hsin": 118.8,
        "jinhsi": 113.1,
        "version": 79,
      }
    `)
  })
})
