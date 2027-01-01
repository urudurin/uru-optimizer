import { Switch } from '@mantine/core'
import {
  useMemoLater,
  useScoresLater,
} from 'lib/games/shared/scoreQueue'
import {
  CharacterScoringPanel,
  scoringTeammates,
  useScoringSetup,
} from 'lib/games/shared/ui/CharacterScoring'
import { combatRole } from 'lib/games/shared/ui/CombatStats'
import { TeamCards } from 'lib/games/shared/ui/optimizer/TeamCards'
import { TeammateOverrideCard } from 'lib/games/shared/ui/optimizer/TeammateOverrideCard'
import { ScoreAnalysisPanel } from 'lib/games/shared/ui/ScoreAnalysisPanel'
import {
  EnemyCard,
  KitEffectsCard,
  RotationCard,
} from 'lib/games/zzz/damage/DamageCards'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type {
  AgentData,
  WEngineData,
} from 'lib/games/zzz/data/dataTypes'
import type { ZzzImages } from 'lib/games/zzz/data/images'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { SETS } from 'lib/games/zzz/data/sets'
import { W_ENGINES } from 'lib/games/zzz/data/wEngines'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  withSquadConditions,
  zzzDamageDefaults,
  zzzDazeOf,
  zzzScoringDefaults,
} from 'lib/games/zzz/optimizer/damageSetup'
import {
  isSupportAgent,
  zzzBuildScore,
} from 'lib/games/zzz/optimizer/discWeights'
import {
  zzzCombatStats,
  zzzPageScore,
  zzzScoreAnalysis,
} from 'lib/games/zzz/optimizer/scoreAnalysis'
import { zzzSupportScore } from 'lib/games/zzz/optimizer/supportScore'
import { withStandardSquad } from 'lib/games/zzz/team/standardSquad'
import { zzzTeamEntries } from 'lib/games/zzz/team/teamEntries'
import { typicalSquadText } from 'lib/games/zzz/team/typicalSquad'
import type { Disc } from 'lib/games/zzz/types'
import { zzzOverrideMembers } from 'lib/games/zzz/ui/teammateOverrideMembers'
import type { ReactNode } from 'react'

// The ZZZ Agents page's DPS score (shared/ui/CharacterScoring.tsx): Default is the agent's metadata simulation (squadmates on
// standard builds, team/standardSquad.ts) or the
// kit with typical squad buffs (stat screen conditions), Custom their own scoring setup (zzz-scoring-overrides); the build's
// W-Engine and worn sets count.
export function ZzzScoring({ agent, wEngine, build, worn, roster, discs, images, fallback }: {
  // At the build's level and Core Skill (data/agentLevels.ts agentAtBuild)
  agent: AgentData,
  wEngine?: WEngineData,
  build: ImportedBuild,
  // Six worn discs; fewer shows the fallback
  worn: Disc[],
  // Every agent's build (state/roster.ts), for teammates
  roster: ImportedBuild[],
  discs: Disc[],
  images: ZzzImages,
  // Shown when there's no DPS score: the gear score
  fallback: ReactNode,
}) {
  const scoring = useScoringSetup(
    'zzz',
    agent.id,
    zzzScoringDefaults(agent.id),
    zzzDamageDefaults(agent.id),
    (next, mates) => withSquadConditions(agent.id, next, mates),
  )
  const later = useScoresLater()
  const { parts, simulation } = zzzMetadata(agent)
  if (worn.length < 6) return <>{fallback}</>

  const { settings, custom, edit } = scoring
  const page = later(build.id, () => ({
    ...zzzPageScore({ agent, wEngine, build }, worn, settings, { builds: roster, discs }),
    support: zzzSupportScore(build, worn),
  }))
  const { setup, input } = page.now
  const score = page.value?.score
  if (!score && !page.waiting) return <>{fallback}</>
  const gearScore = zzzBuildScore(build, worn)

  const teammateOptions = [...new Map(roster.filter((b) => b.agentId !== agent.id && AGENTS[b.agentId]).map((b) => [b.agentId, b.name]))]
    .map(([value, label]) => ({ value, label }))
  const nameOf = (id: string) => teammateOptions.find((o) => o.value === id)?.label ?? AGENTS[id]?.name ?? id

  const typical = typicalSquadText(agent)
  const squad = withStandardSquad(settings, { builds: roster, discs })

  return (
    <CharacterScoringPanel
      name={agent.name}
      score={score}
      waiting={page.waiting}
      gearRating={isSupportAgent(agent) && page.value ? { score: gearScore, label: 'Disc score' } : undefined}
      noWeapon={build.wEngineId ? undefined : { weapon: 'W-Engine', gear: gearScore, gearLabel: 'Disc score' }}
      supportRating={page.value?.support}
      combatStats={{
        role: combatRole({ support: isSupportAgent(agent), supportScore: page.value?.support, subDps: false }),
        ...zzzCombatStats(agent, input),
      }}
      scoring={scoring}
      slots={2}
      teammates={scoringTeammates(settings, zzzOverrideMembers(agent.id, settings.teammates, squad.builds, squad.discs), 'M', {
        mate: (id) => ({ name: nameOf(id), icon: images.agents[id]?.circle }),
        weapon: (id) => ({ name: W_ENGINES[id]?.name ?? id, icon: images.wEngines[id] }),
        set: (id) => ({ name: SETS[id]?.name ?? id, icon: images.sets[id] }),
      })}
      defaultText={(simulation?.teammates.length ?? 0) > 0
        ? 'Default: the recommended squad and rotation, with a standard build on each squadmate (Mindscape 0, level 60). Custom uses your own squadmates.'
        : typical
        ? `Default: no picked squad, but typical squad buffs (${typical}, our estimate).`
        : 'Default: the kit alone, no squad.'}
      setup={
        <>
          {typical && (
            <Switch
              w='100%'
              checked={custom.typicalSquad}
              disabled={custom.teammates.length > 0}
              onChange={(event) => edit({ typicalSquad: event.currentTarget.checked })}
              label={`Typical squad buffs: ${typical}`}
              description='Counted while no teammate is picked. Your own squad replaces them.'
            />
          )}
          <TeamCards
            name={agent.name}
            options={teammateOptions}
            teammates={custom.teammates}
            maxTeammates={2}
            entries={zzzTeamEntries(setup.teamResult.applied)}
            notice={setup.teamResult.missing.length > 0 ? `No stat screen for ${setup.teamResult.missing.join(', ')}: save a build for them first` : undefined}
            description='Their kits and 4-piece sets buff this agent. Teammates use the discs and W-Engine in their saved build.'
            emptyText='Pick teammates to see what they give.'
            footnote='Skill levels and Core Skill come from their saved build (12 and F when it has none), and so does Awakened Potential: set its level when you edit them.'
            onTeammates={(ids) => edit(withSquadConditions(agent.id, custom, ids))}
            onSetting={(key, value) => edit({ teamSettings: { ...custom.teamSettings, [key]: value } })}
          />
          <TeammateOverrideCard
            rankPrefix='M'
            weaponLabel='W-Engine'
            refinementPrefix='R'
            overrides={setup.team.overrides}
            onChange={(teammateOverrides) => edit({ teammateOverrides })}
            members={zzzOverrideMembers(agent.id, custom.teammates, roster, discs)}
          />
          <EnemyCard enemy={custom.enemy} debuffs={setup.teamResult.debuffs} teamElements={setup.teamElements} onChange={(enemy) => edit({ enemy })} />
          <RotationCard
            agentId={agent.id}
            element={agent.element}
            teamElements={setup.teamElements}
            scaling={agent.specialty === 'Rupture' ? 'Sheer Force' : agent.specialty === 'Armorer' ? 'DEF' : 'ATK'}
            levels={setup.levels}
            rotation={custom.rotation}
            damage={score?.damage}
            daze={zzzDazeOf(page.now.input, setup.daze.effects, custom.enemy.dazeBonus)}
            dazeRotation={setup.daze.rotation}
            enemy={custom.enemy}
            onEnemy={(enemy) => edit({ enemy })}
            onChange={(rotation) => edit({ rotation })}
          />
          <KitEffectsCard
            name={agent.name}
            agentId={agent.id}
            core={setup.levels.core}
            potential={setup.kit.potential}
            applied={setup.kit.applied}
            onSetting={(id, value) => edit({ combatSettings: { ...custom.combatSettings, [id]: value } })}
          />
        </>
      }
    />
  )
}

// The DPS Benchmark tab under the card: why the score is what it is (shared/ui/ScoreAnalysisPanel.tsx)
export function ZzzScoreAnalysis({ agent, wEngine, build, worn, roster, discs, images, children }: {
  agent: AgentData,
  wEngine?: WEngineData,
  build: ImportedBuild,
  worn: Disc[],
  roster: ImportedBuild[],
  discs: Disc[],
  images: ZzzImages,
  children?: ReactNode,
}) {
  const { settings } = useScoringSetup(
    'zzz',
    agent.id,
    zzzScoringDefaults(agent.id),
    zzzDamageDefaults(agent.id),
    (next, mates) => withSquadConditions(agent.id, next, mates),
  )
  // An imported presets file can change the main stats and sets too
  const { parts, simulation } = zzzMetadata(agent)
  const settingsKey = JSON.stringify([settings, parts, simulation])
  const wornKey = worn.map((disc) => disc.id).join()
  const analysis = useMemoLater(
    build.id,
    () => (worn.length >= 6 && build.wEngineId ? zzzScoreAnalysis({ agent, wEngine, build }, worn, settings, { builds: roster, discs }) : undefined),
    [agent, wEngine?.id, build, wornKey, settingsKey, roster, discs],
  )
  return (
    <ScoreAnalysisPanel
      analysis={analysis.value}
      waiting={analysis.waiting}
      noWeapon={build.wEngineId ? undefined : 'W-Engine'}
      statLabel={(stat) => stat}
      slotLabel={(slot) => `Slot ${slot}`}
      setName={(setId) => SETS[setId]?.name ?? setId}
      setIcon={(setId) => images.sets[setId]}
    >
      {children}
    </ScoreAnalysisPanel>
  )
}
