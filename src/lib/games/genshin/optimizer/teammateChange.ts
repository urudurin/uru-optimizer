import {
  defaultRotation,
  hasTalentData,
  rotationDamage,
  rotationModes,
  teamReactions,
} from 'lib/games/genshin/damage/damage'
import {
  type GenshinDamageSettings,
  genshinDamageSetup,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import { computeGenshinStats } from 'lib/games/genshin/stats/computeStats'
import { withOverride } from 'lib/games/genshin/team/teamBuffs'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import {
  fourPieceSetsOf,
  keepOverridesFor,
} from 'lib/games/shared/teammateOverrides'
import { setsAfterSwap } from 'lib/games/shared/teammateUpgrades'

// What a teammate's own damage gains or loses in another 4-piece (Teammate set upgrades): their worn artifacts as if they
// were of that set, with their default rotation in this team, off the field while the character is on it. Not known without
// their weapon, five artifacts or talent data. The other teammates' damage isn't counted
export function genshinTeammateChange(
  characterId: string,
  settings: Pick<GenshinDamageSettings, 'teammates' | 'teammateOverrides' | 'enemy' | 'onField'>,
  { characters, artifacts }: { characters: GenshinCharacter[], artifacts: Artifact[] },
): (id: string, setId: string) => number | undefined {
  const byId = new Map(artifacts.map((artifact) => [artifact.id, artifact]))
  return (id, setId) => {
    const saved = characters.find((c) => c.id === id)
    if (!saved || !hasTalentData(id)) return undefined
    const override = settings.teammateOverrides[id]
    const mate = withOverride(saved, override)
    const worn = Object.values(mate.artifactIds).flatMap((artifactId) => (artifactId ? byId.get(artifactId) ?? [] : []))
    if (!mate.weapon || worn.length < 5) return undefined
    const teammates = [characterId, ...settings.teammates.filter((other) => other !== id)]
    const elements = teammates.flatMap((other) => characters.find((c) => c.id === other)?.element ?? [])
    const defaults = genshinScoringDefaults(id, mate.constellation)
    const onField = settings.onField ? false : defaults.onField
    const mode = rotationModes(id, elements, mate.constellation).find((option) => option.onField === onField)
    const rotation = defaultRotation(id, elements, teamReactions([id, ...teammates]), mate.constellation)
    const setup: GenshinDamageSettings = {
      ...defaults,
      // characters are already as this team has them
      standardTeam: false,
      teammates,
      teammateOverrides: keepOverridesFor(settings.teammateOverrides, teammates),
      enemy: settings.enemy,
      onField,
      rotation: mode && mode.onField !== defaults.onField ? { ...rotation, counts: mode.counts } : rotation,
      combatSettings: mode?.combatSettings ?? {},
    }
    const damage = (pieces: Artifact[]) => {
      const own = genshinDamageSetup(mate, setup, fourPieceSetsOf(pieces.map((a) => a.setId))[0], { characters, artifacts })
      return rotationDamage(computeGenshinStats(mate, pieces, {}, own.teamBuffs, own.combat).stats, own.damageSetup)
    }
    const wearing = (set: string) => {
      const sets = setsAfterSwap(worn.map((a) => a.setId), set)
      return worn.map((artifact, i) => ({ ...artifact, setId: sets[i] }))
    }
    return damage(wearing(setId)) - damage(override?.fourPiece ? wearing(override.fourPiece) : worn)
  }
}
