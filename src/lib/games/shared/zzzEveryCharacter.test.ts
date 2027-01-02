import {
  loweredBy,
  searchProblem,
  seeded,
} from 'lib/games/shared/testing/searchCheck'
import { rotationDamage } from 'lib/games/zzz/damage/damage'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import {
  FIXED_MAIN_STAT_BY_SLOT,
  MAIN_STATS_BY_SLOT,
} from 'lib/games/zzz/discStats'
import {
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import { optimizeAnySet } from 'lib/games/zzz/optimizer/discOptimizer'
import {
  defaultZzzBuild,
  zzzRoster,
} from 'lib/games/zzz/state/roster'
import { computeStats } from 'lib/games/zzz/stats/computeStats'
import { addEveryAgent } from 'lib/games/zzz/testing/testAgents'
import {
  type Disc,
  type DiscSlot,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'
import { sMainValue } from 'lib/games/zzz/ui/discKind'
import {
  describe,
  expect,
  it,
} from 'vitest'

// As genshinEveryCharacter.test.ts

const SUBS: ZzzStatsValues[] = [
  ZzzStats.CRIT_RATE,
  ZzzStats.CRIT_DMG,
  ZzzStats.ATK_P,
  ZzzStats.ATK,
  ZzzStats.PEN,
  ZzzStats.ANOMALY_PROFICIENCY,
  ZzzStats.HP_P,
]
const SLOTS: DiscSlot[] = [1, 2, 3, 4, 5, 6]
const ids = addEveryAgent()

function madeUpDiscs(seed: number, sets: string[], perSlot: number): Disc[] {
  const random = seeded(seed)
  return SLOTS.flatMap((slot) =>
    Array.from({ length: perSlot }, (_, i): Disc => {
      const stat = slot <= 3 ? FIXED_MAIN_STAT_BY_SLOT[slot as 1 | 2 | 3]! : random.pick(MAIN_STATS_BY_SLOT[slot as 4 | 5 | 6])
      const setId = random.pick(sets)
      const substats = random.shuffle(SUBS.filter((sub) => sub !== stat)).slice(0, 4).map((sub) => ({ stat: sub, rolls: 1 + Math.floor(random.next() * 4) }))
      return { id: `${slot}-${i}`, slot, setId, setName: setId, rarity: 'S', level: 15, main: { stat, value: sMainValue(stat, 15)! }, substats, locked: false }
    })
  )
}

function inputsFor(id: string, mindscapeLevel: number) {
  const agent = AGENTS[id]
  const builds = zzzRoster([{ ...defaultZzzBuild(agent), mindscapeLevel }])
  const settings = zzzScoringDefaults(id)
  return {
    base: { agent, wEngineRefinement: 1, coreSkillLevel: 6, conditions: settings.conditions },
    setup: (fourPieceSet?: string, twoPieceSet?: string) => {
      const { damageSetup, combatEffects } = zzzDamageSetup(agent, settings, { wEngineId: '', refinement: 1, fourPieceSet, twoPieceSet }, true, {
        builds,
        discs: [],
      })
      return { damage: damageSetup, teamEffects: combatEffects }
    },
  }
}

describe('every ZZZ agent', () => {
  it('gets the same builds from the search as from trying every combination', () => {
    const problems: string[] = []
    for (const id of ids) {
      for (const mindscape of [0, 6]) {
        const { base, setup } = inputsFor(id, mindscape)
        const sets = [...new Set([...(zzzMetadata(base.agent).simulation?.sets[0] ?? ['woodpecker-electro', 'puffer-electro']), 'swing-jazz'])]
        const plain = setup()
        const setVariants = Object.fromEntries(sets.map((set) => [set, setup(set)]))
        structuredClone({ plain, setVariants })
        const discs = madeUpDiscs(5 + mindscape, sets, 3)
        const run = optimizeAnySet(
          {
            ...base,
            discs,
            filters: { mainStats: {}, excludeEquippedByOthers: false },
            minStats: {},
            sortBy: 'damage',
            limit: 3,
            ...plain,
            setVariants,
          } as unknown as Parameters<typeof optimizeAnySet>[0],
        )
        const scores: number[] = []
        const walk = (chosen: Disc[]) => {
          if (chosen.length === SLOTS.length) {
            const four = sets.find((set) => chosen.filter((disc) => disc.setId === set).length >= 4)
            const own = four ? setVariants[four] : plain
            scores.push(rotationDamage(computeStats({ ...base, teamEffects: own.teamEffects, discs: chosen }).stats, own.damage))
            return
          }
          for (const disc of discs) if (disc.slot === SLOTS[chosen.length]) walk([...chosen, disc])
        }
        walk([])
        const problem = searchProblem(run.ok ? run.builds.map((build) => build.damage ?? NaN) : undefined, scores)
        if (problem) problems.push(`${id} M${mindscape}: ${problem}`)
      }
    }
    expect(problems).toEqual([])
  }, 120_000)

  it('never loses damage from a Mindscape', () => {
    const problems = ids.flatMap((id) => {
      const gear = madeUpDiscs(77, ['none'], 1)
      const damage = [0, 1, 2, 3, 4, 5, 6].map((mindscape) => {
        const { base, setup } = inputsFor(id, mindscape)
        const own = setup()
        return rotationDamage(computeStats({ ...base, teamEffects: own.teamEffects, discs: gear }).stats, own.damage)
      })
      return loweredBy(damage).map((level) => `${id} M${level}`)
    })
    expect(problems).toEqual([])
  }, 60_000)
})
