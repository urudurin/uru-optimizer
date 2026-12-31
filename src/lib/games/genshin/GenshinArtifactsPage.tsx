import {
  Button,
  Stack,
} from '@mantine/core'
import { useGenshinImages } from 'lib/games/genshin/data/images'
import { loadEnkaGenshinStore } from 'lib/games/genshin/importer/enkaClient'
import type { EnkaGenshinStore } from 'lib/games/genshin/importer/enkaParser'
import {
  genshinBuildWeights,
} from 'lib/games/genshin/optimizer/artifactWeights'
import { useGenshinStore } from 'lib/games/genshin/state/genshinStore'
import { genshinRoster } from 'lib/games/genshin/state/roster'
import {
  genshinArtifactWeights,
  scoreArtifact,
  withHiddenSubstat,
} from 'lib/games/genshin/stats/artifactScore'
import {
  type Artifact,
  ARTIFACT_SLOTS,
  type GenshinCharacter,
} from 'lib/games/genshin/types'
import { genshinArtifactKind } from 'lib/games/genshin/ui/artifactKind'
import {
  betterScore,
  useBuildWeightsVersion,
} from 'lib/games/shared/damageWeights'
import { useEachLater } from 'lib/games/shared/scoreQueue'
import { PageHeader } from 'lib/games/shared/ui/GameLayout'
import { GearCleanup } from 'lib/games/shared/ui/gear/GearCleanup'
import { GearInventory } from 'lib/games/shared/ui/gear/GearInventory'
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react'

// Every artifact in the save, in the shared gear inventory (shared/ui/gear): filter, sort, add, edit and delete.
// Enka's store files give the editor every set's name and the main stat values
// Top level by rarity: 5-star +20, 4-star +16, 3-star +12
const maxArtifactLevel = (artifact: Artifact) => (artifact.rarity >= 3 ? artifact.rarity * 4 : 4)

export function GenshinArtifactsPage({ onImport }: { onImport: () => void }) {
  const artifacts = useGenshinStore((s) => s.artifacts)
  const characters = useGenshinStore((s) => s.characters)
  const saveArtifact = useGenshinStore((s) => s.saveGear)
  const deleteArtifacts = useGenshinStore((s) => s.deleteGear)
  const images = useGenshinImages()
  const [store, setStore] = useState<EnkaGenshinStore | undefined>()

  useEffect(() => {
    let live = true
    void loadEnkaGenshinStore().then((result) => {
      if (live && result.ok) setStore(result.data)
    })
    return () => {
      live = false
    }
  }, [])

  // Scores go by what each substat adds to its character's damage (optimizer/artifactWeights.ts); saved weights and scoring setups change them
  const weightsVersion = useBuildWeightsVersion('genshin')
  // Everyone's take up to a second the first time, so they're worked out after the page has drawn; no scores until then
  const roster = useMemo(() => ({ characters: genshinRoster(characters, images), artifacts }), [characters, images, artifacts])
  const known = useEachLater(
    () => characters.map((c) => c.id),
    (id) => genshinBuildWeights(characters.find((c) => c.id === id)!, roster),
    [characters, roster, weightsVersion],
  )
  const weightsOf = useCallback((c: GenshinCharacter) => known && (known.get(c.id) ?? genshinArtifactWeights(c)), [known])
  const kind = useMemo(() => genshinArtifactKind({ characters, images, store, artifacts, weightsOf }), [characters, images, store, artifacts, weightsOf])
  // Clean-up: every saved character, each artifact at the better of its scores by damage and by the character's stat
  // table (shared/damageWeights.ts betterScore). The 4th substat
  // it gets at +4 counts when it's known
  const candidates = useMemo(() => (known ? characters.map((c) => ({ id: c.id, name: c.name })) : []), [characters, known])
  const scoreAs = useMemo(() => {
    const weights = new Map(characters.map((c) => [c.id, [weightsOf(c), genshinArtifactWeights(c)]]))
    return (artifact: Artifact, characterId: string) => {
      const [byDamage, general] = (weights.get(characterId) ?? []).map((w) => w && scoreArtifact(withHiddenSubstat(artifact), w, characterId))
      return betterScore(byDamage, general)
    }
  }, [characters, weightsOf])

  return (
    <Stack gap='lg'>
      <PageHeader
        title='Artifacts'
        description={`${artifacts.length} artifacts. Sort by any substat, filter like the game, and add or fix artifacts by hand. Scores are for the character wearing each artifact.`}
        actions={artifacts.length === 0 ? <Button onClick={onImport}>Import</Button> : undefined}
      />
      <GearInventory kind={kind} items={artifacts} onSave={saveArtifact} onDelete={deleteArtifacts} />
      <GearCleanup kind={kind} items={artifacts} candidates={candidates} scoreAs={scoreAs} maxLevel={maxArtifactLevel} />
    </Stack>
  )
}
