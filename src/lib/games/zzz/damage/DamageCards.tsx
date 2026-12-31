import {
  Button,
  Group,
  Select,
  Stack,
  Switch,
  Text,
} from '@mantine/core'
import { formatNumber } from 'lib/games/shared/format'
import { CommittedNumberInput } from 'lib/games/shared/ui/CommittedNumberInput'
import classes from 'lib/games/shared/ui/optimizer/RotationHits.module.css'
import { SavedRotations } from 'lib/games/shared/ui/optimizer/SavedRotations'
import { FormCard } from 'lib/games/shared/ui/OptimizerForm'
import type { ZzzAppliedEffect } from 'lib/games/zzz/damage/combatEffects'
import {
  abloomPerAp,
  abloomScalesWithMastery,
  abloomShareMultiplier,
  agentHits,
  type AnomalyHit,
  anomalyHitAt,
  anomalyHits,
  anomalyMultiplier,
  ariaAbloomPerAm,
  coreOf,
  DEFAULT_SKILL_LEVEL,
  defaultRotation,
  type EnemyDebuffs,
  type EnemySettings,
  HIT_CATEGORY_LABELS,
  hitKey,
  hitMultiplierIn,
  polarityFlat,
  polarityShareOf,
  type Rotation,
  rotationAnomalyMultiplier,
  rotationAtLevels,
  rotationMultiplier,
  skillLevelOf,
} from 'lib/games/zzz/damage/damage'
import {
  CORE_SKILL_NAMES,
  MAX_CORE_SKILL,
} from 'lib/games/zzz/data/agentLevels'
import {
  AWAKENED_AGENTS,
  MAX_POTENTIAL,
  POTENTIAL_SETTING,
} from 'lib/games/zzz/data/awakenedPotential'
import {
  MAX_SKILL_LEVEL,
  SKILL_CATEGORIES,
  SKILL_CATEGORY_LABELS,
  type SkillCategory,
  type SkillLevels,
} from 'lib/games/zzz/data/skillLevels'

// The Damage row of the ZZZ optimizer, after HSR's enemy settings and combo drawer: who the enemy is, and how many times
// each skill hit lands in a rotation. The optimizer can then rank builds by the rotation's damage (damage/damage.ts).

// The stunned switch and its multiplier: one setting, on the Enemy card and by the rotation
function StunnedFields({ enemy, label, onChange }: { enemy: EnemySettings, label: string, onChange: (enemy: EnemySettings) => void }) {
  return (
    <>
      <Switch size='xs' label={label} checked={enemy.stunned} onChange={(event) => onChange({ ...enemy, stunned: event.currentTarget.checked })} />
      {enemy.stunned && (
        <CommittedNumberInput
          size='xs'
          label='Stun DMG multiplier %'
          min={100}
          value={enemy.stunMultiplier}
          onChange={(value) => onChange({ ...enemy, stunMultiplier: Number(value) || 100 })}
        />
      )}
    </>
  )
}

// An anomaly line's multiplier as the card shows it; Abloom's grows with Anomaly Proficiency (Anomaly Mastery for Aria),
// Polarity Disorder's with Anomaly Proficiency
function anomalyText(agentId: string, element: string, line: AnomalyHit, rotation: Rotation): string {
  const hit = anomalyHitAt(line, rotation)
  if (hit.kind === 'polarity') {
    const share = polarityShareOf(agentId, hit) * anomalyMultiplier(agentId, element, 'disorder', rotation.disorderAfter)
    const flat = polarityFlat(agentId, hit, skillLevelOf(rotation, hit.category ?? 'special'))
    return flat ? `${share.toFixed(1)}% + ${Number(flat.toFixed(2))} x AP` : `${share.toFixed(1)}%`
  }
  if (hit.share || hit.fixed) return `${abloomShareMultiplier(hit).toFixed(1)}%`
  if (hit.kind === 'abloom') {
    return abloomScalesWithMastery(agentId)
      ? `${(ariaAbloomPerAm(hit.attribute ?? element, coreOf(rotation)) * 10).toFixed(2)}% / 10 AM`
      : `${(abloomPerAp(hit.attribute ?? element, coreOf(rotation)) * 10).toFixed(2)}% / 10 AP`
  }
  return `${anomalyMultiplier(agentId, element, hit.kind, rotation.disorderAfter, hit.attribute).toFixed(1)}%`
}

export function EnemyCard({ enemy, debuffs, teamElements = [], onChange }: {
  enemy: EnemySettings,
  debuffs: EnemyDebuffs,
  // The squad's attributes: Windswept needs a Wind agent, Frostbite an Ice agent
  teamElements?: string[],
  onChange: (enemy: EnemySettings) => void,
}) {
  const set = (changes: Partial<EnemySettings>) => onChange({ ...enemy, ...changes })
  const fromTeam = [
    debuffs.defShred ? `${debuffs.defShred}% DEF shred` : '',
    debuffs.resShred ? `${debuffs.resShred}% RES shred` : '',
    debuffs.dmgTaken ? `${debuffs.dmgTaken}% more DMG taken` : '',
    debuffs.stunAlways ? `stun multiplier +${debuffs.stunAlways}%, stunned or not` : '',
    debuffs.stunBonus ? `stun multiplier +${debuffs.stunBonus}%` : '',
    debuffs.directDmg ? `direct DMG +${debuffs.directDmg}%` : '',
  ].filter(Boolean)
  return (
    <FormCard title='Enemy' size='narrow' description='DEF and RES of the enemy you fight. The team row adds its shred on top.'>
      <Group grow gap='xs'>
        <CommittedNumberInput size='xs' label='DEF' min={0} value={enemy.def} onChange={(value) => set({ def: Number(value) || 0 })} />
        <CommittedNumberInput size='xs' label='RES %' value={enemy.res} onChange={(value) => set({ res: Number(value) || 0 })} />
      </Group>
      <StunnedFields enemy={enemy} label='Stunned' onChange={onChange} />
      {teamElements.includes('Wind') && (
        <Switch
          size='xs'
          label='Windswept (direct DMG +10%)'
          checked={!!enemy.windswept}
          onChange={(event) => set({ windswept: event.currentTarget.checked })}
        />
      )}
      {teamElements.includes('Ice') && (
        <Switch
          size='xs'
          label='Frostbite (CRIT DMG +10%)'
          checked={!!enemy.frostbite}
          onChange={(event) => set({ frostbite: event.currentTarget.checked })}
        />
      )}
      <Text size='xs' c='dimmed'>{fromTeam.length ? `From the team: ${fromTeam.join(', ')}` : 'No shred from the team'}</Text>
    </FormCard>
  )
}

export function RotationCard({ agentId, element, teamElements = [], scaling = 'ATK', levels, rotation: picked, damage, enemy, onEnemy, onChange }: {
  agentId: string,
  // The agent's attribute, for the anomaly it triggers
  element: string,
  // The squad's attributes: a Wind agent lets the others set off Vortex
  teamElements?: string[],
  // What skill hits scale on: ATK, or Sheer Force for Rupture agents
  scaling?: string,
  // The agent's own skill levels, which count unless others are picked here
  levels: SkillLevels,
  rotation: Rotation,
  // The current build's rotation damage, when known
  damage?: number,
  // The Enemy card's settings, for the stunned switch
  enemy: EnemySettings,
  onEnemy: (enemy: EnemySettings) => void,
  onChange: (rotation: Rotation) => void,
}) {
  const hits = agentHits(agentId)
  const rotation = rotationAtLevels(picked, levels)
  const categories = [...new Set(hits.map((hit) => hit.category))]
  const setCount = (key: string, count: number) => {
    const counts = { ...picked.counts }
    if (count > 0) counts[key] = count
    else delete counts[key]
    onChange({ ...picked, counts })
  }
  // The agent's own level isn't saved, so it follows the agent
  const setLevel = (category: SkillCategory, level: number) => {
    const { [category]: _, ...others } = picked.levels ?? {}
    const follows = level === levels[category] && picked.skillLevel === DEFAULT_SKILL_LEVEL
    onChange({ ...picked, levels: follows ? others : { ...others, [category]: level } })
  }
  const total = rotationMultiplier(agentId, rotation)
  const anomalies = anomalyHits(agentId, element, teamElements)
  const anomalyTotal = rotationAnomalyMultiplier(agentId, element, rotation, teamElements)
  const hasVortex = anomalies.some((hit) => hit.kind === 'vortex')

  if (hits.length === 0) {
    return (
      <FormCard title='Rotation' size='wide'>
        <Text size='xs' c='dimmed'>No skill data for this agent yet.</Text>
      </FormCard>
    )
  }

  return (
    <FormCard
      title='Rotation'
      size='wide'
      description='How many times each hit lands. The skill levels follow the agent, Mindscape levels included, until you pick others here. Damage is the average of the whole rotation, crits counted at their rate.'
    >
      <Group gap='xs' align='flex-end'>
        {SKILL_CATEGORIES.map((category) => (
          <Select
            key={category}
            size='xs'
            w={104}
            label={SKILL_CATEGORY_LABELS[category]}
            aria-label={`${SKILL_CATEGORY_LABELS[category]} level`}
            allowDeselect={false}
            value={String(skillLevelOf(rotation, category))}
            onChange={(value) => setLevel(category, Number(value ?? levels[category]))}
            data={Array.from({ length: MAX_SKILL_LEVEL }, (_, i) => ({ value: String(i + 1), label: `Lv ${i + 1}` }))}
          />
        ))}
        <Button size='xs' variant='light' onClick={() => onChange(defaultRotation(agentId, element, teamElements))}>Default</Button>
        <Button size='xs' variant='subtle' onClick={() => onChange({ ...picked, counts: {} })}>Clear</Button>
        <SavedRotations game='zzz' characterId={agentId} rotation={picked} onLoad={onChange} />
        <Text size='xs' ml='auto'>
          {`${formatNumber(Math.round(total))}% of ${scaling}${anomalyTotal ? ` + ${formatNumber(Math.round(anomalyTotal))}% anomaly` : ''} in total${
            damage !== undefined ? ` · ${formatNumber(Math.round(damage))} damage now` : ''
          }`}
        </Text>
      </Group>
      <Group gap='md' align='flex-end'>
        <StunnedFields enemy={enemy} label='Enemy stunned for the whole rotation' onChange={onEnemy} />
      </Group>
      <div className={classes.hitList}>
        {categories.map((category) => (
          <Stack key={category} gap={4}>
            <Text size='xs' fw={600}>{HIT_CATEGORY_LABELS[category] ?? category}</Text>
            {hits.filter((hit) => hit.category === category).map((hit) => (
              <div key={hitKey(hit)} className={classes.hitRow}>
                <Text size='xs' className={classes.hitLabel} title={hit.label}>{hit.aftershock ? `${hit.label} (Aftershock)` : hit.label}</Text>
                <Text size='xs' c='dimmed' ta='right'>{`${hitMultiplierIn(hit, rotation).toFixed(1)}%`}</Text>
                <CommittedNumberInput
                  size='xs'
                  min={0}
                  max={99}
                  hideControls
                  aria-label={`${hit.label} count`}
                  placeholder='0'
                  value={rotation.counts[hitKey(hit)] ?? ''}
                  onChange={(value) => setCount(hitKey(hit), Number(value) || 0)}
                />
              </div>
            ))}
          </Stack>
        ))}
        {anomalies.length > 0 && (
          <Stack gap={4}>
            <Text size='xs' fw={600}>Attribute Anomaly</Text>
            {anomalies.map((hit) => (
              <div key={hit.key} className={classes.hitRow}>
                <Text size='xs' className={classes.hitLabel} title={hit.label}>{hit.label}</Text>
                <Text size='xs' c='dimmed' ta='right'>
                  {anomalyText(agentId, element, hit, rotation)}
                </Text>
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
            <CommittedNumberInput
              size='xs'
              label={hasVortex ? 'Disorder / Vortex after (seconds of the anomaly)' : 'Disorder after (seconds of the anomaly)'}
              min={0}
              max={hasVortex ? 30 : 20}
              step={0.5}
              value={rotation.disorderAfter ?? 0}
              onChange={(value) => onChange({ ...picked, disorderAfter: Math.max(0, Number(value) || 0) })}
            />
            <Text size='xs' c='dimmed'>No CRIT unless a kit says so; scales with Anomaly Proficiency and agent level.</Text>
          </Stack>
        )}
      </div>
    </FormCard>
  )
}

// The agent's own kit effects (damage/combatEffects.ts), with toggles; they count only in rotation damage
export function KitEffectsCard({ agentId, name, core, potential, applied, onSetting }: {
  agentId: string,
  name: string,
  // The agent's Core Skill level (0-6)
  core: number,
  // The Awakened Potential level that counts (0-6), for agents who have one
  potential: number,
  applied: ZzzAppliedEffect[],
  onSetting: (id: string, value: boolean | number) => void,
}) {
  return (
    <FormCard
      title='Own effects'
      size='wide'
      description={`What ${name}'s kit, W-Engine and the set filter's sets do in combat, counted only when ranking by rotation damage.${
        core < MAX_CORE_SKILL ? ` The text gives Core Skill F's numbers; the damage uses ${name}'s own (Core Skill ${CORE_SKILL_NAMES[core]}).` : ''
      }`}
    >
      {AWAKENED_AGENTS.has(agentId) && (
        <Group justify='space-between' align='flex-end' gap='sm'>
          <Switch
            size='xs'
            label='Awakened Potential'
            checked={potential > 0}
            onChange={(event) => onSetting(POTENTIAL_SETTING, event.currentTarget.checked)}
          />
          {potential > 0 && (
            <Select
              size='xs'
              w={150}
              aria-label='Awakened Potential level'
              allowDeselect={false}
              value={String(potential)}
              onChange={(value) => onSetting(POTENTIAL_SETTING, Number(value ?? potential))}
              data={Array.from({ length: MAX_POTENTIAL }, (_, i) => ({ value: String(i + 1), label: `Level ${i + 1}` }))}
            />
          )}
        </Group>
      )}
      {applied.length === 0
        ? <Text size='xs' c='dimmed'>No kit or gear effects for this agent yet.</Text>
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
                    value={typeof setting === 'number' ? setting : effect.toggle.start ?? effect.toggle.max}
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
