import { kitEffectsOf } from 'lib/games/genshin/damage/combatEffects'
import {
  estimatedEnergyRecharge,
  PARTICLES,
  PARTICLES_WITHOUT_SOURCE,
} from 'lib/games/genshin/damage/energy'
import { BURST_ENERGY_COST } from 'lib/games/genshin/damage/kitScalings'
import {
  ENERGY_NOT_KNOWN,
  ENERGY_TARGETS,
} from 'lib/games/genshin/data/energyTargets'
import genshinStats from 'lib/games/genshin/data/generated/stats.json'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import { GENSHIN_RECOMMENDATIONS } from 'lib/games/genshin/data/recommendations'
import {
  isSupport as isGenshinSupport,
  STAT_PRIORITIES as GENSHIN_PRIORITIES,
} from 'lib/games/genshin/data/statPriorities'
import { SUPPORT_AMOUNTS as GENSHIN_AMOUNTS } from 'lib/games/genshin/data/supportAmounts'
import { CHARACTER_BUFFS } from 'lib/games/genshin/team/buffs'
import { KIT_EFFECTS as WUWA_KITS } from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits as wuwaHits,
  defaultRotation as wuwaRotation,
} from 'lib/games/wuwa/damage/damage'
import { DEFAULT_ROTATIONS as WUWA_ROTATIONS } from 'lib/games/wuwa/damage/defaultRotations'
import { OUTRO_HITS } from 'lib/games/wuwa/damage/outroHits'
import { SEQUENCE_EFFECTS } from 'lib/games/wuwa/damage/sequences'
import {
  ENERGY_NOT_KNOWN as WUWA_ENERGY_NOT_KNOWN,
  ENERGY_TARGETS as WUWA_ENERGY_TARGETS,
} from 'lib/games/wuwa/data/energyTargets'
import wuwaSkills from 'lib/games/wuwa/data/generated/skills.json'
import {
  RECOMMENDED_SETS,
  ROLE_SETS,
} from 'lib/games/wuwa/data/recommendations'
import {
  isSupport as isWuwaSupport,
  STAT_PRIORITIES as WUWA_PRIORITIES,
} from 'lib/games/wuwa/data/statPriorities'
import { SUPPORT_AMOUNTS as WUWA_AMOUNTS } from 'lib/games/wuwa/data/supportAmounts'
import { TEAMS } from 'lib/games/wuwa/data/teams'
import {
  OUTRO_BUFFS,
  RESONATOR_BUFFS,
} from 'lib/games/wuwa/team/buffs'
import { KIT_EFFECTS as ZZZ_KITS } from 'lib/games/zzz/damage/combatEffects'
import {
  agentHits,
  hasOwnRotation,
} from 'lib/games/zzz/damage/damage'
import { NOT_MODELLED } from 'lib/games/zzz/damage/mindscapes'
import { FACTIONS } from 'lib/games/zzz/data/factions'
import zzzSkills from 'lib/games/zzz/data/generated/skills.json'
import {
  DAMAGE_SETS,
  PRESETS,
  SQUAD_SETS,
} from 'lib/games/zzz/data/presets'
import { SQUADS } from 'lib/games/zzz/data/squads'
import { AGENT_BUFFS } from 'lib/games/zzz/team/buffs'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Every character needs an entry in every table their estimates read, or a reason here. A missing entry never crashes: it
// quietly turns into a plausible default, which is how 31 Genshin characters came to be scored without a stat priority.
// When this fails after adding a character: fill the table. When there is a real reason not to, write it below. When it
// fails after filling one in: take the line out. "gap": work left, not a decision.

const NO_GENSHIN_TEAM =
  'Jean Lisa TravelerAnemo TravelerGeo TravelerElectro TravelerDendro TravelerHydro TravelerPyro Kaeya Amber Venti Zhongli Fischl Chongyun Mona Xinyan Rosaria Aloy Collei Lynette Furina Sigewinne Emilie Kachina Ororon Escoffier Ineffa Durin Columbina Illuga Linnea Mitya Vodyanitsa Danica Alyosha'
const NO_WUWA_TEAM = 'aalto cantarella ciaccona jianxin lucilla lumi mortefi roccia sanhua yangyang yinlin yuanwu zhezhi'
const NO_WUWA_OUTRO = 'chisa ciaccona galbrena jinhsi rover-aero rover-spectro yangyang yuanwu'
const NO_OUTRO_REASON = 'the Outro does nothing for the next Resonator that we count'
const NO_ZZZ_ROTATION =
  '1011 1031 1071 1101 1121 1131 1141 1151 1161 1211 1251 1271 1311 1341 1351 1361 1371 1381 1391 1411 1421 1431 1451 1481 1491 1511 1571 1621 1661'
const NO_ZZZ_SQUAD = '1011 1031 1071 1101 1121 1131 1141 1151 1161 1211 1251 1271 1311 1341 1351 1361 1391 1411 1421 1451 1481 1491 1511 1571 1581 1621 1661'

type Reasons = Record<string, string>
const same = (ids: string, reason: string): Reasons => Object.fromEntries(ids.split(' ').filter(Boolean).map((id) => [id, reason]))

function expectComplete(table: string, ids: string[], has: (id: string) => boolean, reasons: Reasons = {}) {
  const missing = ids.filter((id) => !has(id)).sort()
  expect.soft(missing.filter((id) => !reasons[id]), `${table}: no entry and no reason`).toEqual([])
  expect.soft(Object.keys(reasons).filter((id) => !missing.includes(id)), `${table}: has a reason but doesn't need one`).toEqual([])
}

describe('Genshin tables cover every character', () => {
  // The Traveler goes by element. Somnia is only a placeholder in the datamine
  const travelers = ['Anemo', 'Geo', 'Electro', 'Dendro', 'Hydro', 'Pyro', 'Cryo'].map((element) => `Traveler${element}`)
  const ids = [...new Set([...Object.keys(genshinStats.characters), ...travelers])].filter((id) => id !== 'Somnia' && id !== 'Traveler')
  const has = (table: object) => (id: string) => id in table

  it('stat priority, team and sets', () => {
    expectComplete('data/statPriorities.ts', ids, has(GENSHIN_PRIORITIES))
    expectComplete('data/recommendations.ts', ids, has(GENSHIN_RECOMMENDATIONS))
    const dealers = ids.filter((id) => !isGenshinSupport(id))
    const soloed = 'gap: scored alone, without a Default team'
    expectComplete(
      'data/recommendations.ts teammates',
      dealers,
      (id) => (GENSHIN_RECOMMENDATIONS[id]?.teammates ?? []).length > 0,
      same(NO_GENSHIN_TEAM, soloed),
    )
  })

  it('kit', () => {
    expectComplete('kit effects or team buffs', ids, (id) => kitEffectsOf(id).length > 0 || id in CHARACTER_BUFFS, {
      Dahlia: 'only gives ATK SPD, which our rotations don\'t count',
    })
    expectComplete('data/supportAmounts.ts, or a buff', ids.filter(isGenshinSupport), (id) => id in GENSHIN_AMOUNTS || id in CHARACTER_BUFFS, {
      KukiShinobu: 'built for Elemental Mastery, not her heal',
      Sayu: 'built for Elemental Mastery, not her heal',
    })
  })

  it('energy', () => {
    expectComplete('damage/energy.ts PARTICLES', ids, has(PARTICLES), PARTICLES_WITHOUT_SOURCE)
    const special = 'the Burst uses something other than energy'
    expectComplete('damage/kitScalings.ts BURST_ENERGY_COST', ids, has(BURST_ENERGY_COST), { Mavuika: special, Skirk: special })
    // A Burst without a line in the default rotation gets no estimate: a guide's number, or say it isn't known
    const without = ids.filter((id) => {
      const { rotation } = genshinMetadata(id)
      const usesBurst = Object.keys(rotation.counts).some((key) => key.startsWith('burst:'))
      return !usesBurst && estimatedEnergyRecharge(id, rotation, [], true) === undefined
    })
    expectComplete('data/energyTargets.ts', without, (id) => id in ENERGY_TARGETS || id in ENERGY_NOT_KNOWN)
    for (const [id, { need, range }] of Object.entries(ENERGY_TARGETS)) {
      expect(ids, id).toContain(id)
      if (range) expect(need >= range[0] && need <= range[1], id).toBe(true)
    }
  })
})

describe('WuWa tables cover every Resonator', () => {
  const ids = Object.keys(wuwaSkills.characters)
  const has = (table: object) => (id: string) => id in table

  it('stat priority, rotation, sets, team', () => {
    expectComplete('data/statPriorities.ts', ids, has(WUWA_PRIORITIES))
    expectComplete('damage/defaultRotations.ts', ids, has(WUWA_ROTATIONS))
    expectComplete('data/recommendations.ts', ids, (id) => id in RECOMMENDED_SETS || id in ROLE_SETS)
    expectComplete('data/teams.ts', ids.filter((id) => !isWuwaSupport(id)), has(TEAMS), same(NO_WUWA_TEAM, 'gap: scored alone, without a Default team'))
  })

  it('kit, Outro and Sequences', () => {
    expectComplete('kit effects or team buffs', ids, (id) => id in WUWA_KITS || id in RESONATOR_BUFFS)
    expectComplete('damage/sequences.ts', ids, has(SEQUENCE_EFFECTS))
    expectComplete('Outro buff or damage', ids, (id) => id in OUTRO_BUFFS || id in OUTRO_HITS, same(NO_WUWA_OUTRO, NO_OUTRO_REASON))
    expectComplete('data/supportAmounts.ts, or a buff', ids.filter(isWuwaSupport), (id) => id in WUWA_AMOUNTS || id in RESONATOR_BUFFS, {
      taoqi: 'only heals herself',
    })
  })

  it('energy', () => {
    const cost = (id: string) => (wuwaSkills.characters as unknown as Record<string, { energyCost?: number }>)[id].energyCost ?? 0
    const without = ids.filter((id) => {
      const { counts } = wuwaRotation(id)
      return cost(id) > 0 && !wuwaHits(id).some((hit) => hit.section === 'liberation' && counts[hit.key] > 0)
    })
    expectComplete('data/energyTargets.ts', without, (id) => id in WUWA_ENERGY_TARGETS || id in WUWA_ENERGY_NOT_KNOWN)
    for (const id of Object.keys(WUWA_ENERGY_TARGETS)) expect(ids, id).toContain(id)
  })
})

describe('ZZZ tables cover every agent', () => {
  // Enka's list of agents loads at runtime, so this goes by the skill data, which a new agent can't do without
  const ids = Object.keys((zzzSkills as unknown as { agents: Record<string, unknown> }).agents)
  const all = [...new Set([...ids, ...Object.keys(FACTIONS), '1601', '1661'])]
  const has = (table: object) => (id: string) => id in table

  it('hits, kit and Mindscapes', () => {
    expect(all.length).toBeGreaterThan(60)
    expectComplete('hits', all, (id) => agentHits(id).length > 0)
    expectComplete('kit effects or squad buffs', all, (id) => id in ZZZ_KITS || id in AGENT_BUFFS)
    // Their labels name the Mindscape they need, or the one that makes them stronger
    const labels = (id: string) => [...(ZZZ_KITS[id] ?? []), ...(AGENT_BUFFS[id] ?? [])].map(({ label }) => label).join(' ')
    const modelled = new Set(all.flatMap((id) => [
      ...[...labels(id).matchAll(/Mindscape (\d)/g)].map((match) => `${id} m${match[1]}`),
      ...Object.keys(NOT_MODELLED[id] ?? {}).map((part) => `${id} ${part}`),
    ]))
    const mindscapes = all.flatMap((id) => [1, 2, 4, 6].map((mindscape) => `${id} m${mindscape}`))
    expectComplete('damage/mindscapes.ts', mindscapes, (key) => modelled.has(key))
  })

  it('faction, rotation, squad and sets', () => {
    expectComplete('data/factions.ts', all, has(FACTIONS))
    expectComplete(
      'rotation of their own',
      all,
      hasOwnRotation,
      same(NO_ZZZ_ROTATION, 'every EX Special and Chain line once: supports and Stun agents, mostly'),
    )
    expectComplete('data/squads.ts', all, has(SQUADS), same(NO_ZZZ_SQUAD, 'gap: supports and Stun agents are scored in no squad of their own'))
    expectComplete('data/presets.ts', all, (id) => id in PRESETS || id in SQUAD_SETS || id in DAMAGE_SETS, { '1581': 'gap: no sets listed' })
  })
})
