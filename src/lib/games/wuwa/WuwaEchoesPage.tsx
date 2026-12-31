import {
  Button,
  Stack,
} from '@mantine/core'
import { useBuildWeightsVersion } from 'lib/games/shared/buildWeights'
import { PageHeader } from 'lib/games/shared/ui/GameLayout'
import { GearCleanup } from 'lib/games/shared/ui/gear/GearCleanup'
import { GearInventory } from 'lib/games/shared/ui/gear/GearInventory'
import { characterName } from 'lib/games/wuwa/data/gameData'
import { useWuwaImages } from 'lib/games/wuwa/data/images'
import { useWuwaStore } from 'lib/games/wuwa/state/wuwaStore'
import {
  scoreEcho,
  wuwaEchoWeights,
} from 'lib/games/wuwa/stats/echoScore'
import {
  type CharacterState,
  type Echo,
  MAX_ECHO_LEVEL,
} from 'lib/games/wuwa/types'
import { wuwaEchoKind } from 'lib/games/wuwa/ui/echoKind'
import {
  useCallback,
  useMemo,
} from 'react'

// Every echo in the save, in the shared gear inventory (shared/ui/gear): filter, sort, add, edit and delete
const maxEchoLevel = () => MAX_ECHO_LEVEL

export function WuwaEchoesPage({ onImport }: { onImport: () => void }) {
  const echoes = useWuwaStore((s) => s.echoes)
  const characters = useWuwaStore((s) => s.characters)
  const images = useWuwaImages()
  const saveEcho = useWuwaStore((s) => s.saveGear)
  const deleteEchoes = useWuwaStore((s) => s.deleteGear)

  // Each Resonator's fixed weights (stats/echoScore.ts); the user's own weights and an imported presets file change them
  const weightsVersion = useBuildWeightsVersion('wuwa')
  const weightsFor = useCallback((c: CharacterState) => wuwaEchoWeights(c), [weightsVersion])
  const kind = useMemo(() => wuwaEchoKind({ characters, images, weightsFor }), [characters, images, weightsFor])
  // Clean-up: every saved Resonator
  const candidates = useMemo(() => characters.map((c) => ({ id: c.charId, name: characterName(c.charId) })), [characters])
  const scoreAs = useMemo(() => {
    const weights = new Map(characters.map((c) => [c.charId, weightsFor(c)]))
    return (echo: Echo, charId: string) => {
      const own = weights.get(charId)
      return own && scoreEcho(echo, own, charId)
    }
  }, [characters, weightsFor])

  return (
    <Stack gap='lg'>
      <PageHeader
        title='Echoes'
        description={`${echoes.length} echoes. Sort by any substat, filter like the game, and add or fix echoes by hand. Scores are for the Resonator wearing each echo.`}
        actions={echoes.length === 0 ? <Button onClick={onImport}>Import data</Button> : undefined}
      />
      <GearInventory kind={kind} items={echoes} onSave={saveEcho} onDelete={deleteEchoes} />
      <GearCleanup kind={kind} items={echoes} candidates={candidates} scoreAs={scoreAs} maxLevel={maxEchoLevel} />
    </Stack>
  )
}
