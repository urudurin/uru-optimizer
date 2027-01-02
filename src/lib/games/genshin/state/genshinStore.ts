import {
  assignGenshinArtifact,
  deleteGenshinArtifacts,
  deleteGenshinCharacter,
  deserializeGenshinData,
  EMPTY_GENSHIN_DATA,
  equipGenshinArtifacts,
  GENSHIN_STATE_KEY,
  GENSHIN_STATE_VERSION,
  type GenshinCharacterDetails,
  type GenshinData,
  mergeGenshinData,
  saveGenshinArtifact,
  saveGenshinCharacter,
  serializeGenshinData,
  settleGenshinGear,
  switchGenshinArtifacts,
  unequipGenshinCharacter,
  withGenshinCharacter,
  withSavedArtifactIds,
} from 'lib/games/genshin/state/genshinState'
import type {
  Artifact,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import { createGearStore } from 'lib/games/shared/gearStore'
import { restrictOwners } from 'lib/games/shared/importChoice'

// The Genshin save in this browser (genshin-state) on the shared gear store (shared/gearStore.ts): saveGear / deleteGear
// are artifacts, unequipOwner / switchGear / deleteOwner are characters (the Characters page's Character menu)
export const useGenshinStore = createGearStore<GenshinData, Artifact, GenshinData & { warnings: string[] }, string, {
  // Makes these the character's artifacts in this browser's save, see equipGenshinArtifacts. A character not in the save
  // yet (a default one, state/roster.ts) is added first
  equip: (character: GenshinCharacter, artifacts: Artifact[]) => void,
  // Adds a character by hand or changes their level, constellation or weapon, see saveGenshinCharacter
  saveCharacter: (details: GenshinCharacterDetails) => void,
}>(
  {
    game: 'genshin',
    storageKey: GENSHIN_STATE_KEY,
    version: GENSHIN_STATE_VERSION,
    empty: EMPTY_GENSHIN_DATA,
    serialize: serializeGenshinData,
    deserialize: deserializeGenshinData,
    isEmptyImport: (parsed) => parsed.artifacts.length === 0 && parsed.characters.length === 0,
    merge: mergeGenshinData,
    restrict: (data, parsed, choice, mode) => ({
      ...parsed,
      characters: restrictOwners(data.characters, parsed.characters, (c) => c.id, choice, mode),
    }),
    matchSaved: withSavedArtifactIds,
    settle: settleGenshinGear,
    broughtOwners: (data, parsed) => parsed.characters.filter((c) => !data.characters.includes(c)).map((c) => c.id),
    gearOf: (data) => data.artifacts,
    saveGear: saveGenshinArtifact,
    deleteGear: deleteGenshinArtifacts,
    assignGear: assignGenshinArtifact,
    unequipOwner: unequipGenshinCharacter,
    switchGear: switchGenshinArtifacts,
    deleteOwner: deleteGenshinCharacter,
    itemId: (artifact) => artifact.id,
  },
  (apply) => ({
    equip: (character, artifacts) => apply((data, swap) => equipGenshinArtifacts(withGenshinCharacter(data, character), character.id, artifacts, swap)),
    saveCharacter: (details) => apply((data) => saveGenshinCharacter(data, details)),
  }),
)
