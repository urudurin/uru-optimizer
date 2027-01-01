import {
  Button,
  Drawer,
  Group,
  SegmentedControl,
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
} from '@mantine/core'
import {
  IconCopy,
  IconRefresh,
  IconRotate,
  IconSettings,
  IconSwords,
} from '@tabler/icons-react'
import { OverlayText } from 'lib/characterPreview/CharacterPreviewComponents'
import scoreClasses from 'lib/characterPreview/scoring/ShowcaseSimScore.module.css'
import type { GameId } from 'lib/games/games'
import type { DamageScore } from 'lib/games/shared/damageScore'
import { formatNumber } from 'lib/games/shared/format'
import { type GearScore } from 'lib/games/shared/gearScore'
import {
  mergeSettings,
  optimizerSettingsStore,
} from 'lib/games/shared/optimizerSettings'
import { presetImportStore } from 'lib/games/shared/presetImports'
import {
  customDefaults,
  type ScoringMode,
  scoringStore,
} from 'lib/games/shared/scoringOverrides'
import {
  SUPPORT_SCORE_LABEL,
  type SupportScore,
} from 'lib/games/shared/supportScore'
import {
  NO_SET,
  resolveTeammate,
  type TeammateOverrides,
} from 'lib/games/shared/teammateOverrides'
import {
  benchmarkTitle,
  BuildRating,
  DPS_SCORE_LABEL,
  type NoWeapon,
} from 'lib/games/shared/ui/BuildRating'
import classes from 'lib/games/shared/ui/CharacterScoring.module.css'
import {
  CombatStats,
  type CombatStatsRows,
} from 'lib/games/shared/ui/CombatStats'
import type { OverrideMember } from 'lib/games/shared/ui/optimizer/TeammateOverrideCard'
import { useCardScoreView } from 'lib/games/shared/ui/scoreView'
import { StatList } from 'lib/games/shared/ui/Showcase'
import { useTeamCard } from 'lib/games/shared/ui/teamCard'
import {
  type ReactNode,
  useEffect,
  useState,
} from 'react'
import teammateClasses from 'style/teammateCard.module.css'

// The characters pages' DPS score, after HSR's character screen (lib/characterPreview/scoring/ShowcaseSimScore.tsx):
// worked out on the page from a scoring setup, with the team under the score, Default / Custom and a settings button
// that opens the setup. As in HSR, Custom is a scoring setup of its own (shared/scoringOverrides.ts,
// <game>-scoring-overrides), apart from the optimizer's settings; Default is the character's metadata simulation, or
// the kit alone (no team, the default enemy and rotation) without one, and is what a character starts on. Each game
// (genshin/ui/GenshinScoring.tsx, zzz/ui/ZzzScoring.tsx, wuwa/ui/WuwaScoring.tsx) works the score out and passes
// the setup's cards.

export type { ScoringMode }

type ScoringFields = { teammateOverrides: TeammateOverrides }

export type ScoringSetup<T> = {
  mode: ScoringMode,
  setMode: (mode: ScoringMode) => void,
  // The setup being scored (Default or Custom)
  settings: T,
  // The Custom setup: the saved one, or a copy of Default until it's edited
  custom: T,
  customSaved: boolean,
  // Changes the Custom setup and scores Custom, like changing a teammate on HSR's showcase
  edit: (change: Partial<T>) => void,
  // HSR's sync teammates: every teammate as in the roster (their own rank, weapon and sets)
  syncTeammates: () => void,
  // Copies the optimizer's team, enemy, rotation and effects for this character into Custom
  copyFromOptimizer: () => void,
  hasOptimizerSettings: boolean,
  // Drops the Custom setup and scores Default
  resetCustom: () => void,
}

// defaults: the Default setup (scoringDefaults: the simulation, or the kit alone); kitAlone: the optimizer's damage
// defaults, under its saved settings when copying them. fit: what else changes with the team (ZZZ's combat conditions)
export function useScoringSetup<T extends ScoringFields & { teammates: string[] }>(
  game: string,
  characterId: string,
  defaults: T,
  kitAlone: T,
  fit: (settings: T, teammates: string[]) => T = (settings, teammates) => ({ ...settings, teammates }),
): ScoringSetup<T> {
  const store = scoringStore(game)
  // Re-render when the user's presets file changes: it can give the character a Default team (shared/presetImports.ts)
  presetImportStore(game as GameId)((s) => s.stored)
  presetImportStore(game as GameId)((s) => s.enabled)
  const mode = store((s) => s.modes[characterId]) ?? 'default'
  const saved = store((s) => s.overrides.byCharacter[characterId])
  const optimizerSaved = optimizerSettingsStore(`${game}-optimizer-settings`)((s) => s.saved.byCharacter[characterId])
  const merged = mergeSettings(customDefaults(defaults), saved)
  const custom = fit(merged, merged.teammates)
  // On the Team Showcase tab: with the other members as they were synced, on whichever setup is picked
  const team = useTeamCard()?.synced
  const own = mode === 'default' ? defaults : custom
  const { setMode, setOverride } = store.getState()
  const edit = (change: Partial<T>) => {
    const current = mergeSettings(customDefaults(defaults), store.getState().overrides.byCharacter[characterId])
    setOverride(characterId, { ...current, ...change })
    if (mode !== 'custom') setMode(characterId, 'custom')
  }
  return {
    mode,
    setMode: (next) => setMode(characterId, next),
    settings: team ? { ...fit(customDefaults(own), team.teammates), teammateOverrides: team.overrides } : own,
    custom,
    customSaved: saved !== undefined,
    edit,
    syncTeammates: () => edit({ teammateOverrides: {} } as Partial<T>),
    copyFromOptimizer: () => edit(mergeSettings(kitAlone, optimizerSaved)),
    hasOptimizerSettings: optimizerSaved !== undefined,
    resetCustom: () => {
      setOverride(characterId, undefined)
      setMode(characterId, 'default')
    },
  }
}

// rank: 'C0'; the weapon and worn 4-piece (WuWa: full set) they count with
export type ScoringTeammate = {
  id: string,
  name: string,
  icon?: string,
  rank?: string,
  weapon?: { name: string, icon?: string, refinement: number },
  set?: { name: string, icon?: string },
}

type NameAndIcon = { name: string, icon?: string }

// The team of the scored setup, with the gear each member counts with: theirs (members) under the setup's changes
export function scoringTeammates(
  { teammates, teammateOverrides }: { teammates: string[], teammateOverrides: TeammateOverrides },
  members: OverrideMember[],
  rankPrefix: string,
  of: { mate: (id: string) => NameAndIcon, weapon: (id: string) => NameAndIcon, set: (id: string) => NameAndIcon },
): ScoringTeammate[] {
  return teammates.map((id) => {
    const member = members.find((m) => m.id === id)
    if (!member) return { id, ...of.mate(id) }
    const { rank, weaponId, refinement, fourPiece } = resolveTeammate(member.roster, teammateOverrides[id])
    return {
      id,
      ...of.mate(id),
      rank: `${rankPrefix}${rank}`,
      ...(weaponId ? { weapon: { ...of.weapon(weaponId), refinement } } : {}),
      ...(fourPiece && fourPiece !== NO_SET ? { set: of.set(fourPiece) } : {}),
    }
  })
}

// HSR's teammate under the score (ShowcaseSimScore.tsx CharacterPreviewScoringTeammate): their rank, weapon and set
function Teammate({ mate, onClick }: { mate?: ScoringTeammate, onClick: () => void }) {
  const gear = mate && [mate.rank, mate.weapon && `${mate.weapon.name} R${mate.weapon.refinement}`, mate.set?.name].filter(Boolean).join(' · ')
  return (
    <Tooltip label={mate ? `${mate.name}${gear ? `: ${gear}` : ''}` : 'Add a teammate'}>
      <UnstyledButton onClick={onClick} className={classes.mate} aria-label={mate ? `Teammate ${mate.name}` : 'Add a teammate'}>
        <div className={teammateClasses.iconWrapper}>
          {mate?.icon
            ? <img src={mate.icon} alt={mate.name} className={`${teammateClasses.teammateAvatar} ${classes.avatar}`} />
            : <div className={`${teammateClasses.teammateAvatar} ${classes.noArt}`}>{mate ? mate.name.slice(0, 2) : '+'}</div>}
          {mate?.rank && <OverlayText text={mate.rank} top={-12} />}
        </div>
        {mate?.weapon && (
          <div className={teammateClasses.iconWrapper}>
            {mate.weapon.icon
              ? <img src={mate.weapon.icon} alt={mate.weapon.name} className={classes.weapon} />
              : <div className={`${classes.weapon} ${classes.noArt}`}>{mate.weapon.name.slice(0, 2)}</div>}
            {mate.set?.icon && <img src={mate.set.icon} alt={mate.set.name} className={teammateClasses.relicBadge} />}
            <OverlayText text={`R${mate.weapon.refinement}`} top={-16} />
          </div>
        )}
      </UnstyledButton>
    </Tooltip>
  )
}

const SETTINGS = 'settings'

export function CharacterScoringPanel(
  { name, score, waiting, gearRating, supportRating, noWeapon, combatStats, scoring, teammates, slots, defaultText, setup }: {
    name: string,
    // Undefined while the first one is worked out
    score: DamageScore | undefined,
    // Being worked out (shared/scoreQueue.ts): the ratings are the last ones
    waiting?: boolean,
    // Supports: their support score leads (shared/supportScore.ts), or their gear score when nothing they give grows with
    // their stats
    gearRating?: { score?: GearScore, label: string },
    supportRating?: SupportScore,
    // Set while the character has no weapon: shown instead of the DPS or support score
    noWeapon?: NoWeapon,
    // The stats in this setup, with the character's role (shared/ui/CombatStats.tsx)
    combatStats?: CombatStatsRows,
    // useScoringSetup's result (the setup's type doesn't matter here)
    scoring: Omit<ScoringSetup<unknown>, 'settings' | 'custom' | 'edit'>,
    teammates: ScoringTeammate[],
    // Teammate slots shown (Genshin and WuWa 3, ZZZ 2)
    slots: number,
    // What Default means for this game
    defaultText: string,
    // The setup drawer's cards (team, enemy, rotation, effects); they edit Custom
    setup: ReactNode,
  },
) {
  const [open, setOpen] = useState(false)
  const teamCard = useTeamCard()
  const { mode, setMode } = scoring
  const rating = supportRating ?? gearRating?.score
  const onTitle = useCardScoreView()?.onTitle
  // With a gear score on the card the analysis is still of the DPS score
  const title = score && !waiting ? benchmarkTitle(supportRating?.measures) : undefined
  useEffect(() => {
    if (title) onTitle?.(title)
  }, [title, onTitle])
  const openSetup = () => {
    if (mode !== 'custom') setMode('custom')
    setOpen(true)
  }
  return (
    <Stack gap={6} align='center'>
      {/* HSR's Combo DMG at the end of the stats. Not for supports: it isn't why they're played */}
      {!rating && !noWeapon && (
        <div className={classes.damage}>
          <StatList
            rows={[{ key: 'damage', icon: <IconSwords size={16} />, label: 'Rotation DMG', value: score ? formatNumber(Math.round(score.damage)) : '…' }]}
          />
        </div>
      )}
      <BuildRating
        score={rating ?? score}
        label={supportRating ? SUPPORT_SCORE_LABEL : gearRating?.score ? gearRating.label : DPS_SCORE_LABEL}
        noWeapon={noWeapon}
        waiting={waiting}
      />
      <div className={classes.team}>
        {Array.from({ length: slots }, (_, index) => <Teammate key={index} mate={teammates[index]} onClick={openSetup} />)}
      </div>
      {!teamCard && (
        <Tooltip multiline w={300} label={mode === 'default' ? defaultText : 'Custom: your own scoring setup for this character.'}>
          <SegmentedControl
            size='xs'
            fullWidth
            w='100%'
            aria-label='Scoring setup'
            className={scoreClasses.teamSelectPanel}
            styles={{ root: { background: 'transparent', margin: 0 } }}
            value={mode}
            onChange={(value) => (value === SETTINGS ? openSetup() : setMode(value as ScoringMode))}
            data={[
              { value: 'default', label: 'Default' },
              {
                value: SETTINGS,
                label: (
                  <span className={classes.settings}>
                    <IconSettings size={16} aria-label='Scoring setup' />
                  </span>
                ),
              },
              { value: 'custom', label: 'Custom' },
            ]}
          />
        </Tooltip>
      )}
      {combatStats && !noWeapon && <CombatStats {...combatStats} energy={waiting ? undefined : (supportRating ?? score)?.energy} />}

      <Drawer opened={open} onClose={() => setOpen(false)} position='right' size={900} title={`Scoring setup · ${name}`}>
        <Stack gap='md'>
          <Text size='xs' c='dimmed'>
            {`Custom scoring for ${name}, kept apart from the optimizer (its team and rotation don't change). ${
              scoring.customSaved ? '' : 'It starts as a copy of Default. '
            }${defaultText}`}
          </Text>
          <Group gap='xs'>
            <Tooltip label='Every teammate as in your roster: their own rank, weapon and sets'>
              <Button size='xs' variant='default' leftSection={<IconRefresh size={14} />} onClick={scoring.syncTeammates}>
                Sync teammates
              </Button>
            </Tooltip>
            <Tooltip
              label={scoring.hasOptimizerSettings
                ? 'The optimizer\'s team, enemy, rotation and effects for this character'
                : 'No optimizer settings saved for this character yet'}
            >
              <Button
                size='xs'
                variant='default'
                leftSection={<IconCopy size={14} />}
                disabled={!scoring.hasOptimizerSettings}
                onClick={scoring.copyFromOptimizer}
              >
                Copy from optimizer
              </Button>
            </Tooltip>
            <Tooltip label='Drop the Custom setup and score Default'>
              <Button
                size='xs'
                variant='default'
                leftSection={<IconRotate size={14} />}
                disabled={!scoring.customSaved}
                onClick={() => {
                  scoring.resetCustom()
                  setOpen(false)
                }}
              >
                Reset to Default
              </Button>
            </Tooltip>
          </Group>
          <Group align='flex-start' gap='md'>
            {setup}
          </Group>
        </Stack>
      </Drawer>
    </Stack>
  )
}
