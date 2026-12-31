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
import { PageHeader } from 'lib/games/shared/ui/GameLayout'
import { GearCleanup } from 'lib/games/shared/ui/gear/GearCleanup'
import { GearInventory } from 'lib/games/shared/ui/gear/GearInventory'
import {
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

  // Scores go by what each substat adds in the build its character wears; saved weights and scoring setups change them
  const weightsVersion = useBuildWeightsVersion('genshin')
  const weightsOf = useMemo(() => {
    const byId = new Map(artifacts.map((a) => [a.id, a]))
    const roster = genshinRoster(characters, images)
    const known = new Map(characters.map((c) => {
      const worn = ARTIFACT_SLOTS.flatMap((slot) => byId.get(c.artifactIds[slot] ?? '') ?? [])
      return [c.id, genshinBuildWeights(c, worn, { characters: roster, artifacts })]
    }))
    return (c: GenshinCharacter) => known.get(c.id) ?? genshinArtifactWeights(c)
  }, [characters, images, artifacts, weightsVersion])
  const kind = useMemo(() => genshinArtifactKind({ characters, images, store, artifacts, weightsOf }), [characters, images, store, artifacts, weightsOf])
  // Clean-up: every saved character, each artifact at the better of its scores for their current build and for the
  // character in general, so a piece isn't called fodder just because today's build has enough of a stat. The 4th substat
  // it gets at +4 counts when it's known
  const candidates = useMemo(() => characters.map((c) => ({ id: c.id, name: c.name })), [characters])
  const scoreAs = useMemo(() => {
    const weights = new Map(characters.map((c) => [c.id, [weightsOf(c), genshinArtifactWeights(c)]]))
    return (artifact: Artifact, characterId: string) => {
      const [build, general] = (weights.get(characterId) ?? []).map((w) => scoreArtifact(withHiddenSubstat(artifact), w, characterId))
      return betterScore(build, general)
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
