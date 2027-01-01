import {
  Badge,
  Group,
  Stack,
  Text,
} from '@mantine/core'
import { useBuildWeightsVersion } from 'lib/games/shared/buildWeights'
import {
  orderByPriority,
  usePriority,
} from 'lib/games/shared/characterPriority'
import { formatNumber } from 'lib/games/shared/format'
import { countSets } from 'lib/games/shared/scoreAnalysis'
import {
  CharacterBuildRating,
  type CharacterKind,
  CharacterKindMenu,
} from 'lib/games/shared/ui/CharacterKind'
import {
  Notices,
} from 'lib/games/shared/ui/GameLayout'
import { ScoreArea } from 'lib/games/shared/ui/ScoreArea'
import {
  RosterLayout,
  ShowcaseCard,
  StatList,
  sumRolls,
} from 'lib/games/shared/ui/Showcase'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import {
  characterName,
  CHARACTERS,
  ECHO_DEFINITIONS,
  SONATA_SETS,
  WEAPONS,
} from 'lib/games/wuwa/data/gameData'
import {
  useResonatorPortrait,
  useWuwaImages,
  type WuwaImages,
} from 'lib/games/wuwa/data/images'
import { isSupport } from 'lib/games/wuwa/data/statPriorities'
import { validateLoadout } from 'lib/games/wuwa/echoRules'
import {
  maxRoll,
  SUBSTAT_KEYS,
} from 'lib/games/wuwa/echoStats'
import { wuwaSupportScore } from 'lib/games/wuwa/optimizer/supportScore'
import { wuwaRoster } from 'lib/games/wuwa/state/roster'
import { useWuwaStore } from 'lib/games/wuwa/state/wuwaStore'
import {
  computeWuwaStats,
  toDisplayStats,
} from 'lib/games/wuwa/stats/computeStats'
import { echoEstimate } from 'lib/games/wuwa/stats/echoFarming'
import {
  defaultEchoWeights,
  echoPotential,
  scoreEcho,
  wuwaBuildScore,
  wuwaEchoWeights,
} from 'lib/games/wuwa/stats/echoScore'
import {
  type CharacterState,
  type Echo,
  type ElementDmgKey,
  MAX_LOADOUT_COST,
  statLabel,
} from 'lib/games/wuwa/types'
import {
  EchoCard,
  elementColor,
  elementName,
} from 'lib/games/wuwa/ui/EchoCard'
import {
  ResonatorForm,
  WEAPON_TYPES,
} from 'lib/games/wuwa/ui/ResonatorForm'
import { wuwaStatRows } from 'lib/games/wuwa/ui/resonatorStats'
import {
  WuwaScoreAnalysis,
  WuwaScoring,
} from 'lib/games/wuwa/ui/WuwaScoring'
import {
  useMemo,
  useState,
} from 'react'

// The Resonators page, after HSR's Characters page like ZZZ's Agents page: a roster of banners and one showcase card
// (shared/ui/Showcase.tsx). The roster lists every Resonator in the datamine, like HSR: ones not in the save have a default
// build (state/roster.ts) and are saved once changed (Edit, Equip...). Art is
// whatever the user saved into wuwa/user-art/ (data/userArt.ts), else from encore.moe (data/images.ts); without it, initials on the element's color.

const accentOf = (element: ElementDmgKey | undefined) => element && `var(--mantine-color-${elementColor(element)}-6)`

export function WuwaCharactersPage() {
  const saved = useWuwaStore((s) => s.characters)
  const characters = useMemo(() => wuwaRoster(saved), [saved])
  const images = useWuwaImages()
  const art = images.characters
  const [picked, setPicked] = useState<string | null>(null)

  // Roster groups are element names; this finds their colors again
  const elementByName = useMemo(
    () => new Map(Object.values(CHARACTER_INFO).map((info) => [elementName(info.element), info.element])),
    [],
  )
  // Saved Resonators first, then everyone else by name
  // Saved ones in priority order (shared/characterPriority.ts)
  const rankOrder = usePriority('wuwa')
  const rosterIds = useMemo(() => {
    const savedIds = new Set(saved.map((c) => c.charId))
    const others = Object.values(CHARACTERS).filter((c) => !savedIds.has(c.id)).sort((a, b) => a.name.localeCompare(b.name)).map((c) => c.id)
    return [...orderByPriority(saved.map((c) => c.charId), rankOrder), ...others]
  }, [saved, rankOrder])

  const activeId = picked ?? rosterIds[0]
  const character = characters.find((c) => c.charId === activeId)

  return (
    <Stack gap='lg'>
      <RosterLayout
        active={activeId}
        onPick={setPicked}
        groupColor={(group) => elementColor(elementByName.get(group))}
        entries={rosterIds.map((charId) => {
          const c = characters.find((entry) => entry.charId === charId)
          const info = CHARACTER_INFO[charId]
          const w = c?.weaponId ? WEAPONS[c.weaponId] : undefined
          return {
            key: charId,
            name: characterName(charId),
            meta: c ? `Lv ${c.level} · S${c.sequence} · ${w ? `${w.name} R${c.refinement}` : 'No weapon'}` : '',
            group: info ? elementName(info.element) : 'Unknown',
            subgroup: WEAPON_TYPES[CHARACTERS[charId]?.weaponType ?? w?.weaponType ?? 0],
            portrait: art[charId]?.portrait ?? art[charId]?.icon,
            circle: art[charId]?.icon ?? art[charId]?.portrait,
          }
        })}
      >
        {character && <SavedResonator key={character.charId} character={character} images={images} />}
      </RosterLayout>
    </Stack>
  )
}

// The Character menu's game parts (shared/ui/CharacterKind.tsx)
// Outside components: everyone in the save, for the teammates in a scoring setup
function currentRoster() {
  const { characters, echoes } = useWuwaStore.getState()
  return { characters: wuwaRoster(characters), echoes }
}
const wornNow = (character: CharacterState) => WUWA_CHARACTER_KIND.wornBy(character, new Map(useWuwaStore.getState().echoes.map((echo) => [echo.id, echo])))

export const WUWA_CHARACTER_KIND: CharacterKind<CharacterState, Echo> = {
  game: 'wuwa',
  gearNoun: 'echoes',
  ownerId: (character) => character.charId,
  characterId: (character) => character.charId,
  ownerLabel: (character) => characterName(character.charId),
  wornBy: (character, byId) => character.echoIds.flatMap((id) => (id ? byId.get(id) ?? [] : [])),
  setNameOf: (echo) => SONATA_SETS[echo.setId]?.name ?? echo.setId,
  buildScore: (character, worn) => wuwaBuildScore(character, worn, wuwaEchoWeights(character)),
  buildScoreLabel: 'Echo score',
  weaponNoun: 'weapon',
  hasWeapon: (character) => character.weaponId !== undefined,
  isSupport: (character) => isSupport(character.charId),
  supportScore: wuwaSupportScore,
  scoring: (character) => ({
    stats: SUBSTAT_KEYS.map((stat) => ({ value: stat, label: statLabel(stat) })),
    current: wuwaEchoWeights(character),
    defaults: defaultEchoWeights(character),
  }),
  switchGear: (a, b) => useWuwaStore.getState().switchGear(a, b),
  unequipOwner: (id) => useWuwaStore.getState().unequipOwner(id),
  deleteOwner: (id) => useWuwaStore.getState().deleteOwner(id),
  equip: (character, pieces) => useWuwaStore.getState().equip(character, pieces),
}

// Also a member's card on the Team Showcase tab (shared/ui/teamCard.ts)
export function SavedResonator({ character, images }: { character: CharacterState, images: WuwaImages }) {
  const echoes = useWuwaStore((s) => s.echoes)
  const portrait = useResonatorPortrait(character.charId)
  const saveCharacter = useWuwaStore((s) => s.saveCharacter)
  const [editing, setEditing] = useState(false)
  // The Character menu (after HSR's): every other saved Resonator to switch with, and saved builds
  const characters = useWuwaStore((s) => s.characters)
  // Every Resonator, for the DPS score's team
  const roster = useMemo(() => wuwaRoster(characters), [characters])
  // Re-render when the scoring weights or the DPS score's setup change
  useBuildWeightsVersion('wuwa')

  const echoById = useMemo(() => new Map(echoes.map((echo) => [echo.id, echo])), [echoes])
  const loadout = WUWA_CHARACTER_KIND.wornBy(character, echoById)
  // Scored for this Resonator in this loadout, see stats/echoScore.ts
  const echoWeights = wuwaEchoWeights(character)
  const { stats, warnings } = computeWuwaStats(character, loadout)
  const shown = toDisplayStats(stats)
  const element = CHARACTER_INFO[character.charId]?.element
  const weapon = character.weaponId ? WEAPONS[character.weaponId] : undefined
  const cost = loadout.reduce((sum, echo) => sum + echo.cost, 0)
  const name = characterName(character.charId)

  const rows = wuwaStatRows(shown, character, element)

  return (
    <ShowcaseCard
      sidePanel
      colorKey={`wuwa:${character.charId}`}
      breakdown={{
        pieces: loadout.map((e) => ({
          key: e.id,
          label: `Cost ${e.cost} · ${ECHO_DEFINITIONS[e.defId]?.name ?? e.defId}`,
          score: scoreEcho(e, echoWeights, character.charId),
          potential: echoPotential(e, echoWeights),
          substats: e.substats.map((s) => ({ label: statLabel(s.stat), rolls: s.value / maxRoll(s.stat), weight: echoWeights[s.stat] ?? 0 })),
          farming: levellingLine(e, echoWeights),
        })),
        // Echo substats roll once, so they add up in max rolls (value / its highest roll)
        rolls: sumRolls(loadout.flatMap((e) => e.substats.map((s) => ({ stat: s.stat, rolls: s.value / maxRoll(s.stat), total: 1 }))), statLabel, echoWeights),
        sets: countSets(loadout).map(({ id, count }) => ({ id, count, name: SONATA_SETS[id]?.name ?? id, icon: images.sets[id] })),
        support: isSupport(character.charId),
        rollUnit: 'max rolls',
        farmingNote: LEVELLING_NOTE,
        benchmark: (pieces) => (
          <WuwaScoreAnalysis character={character} worn={loadout} roster={roster} echoes={echoes} setIcons={images.sets}>{pieces}</WuwaScoreAnalysis>
        ),
      }}
      name={name}
      accent={accentOf(element)}
      portrait={portrait}
      weapon={weapon
        && {
          image: images.weapons[weapon.id],
          name: weapon.name,
          meta: `${WEAPON_TYPES[weapon.weaponType] ?? 'Weapon'} · Lv ${character.weaponLevel} · R${character.refinement}`,
        }}
      info={
        <>
          <div>
            <Group justify='space-between' wrap='nowrap'>
              <Text size='xl' fw={700}>{name}</Text>
              {!editing && (
                <CharacterKindMenu
                  kind={WUWA_CHARACTER_KIND}
                  owner={character}
                  name={name}
                  owners={characters}
                  gearById={echoById}
                  onEdit={() => setEditing(true)}
                />
              )}
            </Group>
            <Group gap={6} mt={4}>
              {element && <Badge size='sm' variant='light' color={elementColor(element)}>{elementName(element)}</Badge>}
              <Text size='xs' c='dimmed'>{`Lv ${character.level} · S${character.sequence}`}</Text>
            </Group>
          </div>
          {editing && (
            <ResonatorForm
              initial={character}
              submitLabel='Save'
              onSubmit={(details) => {
                saveCharacter(details)
                setEditing(false)
              }}
              onCancel={() => setEditing(false)}
            />
          )}
          <StatList rows={rows} />
          <ScoreArea>
            <WuwaScoring
              character={character}
              worn={loadout}
              roster={roster}
              echoes={echoes}
              images={images}
              fallback={<CharacterBuildRating kind={WUWA_CHARACTER_KIND} owner={character} worn={loadout} />}
            />
          </ScoreArea>
          {cost > MAX_LOADOUT_COST && <Text size='xs' c='red'>{`Echo cost ${cost} / ${MAX_LOADOUT_COST}`}</Text>}
          <Notices messages={[...warnings, ...validateLoadout(loadout)]} />
        </>
      }
      gear={loadout.length > 0
        ? loadout.map((echo) => <EchoCard key={echo.id} echo={echo} images={images} score={scoreEcho(echo, echoWeights, character.charId)} />)
        : <Text size='sm' c='dimmed'>No echoes equipped. Pick some on the Optimizer page and equip them.</Text>}
    />
  )
}

const LEVELLING_NOTE = 'To beat: how many echoes with the same cost, set and main stat you would level to +25 on average before '
  + 'one has more weighted rolls, from Kuro\'s published substat odds. Stopping early on bad echoes costs less, but takes as '
  + 'many. How often echoes and main stats drop is not known, so there are no days, and more weighted rolls is not always '
  + 'more damage.'

function levellingLine(echo: Echo, weights: Record<string, number>): { label: string, value: string } | undefined {
  const estimate = echoEstimate(echo, weights)
  if (!estimate) return undefined
  if (estimate.kind === 'best') return { label: 'To beat', value: 'Already the best possible' }
  const echoes = Math.max(1, Math.round(estimate.echoes))
  return { label: 'To beat', value: `~${formatNumber(echoes)} ${echoes === 1 ? 'echo' : 'echoes'} to +25` }
}
