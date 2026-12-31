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
import { AGENTS } from 'lib/games/zzz/data/agents'
import { useZzzGameData } from 'lib/games/zzz/data/enkaGameData'
import { useZzzImages } from 'lib/games/zzz/data/images'
import { zzzBuildWeights } from 'lib/games/zzz/optimizer/discWeights'
import { zzzRoster } from 'lib/games/zzz/state/roster'
import { useZzzStore } from 'lib/games/zzz/state/zzzStore'
import {
  scoreDisc,
  zzzDiscWeights,
} from 'lib/games/zzz/stats/discScore'
import {
  type Disc,
  MAX_DISC_LEVEL,
} from 'lib/games/zzz/types'
import { zzzDiscKind } from 'lib/games/zzz/ui/discKind'
import {
  useCallback,
  useMemo,
} from 'react'

// S-rank discs reach +15; lower ranks score nothing, so their level doesn't matter here
const maxDiscLevel = () => MAX_DISC_LEVEL

// Every disc in the save, in the shared gear inventory (shared/ui/gear): filter, sort, add, edit and delete
export function ZzzDiscsPage({ onImport }: { onImport: () => void }) {
  const discs = useZzzStore((s) => s.discs)
  const builds = useZzzStore((s) => s.builds)
  const saveDisc = useZzzStore((s) => s.saveGear)
  const deleteDiscs = useZzzStore((s) => s.deleteGear)
  const images = useZzzImages()
  const gameData = useZzzGameData()

  // gameData: scores need every agent's data, which arrives from Enka after the first render
  // Scores go by what each substat adds to its agent's damage (optimizer/discWeights.ts, with their first saved build's
  // W-Engine); saved weights and scoring setups change them
  const weightsVersion = useBuildWeightsVersion('zzz')
  // Everyone's take a while the first time, so they're worked out after the page has drawn; no scores until then
  const first = useMemo(() => new Map(builds.filter((b) => AGENTS[b.agentId]).reverse().map((b) => [b.agentId, b])), [builds, gameData])
  const roster = useMemo(() => ({ builds: zzzRoster(builds), discs }), [builds, discs, gameData])
  const known = useEachLater(() => [...first.keys()], (id) => zzzBuildWeights(first.get(id)!, roster), [first, roster, weightsVersion])
  const weightsFor = useCallback((agentId: string) => known && (known.get(agentId) ?? zzzDiscWeights(AGENTS[agentId])), [known])
  const kind = useMemo(() => zzzDiscKind({ builds, images, discs, weightsFor }), [builds, images, discs, weightsFor])

  // Clean-up: every saved agent with data, each disc at the better of its scores by damage and by the preset's stats
  const candidates = useMemo(
    () =>
      known
        ? [...new Map(builds.filter((b) => AGENTS[b.agentId]).map((b) => [b.agentId, { id: b.agentId, name: AGENTS[b.agentId].name }])).values()]
        : [],
    [builds, gameData, known],
  )
  const scoreAs = useMemo(() => {
    const weights = new Map(candidates.map((c) => [c.id, [weightsFor(c.id), zzzDiscWeights(AGENTS[c.id])]]))
    return (disc: Disc, agentId: string) => {
      const [byDamage, general] = (weights.get(agentId) ?? []).map((w) => w && scoreDisc(disc, w, AGENTS[agentId]))
      return betterScore(byDamage, general)
    }
  }, [candidates, weightsFor])

  return (
    <Stack gap='lg'>
      <PageHeader
        title='Discs'
        description={`${discs.length} discs. Sort by any substat, filter like the game, and add or fix discs by hand. Scores are for the agent wearing each disc.`}
        actions={discs.length === 0 ? <Button onClick={onImport}>Import discs</Button> : undefined}
      />
      <GearInventory kind={kind} items={discs} onSave={saveDisc} onDelete={deleteDiscs} />
      <GearCleanup kind={kind} items={discs} candidates={candidates} scoreAs={scoreAs} maxLevel={maxDiscLevel} />
    </Stack>
  )
}
