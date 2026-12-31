import { splitDamage } from 'lib/games/shared/damageBreakdown'
import {
  KIT_EFFECTS,
  resolveZzzCombat,
} from 'lib/games/zzz/damage/combatEffects'
import {
  agentHits,
  anomalyHits,
  defaultRotation,
  hitKey,
  type Rotation,
  rotationDamage,
  rotationLines,
  singleLineRotation,
  stunnedCount,
  usualStunnedHits,
} from 'lib/games/zzz/damage/damage'
import {
  dazeMultiplier,
  hitDaze,
  plainDaze,
  rotationDaze,
} from 'lib/games/zzz/damage/daze'
import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import skillData from 'lib/games/zzz/data/generated/skills.json'
import { zzzSampleData } from 'lib/games/zzz/data/sampleData'
import { wEngineAtBuild } from 'lib/games/zzz/data/wEngineLevels'
import {
  zzzDamageDefaults,
  zzzDamageSetup,
} from 'lib/games/zzz/optimizer/damageSetup'
import { computeStats } from 'lib/games/zzz/stats/computeStats'
import { ZzzStats } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const { builds, discs } = zzzSampleData()
const worn = discs.slice(0, 6)
const ELEMENTS = ['Physical', 'Fire', 'Ice', 'Electric', 'Ether', 'Wind']
const IDS = [...Object.keys(skillData.agents), '1601', '1651', '1661']

// An agent with its own kit at Mindscape 6; the stats are Miyabi's, only the comparisons matter
function fight(id: string, element: string, rotation: (all: Rotation) => Rotation, stunned = false) {
  const agent: AgentData = AGENTS[id] ?? { ...MIYABI, id, name: id, element }
  const build = { ...builds[0], agentId: id, mindscapeLevel: 6 }
  const settings = { ...zzzDamageDefaults(id), teammates: [] }
  const setup = zzzDamageSetup(
    agent,
    { ...settings, enemy: { ...settings.enemy, stunned }, rotation: rotation(defaultRotation(id, agent.element)) },
    { wEngineId: build.wEngineId ?? '', refinement: 1, fourPieceSet: '', twoPieceSet: '' },
    true,
    { builds: [build], discs },
  )
  const { stats } = computeStats({
    agent,
    wEngine: wEngineAtBuild(build),
    wEngineRefinement: 1,
    coreSkillLevel: 6,
    conditions: settings.conditions,
    teamEffects: setup.combatEffects,
    discs: worn,
  })
  return { agent, setup, stats, damage: rotationDamage(stats, setup.damageSetup) }
}

const marked = (share: number) => (rotation: Rotation): Rotation => ({
  ...rotation,
  stunned: Object.fromEntries(Object.entries(rotation.counts).map(([key, count]) => [key, count * share])),
})
const asIs = (rotation: Rotation) => rotation

describe('hits on a stunned enemy', () => {
  it('deals the same as before with nothing marked, for every agent', () => {
    for (const [i, id] of IDS.entries()) {
      const element = ELEMENTS[i % ELEMENTS.length]
      expect(fight(id, element, marked(0)).damage, id).toBe(fight(id, element, asIs).damage)
    }
  })

  it('deals the same as an enemy stunned all along with everything marked, for every agent', () => {
    for (const [i, id] of IDS.entries()) {
      const element = ELEMENTS[i % ELEMENTS.length]
      const [all, whole] = [fight(id, element, marked(1)).damage, fight(id, element, asIs, true).damage]
      expect(all / whole, id).toBeCloseTo(1, 6)
      // Ye Shunguang's Ether Veil counts as much on an enemy that isn't stunned
      if (id !== '1431') expect(whole, id).toBeGreaterThan(fight(id, element, asIs).damage)
    }
  })

  it('lies halfway with half of each hit marked', () => {
    const half = fight('1091', 'Ice', marked(0.5)).damage
    const mean = (fight('1091', 'Ice', asIs).damage + fight('1091', 'Ice', asIs, true).damage) / 2
    expect(half / mean).toBeCloseTo(1, 6)
  })

  it('splits into lines that add up, marked hits included', () => {
    for (const [i, id] of IDS.entries()) {
      const { agent, setup, stats, damage } = fight(id, ELEMENTS[i % ELEMENTS.length], marked(0.5))
      const lines = rotationLines(id, agent.element, setup.fullRotation, setup.teamElements, setup.extraLines)
      const parts = splitDamage(lines, (line) => rotationDamage(stats, setup.setupFor(singleLineRotation(setup.fullRotation, line))))
      expect(parts.reduce((sum, part) => sum + part.damage, 0) / damage, id).toBeCloseTo(1, 3)
    }
  })

  // The marked hits only get the build's DMG Bonus on top (DamageSetup.stunnedHits): another stat would go missing
  it('has no kit or gear stat but DMG Bonus that needs a stunned enemy', () => {
    const others = (id: string, stunned: boolean) =>
      resolveZzzCombat(id, 6, {}, undefined, stunned, [], undefined, [], 6).statEffects.filter(({ stat }) => stat !== ZzzStats.ELEMENT_DMG)
    for (const id of Object.keys(KIT_EFFECTS)) expect(others(id, true), id).toEqual(others(id, false))
  })

  it('counts no more hits than the rotation has, and marks Chain Attacks and Ultimates first', () => {
    expect(stunnedCount({ counts: { a: 2 }, stunned: { a: 5, b: 1 } }, 'a')).toBe(2)
    expect(stunnedCount({ counts: { a: 2 }, stunned: { a: 5, b: 1 } }, 'b')).toBe(0)
    const { counts } = defaultRotation('1091', 'Ice')
    const usual = usualStunnedHits('1091', counts)
    const kinds = agentHits('1091').filter((hit) => usual[hitKey(hit)]).map((hit) => hit.kind)
    expect(new Set(kinds)).toEqual(new Set(['chain', 'ult']))
    expect(anomalyHits('1091', 'Ice').some((hit) => usual[hit.key])).toBe(false)
  })
})

describe('Daze', () => {
  const flat = plainDaze

  // Anby: genshin-optimizer's StunRatio 0.156 + 0.008 a level
  it('is Impact times the hit\'s multiplier at the skill level, times the bonus', () => {
    const anby = agentHits('1011')[0]
    expect(dazeMultiplier('1011', anby, { skillLevel: 12 })).toBeCloseTo(24.4, 5)
    expect(hitDaze('1011', anby, { counts: {}, skillLevel: 12 }, flat(100, 50))).toBeCloseTo(36.6, 5)
  })

  it('leaves out hits on an enemy that is stunned already', () => {
    const key = hitKey(agentHits('1011')[0])
    const rotation = { counts: { [key]: 4 }, skillLevel: 12 }
    expect(rotationDaze('1011', rotation, flat(100))).toBeCloseTo(97.6, 5)
    expect(rotationDaze('1011', { ...rotation, stunned: { [key]: 3 } }, flat(100))).toBeCloseTo(24.4, 5)
  })

  it('has values for every agent\'s Basic Attacks, Chain Attacks and Ultimates', () => {
    const none = IDS.flatMap((id) =>
      ['basic', 'chain'].filter((category) => !agentHits(id).some((hit) => hit.category === category && dazeMultiplier(id, hit, { skillLevel: 1 }) > 0))
        .map((category) => `${id} ${category}`)
    )
    expect(none).toEqual([])
  })
})
