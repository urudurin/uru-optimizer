import { keepOverridesFor } from 'lib/games/shared/teammateOverrides'
import {
  CharacterScoringPanel,
  useScoringSetup,
} from 'lib/games/shared/ui/CharacterScoring'
import { TeamCards } from 'lib/games/shared/ui/optimizer/TeamCards'
import { TeammateOverrideCard } from 'lib/games/shared/ui/optimizer/TeammateOverrideCard'
import { hasSkillData } from 'lib/games/wuwa/damage/damage'
import {
  EnemyCard,
  KitEffectsCard,
  RotationCard,
} from 'lib/games/wuwa/damage/DamageCards'
import { characterName } from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { isSupport } from 'lib/games/wuwa/data/statPriorities'
import type { ResonatorArt } from 'lib/games/wuwa/data/userArt'
import {
  wuwaBenchmarkVariants,
  wuwaDamageScore,
} from 'lib/games/wuwa/optimizer/analysis'
import {
  wuwaDamageDefaults,
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { withFullSets } from 'lib/games/wuwa/optimizer/echoOptimizer'
import {
  completeSonataSets,
  wuwaBuildWeights,
} from 'lib/games/wuwa/optimizer/echoWeights'
import { wuwaSupportScore } from 'lib/games/wuwa/optimizer/supportScore'
import { wuwaBuildScore } from 'lib/games/wuwa/stats/echoScore'
import { wuwaTeamEntries } from 'lib/games/wuwa/team/teamEntries'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import { wuwaOverrideMembers } from 'lib/games/wuwa/ui/teammateOverrideMembers'
import type { ReactNode } from 'react'

// The WuWa Resonators page's DPS score (shared/ui/CharacterScoring.tsx): Default is the Resonator's metadata
// simulation or the kit alone, Custom their own scoring setup (wuwa-scoring-overrides); the worn main echo and complete
// Sonata sets count.
export function WuwaScoring({ character, worn, roster, echoes, art, fallback }: {
  character: CharacterState,
  // The worn echoes; none shows the fallback
  worn: Echo[],
  // Every Resonator (state/roster.ts), for teammates
  roster: CharacterState[],
  echoes: Echo[],
  // Resonator art by id (data/userArt.ts), for the teammate portraits
  art: Record<string, ResonatorArt>,
  // Shown when there's no DPS score: the gear score
  fallback: ReactNode,
}) {
  const scoring = useScoringSetup('wuwa', character.charId, wuwaScoringDefaults(character.charId), wuwaDamageDefaults(character.charId))
  if (!hasSkillData(character.charId) || worn.length === 0) return <>{fallback}</>

  const { settings, custom, edit } = scoring
  const setup = wuwaDamageSetup(character, settings, completeSonataSets(worn), settings.rotation.echo?.id ?? worn[0]?.defId, true, {
    characters: roster,
    echoes,
  })
  const score = wuwaDamageScore(
    character,
    worn,
    { kind: 'damage', setup: setup.damageSetup },
    withFullSets(setup.combatBonus, worn, setup.fullSetBonus),
    wuwaBenchmarkVariants(worn, wuwaMetadata(character.charId)),
    (list) => withFullSets(setup.combatBonus, list, setup.fullSetBonus),
  )
  if (!score) return <>{fallback}</>

  const name = characterName(character.charId)
  const gearScore = wuwaBuildScore(character, worn, wuwaBuildWeights(character, worn, { characters: roster, echoes }))
  const teammateOptions = roster.filter((c) => c.charId !== character.charId).map((c) => ({ value: c.charId, label: characterName(c.charId) }))

  return (
    <CharacterScoringPanel
      name={name}
      score={score}
      gearRating={isSupport(character.charId) ? { score: gearScore, label: 'Echo score' } : undefined}
      noWeapon={character.weaponId === undefined ? { weapon: 'weapon', gear: gearScore, gearLabel: 'Echo score' } : undefined}
      supportRating={wuwaSupportScore(character, worn)}
      scoring={scoring}
      slots={2}
      teammates={settings.teammates.map((id) => ({ id, name: characterName(id), icon: art[id]?.icon ?? art[id]?.portrait }))}
      defaultText={(wuwaMetadata(character.charId).simulation?.teammates.length ?? 0) > 0
        ? 'Default: the recommended team and rotation.'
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
            teammates={custom.teammates}
            rotation={custom.rotation}
            mainEcho={worn[0]?.defId}
            damage={score.damage}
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
