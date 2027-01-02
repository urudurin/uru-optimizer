import {
  useMemoLater,
  useScoresLater,
} from 'lib/games/shared/scoreQueue'
import { keepOverridesFor } from 'lib/games/shared/teammateOverrides'
import {
  CharacterScoringPanel,
  scoringTeammates,
  useScoringSetup,
} from 'lib/games/shared/ui/CharacterScoring'
import { combatRole } from 'lib/games/shared/ui/CombatStats'
import { TeamCards } from 'lib/games/shared/ui/optimizer/TeamCards'
import { TeammateOverrideCard } from 'lib/games/shared/ui/optimizer/TeammateOverrideCard'
import { ScoreAnalysisPanel } from 'lib/games/shared/ui/ScoreAnalysisPanel'
import { hasSkillData } from 'lib/games/wuwa/damage/damage'
import {
  EnemyCard,
  KitEffectsCard,
  RotationCard,
} from 'lib/games/wuwa/damage/DamageCards'
import {
  SONATA_SETS,
  WEAPONS,
} from 'lib/games/wuwa/data/gameData'
import { characterName } from 'lib/games/wuwa/data/gameData'
import type { WuwaImages } from 'lib/games/wuwa/data/images'
import { isSubDps } from 'lib/games/wuwa/data/recommendations'
import { isSupport } from 'lib/games/wuwa/data/statPriorities'
import {
  wuwaDamageDefaults,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { wuwaMetadataFor } from 'lib/games/wuwa/optimizer/metadataFor'
import {
  wuwaCombatStats,
  wuwaPageScore,
  wuwaScoreAnalysis,
} from 'lib/games/wuwa/optimizer/scoreAnalysis'
import { wuwaSupportScore } from 'lib/games/wuwa/optimizer/supportScore'
import {
  wuwaBuildScore,
  wuwaEchoWeights,
} from 'lib/games/wuwa/stats/echoScore'
import { withStandardTeam } from 'lib/games/wuwa/team/standardTeammates'
import { wuwaTeamEntries } from 'lib/games/wuwa/team/teamEntries'
import {
  type StatKey,
  statLabel,
} from 'lib/games/wuwa/types'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import { wuwaOverrideMembers } from 'lib/games/wuwa/ui/teammateOverrideMembers'
import type { ReactNode } from 'react'

// The WuWa Resonators page's DPS score (shared/ui/CharacterScoring.tsx): Default is the Resonator's metadata
// simulation (teammates on
// standard builds, team/standardTeammates.ts) or the kit alone, Custom their own scoring setup (wuwa-scoring-overrides); the worn main echo and complete
// Sonata sets count.
export function WuwaScoring({ character, worn, roster, echoes, images, fallback }: {
  character: CharacterState,
  // The worn echoes; none shows the fallback
  worn: Echo[],
  // Every Resonator (state/roster.ts), for teammates
  roster: CharacterState[],
  echoes: Echo[],
  // For the teammates and their gear
  images: WuwaImages,
  // Shown when there's no DPS score: the gear score
  fallback: ReactNode,
}) {
  const scoring = useScoringSetup('wuwa', character.charId, wuwaScoringDefaults(character.charId), wuwaDamageDefaults(character.charId))
  const later = useScoresLater()
  const { parts, simulation } = wuwaMetadataFor(character.charId, scoring.settings, { characters: roster, echoes })
  if (!hasSkillData(character.charId) || worn.length === 0) return <>{fallback}</>

  const { settings, custom, edit } = scoring
  const page = later(character.charId, () => ({
    ...wuwaPageScore(character, worn, settings, { characters: roster, echoes }),
    support: wuwaSupportScore(character, worn),
  }))
  const { setup, bonusFor } = page.now
  const score = page.value?.score
  if (!score && !page.waiting) return <>{fallback}</>

  const name = characterName(character.charId)
  const team = withStandardTeam(settings, { characters: roster, echoes }, character.charId)
  const gearScore = wuwaBuildScore(character, worn, wuwaEchoWeights(character))
  const teammateOptions = roster.filter((c) => c.charId !== character.charId).map((c) => ({ value: c.charId, label: characterName(c.charId) }))

  return (
    <CharacterScoringPanel
      name={name}
      score={score}
      waiting={page.waiting}
      gearRating={isSupport(character.charId) && page.value ? { score: gearScore, label: 'Echo score' } : undefined}
      noWeapon={character.weaponId === undefined ? { weapon: 'weapon', gear: gearScore, gearLabel: 'Echo score' } : undefined}
      supportRating={page.value?.support}
      combatStats={{
        role: combatRole({ support: isSupport(character.charId), supportScore: page.value?.support, subDps: isSubDps(character.charId) }),
        ...wuwaCombatStats(character, worn, bonusFor(worn)),
      }}
      scoring={scoring}
      slots={2}
      teammates={scoringTeammates(settings, wuwaOverrideMembers(character.charId, settings.teammates, team.characters, team.echoes), 'S', {
        mate: (id) => ({ name: characterName(id), icon: images.characters[id]?.icon ?? images.characters[id]?.portrait }),
        weapon: (id) => ({ name: WEAPONS[id]?.name ?? id, icon: images.weapons[id] }),
        set: (id) => ({ name: SONATA_SETS[id]?.name ?? id, icon: images.sets[id] }),
      })}
      defaultText={(simulation?.teammates.length ?? 0) > 0
        ? 'Default: the recommended team and rotation, with a standard build on each teammate (Sequence 0, level 90). Custom uses your own teammates.'
        : 'Default: the kit alone, no team.'}
      setup={
        <>
          <TeamCards
            name={name}
            options={teammateOptions}
            teammates={custom.teammates}
            maxTeammates={2}
            entries={wuwaTeamEntries(setup.teamResult.applied)}
            description='Their skills and full Sonata sets buff this Resonator. Teammates use the echoes they wear in the save, or the set you pick.'
            emptyText='Pick teammates to see what they give.'
            footnote='Teammates count at their saved Sequence and weapon unless changed below.'
            onTeammates={(ids) => edit({ teammates: ids })}
            onSetting={(key, value) => edit({ teamSettings: { ...custom.teamSettings, [key]: value } })}
          />
          <TeammateOverrideCard
            rankPrefix='S'
            weaponLabel='weapon'
            refinementPrefix='R'
            fullSets
            overrides={keepOverridesFor(custom.teammateOverrides, custom.teammates)}
            onChange={(teammateOverrides) => edit({ teammateOverrides })}
            members={wuwaOverrideMembers(character.charId, custom.teammates, roster, echoes)}
          />
          <EnemyCard enemy={custom.enemy} onChange={(enemy) => edit({ enemy })} />
          <RotationCard
            charId={character.charId}
            sequence={character.sequence}
            teammates={custom.teammates}
            energyDefault={setup.energyDefault}
            rotation={custom.rotation}
            mainEcho={worn[0]?.defId}
            damage={score?.damage}
            onChange={(rotation) => edit({ rotation })}
            onMode={(rotation, toggles) => edit({ rotation, combatSettings: { ...custom.combatSettings, ...toggles } })}
          />
          <KitEffectsCard
            name={name}
            applied={setup.kit.applied}
            onSetting={(id, value) => edit({ combatSettings: { ...custom.combatSettings, [id]: value } })}
          />
          <KitEffectsCard
            name={name}
            title='Weapon effects'
            description='What the equipped weapon does in combat at its Rank, counted only when ranking by rotation damage. Always-on parts are on the stat screen already.'
            emptyText='No weapon, or one without combat effects for its wielder.'
            applied={setup.weapon.applied}
            onSetting={(id, value) => edit({ combatSettings: { ...custom.combatSettings, [id]: value } })}
          />
          <KitEffectsCard
            name={name}
            title='Set effects'
            description='Full-set Sonata effects of the complete sets in the worn loadout.'
            emptyText='The worn loadout completes no set.'
            applied={setup.setEffects.applied}
            onSetting={(id, value) => edit({ combatSettings: { ...custom.combatSettings, [id]: value } })}
          />
        </>
      }
    />
  )
}

// The DPS Benchmark tab under the card: why the score is what it is (shared/ui/ScoreAnalysisPanel.tsx)
export function WuwaScoreAnalysis({ character, worn, roster, echoes, setIcons, children }: {
  character: CharacterState,
  worn: Echo[],
  roster: CharacterState[],
  echoes: Echo[],
  setIcons: Record<string, string>,
  children?: ReactNode,
}) {
  const id = character.charId
  const { settings } = useScoringSetup('wuwa', id, wuwaScoringDefaults(id), wuwaDamageDefaults(id))
  // An imported presets file can change the main stats and sets too
  const { parts, simulation } = wuwaMetadataFor(id, settings, { characters: roster, echoes })
  const settingsKey = JSON.stringify([settings, parts, simulation])
  const wornKey = worn.map((echo) => echo.id).join()
  const analysis = useMemoLater(
    id,
    () => (hasSkillData(id) && worn.length > 0 && character.weaponId
      ? wuwaScoreAnalysis(character, worn, settings, { characters: roster, echoes })
      : undefined),
    [character, wornKey, settingsKey, roster, echoes],
  )
  return (
    <ScoreAnalysisPanel
      analysis={analysis.value}
      waiting={analysis.waiting}
      noWeapon={character.weaponId === undefined ? 'weapon' : undefined}
      statLabel={(stat) => statLabel(stat as StatKey)}
      slotLabel={(cost) => `Cost ${cost}`}
      setName={(setId) => SONATA_SETS[setId]?.name ?? setId}
      setIcon={(setId) => setIcons[setId]}
    >
      {children}
    </ScoreAnalysisPanel>
  )
}
