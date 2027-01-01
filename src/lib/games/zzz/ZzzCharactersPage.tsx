import {
  Accordion,
  Badge,
  Button,
  Group,
  SegmentedControl,
  Select,
  Stack,
  Switch,
  Table,
  Text,
} from '@mantine/core'
import { useBuildWeightsVersion } from 'lib/games/shared/buildWeights'
import {
  orderByPriority,
  usePriority,
} from 'lib/games/shared/characterPriority'
import { formatNumber } from 'lib/games/shared/format'
import { countSets } from 'lib/games/shared/scoreAnalysis'
import {
  CharacterBuildRating,
  type CharacterKind,
  CharacterKindMenu,
} from 'lib/games/shared/ui/CharacterKind'
import {
  Notices,
} from 'lib/games/shared/ui/GameLayout'
import { ScoreArea } from 'lib/games/shared/ui/ScoreArea'
import {
  RosterLayout,
  ShowcaseCard,
  StatList,
  sumRolls,
} from 'lib/games/shared/ui/Showcase'
import { useTeamCard } from 'lib/games/shared/ui/teamCard'
import { buildCoreSkill } from 'lib/games/zzz/data/agentLevels'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type {
  ActiveConditions,
  Condition,
} from 'lib/games/zzz/data/dataTypes'
import { useZzzGameData } from 'lib/games/zzz/data/enkaGameData'
import {
  useZzzImages,
  type ZzzImages,
} from 'lib/games/zzz/data/images'
import { SETS } from 'lib/games/zzz/data/sets'
import {
  buildWEngineLevel,
  wEngineAtBuild,
} from 'lib/games/zzz/data/wEngineLevels'
import { W_ENGINES } from 'lib/games/zzz/data/wEngines'
import { SUBSTAT_STATS } from 'lib/games/zzz/discStats'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import { conditionsFor } from 'lib/games/zzz/optimizer/damageSetup'
import {
  isSupportAgent,
  zzzBuildScore,
} from 'lib/games/zzz/optimizer/discWeights'
import { zzzSupportScore } from 'lib/games/zzz/optimizer/supportScore'
import { defaultZzzBuild } from 'lib/games/zzz/state/roster'
import { zzzRoster } from 'lib/games/zzz/state/roster'
import { useZzzStore } from 'lib/games/zzz/state/zzzStore'
import {
  CONDITION_LABELS,
  CORE_SKILL_OPTIONS,
} from 'lib/games/zzz/statLabels'
import {
  computeStats,
  conditionsUsed,
  gearEffects,
  statScreenConditions,
  toDisplayStats,
} from 'lib/games/zzz/stats/computeStats'
import {
  BATTERY_PER_RUN,
  discEstimate,
} from 'lib/games/zzz/stats/discFarming'
import {
  defaultDiscWeights,
  discPotential,
  scoreDisc,
  zzzDiscWeights,
} from 'lib/games/zzz/stats/discScore'
import { resolveBuild } from 'lib/games/zzz/stats/resolveBuild'
import type { Disc } from 'lib/games/zzz/types'
import {
  AgentForm,
} from 'lib/games/zzz/ui/AgentForm'
import { zzzStatRows } from 'lib/games/zzz/ui/agentStats'
import {
  DiscCard,
  elementColor,
} from 'lib/games/zzz/ui/DiscCard'
import {
  ZzzScoreAnalysis,
  ZzzScoring,
} from 'lib/games/zzz/ui/ZzzScoring'
import {
  type ReactNode,
  useMemo,
  useState,
} from 'react'

// The Agents page, after HSR's Characters page: a roster of art banners with search and filters, and one showcase card
// with the agent's art, W-Engine, stat screen and discs (shared/ui/Showcase.tsx). The roster lists every agent Enka
// knows (or every agent with stat data until Enka loads); ones not in the save are dimmed, and those with stat data can
// be added by hand (Mindscape, W-Engine). Art comes from Enka (data/images.ts); without it the page shows initials.

type Preset = 'screen' | 'combat' | 'custom'

// shown: the conditions this build's kit and gear use, the only ones with a switch
function presetOf(conditions: ActiveConditions, combat: ActiveConditions, shown: Condition[]): Preset {
  const same = (a: ActiveConditions) => shown.every((key) => a[key] === conditions[key])
  return same(statScreenConditions()) ? 'screen' : same(combat) ? 'combat' : 'custom'
}

// One roster entry per agent, with every saved build of theirs. Agents with stat data but no saved build get a default
// one (state/roster.ts), like HSR where every character is available; agents without stat data have none
type RosterAgent = { agentId: string, name: string, element: string, specialty: string, builds: ImportedBuild[] }

export function ZzzCharactersPage() {
  const builds = useZzzStore((s) => s.builds)
  const images = useZzzImages()
  // Every agent and W-Engine, once Enka's data has loaded (data/enkaGameData.ts)
  const gameData = useZzzGameData()
  const [agentId, setAgentId] = useState<string | null>(null)

  // Saved agents first, then everyone else by name
  // Saved ones in priority order (shared/characterPriority.ts)
  const rankOrder = usePriority('zzz')
  const roster = useMemo(() => {
    const byAgent = new Map<string, RosterAgent>()
    for (const build of builds) {
      const entry = byAgent.get(build.agentId) ?? { agentId: build.agentId, name: build.name, element: build.element, specialty: build.specialty, builds: [] }
      entry.builds.push(build)
      byAgent.set(build.agentId, entry)
    }
    const known: RosterAgent[] = [
      ...Object.entries(images.agentInfo).map(([id, info]) => ({ agentId: id, ...info, builds: [] })),
      ...Object.values(AGENTS).map((agent) => ({ agentId: agent.id, name: agent.name, element: agent.element, specialty: agent.specialty, builds: [] })),
    ]
    const others = new Map<string, RosterAgent>()
    for (const agent of known) {
      if (byAgent.has(agent.agentId) || others.has(agent.agentId)) continue
      const data = AGENTS[agent.agentId]
      others.set(agent.agentId, data ? { ...agent, builds: [defaultZzzBuild(data)] } : agent)
    }
    return [
      ...orderByPriority([...byAgent.keys()], rankOrder).map((id) => byAgent.get(id)!),
      ...[...others.values()].sort((a, b) => a.name.localeCompare(b.name)),
    ]
  }, [builds, images, gameData, rankOrder])

  const entry = roster.find((a) => a.agentId === agentId) ?? roster[0]

  return (
    <Stack gap='lg'>
      <RosterLayout
        active={entry?.agentId}
        onPick={setAgentId}
        groupColor={elementColor}
        entries={roster.map((agent) => {
          const first = agent.builds[0]
          const engine = first?.wEngineId ? W_ENGINES[first.wEngineId] : undefined
          const meta = !first || !AGENTS[agent.agentId]
            ? `${agent.specialty} · no stat data yet`
            : `${agent.specialty} · ${engine ? `${engine.name} R${first.wEngineRefinement}` : 'No W-Engine'}`
          return {
            key: agent.agentId,
            name: agent.name,
            meta,
            group: agent.element,
            subgroup: agent.specialty,
            portrait: images.agents[agent.agentId]?.portrait,
            circle: images.agents[agent.agentId]?.circle,
            // Agents without stat data can't be used yet
            dimmed: !AGENTS[agent.agentId],
          }
        })}
      >
        {entry && (AGENTS[entry.agentId] && entry.builds.length > 0
          ? <SavedAgent key={entry.agentId} entry={entry} images={images} />
          : <NoDataAgent key={entry.agentId} entry={entry} images={images} />)}
      </RosterLayout>
    </Stack>
  )
}

// The Character menu's game parts (shared/ui/CharacterKind.tsx); owners are builds, an agent can have several
// Outside components: every build in the save, for the squad in a scoring setup
function currentRoster() {
  const { builds, discs } = useZzzStore.getState()
  return { builds: zzzRoster(builds), discs }
}
const wornNow = (build: ImportedBuild) => ZZZ_CHARACTER_KIND.wornBy(build, new Map(useZzzStore.getState().discs.map((disc) => [disc.id, disc])))

export const ZZZ_CHARACTER_KIND: CharacterKind<ImportedBuild, Disc> = {
  game: 'zzz',
  gearNoun: 'discs',
  ownerId: (build) => build.id,
  characterId: (build) => build.agentId,
  ownerLabel: (build) => build.name,
  wornBy: (build, byId) => Object.values(build.discIds).flatMap((id) => (id ? byId.get(id) ?? [] : [])),
  setNameOf: (disc) => disc.setName,
  buildScore: (build, worn) => zzzBuildScore(build, worn),
  isSupport: (build) => AGENTS[build.agentId] !== undefined && isSupportAgent(AGENTS[build.agentId]),
  supportScore: zzzSupportScore,
  emptySlots: (_, worn) => [1, 2, 3, 4, 5, 6].filter((slot) => !worn.some((disc) => disc.slot === slot)).map((slot) => `slot ${slot}`),
  buildScoreLabel: 'Disc score',
  weaponNoun: 'W-Engine',
  hasWeapon: (build) => Boolean(build.wEngineId),
  scoring: (build) => ({
    stats: SUBSTAT_STATS.map((stat) => ({ value: stat, label: stat })),
    current: AGENTS[build.agentId] ? zzzDiscWeights(AGENTS[build.agentId]) : {},
    defaults: AGENTS[build.agentId] ? defaultDiscWeights(AGENTS[build.agentId]) : {},
  }),
  switchGear: (a, b) => useZzzStore.getState().switchGear(a, b),
  unequipOwner: (id) => useZzzStore.getState().unequipOwner(id),
  deleteOwner: (id) => useZzzStore.getState().deleteOwner(id),
  equip: (build, pieces) => useZzzStore.getState().equip(AGENTS[build.agentId], { id: build.wEngineId ?? '', refinement: build.wEngineRefinement }, pieces),
}

// Also a member's card on the Team Showcase tab (shared/ui/teamCard.ts)
export function SavedAgent({ entry, images }: { entry: RosterAgent, images: ZzzImages }) {
  const discs = useZzzStore((s) => s.discs)
  const saveBuild = useZzzStore((s) => s.saveBuild)
  const [buildIndex, setBuildIndex] = useState(0)
  // Trying another Core Skill than the build's, not saved
  const [coreSkill, setCoreSkill] = useState<number>()
  const gameData = useZzzGameData()
  const [conditions, setConditions] = useState<ActiveConditions>(statScreenConditions())
  // What the agent can do alone; a Veil and Freeze stay their own switches
  const inCombat = { ...conditionsFor([entry.agentId]), inEtherVeil: false, veilTriggered: false, freezeOrShatter: false }
  const [editing, setEditing] = useState(false)
  const inTeam = useTeamCard() !== null
  // The Character menu (after HSR's), on the build shown: other saved builds to switch with, and saved builds
  const allBuilds = useZzzStore((s) => s.builds)
  // Every agent's build, for the DPS score's squad. gameData: most teammates' stats arrive after the first render, and the
  // DPS Benchmark tab is worked out again when this changes
  const roster = useMemo(() => zzzRoster(allBuilds), [allBuilds, gameData])
  const discById = useMemo(() => new Map(discs.map((disc) => [disc.id, disc])), [discs])
  // Re-render when the scoring weights or the DPS score's setup change
  useBuildWeightsVersion('zzz')

  const savedBuild = entry.builds[Math.min(buildIndex, entry.builds.length - 1)]
  const build = useMemo(() => (coreSkill === undefined ? savedBuild : { ...savedBuild, coreSkillLevel: coreSkill }), [savedBuild, coreSkill])
  const resolved = useMemo(() => resolveBuild(build, discs), [build, discs, gameData])
  const computed = useMemo(
    () => (resolved.ok ? computeStats({ ...resolved.build, conditions }) : undefined),
    [resolved, conditions],
  )

  const agent = resolved.ok ? resolved.build.agent : undefined
  const wEngine = wEngineAtBuild(build)
  const art = images.agents[entry.agentId]
  const display = computed ? toDisplayStats(computed.stats) : undefined
  const notes = [...(resolved.ok ? resolved.notes : []), ...(computed?.warnings ?? [])]
  const worn = resolved.ok ? resolved.build.discs : []
  // Only what this kit, W-Engine and worn sets use gets a switch
  const shown = resolved.ok ? conditionsUsed(resolved.build.agent, gearEffects(resolved.build, countSets(worn))) : []
  const screen = statScreenConditions()
  // In combat would only repeat a lone switch, unless it's the one for being on the field, which it replaces
  const presets = shown.some((condition) => inCombat[condition] !== screen[condition]) && (shown.length > 1 || shown[0] === 'onField')
  // What each substat is worth to this agent, see stats/discScore.ts
  const discWeights = agent ? zzzDiscWeights(agent) : {}

  const form = editing && (
    <AgentForm
      initial={savedBuild}
      images={images}
      submitLabel='Save'
      onSubmit={(changed) => {
        saveBuild(changed)
        setCoreSkill(undefined)
        setEditing(false)
      }}
      onCancel={() => setEditing(false)}
    />
  )

  return (
    <>
      {!resolved.ok && (
        <>
          <Notices messages={[resolved.reason]} />
          {form || <Button size='xs' variant='light' w='fit-content' onClick={() => setEditing(true)}>Edit build</Button>}
        </>
      )}

      {agent && display && (
        <ShowcaseCard
          sidePanel
          heading={{ rank: images.agentInfo[entry.agentId]?.rank }}
          colorKey={`zzz:${entry.agentId}`}
          breakdown={{
            pieces: worn.map((d) => ({
              key: d.id,
              label: `Slot ${d.slot} · ${d.setName}`,
              score: scoreDisc(d, discWeights, agent),
              potential: discPotential(d, discWeights),
              substats: d.substats.map((s) => ({ label: s.stat, rolls: s.rolls, weight: discWeights[s.stat] ?? 0 })),
              farming: farmingLine(d, discWeights),
            })),
            rolls: sumRolls(worn.flatMap((d) => d.substats.map((s) => ({ stat: s.stat, rolls: s.rolls, total: s.rolls }))), (stat) => stat, discWeights),
            sets: countSets(worn, 4).map(({ id, count }) => ({ id, count, name: SETS[id]?.name ?? id, icon: images.sets[id] })),
            support: isSupportAgent(agent),
            rollUnit: 'rolls',
            farmingNote: FARMING_NOTE,
            ...(agent
              ? {
                benchmark: (pieces: ReactNode) => (
                  <ZzzScoreAnalysis agent={agent} wEngine={wEngine} build={build} worn={worn} roster={roster} discs={discs} images={images}>
                    {pieces}
                  </ZzzScoreAnalysis>
                ),
              }
              : {}),
          }}
          name={agent.name}
          accent={art?.accent}
          portrait={art?.portrait}
          weapon={wEngine
            && {
              image: images.wEngines[wEngine.id],
              name: wEngine.name,
              meta: `${wEngine.rarity}-rank · Lv ${buildWEngineLevel(build)} · R${build.wEngineRefinement}`,
            }}
          info={
            <>
              <div>
                <Group justify='space-between' wrap='nowrap'>
                  <Text size='xl' fw={700}>{agent.name}</Text>
                  {!editing && (
                    <CharacterKindMenu
                      kind={ZZZ_CHARACTER_KIND}
                      owner={savedBuild}
                      name={agent.name}
                      owners={allBuilds}
                      gearById={discById}
                      onEdit={() => setEditing(true)}
                    />
                  )}
                </Group>
                <Group gap={6} mt={4}>
                  <Badge size='sm' variant='light' color={elementColor(agent.element)}>{agent.element}</Badge>
                  <Badge size='sm' variant='light' color='gray'>{agent.specialty}</Badge>
                  <Text size='xs' c='dimmed'>{`Lv ${agent.level} · M${build.mindscapeLevel}${build.potential ? ` · Potential ${build.potential}` : ''}`}</Text>
                </Group>
              </div>
              {form}
              {!inTeam && (
                <Select
                  size='xs'
                  allowDeselect={false}
                  value={String(buildCoreSkill(build))}
                  onChange={(value) => setCoreSkill(Number(value ?? 6))}
                  data={CORE_SKILL_OPTIONS}
                />
              )}
              {entry.builds.length > 1 && (
                <Select
                  size='xs'
                  allowDeselect={false}
                  value={String(Math.min(buildIndex, entry.builds.length - 1))}
                  onChange={(value) => {
                    setBuildIndex(Number(value ?? 0))
                    setCoreSkill(undefined)
                  }}
                  data={entry.builds.map((b, i) => ({
                    value: String(i),
                    label: `Build ${i + 1}: ${b.wEngineId ? W_ENGINES[b.wEngineId]?.name ?? 'W-Engine' : 'No W-Engine'}`,
                  }))}
                />
              )}

              <StatList rows={zzzStatRows(display, agent)} />
              <ScoreArea>
                <ZzzScoring
                  agent={agent}
                  wEngine={wEngine}
                  build={build}
                  worn={worn}
                  roster={roster}
                  discs={discs}
                  images={images}
                  fallback={<CharacterBuildRating kind={ZZZ_CHARACTER_KIND} owner={build} worn={worn} />}
                />
              </ScoreArea>

              {!inTeam && shown.length > 0 && (
                <>
                  {presets && (
                    <SegmentedControl
                      size='xs'
                      // The column would squash it to a line
                      style={{ flexShrink: 0 }}
                      value={presetOf(conditions, inCombat, shown)}
                      onChange={(value) => {
                        if (value === 'screen') setConditions(statScreenConditions())
                        if (value === 'combat') setConditions(inCombat)
                      }}
                      data={[
                        { value: 'screen', label: 'Stat screen' },
                        { value: 'combat', label: 'In combat' },
                        { value: 'custom', label: 'Custom', disabled: true },
                      ]}
                    />
                  )}
                  {/* Switches, not chips: their labels wrap, so long ones stay inside the column */}
                  <Stack gap={6}>
                    {shown.filter((condition) => condition !== 'onField' || shown.length > 1).map((condition) => (
                      <Switch
                        key={condition}
                        size='xs'
                        label={CONDITION_LABELS[condition]}
                        checked={conditions[condition]}
                        onChange={(event) => {
                          const checked = event.currentTarget.checked
                          setConditions((prev) => ({ ...prev, [condition]: checked }))
                        }}
                      />
                    ))}
                  </Stack>
                </>
              )}
            </>
          }
          gear={worn.length > 0
            ? worn.map((disc) => <DiscCard key={disc.id} disc={disc} icon={images.sets[disc.setId]} score={scoreDisc(disc, discWeights, agent)} />)
            : <Text size='sm' c='dimmed'>No discs equipped. Pick some on the Optimizer page and equip them.</Text>}
        />
      )}

      {!inTeam && <Notices messages={notes} />}

      {computed && !inTeam && (
        <Accordion variant='separated' radius='md'>
          <Accordion.Item value='breakdown'>
            <Accordion.Control>
              <Text size='sm' fw={600}>Where the numbers come from</Text>
              <Text size='xs' c='dimmed'>{`${computed.contributions.length} bonuses from discs, sets, W-Engine and Core Skill`}</Text>
            </Accordion.Control>
            <Accordion.Panel>
              <Table.ScrollContainer minWidth={480}>
                <Table striped verticalSpacing={4}>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Source</Table.Th>
                      <Table.Th>Stat</Table.Th>
                      <Table.Th ta='right'>Value</Table.Th>
                      <Table.Th>Only when</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {computed.contributions.map((c, i) => (
                      <Table.Tr key={i}>
                        <Table.Td>{c.source}</Table.Td>
                        <Table.Td>{c.stat}</Table.Td>
                        <Table.Td ta='right'>{c.value}</Table.Td>
                        <Table.Td c='dimmed'>{c.condition ? CONDITION_LABELS[c.condition] : ''}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            </Accordion.Panel>
          </Accordion.Item>
        </Accordion>
      )}
    </>
  )
}

// An agent this site has no stat data for yet, saved or not
function NoDataAgent({ entry, images }: { entry: RosterAgent, images: ZzzImages }) {
  const art = images.agents[entry.agentId]
  return (
    <ShowcaseCard
      sidePanel
      heading={{ rank: images.agentInfo[entry.agentId]?.rank }}
      colorKey={`zzz:${entry.agentId}`}
      name={entry.name}
      accent={art?.accent}
      portrait={art?.portrait}
      info={
        <>
          <AgentHeading entry={entry} status='No stat data yet' />
          <Text size='sm' c='dimmed'>
            {`No stat data for ${entry.name}: it comes from Enka.Network's game data, which hasn't loaded (or doesn't have them yet).`}
          </Text>
        </>
      }
      gear={null}
    />
  )
}

function AgentHeading({ entry, status }: { entry: RosterAgent, status: string }) {
  return (
    <div>
      <Text size='xl' fw={700}>{entry.name}</Text>
      <Group gap={6} mt={4}>
        <Badge size='sm' variant='light' color={elementColor(entry.element)}>{entry.element}</Badge>
        <Badge size='sm' variant='light' color='gray'>{entry.specialty}</Badge>
        <Text size='xs' c='dimmed'>{status}</Text>
      </Group>
    </div>
  )
}

const FARMING_NOTE = 'To beat (est.): our best estimate, not fully researched. The average time to farm the same set, slot and '
  + 'main stat with more weighted rolls, spending all 240 daily battery on its Routine Cleanup at level 60. ZZZ\'s real odds '
  + 'aren\'t published, so this assumes 2 S-rank discs per run and that every main stat and substat is equally likely. Discs '
  + 'you craft are not counted, and more weighted rolls is not always more damage.'

function farmingLine(disc: Disc, weights: Record<string, number>): { label: string, value: string } | undefined {
  const estimate = discEstimate(disc, weights)
  if (!estimate) return undefined
  const label = 'To beat (est.)'
  if (estimate.kind === 'best') return { label, value: 'Already the best possible' }
  const days = Math.max(1, Math.round(estimate.days))
  const battery = Math.ceil(estimate.battery / BATTERY_PER_RUN) * BATTERY_PER_RUN
  return { label, value: `~${formatNumber(days)} ${days === 1 ? 'day' : 'days'} · ${formatNumber(battery)} battery` }
}
