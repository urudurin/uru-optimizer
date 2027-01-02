import { reloadOptimizerSettings } from 'lib/games/shared/optimizerSettings'
import { reloadScoringOverrides } from 'lib/games/shared/scoringOverrides'
import {
  readStorage,
  writeStorage,
} from 'lib/games/shared/storage'

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)

// Renames hit lines in every rotation a game has saved: the optimizer's settings, Custom scoring setups and named rotations.
// change must be safe to run again (a renamed line stays as it is), so it runs each time the game opens and after a restored
// backup, with nothing to remember. Writes only what changed
export function renameSavedRotationLines(game: string, change: (characterId: string, counts: Record<string, number>) => Record<string, number>) {
  const withRotation = (characterId: string, saved: unknown): unknown => {
    if (!isObject(saved) || !isObject(saved.rotation) || !isObject(saved.rotation.counts)) return saved
    return { ...saved, rotation: { ...saved.rotation, counts: change(characterId, saved.rotation.counts as Record<string, number>) } }
  }
  const each = (byCharacter: Json, apply: (id: string, value: unknown) => unknown) =>
    Object.fromEntries(Object.entries(byCharacter).map(([id, value]) => [id, apply(id, value)]))

  const settings = (save: Json) => (isObject(save.byCharacter) ? { ...save, byCharacter: each(save.byCharacter, withRotation) } : save)
  const named = (save: Json) => each(save, (id, list) => (Array.isArray(list) ? list.map((entry) => withRotation(id, entry)) : list))

  const rewrite = (key: string, apply: (save: Json) => Json) => {
    const text = readStorage(key)
    if (!text) return
    try {
      const save: unknown = JSON.parse(text)
      if (!isObject(save)) return
      const next = JSON.stringify(apply(save))
      if (next !== JSON.stringify(save)) writeStorage(key, next)
    } catch {
      // A corrupted setting already counts as empty where it's read
    }
  }
  rewrite(`${game}-optimizer-settings`, settings)
  rewrite(`${game}-scoring-overrides`, settings)
  rewrite(`${game}-saved-rotations`, named)
  reloadOptimizerSettings(`${game}-optimizer-settings`)
  reloadScoringOverrides(game)
}
