import {
  loweredBy,
  searchProblem,
  seeded,
} from 'lib/games/shared/testing/searchCheck'
import { rotationDamage } from 'lib/games/wuwa/damage/damage'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import {
  CHARACTERS,
  ECHO_DEFINITIONS,
} from 'lib/games/wuwa/data/gameData'
import skills from 'lib/games/wuwa/data/generated/skills.json'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { SUBSTAT_TIERS } from 'lib/games/wuwa/echoStats'
import {
  wuwaDamageSetup,
  wuwaMainEchoes,
  wuwaScoringDefaults,
  wuwaSetupWithMain,
} from 'lib/games/wuwa/optimizer/damageSetup'
import {
  optimizeEchoes,
  scoreStats,
  withFullSets,
} from 'lib/games/wuwa/optimizer/echoOptimizer'
import {
  wuwaRoster,
} from 'lib/games/wuwa/state/roster'
import { computeWuwaStats } from 'lib/games/wuwa/stats/computeStats'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// As genshinEveryCharacter.test.ts

const SUBS = ['critRate', 'critDmg', 'atkPct', 'energyRegen', 'atkFlat', 'skillDmg', 'hpPct', 'defFlat', 'basicDmg', 'libDmg'] as const

function madeUpEchoes(id: string, seed: number, sets: string[], perCost: Record<Echo['cost'], number>): Echo[] {
  const random = seeded(seed)
  // Real ones, so some give something in the main slot
  const ofCost = (cost: Echo['cost']) => Object.keys(ECHO_DEFINITIONS).filter((echoId) => ECHO_DEFINITIONS[echoId].cost === cost)
  const mains: Record<Echo['cost'], Echo['mainStat'][]> = {
    4: ['critRate', 'critDmg', 'atkPct', 'hpPct'],
    3: [CHARACTER_INFO[id].element, 'atkPct', 'energyRegen', 'hpPct'],
    1: ['atkPct', 'hpPct', 'defPct'],
  }
  return ([4, 3, 1] as const).flatMap((cost) =>
    Array.from({ length: perCost[cost] }, (_, i): Echo => ({
      id: `${cost}-${i}`,
      defId: random.pick(ofCost(cost)),
      cost,
      setId: random.pick(sets),
      mainStat: random.pick(mains[cost]),
      level: 25,
      substats: random.shuffle(SUBS).slice(0, 5).map((stat) => ({ stat, value: random.pick(SUBSTAT_TIERS[stat]) })),
    }))
  )
}

const characterAt = (charId: string, sequence: number): CharacterState => ({
  charId,
  level: 90,
  sequence,
  weaponLevel: 90,
  refinement: 1,
  minorFortes: true,
  echoIds: [null, null, null, null, null],
} as unknown as CharacterState)
const setupOf = (character: CharacterState, sets: string[]) =>
  wuwaDamageSetup(character, wuwaScoringDefaults(character.charId), sets, undefined, true, { characters: wuwaRoster([character]), echoes: [] })

describe('every WuWa Resonator', () => {
  const ids = Object.keys(skills.characters)

  it('has skill numbers and an element', () => {
    expect(Object.keys(CHARACTERS).filter((id) => !ids.includes(id) || !CHARACTER_INFO[id]?.element)).toEqual([])
  })

  it('gets the same builds from the search as from trying every combination', () => {
    const problems: string[] = []
    let withMains = 0
    for (const id of ids) {
      for (const sequence of [0, 6]) {
        const character = characterAt(id, sequence)
        const listed = (wuwaMetadata(id).simulation?.sets ?? []).flat()
        const sets = [...new Set([...listed.slice(0, 2), 'moonlit-clouds'])]
        const setup = setupOf(character, sets)
        const { fullSetBonus } = setup
        const echoes = madeUpEchoes(id, 7 + sequence, sets, { 4: 2, 3: 4, 1: 5 })
        const wornMain = undefined
        const search = wuwaMainEchoes(id, setup, echoes, wornMain)
        withMains += Object.keys(search.mainEchoes).length
        // As it is sent to the worker
        const run = optimizeEchoes(structuredClone({
          character,
          characters: [character],
          echoes,
          filters: { mainStats: {}, twoPieceSets: [], excludeEquippedByOthers: false },
          minStats: {},
          ...search,
          limit: 3,
          fullSetBonus,
        }))
        const scores: number[] = []
        const walk = (start: number, chosen: Echo[], cost: number) => {
          const fits = (echo: Echo) => chosen.length < 5 && cost + echo.cost <= 12
          if (chosen.length > 0 && !echoes.some((echo) => !chosen.includes(echo) && fits(echo))) {
            // Each of its echoes as the main one
            scores.push(Math.max(...chosen.map((main) => {
              const own = wuwaSetupWithMain(setup, id, [main], wornMain)
              const { stats } = computeWuwaStats(character, chosen, withFullSets(own.combatBonus, chosen, fullSetBonus))
              return scoreStats(stats, { kind: 'damage', setup: own.damageSetup })
            })))
          }
          for (let i = start; i < echoes.length; i++) if (fits(echoes[i])) walk(i + 1, [...chosen, echoes[i]], cost + echoes[i].cost)
        }
        walk(0, [], 0)
        const problem = searchProblem(run.ok ? run.builds.map((build) => build.score) : undefined, scores)
        if (problem) problems.push(`${id} S${sequence}: ${problem}`)
      }
    }
    expect(problems).toEqual([])
    expect(withMains).toBeGreaterThan(ids.length)
  }, 120_000)

  it('never loses damage from a Sequence', () => {
    const problems = ids.flatMap((id) => {
      const gear = madeUpEchoes(id, 99, ['none'], { 4: 1, 3: 2, 1: 2 })
      const damage = [0, 1, 2, 3, 4, 5, 6].map((sequence) => {
        const character = characterAt(id, sequence)
        const setup = setupOf(character, [])
        return rotationDamage(computeWuwaStats(character, gear, setup.combatBonus).stats, setup.damageSetup!)
      })
      return loweredBy(damage).map((level) => `${id} S${level}`)
    })
    expect(problems).toEqual([])
  }, 60_000)
})
