import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { SQUADS } from 'lib/games/zzz/data/squads'
import {
  HAILSTORM_SHRINE,
  W_ENGINES,
} from 'lib/games/zzz/data/wEngines'
import {
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import { zzzRoster } from 'lib/games/zzz/state/roster'
import { STANDARD_BUILDS } from 'lib/games/zzz/team/standardSquad'
import {
  afterAll,
  beforeAll,
  expect,
  it,
} from 'vitest'

const IDS = ['1581', '1641', '1561']
const ENGINES = IDS.map((id) => STANDARD_BUILDS[id].wEngineId)
beforeAll(() => {
  for (const id of IDS) AGENTS[id] = { ...MIYABI, id, name: id, element: id === '1561' ? 'Wind' : 'Fire', specialty: 'Anomaly' }
  for (const id of ENGINES) W_ENGINES[id] = { ...HAILSTORM_SHRINE, id }
})
afterAll(() => {
  for (const id of IDS) delete AGENTS[id]
  for (const id of ENGINES) delete W_ENGINES[id]
})

// Her Additional Ability gives 40% of her initial ATK only with three Anomaly agents (6% and 12% below), which the user
// always plays her in
it('Remielle is scored with two more Anomaly agents, her ATK bonus at three, and no typical squad buffs', () => {
  expect(SQUADS['1581']).toEqual(['1641', '1561'])
  expect(zzzMetadata(AGENTS['1581']).simulation?.teammates.map((mate) => mate.id)).toEqual(['1641', '1561'])
  const settings = zzzScoringDefaults('1581')
  const { combatEffects } = zzzDamageSetup(AGENTS['1581'], settings, { wEngineId: '', refinement: 1 }, true, { builds: zzzRoster([]), discs: [] })
  expect(combatEffects.find((effect) => effect.source.includes('Anomaly agents in the squad'))?.fromStat).toMatchObject({ per: 0.4, max: 1600 })
  expect(combatEffects.some((effect) => effect.source === 'Typical squad buffs')).toBe(false)
})
