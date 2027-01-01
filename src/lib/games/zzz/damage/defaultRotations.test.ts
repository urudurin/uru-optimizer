import {
  agentHits,
  anomalyHits,
  defaultRotation,
  hitKey,
} from 'lib/games/zzz/damage/damage'
import { DEFAULT_ROTATIONS } from 'lib/games/zzz/damage/defaultRotations'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Attributes of the Anomaly agents with anomaly lines (Remielle's go by her squadmates'), written out since tests don't load Enka's data
const ANOMALY_ELEMENTS: Record<string, string> = {
  // A Stun agent with anomaly hits of her own: Nangong Yu
  '1511': 'Ether',
  '1091': 'Ice',
  '1171': 'Fire',
  '1181': 'Electric',
  '1221': 'Electric',
  '1261': 'Physical',
  '1281': 'Physical',
  '1331': 'Ether',
  '1401': 'Physical',
  '1501': 'Ether',
  '1541': 'Ice',
  '1561': 'Wind',
  '1581': 'Lumiflux',
  '1641': 'Fire',
  '1651': 'Electric',
}

describe('ZZZ default rotations', () => {
  it('only name lines that exist', () => {
    for (const [id, counts] of Object.entries(DEFAULT_ROTATIONS)) {
      const hits = agentHits(id)
      const element = ANOMALY_ELEMENTS[id]
      const known = new Set([
        ...hits.map((hit) => hit.skill),
        ...hits.map(hitKey),
        ...(element ? anomalyHits(id, element).map((hit) => hit.key) : []),
      ])
      expect(Object.keys(counts).filter((key) => !known.has(key)), id).toEqual([])
    }
  })

  it('give every Anomaly agent some anomaly damage', () => {
    for (const id of Object.keys(ANOMALY_ELEMENTS)) {
      expect(Object.keys(defaultRotation(id).counts).some((key) => key.startsWith('anomaly:')), id).toBe(true)
    }
  })

  it('count one of the lines that exclude each other', () => {
    const evelyn = defaultRotation('1321').counts
    expect(evelyn['UltimateLunaluxGarroteTimbre:0']).toBe(1)
    expect(evelyn['UltimateLunaluxGarroteShadow:0']).toBeUndefined()
    const miyabi = defaultRotation('1091').counts
    expect(miyabi['BasicAttackShimotsuki:2']).toBe(2)
    expect(miyabi['BasicAttackShimotsuki:0']).toBeUndefined()
  })

  it('count what supports do off the field, and only one version of a skill', () => {
    const counts = (id: string) => defaultRotation(id).counts
    // Astra Yao: three Tone Clusters for each Tremolo
    expect(counts('1311')['Chord:1']).toBe(3 * counts('1311')['Chord:0'])
    // Yuzuha: a Sugarburst Sparkles - Max for each Hard Candy Shot
    expect(counts('1411')['BasicAttackSugarburstSparklesMax:0']).toBe(counts('1411')['BasicAttackHardCandyShot:0'])
    // Robin: 20 Starglow an Aftershock, 120 for her Entry Skill
    const robin = counts('1661')
    expect(20 * (robin['SpecialAttackSongsInHarmony:0'] + robin['EXSpecialAttackSeismicChorus:0'])).toBe(120 * robin['EntrySkillMomentOfStarglow:0'])
    // Seth charges his EX Special, Nicole taps hers, Caesar's counter is the blocked one
    expect(counts('1271')['EXSpecialAttackThunderShieldRushHighVoltage:0']).toBeUndefined()
    expect(counts('1031')['EXSpecialAttackStuffedSugarcoatedBullet:3']).toBeUndefined()
    expect(counts('1071')['EXSpecialAttackParryCounter:0']).toBeUndefined()
  })

  it('make Phoenix\'s Disorder a Vortex next to a Wind squadmate', () => {
    expect(defaultRotation('1641').counts['anomaly:disorder']).toBe(1)
    expect(defaultRotation('1641', 'Fire', ['Electric']).counts['anomaly:disorder']).toBe(1)
    const wind = defaultRotation('1641', 'Fire', ['Wind', 'Ether']).counts
    expect([wind['anomaly:disorder'], wind['anomaly:vortex:Fire'], wind['anomaly:burn']]).toEqual([undefined, 1, 2])
    // A Wind agent's own rotation stays
    expect(defaultRotation('1561', 'Wind', ['Fire', 'Wind'])).toEqual(defaultRotation('1561'))
  })
})
