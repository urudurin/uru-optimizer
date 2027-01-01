import { MantineProvider } from '@mantine/core'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { MAX_MAIN_VALUE } from 'lib/games/genshin/data/mainStatOptions'
import { averageRoll } from 'lib/games/genshin/goodKeys'
import { genshinScoringDefaults } from 'lib/games/genshin/optimizer/damageSetup'
import { genshinScoreAnalysis } from 'lib/games/genshin/optimizer/scoreAnalysis'
import type {
  Artifact,
  GenshinCharacter,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import { ScoreAnalysisPanel } from 'lib/games/shared/ui/ScoreAnalysisPanel'
import {
  avgRollPct,
  maxRoll,
} from 'lib/games/wuwa/echoStats'
import { wuwaScoringDefaults } from 'lib/games/wuwa/optimizer/damageSetup'
import { wuwaScoreAnalysis } from 'lib/games/wuwa/optimizer/scoreAnalysis'
import type {
  CharacterState,
  Cost,
  Echo,
  StatKey,
  SubstatKey,
} from 'lib/games/wuwa/types'
import {
  AGENTS,
  MIYABI,
} from 'lib/games/zzz/data/agents'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import { zzzScoringDefaults } from 'lib/games/zzz/optimizer/damageSetup'
import { zzzScoreAnalysis } from 'lib/games/zzz/optimizer/scoreAnalysis'
import { zzzDiscWeights } from 'lib/games/zzz/stats/discScore'
import {
  type Disc,
  ZzzStats,
} from 'lib/games/zzz/types'
import { sMainValue } from 'lib/games/zzz/ui/discKind'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Supports whose team effects don't grow with their stats (shared/statScore.ts)

const genshin = (id: string, mains: GenshinStatKey[], energyRolls: number, onField = false) => {
  const character: GenshinCharacter = {
    id,
    name: id,
    element: elementOfCharacter(id),
    level: 90,
    constellation: 0,
    artifactIds: {},
    stats: {},
    statsDate: '',
  }
  const slots = ['flower', 'plume', 'sands', 'goblet', 'circlet'] as const
  const substat = (stat: GenshinStatKey, rolls: number) => ({ stat, value: averageRoll(stat) * rolls, rolls })
  const artifacts = slots.map((slot, i): Artifact => ({
    id: slot,
    slot,
    setId: 'ViridescentVenerer',
    setName: 'Viridescent Venerer',
    rarity: 5,
    level: 20,
    main: { stat: mains[i], value: MAX_MAIN_VALUE[mains[i]]! },
    substats: [substat('critRate', 1), substat('def', 1), ...(energyRolls > 0 ? [substat('energyRecharge', energyRolls)] : [])],
  }))
  return genshinScoreAnalysis(character, artifacts, { ...genshinScoringDefaults(id), onField }, { characters: [character], artifacts: [] }, {
    characters: {},
    weapons: {},
    artifacts: {},
    characterInfo: {},
    weaponInfo: {},
  })!
}
const EM: GenshinStatKey[] = ['hp', 'atk', 'elementalMastery', 'elementalMastery', 'elementalMastery']

describe('supports whose team effects don\'t grow with their stats', () => {
  it('Venti: Energy Recharge first while he needs it, then Elemental Mastery, never ATK%', () => {
    const short = genshin('Venti', EM, 0)
    expect(short.kind).toBe('stats')
    expect(short.score.energy!.have).toBeLessThan(short.score.energy!.need)
    expect(short.substats[0].key).toBe('energyRecharge')
    const row = (key: string) => short.substats.find((upgrade) => upgrade.key === key)!
    expect(row('elementalMastery').gain).toBeGreaterThan(row('critRate').gain)
    expect(row('atkPct').gain).toBe(0)

    const ready = genshin('Venti', EM, 5)
    expect(ready.score.energy!.have).toBeGreaterThanOrEqual(ready.score.energy!.need)
    expect(ready.substats[0].key).toBe('elementalMastery')
    expect(ready.substats.find(({ key }) => key === 'energyRecharge')!.gain).toBe(0)
    // What he has enough of isn't wasted
    expect(ready.idle.map(({ stat }) => stat)).toEqual(['def'])
  })

  it('Venti: an ATK% circlet is the first main stat to change', () => {
    const analysis = genshin('Venti', ['hp', 'atk', 'elementalMastery', 'elementalMastery', 'atkPct'], 5)
    expect(analysis.mains[0].key).toBe('circlet:atkPct:elementalMastery')
  })

  it('keeps his own damage on the field', () => {
    expect(genshin('Venti', ['hp', 'atk', 'atkPct', 'anemoDmg', 'critRate'], 1, true).kind).toBe('dps')
  })

  it('Taoqi: DEF, which her role wants', () => {
    const taoqi: CharacterState = { charId: 'taoqi', level: 90, sequence: 0, weaponLevel: 90, refinement: 1, minorFortes: true, echoIds: [] }
    const subs: SubstatKey[] = ['critRate', 'atkPct', 'energyRegen']
    const worn = ([4, 3, 3, 1, 1] as Cost[]).map((cost, i): Echo => ({
      id: `e${i}`,
      defId: `d${i}`,
      setId: 'moonlit-clouds',
      cost,
      level: 25,
      mainStat: (['defPct', 'energyRegen', 'energyRegen', 'defPct', 'defPct'] as StatKey[])[i],
      substats: subs.map((stat) => ({ stat, value: maxRoll(stat) * avgRollPct(stat) })),
    }))
    const analysis = wuwaScoreAnalysis(taoqi, worn, wuwaScoringDefaults('taoqi'), { characters: [taoqi], echoes: [] })!
    expect(analysis.kind).toBe('stats')
    expect(analysis.substats[0].key).toBe('defPct')
  })

  // Rina's PEN Ratio buff grows with a main stat only
  it.each([['1071', 'Defense', ZzzStats.ELEMENT_DMG], ['1211', 'Support', ZzzStats.PEN_RATIO]] as const)(
    'ZZZ agent %s: no damage numbers either',
    (id, specialty, fifth) => {
      const agent: AgentData = { ...MIYABI, id, specialty }
      AGENTS[id] = agent
      const discs = [ZzzStats.HP, ZzzStats.ATK, ZzzStats.DEF, ZzzStats.CRIT_DMG, fifth, ZzzStats.ATK_P].map((stat, i) =>
        ({
          id: `d${i}`,
          slot: i + 1,
          setId: 'swing-jazz',
          setName: 'Swing Jazz',
          rarity: 'S',
          level: 15,
          main: { stat, value: sMainValue(stat, 15) },
          substats: [{ stat: ZzzStats.PEN, rolls: 4 }],
        }) as Disc
      )
      const build = { id: 'b', agentId: id, name: id, mindscapeLevel: 0, level: 60, discIds: {} } as unknown as ImportedBuild
      const analysis = zzzScoreAnalysis({ agent, build }, discs, zzzScoringDefaults(id), { builds: [build], discs })!
      const weights = zzzDiscWeights(agent)
      delete AGENTS[id]
      expect(analysis.kind).toBe('stats')
      const wanted = Math.max(...analysis.substats.map(({ key }) => weights[key] ?? 0))
      expect(weights[analysis.substats[0].key]).toBe(wanted)
      // A recommended main stat the weights don't know is as good as the others
      expect(analysis.mains.filter(({ key, gain }) => key.startsWith('5:') && gain > 0)).toEqual([])
    },
  )

  it('shows what the stats add, not damage', () => {
    const names = { statLabel: (s: string) => s, slotLabel: (s: string) => s, setName: (s: string) => s, setIcon: () => undefined }
    const html = renderToStaticMarkup(
      <MantineProvider>
        <ScoreAnalysisPanel {...names} analysis={genshin('Venti', EM, 0)} />
      </MantineProvider>,
    )
    expect(html).toContain('Wanted stats Δ %')
    // Nor a second score next to the card's
    expect(html).not.toMatch(/DPS|Damage Δ|Rotation damage|score Δ|Upgraded/)
  })
})
