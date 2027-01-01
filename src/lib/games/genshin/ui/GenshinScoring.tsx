import { hasTalentData } from 'lib/games/genshin/damage/damage'
import {
  EffectsCard,
  EnemyCard,
  RotationCard,
} from 'lib/games/genshin/damage/DamageCards'
import type { GenshinImages } from 'lib/games/genshin/data/images'
import {
  genshinMetadata,
  isSubDps,
  ratedAsSupport,
} from 'lib/games/genshin/data/metadata'
import { GenshinTeamCards } from 'lib/games/genshin/GenshinTeamCards'
import { nameFromGoodKey } from 'lib/games/genshin/goodKeys'
import {
  genshinDamageDefaults,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import {
  genshinCombatStats,
  genshinPageScore,
  genshinScoreAnalysis,
} from 'lib/games/genshin/optimizer/scoreAnalysis'
import { genshinSupportScore } from 'lib/games/genshin/optimizer/supportScore'
import {
  genshinArtifactWeights,
  genshinBuildScore,
} from 'lib/games/genshin/stats/artifactScore'
import { withStandardTeam } from 'lib/games/genshin/team/standardTeammates'
import {
  type GenshinStatKey,
  statLabel,
} from 'lib/games/genshin/types'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import { genshinOverrideMembers } from 'lib/games/genshin/ui/teammateOverrideMembers'
import {
  useMemoLater,
  useScoresLater,
} from 'lib/games/shared/scoreQueue'
import { fourPieceSetsOf } from 'lib/games/shared/teammateOverrides'
import {
  CharacterScoringPanel,
  scoringTeammates,
  useScoringSetup,
} from 'lib/games/shared/ui/CharacterScoring'
import { combatRole } from 'lib/games/shared/ui/CombatStats'
import { TeammateOverrideCard } from 'lib/games/shared/ui/optimizer/TeammateOverrideCard'
import { ScoreAnalysisPanel } from 'lib/games/shared/ui/ScoreAnalysisPanel'
import type { ReactNode } from 'react'

// The Genshin Characters page's DPS score (shared/ui/CharacterScoring.tsx): Default is the character's metadata
// simulation or the kit alone, Custom their own scoring setup (genshin-scoring-overrides); the worn 4-piece counts in
// combat.
export function GenshinScoring({ character, worn, roster, artifacts, images, fallback }: {
  character: GenshinCharacter,
  // Five worn artifacts; fewer shows the fallback
  worn: Artifact[],
  // Every character (state/roster.ts), for teammates
  roster: GenshinCharacter[],
  artifacts: Artifact[],
  images: GenshinImages,
  // Shown when there's no DPS score (no talent data, not a full set): the gear score
  fallback: ReactNode,
}) {
  const scoring = useScoringSetup(
    'genshin',
    character.id,
    genshinScoringDefaults(character.id, character.constellation),
    genshinDamageDefaults(character.id, character.constellation),
  )
  const later = useScoresLater()
  const { parts, simulation } = genshinMetadata(character.id)
  if (!hasTalentData(character.id) || worn.length < 5) return <>{fallback}</>

  const { settings, custom, edit } = scoring
  const fourPieceSet = fourPieceSetsOf(worn.map((a) => a.setId))[0]
  const page = later(character.id, () => {
    const own = genshinPageScore(character, worn, settings, { characters: roster, artifacts })
    return { ...own, support: genshinSupportScore(character, worn, settings, own.setup.teamResult.members) }
  })
  const { setup } = page.now
  const score = page.value?.score
  if (!score && !page.waiting) return <>{fallback}</>

  const gearScore = genshinBuildScore(character, worn, genshinArtifactWeights(character))
  const iconOf = (id: string) => images.characters[id.startsWith('Traveler') ? 'Traveler' : id]?.icon ?? images.characters[id]?.icon

  return (
    <CharacterScoringPanel
      name={character.name}
      score={score}
      waiting={page.waiting}
      gearRating={ratedAsSupport(character.id, settings.onField) && page.value ? { score: gearScore, label: 'Artifact score' } : undefined}
      noWeapon={character.weapon ? undefined : { weapon: 'weapon', gear: gearScore, gearLabel: 'Artifact score' }}
      supportRating={page.value?.support}
      combatStats={{
        role: combatRole({
          support: ratedAsSupport(character.id, settings.onField),
          supportScore: page.value?.support,
          subDps: isSubDps(character.id, settings.onField, settings.teammates),
        }),
        ...genshinCombatStats(character, worn, setup),
      }}
      scoring={scoring}
      slots={3}
      teammates={scoringTeammates(
        settings,
        genshinOverrideMembers(character.id, settings.teammates, {
          ...withStandardTeam(settings, { characters: roster, artifacts }, character.id),
          images,
          setName: nameFromGoodKey,
        }),
        'C',
        {
          mate: (id) => ({ name: roster.find((c) => c.id === id)?.name ?? id, icon: iconOf(id) }),
          weapon: (id) => ({ name: images.weaponInfo[id]?.name ?? nameFromGoodKey(id), icon: images.weapons[id] }),
          set: (id) => ({ name: nameFromGoodKey(id), icon: images.artifacts[id]?.flower }),
        },
      )}
      defaultText={(simulation?.teammates.length ?? 0) > 0
        ? 'Default: the recommended team and rotation, with a standard build on each teammate (C0, level 90). Custom uses your own teammates.'
        : 'Default: the kit alone, no team.'}
      setup={
        <>
          <GenshinTeamCards
            character={character}
            characters={roster}
            team={setup.team}
            result={setup.teamResult}
            onTeammates={(ids) => edit({ teammates: ids })}
            onField={(value) => edit({ onField: value })}
            onSetting={(key, value) => edit({ teamSettings: { ...custom.teamSettings, [key]: value } })}
          />
          <TeammateOverrideCard
            rankPrefix='C'
            weaponLabel='weapon'
            refinementPrefix='R'
            overrides={setup.team.overrides}
            onChange={(teammateOverrides) => edit({ teammateOverrides })}
            members={genshinOverrideMembers(character.id, custom.teammates, { characters: roster, artifacts, images, setName: nameFromGoodKey })}
          />
          <EnemyCard enemy={custom.enemy} debuffs={setup.damageSetup.debuffs} onChange={(enemy) => edit({ enemy })} />
          <RotationCard
            character={character}
            teammates={custom.teammates}
            onField={custom.onField}
            rotation={custom.rotation}
            talents={setup.talents}
            team={setup.reactionsInTeam}
            teamElements={setup.teamResult.members.flatMap((member) => member.element ?? [])}
            members={setup.teamResult.members}
            damage={score?.damage}
            onChange={(rotation) => edit({ rotation })}
            onMode={(mode, rotation) => edit({ rotation, onField: mode.onField, combatSettings: { ...custom.combatSettings, ...mode.combatSettings } })}
          />
          <EffectsCard
            name={character.name}
            fourPieceSet={fourPieceSet ? worn.find((a) => a.setId === fourPieceSet)?.setName ?? fourPieceSet : undefined}
            applied={setup.resolvedCombat.applied}
            onSetting={(id, value) => edit({ combatSettings: { ...custom.combatSettings, [id]: value } })}
          />
        </>
      }
    />
  )
}

// The DPS Benchmark tab under the card: why the score is what it is (shared/ui/ScoreAnalysisPanel.tsx)
export function GenshinScoreAnalysis({ character, worn, roster, artifacts, images, children }: {
  character: GenshinCharacter,
  worn: Artifact[],
  roster: GenshinCharacter[],
  artifacts: Artifact[],
  images: GenshinImages,
  children?: ReactNode,
}) {
  const { settings } = useScoringSetup(
    'genshin',
    character.id,
    genshinScoringDefaults(character.id, character.constellation),
    genshinDamageDefaults(character.id, character.constellation),
  )
  // An imported presets file can change the main stats and sets too
  const { parts, simulation } = genshinMetadata(character.id)
  const settingsKey = JSON.stringify([settings, parts, simulation])
  const wornKey = worn.map((artifact) => artifact.id).join()
  const analysis = useMemoLater(
    character.id,
    () =>
      hasTalentData(character.id) && worn.length >= 5 && character.weapon
        ? genshinScoreAnalysis(character, worn, settings, { characters: roster, artifacts }, images)
        : undefined,
    [character, wornKey, settingsKey, roster, artifacts, images],
  )
  return (
    <ScoreAnalysisPanel
      analysis={analysis.value}
      waiting={analysis.waiting}
      noWeapon={character.weapon ? undefined : 'weapon'}
      statLabel={(stat) => statLabel(stat as GenshinStatKey)}
      slotLabel={(slot) => `${slot[0].toUpperCase()}${slot.slice(1)}`}
      setName={nameFromGoodKey}
      setIcon={(setId) => images.artifacts[setId]?.flower}
    >
      {children}
    </ScoreAnalysisPanel>
  )
}
