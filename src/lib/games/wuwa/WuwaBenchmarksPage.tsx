import {
  rotationDamageOf,
  scored,
} from 'lib/games/shared/damageScore'
import { useMemoLater } from 'lib/games/shared/scoreQueue'
import {
  type BenchmarksData,
  BenchmarksView,
} from 'lib/games/shared/ui/BenchmarksView'
import { useScoringSetup } from 'lib/games/shared/ui/CharacterScoring'
import { hasSkillData } from 'lib/games/wuwa/damage/damage'
import {
  characterName,
  fullPieces,
  setOptionPieces,
  SONATA_SETS,
} from 'lib/games/wuwa/data/gameData'
import { useWuwaImages } from 'lib/games/wuwa/data/images'
import {
  type WuwaMetadata,
  wuwaMetadata,
} from 'lib/games/wuwa/data/metadata'
import { MAIN_STAT_MAX } from 'lib/games/wuwa/echoStats'
import {
  WUWA_SCORE_PARAMS,
  wuwaBenchmarkVariants,
  wuwaScoreInputs,
} from 'lib/games/wuwa/optimizer/analysis'
import {
  wuwaBenchmarkFor,
  wuwaDamageDefaults,
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { withFullSets } from 'lib/games/wuwa/optimizer/echoOptimizer'
import { wuwaMetadataFor } from 'lib/games/wuwa/optimizer/metadataFor'
import { wuwaRoster } from 'lib/games/wuwa/state/roster'
import { useWuwaStore } from 'lib/games/wuwa/state/wuwaStore'
import { setPieceCounts } from 'lib/games/wuwa/stats/computeStats'
import { isFullLoadout } from 'lib/games/wuwa/types'
import {
  type Cost,
  type Echo,
  type StatKey,
  statLabel,
} from 'lib/games/wuwa/types'
import { WuwaCharacterSelect } from 'lib/games/wuwa/ui/pickers'
import {
  useMemo,
  useState,
} from 'react'

// The usual 12-cost loadout
const COSTS: Cost[] = [4, 3, 3, 1, 1]

// Five +25 echoes with no substats, for Resonators with nothing worn: the metadata's first listed main stat per cost,
// else the cost's best-weighted one; the first listed set option
export function plainEchoes(metadata: WuwaMetadata): Echo[] {
  const option = metadata.simulation?.sets[0] ?? ['']
  const sets = setOptionPieces(option, COSTS.length).flatMap((count, i) => Array.from({ length: count }, () => option[i]))
  return COSTS.map((cost, index) => {
    const listed = metadata.parts[String(cost)]?.[0] as StatKey | undefined
    const options = Object.keys(MAIN_STAT_MAX[cost]) as StatKey[]
    const mainStat = listed ?? options.reduce((a, b) => ((metadata.stats[b] ?? 0) > (metadata.stats[a] ?? 0) ? b : a))
    // Distinct echoes, so a set counts every piece
    return { id: `benchmark-${index}`, defId: `benchmark-${index}`, cost, setId: sets[index] ?? '', mainStat, level: 25, substats: [] }
  })
}

const describeSets = (echoes: Echo[]) =>
  [...setPieceCounts(echoes)].filter(([id, n]) => n >= Math.min(2, fullPieces(id))).map(([id, n]) => `${n}pc ${SONATA_SETS[id]?.name ?? id}`).join(' + ')

// WuWa's Benchmarks page (shared/ui/BenchmarksView.tsx), after HSR's Benchmarks tab
export function WuwaBenchmarksPage() {
  const saved = useWuwaStore((s) => s.characters)
  const echoes = useWuwaStore((s) => s.echoes)
  const art = useWuwaImages().characters
  const roster = useMemo(() => wuwaRoster(saved), [saved])
  const usable = useMemo(() => roster.filter((c) => hasSkillData(c.charId)), [roster])
  const [picked, setPicked] = useState<string | null>(null)
  const character = usable.find((c) => c.charId === picked) ?? usable[0]
  const id = character?.charId ?? ''
  const scoring = useScoringSetup('wuwa', id, wuwaScoringDefaults(id), wuwaDamageDefaults(id))
  const metadata = character ? wuwaMetadataFor(id, scoring.settings, { characters: roster, echoes }) : undefined
  const worn = character ? character.echoIds.flatMap((echoId) => echoes.find((e) => e.id === echoId) ?? []) : []

  const key = JSON.stringify([character, scoring.settings, worn.map((e) => e.id), metadata?.source, metadata?.simulation])
  const data = useMemoLater(id, (): BenchmarksData | undefined => {
    if (!character || !metadata) return undefined
    const own = worn.length > 0
    const pieces = own ? worn : plainEchoes(metadata)
    const complete = [...setPieceCounts(pieces)].filter(([setId, n]) => n >= fullPieces(setId)).map(([setId]) => setId)
    const setup = wuwaDamageSetup(character, scoring.settings, complete, scoring.settings.rotation.echo?.id ?? pieces[0]?.defId, true, {
      characters: roster,
      echoes,
    })
    const target = { kind: 'damage' as const, setup: setup.damageSetup }
    const bonusFor = (list: Echo[]) => withFullSets(setup.combatBonus, list, setup.fullSetBonus)
    const teamBonus = bonusFor(pieces)
    const variants = wuwaBenchmarkVariants(pieces, metadata)
    const benchmarkFor = wuwaBenchmarkFor(character, setup, scoring.settings.rotation.echo?.id, pieces[0]?.defId)
    const inputs = wuwaScoreInputs(character, pieces, target, teamBonus, variants, bonusFor, benchmarkFor)
    if (!inputs) return undefined
    const result = scored(inputs.input, WUWA_SCORE_PARAMS, inputs.variants)
    if (!result) return undefined
    const { builds } = result
    const chosen = builds.variant !== undefined ? variants[builds.variant] : pieces
    return {
      builds,
      slots: chosen.map((e) => `Cost ${e.cost}`),
      sets: describeSets(chosen),
      basis: own
        ? `${characterName(id)}'s worn echoes against the best of the listed (or usual) sets, the worn ones and the main stats.`
        : 'A plain build (nothing worn): five +25 echoes, cost 4-3-3-1-1.',
      ...(own
        ? {
          current: {
            damage: rotationDamageOf(inputs.input),
            score: isFullLoadout(worn) ? result.score : undefined,
            noWeapon: character.weaponId ? undefined : 'weapon',
          },
        }
        : {}),
    }
  }, [key, roster, echoes])

  return (
    <BenchmarksView
      description='The builds a DPS score compares with: no substats (0%), the benchmark (100%) and a perfect build (200%), for any Resonator with skill data. The team and rotation are the Resonators page scoring setup.'
      picker={character && <WuwaCharacterSelect label='Resonator' characters={usable} art={art} value={id} onChange={setPicked} />}
      mode={scoring.mode}
      onMode={scoring.setMode}
      metadata={metadata}
      team={scoring.settings.teammates.map(characterName)}
      data={data.value}
      waiting={data.waiting}
      emptyText='No Resonator with skill data to benchmark.'
      statLabel={statLabel}
      unit='rolls'
    />
  )
}
