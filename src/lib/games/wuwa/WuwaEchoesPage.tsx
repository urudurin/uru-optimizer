import {
  Button,
  Stack,
} from '@mantine/core'
import {
  betterScore,
  useBuildWeightsVersion,
} from 'lib/games/shared/damageWeights'
import { useEachLater } from 'lib/games/shared/scoreQueue'
import { PageHeader } from 'lib/games/shared/ui/GameLayout'
import { GearCleanup } from 'lib/games/shared/ui/gear/GearCleanup'
import { GearInventory } from 'lib/games/shared/ui/gear/GearInventory'
import { characterName } from 'lib/games/wuwa/data/gameData'
import { useWuwaImages } from 'lib/games/wuwa/data/images'
import { wuwaBuildWeights } from 'lib/games/wuwa/optimizer/echoWeights'
import { wuwaRoster } from 'lib/games/wuwa/state/roster'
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

  // Scores go by what each substat adds to its Resonator's damage (optimizer/echoWeights.ts); saved weights and scoring setups change them
  const weightsVersion = useBuildWeightsVersion('wuwa')
  // Everyone's take up to a second the first time, so they're worked out after the page has drawn; no scores until then
  const roster = useMemo(() => ({ characters: wuwaRoster(characters), echoes }), [characters, echoes])
  const known = useEachLater(
    () => characters.map((c) => c.charId),
    (id) => wuwaBuildWeights(characters.find((c) => c.charId === id)!, roster),
    [characters, roster, weightsVersion],
  )
  const weightsFor = useCallback((c: CharacterState) => known && (known.get(c.charId) ?? wuwaEchoWeights(c)), [known])
  const kind = useMemo(() => wuwaEchoKind({ characters, images, weightsFor }), [characters, images, weightsFor])
  // Clean-up: every saved Resonator, each echo at the better of its scores by damage and by the stat table
  const candidates = useMemo(
    () => (known ? characters.map((c) => ({ id: c.charId, name: characterName(c.charId) })) : []),
    [characters, known],
  )
  const scoreAs = useMemo(() => {
    const weights = new Map(characters.map((c) => [c.charId, [weightsFor(c), wuwaEchoWeights(c)]]))
    return (echo: Echo, charId: string) => {
      const [byDamage, general] = (weights.get(charId) ?? []).map((w) => w && scoreEcho(echo, w, charId))
      return betterScore(byDamage, general)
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
