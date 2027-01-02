import {
  Button,
  Group,
  Select,
  Stack,
  Switch,
  Text,
  Tooltip,
} from '@mantine/core'
import { formatNumber } from 'lib/games/shared/format'
import { CommittedNumberInput } from 'lib/games/shared/ui/CommittedNumberInput'
import classes from 'lib/games/shared/ui/optimizer/RotationHits.module.css'
import { SavedRotations } from 'lib/games/shared/ui/optimizer/SavedRotations'
import { FormCard } from 'lib/games/shared/ui/OptimizerForm'
import type { WuwaAppliedEffect } from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  defaultRotation,
  describeHit,
  echoSkillHits,
  echoSkillText,
  type EnemySettings,
  hasEchoSkill,
  hitMultiplier,
  isFixedLine,
  mainEchoBonus,
  MAX_SKILL_LEVEL,
  type Rotation,
  SECTION_LABELS,
  statusStacksOf,
} from 'lib/games/wuwa/damage/damage'
import { energyNotKnown } from 'lib/games/wuwa/damage/energy'
import {
  modeRotation,
  type RotationMode,
  rotationModes,
} from 'lib/games/wuwa/damage/rotationModes'
import {
  DEFAULT_TUNE_CLASS,
  electroRageFactor,
  fixedLines,
  isStatus,
  type StatusKind,
  statusMultiplier,
  TUNE_BREAK_MULTIPLIER,
  type TuneClass,
} from 'lib/games/wuwa/damage/statusDamage'
import { ECHO_DEFINITIONS } from 'lib/games/wuwa/data/gameData'
import { statLabel } from 'lib/games/wuwa/types'

// The Damage row of the WuWa optimizer, like ZZZ's and Genshin's: the enemy, and how many times each skill's damage
// lines land in a rotation.

const TUNE_CLASSES: { value: TuneClass, label: string }[] = [
  { value: 'common', label: 'Common' },
  { value: 'elite', label: 'Elite' },
  { value: 'overlord', label: 'Overlord, Calamity' },
]

export function EnemyCard({ enemy, onChange }: { enemy: EnemySettings, onChange: (enemy: EnemySettings) => void }) {
  const set = (changes: Partial<EnemySettings>) => onChange({ ...enemy, ...changes })
  const number = (value: string | number) => Number(value) || 0
  return (
    <FormCard
      title='Enemy'
      size='narrow'
      description='Level and RES of the enemy you fight. What teammates give (DEF ignore, RES shred, DMG Amplified) is already counted: only add what isn&apos;t listed under Team buffs.'
    >
      <Group grow gap='xs'>
        <CommittedNumberInput size='xs' label='Level' min={1} max={150} value={enemy.level} onChange={(value) => set({ level: number(value) || 1 })} />
        <CommittedNumberInput size='xs' label='RES %' value={enemy.res} onChange={(value) => set({ res: number(value) })} />
      </Group>
      <Group grow gap='xs'>
        <CommittedNumberInput
          size='xs'
          label='DEF ignore %'
          min={0}
          max={100}
          value={enemy.defIgnore}
          onChange={(value) => set({ defIgnore: number(value) })}
        />
        <CommittedNumberInput size='xs' label='RES shred %' value={enemy.resShred} onChange={(value) => set({ resShred: number(value) })} />
      </Group>
      <CommittedNumberInput size='xs' label='DMG Amplified %' min={0} value={enemy.amplify} onChange={(value) => set({ amplify: number(value) })} />
      <Select
        size='xs'
        label='Class, for Tune and Hack damage'
        allowDeselect={false}
        value={enemy.tuneClass ?? DEFAULT_TUNE_CLASS}
        onChange={(value) => set({ tuneClass: (value ?? DEFAULT_TUNE_CLASS) as TuneClass })}
        data={TUNE_CLASSES}
      />
      <Text size='xs' c='dimmed'>DMG Amplified is the same for every loadout: it changes the damage shown, never the ranking.</Text>
    </FormCard>
  )
}

// Echoes with Echo Skill damage, for the main echo picker
const ECHO_OPTIONS = Object.values(ECHO_DEFINITIONS as Record<string, { id: string, name: string }>)
  .filter((echo) => hasEchoSkill(echo.id))
  .map((echo) => ({ value: echo.id, label: echo.name }))
  .sort((a, b) => a.label.localeCompare(b.label))

export function RotationCard({ charId, sequence, rotation, teammates, energyDefault: estimate, mainEcho, damage, onChange, onMode }: {
  charId: string,
  sequence: number,
  teammates: string[],
  // The Energy Regen asked for without a typed target
  energyDefault?: number,
  rotation: Rotation,
  // The echo in the Resonator's main slot now, picked when the rotation hasn't chosen one
  mainEcho?: string,
  // The current loadout's rotation damage, when known
  damage?: number,
  onChange: (rotation: Rotation) => void,
  // Picks a way of playing: its rotation and effect toggles together
  onMode: (rotation: Rotation, combatSettings: RotationMode['combatSettings']) => void,
}) {
  const hits = characterHits(charId)
  const modes = rotationModes(charId, teammates, sequence)
  const sections = [...new Set(hits.map((hit) => hit.section))]
  const setCount = (key: string, count: number) => {
    const counts = { ...rotation.counts }
    if (count > 0) counts[key] = count
    else delete counts[key]
    onChange({ ...rotation, counts })
  }
  // Tune and Hack lines are a percent of something else, so they stay out of the total
  const total = hits.filter((hit) => !isFixedLine(hit)).reduce((sum, hit) => sum + (rotation.counts[hit.key] ?? 0) * hitMultiplier(hit, rotation.skillLevel), 0)

  if (hits.length === 0) {
    return (
      <FormCard title='Rotation' size='wide'>
        <Text size='xs' c='dimmed'>No skill data for this Resonator yet.</Text>
      </FormCard>
    )
  }

  return (
    <FormCard
      title='Rotation'
      size='wide'
      description='How many times each damage line lands. Each line takes the DMG bonus of what the game counts it as (hover a line to see).'
    >
      <Group gap='xs' align='flex-end'>
        <Select
          size='xs'
          w={120}
          label='Skill level'
          allowDeselect={false}
          value={String(rotation.skillLevel)}
          onChange={(value) => onChange({ ...rotation, skillLevel: Number(value ?? MAX_SKILL_LEVEL) })}
          data={Array.from({ length: MAX_SKILL_LEVEL }, (_, i) => String(i + 1))}
        />
        <CommittedNumberInput
          size='xs'
          w={150}
          label='Energy Regen needed %'
          title='What the DPS score asks for, to have the Liberation back every rotation. Empty: worked out from the rotation and team. 0: nothing'
          min={0}
          max={400}
          placeholder={estimate ? `about ${estimate}` : energyNotKnown(charId) ? 'not known' : 'none'}
          value={rotation.energyTarget ?? ''}
          onChange={(value) => onChange({ ...rotation, energyTarget: value === '' ? undefined : Number(value) })}
        />
        {modes.length === 0 && <Button size='xs' variant='light' onClick={() => onChange(defaultRotation(charId, teammates))}>Default</Button>}
        {modes.map((mode) => (
          <Tooltip key={mode.id} label={mode.description}>
            <Button size='xs' variant='light' onClick={() => onMode(modeRotation(mode, rotation), mode.combatSettings)}>{mode.label}</Button>
          </Tooltip>
        ))}
        <Button size='xs' variant='subtle' onClick={() => onChange({ ...rotation, counts: {} })}>Clear</Button>
        <SavedRotations game='wuwa' characterId={charId} rotation={rotation} onLoad={onChange} />
        <Text size='xs' ml='auto'>
          {`${formatNumber(Math.round(total))}% in total${damage !== undefined ? ` · ${formatNumber(Math.round(damage))} damage now` : ''}`}
        </Text>
      </Group>
      <div className={classes.hitList}>
        {sections.map((section) => (
          <Stack key={section} gap={4}>
            <Text size='xs' fw={600}>{SECTION_LABELS[section] ?? section}</Text>
            {hits.filter((hit) => hit.section === section).map((hit) => (
              <div key={hit.key} className={classes.hitRow}>
                <Text size='xs' className={classes.hitLabel} title={`${hit.label} (${describeHit(hit)})`}>{hit.label}</Text>
                <Text size='xs' c='dimmed' ta='right'>{`${hitMultiplier(hit, rotation.skillLevel).toFixed(1)}%`}</Text>
                <CommittedNumberInput
                  size='xs'
                  min={0}
                  max={99}
                  hideControls
                  aria-label={`${hit.label} count`}
                  placeholder='0'
                  value={rotation.counts[hit.key] ?? ''}
                  onChange={(value) => setCount(hit.key, Number(value) || 0)}
                />
              </div>
            ))}
          </Stack>
        ))}
        <FixedLines charId={charId} rotation={rotation} setCount={setCount} onChange={onChange} />
        <EchoSkillLines charId={charId} rotation={rotation} mainEcho={mainEcho} onChange={onChange} />
      </div>
    </FormCard>
  )
}

// Negative Status hits, each with the stacks it lands at, and Tune Break: a fixed amount no echo changes
function FixedLines({ charId, rotation, setCount, onChange }: {
  charId: string,
  rotation: Rotation,
  setCount: (key: string, count: number) => void,
  onChange: (rotation: Rotation) => void,
}) {
  const setStacks = (kind: StatusKind, stacks: number) => onChange({ ...rotation, statusStacks: { ...rotation.statusStacks, [kind]: stacks } })
  return (
    <Stack gap={4}>
      <Text size='xs' fw={600}>Negative Status and Tune Break</Text>
      {fixedLines(charId).map(({ key, label, kind }) => {
        const stacks = isStatus(kind) ? statusStacksOf(rotation, kind) : 0
        const multiplier = isStatus(kind)
          ? statusMultiplier(kind, stacks) * (kind === 'flare' ? electroRageFactor(rotation.electroRage) : 1)
          : TUNE_BREAK_MULTIPLIER
        return (
          <Stack key={key} gap={4}>
            <div className={classes.hitRow}>
              <Text size='xs' className={classes.hitLabel} title={`${label} (fixed damage)`}>{label}</Text>
              <Text size='xs' c='dimmed' ta='right'>{`${multiplier.toFixed(1)}%`}</Text>
              <CommittedNumberInput
                size='xs'
                min={0}
                max={99}
                hideControls
                aria-label={`${label} count`}
                placeholder='0'
                value={rotation.counts[key] ?? ''}
                onChange={(value) => setCount(key, Number(value) || 0)}
              />
            </div>
            {isStatus(kind) && (
              <div className={classes.hitRow}>
                <Text size='xs' c='dimmed' className={classes.hitLabel}>{charId === 'hiyuki' ? 'at a stack limit of' : 'at this many stacks'}</Text>
                <span />
                <CommittedNumberInput
                  size='xs'
                  min={1}
                  max={60}
                  hideControls
                  aria-label={`${label} stacks`}
                  value={stacks}
                  onChange={(value) => setStacks(kind, Number(value) || 1)}
                />
              </div>
            )}
            {kind === 'flare' && (
              <div className={classes.hitRow}>
                <Text size='xs' c='dimmed' className={classes.hitLabel}>and this much Electro Rage (+10% each)</Text>
                <span />
                <CommittedNumberInput
                  size='xs'
                  min={0}
                  max={60}
                  hideControls
                  aria-label='Electro Rage stacks'
                  placeholder='0'
                  value={rotation.electroRage || ''}
                  onChange={(value) => onChange({ ...rotation, electroRage: Number(value) || undefined })}
                />
              </div>
            )}
          </Stack>
        )
      })}
      <Text size='xs' c='dimmed'>
        A fixed amount: ATK, CRIT and DMG Bonus don&apos;t change it. Of all echoes, only a full Reel of Spliced Memories raises it (Tune damage).
      </Text>
    </Stack>
  )
}

// The main echo's Echo Skill hits. An echo picked here is the main one of every loadout searched; without one the search picks
function EchoSkillLines({ charId, rotation, mainEcho, onChange }: {
  charId: string,
  rotation: Rotation,
  mainEcho?: string,
  onChange: (rotation: Rotation) => void,
}) {
  const echoId = rotation.echo?.id ?? (mainEcho && hasEchoSkill(mainEcho) ? mainEcho : undefined)
  const counts = rotation.echo?.counts ?? {}
  const hits = echoId ? echoSkillHits(echoId) : []
  const text = echoId ? echoSkillText(echoId) : ''
  // What this echo gives in the main slot, counted when ranking by rotation damage
  const main = mainEchoBonus(echoId, charId)
  const mainSlot = [
    ...Object.entries(main.stats).map(([stat, value]) => `+${value}% ${statLabel(stat)}`),
    ...(main.echoDmg ? [`+${main.echoDmg}% Echo Skill DMG`] : []),
    ...(main.coordinatedDmg ? [`+${main.coordinatedDmg}% Coordinated Attack DMG`] : []),
  ].join(', ')
  const setCount = (key: string, count: number) => {
    if (!echoId) return
    const next = { ...counts }
    if (count > 0) next[key] = count
    else delete next[key]
    onChange({ ...rotation, echo: { id: echoId, counts: next } })
  }
  return (
    <Stack gap={4}>
      <Text size='xs' fw={600}>Echo Skill</Text>
      <Select
        size='xs'
        searchable
        placeholder='Main echo'
        value={echoId ?? null}
        onChange={(id) => onChange({ ...rotation, echo: id ? { id, counts: {} } : undefined })}
        data={ECHO_OPTIONS}
      />
      {hits.map((hit, i) => (
        <div key={hit.key} className={classes.hitRow}>
          <Text size='xs' className={classes.hitLabel} title={text}>{`Hit ${i + 1} (${hit.stat.toUpperCase()}${hit.element ? `, ${hit.element}` : ''})`}</Text>
          <Text size='xs' c='dimmed' ta='right'>{`${hit.multiplier.toFixed(1)}%`}</Text>
          <CommittedNumberInput
            size='xs'
            min={0}
            max={99}
            hideControls
            aria-label={`Echo Skill hit ${i + 1} count`}
            placeholder='0'
            value={counts[hit.key] ?? ''}
            onChange={(value) => setCount(hit.key, Number(value) || 0)}
          />
        </div>
      ))}
      {echoId && (
        <Text size='xs' c='dimmed' title={text}>
          {`Highest rank. ${rotation.echo ? 'Assumes this echo is in the main slot; hover' : 'Hover'} a hit for the skill text.`}
        </Text>
      )}
      {mainSlot && <Text size='xs' c='dimmed'>{`Main slot: ${mainSlot}`}</Text>}
    </Stack>
  )
}

// The Resonator's own kit effects (damage/combatEffects.ts), with toggles; they count only in rotation damage
// The kit's effects (Own effects), or with a title the full-set Sonata effects
export function KitEffectsCard({ name, applied, onSetting, title = 'Own effects', description, emptyText = 'No kit effects for this Resonator yet.' }: {
  name: string,
  applied: WuwaAppliedEffect[],
  onSetting: (id: string, value: boolean | number) => void,
  title?: string,
  description?: string,
  emptyText?: string,
}) {
  return (
    <FormCard title={title} size='wide' description={description ?? `What ${name}'s kit does in combat, counted only when ranking by rotation damage.`}>
      {applied.length === 0
        ? <Text size='xs' c='dimmed'>{emptyText}</Text>
        : (
          <Stack gap='sm'>
            {applied.map(({ effect, setting, counted, reason }) => (
              <Group key={effect.id} justify='space-between' align='flex-end' wrap='nowrap' gap='sm'>
                <Stack gap={2} style={{ minWidth: 0, flex: 1 }}>
                  <Text size='xs' c={counted ? undefined : 'dimmed'}>{effect.label}</Text>
                  {!counted && reason && <Text size='xs' c='dimmed'>{reason}</Text>}
                </Stack>
                {effect.toggle?.kind === 'switch' && (
                  <Switch
                    size='xs'
                    label={effect.toggle.label}
                    checked={setting !== false}
                    onChange={(event) => onSetting(effect.id, event.currentTarget.checked)}
                  />
                )}
                {effect.toggle?.kind === 'stacks' && (
                  <CommittedNumberInput
                    size='xs'
                    w={150}
                    label={effect.toggle.label}
                    min={0}
                    max={effect.toggle.max}
                    value={typeof setting === 'number' ? setting : 0}
                    onChange={(value) => onSetting(effect.id, Math.max(0, Number(value) || 0))}
                  />
                )}
                {!effect.toggle && <Text size='xs' c='dimmed'>Always on</Text>}
              </Group>
            ))}
          </Stack>
        )}
    </FormCard>
  )
}
