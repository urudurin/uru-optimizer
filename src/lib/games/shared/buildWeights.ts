import { mergeSettings } from 'lib/games/shared/optimizerSettings'
import { presetImportStore } from 'lib/games/shared/presetImports'
import { useScoreWeightsVersion } from 'lib/games/shared/scoreWeights'
import {
  customDefaults,
  scoringStore,
} from 'lib/games/shared/scoringOverrides'

// The characters page's DPS score setup outside a component: Default, or the character's Custom one
// (shared/scoringOverrides.ts)
export function currentScoringSettings<T extends object>(game: string, characterId: string, defaults: T): T {
  const { modes, overrides } = scoringStore(game).getState()
  return modes[characterId] === 'custom' ? mergeSettings(customDefaults(defaults), overrides.byCharacter[characterId]) : defaults
}

// Re-renders when anything outside the save changes the weights: the user's own weights or an imported presets file. The returned value changes with them, for useMemo
export function useBuildWeightsVersion(game: 'genshin' | 'wuwa' | 'zzz'): string {
  const weights = useScoreWeightsVersion()
  const imported = presetImportStore(game)((s) => s.stored)
  const enabled = presetImportStore(game)((s) => s.enabled)
  return [weights, imported ? versionOf(imported) : 0, enabled].join('|')
}

// A number per object, the same one for the same object
const versions = new WeakMap<object, number>()
let nextVersion = 1
function versionOf(value: object): number {
  let version = versions.get(value)
  if (version === undefined) versions.set(value, version = nextVersion++)
  return version
}
