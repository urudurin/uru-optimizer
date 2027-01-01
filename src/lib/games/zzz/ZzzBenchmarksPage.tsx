import { scored } from 'lib/games/shared/damageScore'
import { useMemoLater } from 'lib/games/shared/scoreQueue'
import {
  type BenchmarksData,
  BenchmarksView,
} from 'lib/games/shared/ui/BenchmarksView'
import { useScoringSetup } from 'lib/games/shared/ui/CharacterScoring'
import { agentHits } from 'lib/games/zzz/damage/damage'
import {
  agentAtBuild,
  buildCoreSkill,
  CORE_SKILL_NAMES,
} from 'lib/games/zzz/data/agentLevels'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import { useZzzGameData } from 'lib/games/zzz/data/enkaGameData'
import { useZzzImages } from 'lib/games/zzz/data/images'
import {
  type ZzzMetadata,
  zzzMetadata,
} from 'lib/games/zzz/data/metadata'
import { SETS } from 'lib/games/zzz/data/sets'
import {
  buildWEngineLevel,
  wEngineAtBuild,
} from 'lib/games/zzz/data/wEngineLevels'
import { MAIN_STATS_BY_SLOT } from 'lib/games/zzz/discStats'
import {
  ZZZ_SCORE_PARAMS,
  zzzBenchmarkVariants,
  zzzScoreInputs,
} from 'lib/games/zzz/optimizer/analysis'
import {
  withSquadConditions,
  zzzDamageDefaults,
  zzzDamageSetup,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import { zzzRoster } from 'lib/games/zzz/state/roster'
import { useZzzStore } from 'lib/games/zzz/state/zzzStore'
import { typicalSquadText } from 'lib/games/zzz/team/typicalSquad'
import {
  type Disc,
  type DiscSlot,
  type MainStatSlot,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'
import { sMainValue } from 'lib/games/zzz/ui/discKind'
import { ZzzAgentSelect } from 'lib/games/zzz/ui/pickers'
import {
  useMemo,
  useState,
} from 'react'

const SLOTS: DiscSlot[] = [1, 2, 3, 4, 5, 6]
const FIXED_MAIN: Record<number, ZzzStatsValues> = { 1: ZzzStats.HP, 2: ZzzStats.ATK, 3: ZzzStats.DEF }

// Six +15 S-rank discs with no substats, for agents with nothing worn: the metadata's first listed main stat per slot,
// else the slot's best-weighted one; the first listed 4-piece + 2-piece
export function plainDiscs(metadata: ZzzMetadata): Disc[] {
  const mainFor = (slot: DiscSlot): ZzzStatsValues => {
    if (FIXED_MAIN[slot]) return FIXED_MAIN[slot]
    const listed = metadata.parts[slot]?.[0] as ZzzStatsValues | undefined
    if (listed) return listed
    const options = MAIN_STATS_BY_SLOT[slot as MainStatSlot]
    return options.reduce((a, b) => ((metadata.stats[b] ?? 0) > (metadata.stats[a] ?? 0) ? b : a))
  }
  const set = metadata.simulation?.sets[0] ?? (metadata.preset.sets[0] ? [metadata.preset.sets[0].fourPiece, metadata.preset.sets[0].twoPiece ?? ''] : [])
  return SLOTS.map((slot, index) => {
    const setId = (index < 4 ? set[0] : set[1]) || 'none'
    const stat = mainFor(slot)
    return {
      id: `benchmark-${slot}`,
      slot,
      setId,
      setName: SETS[setId]?.name ?? 'No set',
      rarity: 'S',
      level: 15,
      main: { stat, value: sMainValue(stat, 15) ?? 0 },
      substats: [],
      locked: false,
    }
  })
}

function wornSets(discs: Disc[]): { fourPieceSet?: string, twoPieceSet?: string } {
  const counts = new Map<string, number>()
  for (const disc of discs) counts.set(disc.setId, (counts.get(disc.setId) ?? 0) + 1)
  const sorted = [...counts].sort((a, b) => b[1] - a[1])
  const four = sorted.find(([, n]) => n >= 4)?.[0]
  const two = sorted.find(([id, n]) => n >= 2 && id !== four)?.[0]
  return { fourPieceSet: four, twoPieceSet: two }
}

const describeSets = (discs: Disc[]) => {
  const { fourPieceSet, twoPieceSet } = wornSets(discs)
  return [fourPieceSet && `4pc ${SETS[fourPieceSet]?.name ?? fourPieceSet}`, twoPieceSet && `2pc ${SETS[twoPieceSet]?.name ?? twoPieceSet}`]
    .filter(Boolean).join(' + ')
}

// ZZZ's Benchmarks page (shared/ui/BenchmarksView.tsx), after HSR's Benchmarks tab
export function ZzzBenchmarksPage() {
  const builds = useZzzStore((s) => s.builds)
  const discs = useZzzStore((s) => s.discs)
  const images = useZzzImages()
  const gameData = useZzzGameData()
  const roster = useMemo(() => zzzRoster(builds), [builds, gameData])
  const [picked, setPicked] = useState<string | null>(null)
  const agents = useMemo(() => Object.values(AGENTS).filter((agent) => agentHits(agent.id).length > 0), [gameData])
  const shown: AgentData | undefined = (picked ? AGENTS[picked] : undefined) ?? agents.find((a) => builds.some((b) => b.agentId === a.id)) ?? agents[0]
  const id = shown?.id ?? ''
  const scoring = useScoringSetup('zzz', id, zzzScoringDefaults(id), zzzDamageDefaults(id), (next, mates) => withSquadConditions(id, next, mates))
  const build = roster.find((b) => b.agentId === id)
  const agent = shown && agentAtBuild(shown, build)
  const metadata = agent ? zzzMetadata(agent) : undefined
  const worn = build ? Object.values(build.discIds).flatMap((discId) => discs.find((d) => d.id === discId) ?? []) : []

  const key = JSON.stringify([id, agent?.level, agent?.base, build, scoring.settings, worn.map((d) => d.id), metadata?.source, metadata?.simulation])
  const data = useMemoLater(id, (): BenchmarksData | undefined => {
    if (!agent || !metadata || !build) return undefined
    const own = worn.length === 6
    const pieces = own ? worn : plainDiscs(metadata)
    const refinement = build.wEngineRefinement ?? 1
    const engine = build.wEngineId ? `the saved W-Engine at level ${buildWEngineLevel(build)}` : 'no W-Engine'
    const level = `agent level ${agent.level}, Core Skill ${CORE_SKILL_NAMES[buildCoreSkill(build)]}`
    const setupFor = (list: Disc[]) =>
      zzzDamageSetup(agent, scoring.settings, { wEngineId: build.wEngineId ?? '', coreSkill: buildCoreSkill(build), refinement, ...wornSets(list) }, true, {
        builds: roster,
        discs,
      })
    const setup = setupFor(pieces)
    const input = {
      agent,
      wEngine: wEngineAtBuild(build),
      wEngineRefinement: refinement,
      coreSkillLevel: buildCoreSkill(build),
      conditions: scoring.settings.conditions,
      teamEffects: setup.combatEffects,
      discs: pieces,
    }
    const variants = zzzBenchmarkVariants(pieces, metadata)
    const inputs = zzzScoreInputs(input, setup.damageSetup, variants, setupFor)
    if (!inputs) return undefined
    const result = scored(inputs.input, ZZZ_SCORE_PARAMS, inputs.variants)
    if (!result) return undefined
    const { builds } = result
    const chosen = builds.variant !== undefined ? variants[builds.variant] : pieces
    return {
      builds,
      slots: chosen.map((d) => `Slot ${d.slot}`),
      sets: describeSets(chosen),
      basis: own
        ? `${agent.name}'s worn discs and ${engine} against the best of the listed (or usual) sets, the worn ones and the main stats, ${level}.`
        : `A plain build (nothing worn): six +15 S-rank discs, ${engine}, ${level}.`,
      ...(own
        ? {
          current: {
            damage: inputs.input.score({}),
            score: result.score,
            noWeapon: build.wEngineId ? undefined : 'W-Engine',
          },
        }
        : {}),
    }
  }, [key, roster, discs])

  return (
    <BenchmarksView
      description='The builds a DPS score compares with: no substats (0%), the benchmark (100%) and a perfect build (200%), for any agent with skill data. The squad and rotation are the Agents page scoring setup.'
      picker={agent && <ZzzAgentSelect label='Agent' images={images} value={agent.id} onChange={setPicked} />}
      mode={scoring.mode}
      onMode={scoring.setMode}
      metadata={metadata}
      team={scoring.settings.teammates.map((mateId) => AGENTS[mateId]?.name ?? mateId)}
      noTeamText={agent && scoring.settings.typicalSquad && typicalSquadText(agent)
        ? `none picked, typical squad buffs (${typicalSquadText(agent)}, our estimate)`
        : undefined}
      data={data.value}
      waiting={data.waiting}
      emptyText='No agent with skill data to benchmark yet.'
      statLabel={(stat) => stat}
      unit='rolls'
    />
  )
}
