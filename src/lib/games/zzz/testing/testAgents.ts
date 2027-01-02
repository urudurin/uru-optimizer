import { AGENTS } from 'lib/games/zzz/data/agents'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import { FACTIONS } from 'lib/games/zzz/data/factions'
import { W_ENGINES } from 'lib/games/zzz/data/wEngines'
import { STANDARD_BUILDS } from 'lib/games/zzz/team/standardSquad'

// For tests only. Most agents' stats load from Enka at runtime, so tests only saw the few in data/agents.ts. Here every agent has
// their real element and specialty with made-up stats (Miyabi's), enough to run their kit, squad and sets. A new agent needs a line
const SPECIALTIES: Record<string, string> = {
  'Electric Stun': '1011 1251 1361',
  'Electric Attack': '1111 1201 1381 1461 1521',
  'Electric Support': '1211',
  'Electric Anomaly': '1181 1221 1651',
  'Electric Defense': '1271',
  'Electric Armorer': '1611',
  'Physical Stun': '1351 1481',
  'Physical Attack': '1021 1061 1081',
  'Physical Support': '1411 1491',
  'Physical Anomaly': '1261 1281 1401',
  'Physical Defense': '1071 1421 1661',
  'Physical Rupture': '1531',
  'Fire Stun': '1101 1161 1391 1571 1621',
  'Fire Attack': '1041 1301 1321',
  'Fire Support': '1151',
  'Fire Anomaly': '1171 1641',
  'Fire Defense': '1121',
  'Fire Rupture': '1441 1471',
  'Fire Armorer': '1601',
  'Ice Stun': '1141',
  'Ice Attack': '1191 1291 1591',
  'Ice Support': '1131',
  'Ice Anomaly': '1091 1541',
  'Ice Defense': '1341',
  'Ice Rupture': '1051 1371 1431',
  'Ether Stun': '1511',
  'Ether Attack': '1241 1551',
  'Ether Support': '1031 1311 1451',
  'Ether Anomaly': '1331 1501',
  'Wind Attack': '1631',
  'Wind Anomaly': '1561',
  'Lumiflux Anomaly': '1581',
}

export const TEST_AGENTS: Record<string, { element: string, specialty: string }> = Object.fromEntries(
  Object.entries(SPECIALTIES).flatMap(([kind, ids]) => {
    const [element, specialty] = kind.split(' ')
    return ids.split(' ').map((id) => [id, { element, specialty }])
  }),
)

// Every agent with a kit, in AGENTS for the rest of the test file
export function addEveryAgent(): string[] {
  const miyabi = AGENTS['1091']
  const [anyEngine] = Object.values(W_ENGINES)
  for (const id of Object.keys(FACTIONS)) {
    if (AGENTS[id]) continue
    const agent = TEST_AGENTS[id]
    if (!agent) throw new Error(`Add ${id} to zzz/testing/testAgents.ts`)
    const { specialty } = agent
    AGENTS[id] = {
      ...miyabi,
      id,
      name: `Agent ${id}`,
      element: agent.element,
      specialty,
      coreEffects: { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] },
      ...(specialty === 'Rupture' ? { sheerForce: { fromAtk: 0.3, fromHp: 0.1 } } : {}),
      ...(specialty === 'Armorer' ? { lacerationDmg: 150, critRateFromCritDmg: 0.35 } : {}),
    } as unknown as AgentData
  }
  // Nor do the default squads' W-Engines have stats here
  for (const { wEngineId } of Object.values(STANDARD_BUILDS)) W_ENGINES[wEngineId] ??= { ...anyEngine, id: wEngineId, passive: () => [] }
  return Object.keys(AGENTS)
}
