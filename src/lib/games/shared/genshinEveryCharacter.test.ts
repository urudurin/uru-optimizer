import {
  hasTalentData,
  rotationDamage,
} from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import type { GenshinImages } from 'lib/games/genshin/data/images'
import { MAX_MAIN_VALUE } from 'lib/games/genshin/data/mainStatOptions'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import {
  optimizeAnySet,
  scoreStats,
} from 'lib/games/genshin/optimizer/artifactOptimizer'
import {
  genshinDamageSetup,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import {
  GENSHIN_ROSTER_IDS,
  genshinRoster,
} from 'lib/games/genshin/state/roster'
import { computeGenshinStats } from 'lib/games/genshin/stats/computeStats'
import type {
  Artifact,
  GenshinCharacter,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'
import {
  loweredBy,
  searchProblem,
  seeded,
} from 'lib/games/shared/testing/searchCheck'
import {
  describe,
  expect,
  it,
} from 'vitest'

// The optimizer's builds against trying every combination, for everyone, so a new kit it can't search shows here

const IMAGES = { characterInfo: Object.fromEntries(GENSHIN_ROSTER_IDS.map((id) => [id, { element: elementOfCharacter(id) }])) } as unknown as GenshinImages
const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet'] as const
const SUBS: GenshinStatKey[] = ['critRate', 'critDmg', 'atkPct', 'energyRecharge', 'elementalMastery', 'hpPct', 'defPct', 'atk']

function madeUpArtifacts(id: string, seed: number, sets: string[], perSlot: number): Artifact[] {
  const random = seeded(seed)
  const mains: Record<Artifact['slot'], GenshinStatKey[]> = {
    flower: ['hp'],
    plume: ['atk'],
    sands: ['atkPct', 'hpPct', 'elementalMastery', 'energyRecharge', 'defPct'],
    goblet: [`${elementOfCharacter(id)!.toLowerCase()}Dmg` as GenshinStatKey, 'atkPct', 'hpPct', 'elementalMastery', 'physicalDmg'],
    circlet: ['critRate', 'critDmg', 'hpPct', 'elementalMastery', 'atkPct'],
  }
  return SLOTS.flatMap((slot) =>
    Array.from({ length: perSlot }, (_, i): Artifact => {
      const stat = random.pick(mains[slot])
      const setId = random.pick(sets)
      const substats = random.shuffle(SUBS.filter((sub) => sub !== stat)).slice(0, 4)
        .map((sub) => ({ stat: sub, value: Math.round(random.next() * 180) / 10, rolls: 2 }))
      return { id: `${slot}${i}`, slot, setId, setName: setId, rarity: 5, level: 20, main: { stat, value: MAX_MAIN_VALUE[stat]! }, substats }
    })
  )
}

const characterAt = (id: string, constellation: number): GenshinCharacter => ({
  id,
  name: id,
  element: elementOfCharacter(id),
  level: 90,
  constellation,
  weapon: { id: 'PrototypeRancour', name: 'Prototype Rancour', rarity: 4, level: 90, refinement: 1 },
  artifactIds: {},
  stats: {},
  statsDate: '',
})
const setupOf = (character: GenshinCharacter, set?: string) =>
  genshinDamageSetup(character, genshinScoringDefaults(character.id, character.constellation), set, {
    characters: genshinRoster([character], IMAGES),
    artifacts: [],
  })

describe('every Genshin character', () => {
  const ids = GENSHIN_ROSTER_IDS.filter(hasTalentData)

  it('has talent numbers', () => {
    // Somnia's aren't out
    expect(GENSHIN_ROSTER_IDS.filter((id) => !hasTalentData(id))).toEqual(['Somnia'])
  })

  it('gets the same builds from the search as from trying every combination', () => {
    const problems: string[] = []
    for (const id of ids) {
      for (const constellation of [0, 6]) {
        const character = characterAt(id, constellation)
        const listed = (genshinMetadata(id).simulation?.sets ?? []).flat()
        const sets = [...new Set([...listed.slice(0, 2), 'GladiatorsFinale'])]
        const artifacts = madeUpArtifacts(id, 7 + constellation, sets, 3)
        const targetFor = (set?: string) => {
          const { damageSetup, combat, teamBuffs } = setupOf(character, set)
          return { target: { kind: 'damage' as const, setup: damageSetup }, combat, teamBuffs }
        }
        const plain = targetFor()
        const setVariants = Object.fromEntries(sets.map((set) => [set, targetFor(set)]))
        // As it is sent to the worker: what can't be copied would only fail in the app
        const input = structuredClone({
          character,
          artifacts,
          filters: { mainStats: {}, twoPieceSets: [], excludeEquippedByOthers: false },
          minStats: {},
          limit: 3,
          ...plain,
          setVariants,
        })
        const run = optimizeAnySet(input)
        const scores: number[] = []
        const walk = (chosen: Artifact[]) => {
          if (chosen.length === SLOTS.length) {
            const own = setVariants[fourPieceSetsOf(chosen.map((piece) => piece.setId))[0]] ?? plain
            scores.push(scoreStats(computeGenshinStats(character, chosen, {}, own.teamBuffs, own.combat).stats, own.target))
            return
          }
          for (const piece of artifacts) if (piece.slot === SLOTS[chosen.length]) walk([...chosen, piece])
        }
        walk([])
        const problem = searchProblem(run.ok ? run.builds.map((build) => build.score) : undefined, scores)
        if (problem) problems.push(`${id} C${constellation}: ${problem}`)
      }
    }
    expect(problems).toEqual([])
  }, 120_000)

  it('never loses damage from a constellation', () => {
    const problems = ids.flatMap((id) => {
      const gear = madeUpArtifacts(id, 99, ['none'], 1)
      const damage = [0, 1, 2, 3, 4, 5, 6].map((constellation) => {
        const character = characterAt(id, constellation)
        const setup = setupOf(character)
        return rotationDamage(computeGenshinStats(character, gear, {}, setup.teamBuffs, setup.combat).stats, setup.damageSetup)
      })
      return loweredBy(damage).map((level) => `${id} C${level}`)
    })
    expect(problems).toEqual([])
  }, 60_000)
})
