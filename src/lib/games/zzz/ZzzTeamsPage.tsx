import { TeamsView } from 'lib/games/shared/ui/TeamsView'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { useZzzGameData } from 'lib/games/zzz/data/enkaGameData'
import { useZzzImages } from 'lib/games/zzz/data/images'
import { zzzRoster } from 'lib/games/zzz/state/roster'
import { useZzzStore } from 'lib/games/zzz/state/zzzStore'
import { ZzzAgentSelect } from 'lib/games/zzz/ui/pickers'
import { zzzOverrideMembers } from 'lib/games/zzz/ui/teammateOverrideMembers'
import { SavedAgent } from 'lib/games/zzz/ZzzCharactersPage'
import { useMemo } from 'react'

// ZZZ's Team Showcase tab (shared/ui/TeamsView.tsx), after HSR's: three-agent squads, each agent on their first saved
// build, the one squad buffs use
export function ZzzTeamsPage() {
  const builds = useZzzStore((s) => s.builds)
  const images = useZzzImages()
  const gameData = useZzzGameData()
  const byAgent = useMemo(() => {
    const first = new Map<string, ReturnType<typeof zzzRoster>[number]>()
    for (const build of zzzRoster(builds)) if (AGENTS[build.agentId] && !first.has(build.agentId)) first.set(build.agentId, build)
    return first
  }, [builds, gameData])
  const ids = useMemo(() => [...byAgent.keys()], [byAgent])
  return (
    <TeamsView
      game='zzz'
      size={3}
      ids={ids}
      saved={builds.map((b) => b.agentId)}
      member={(id) => ({ name: byAgent.get(id)?.name ?? id, icon: images.agents[id]?.circle, art: images.agents[id]?.portrait })}
      card={(id) => {
        const build = byAgent.get(id)
        return build
          && (
            <SavedAgent
              key={id}
              entry={{ agentId: id, name: build.name, element: build.element, specialty: build.specialty, builds: [build] }}
              images={images}
            />
          )
      }}
      rosterOf={(id) => zzzOverrideMembers('', [id], [...byAgent.values()], useZzzStore.getState().discs)[0]?.roster}
      picker={({ value, onChange, onClose }) => <ZzzAgentSelect images={images} value={value} onChange={onChange} onClose={onClose} />}
    />
  )
}
