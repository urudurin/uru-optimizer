import {
  Button,
  Group,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Text,
} from '@mantine/core'
import {
  buildCoreSkill,
  CORE_SKILL_NAMES,
  MAX_AGENT_LEVEL,
  MAX_CORE_SKILL,
} from 'lib/games/zzz/data/agentLevels'
import {
  AWAKENED_AGENTS,
  clampPotential,
  MAX_POTENTIAL,
} from 'lib/games/zzz/data/awakenedPotential'
import type { ZzzImages } from 'lib/games/zzz/data/images'
import {
  MAX_OWN_SKILL_LEVEL,
  ownSkillLevel,
  SKILL_CATEGORIES,
  SKILL_CATEGORY_LABELS,
} from 'lib/games/zzz/data/skillLevels'
import {
  buildWEngineLevel,
  MAX_W_ENGINE_LEVEL,
} from 'lib/games/zzz/data/wEngineLevels'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import { ZzzWEngineSelect } from 'lib/games/zzz/ui/pickers'
import { useState } from 'react'

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => String(from + i))

// Level, Core Skill, Mindscape and W-Engine for an agent added by hand (or a saved build, to change them)
export function AgentForm({ initial, images, submitLabel, onSubmit, onCancel }: {
  initial: ImportedBuild,
  images: ZzzImages,
  submitLabel: string,
  onSubmit: (build: ImportedBuild) => void,
  onCancel?: () => void,
}) {
  const [build, setBuild] = useState(initial)
  const update = (changes: Partial<ImportedBuild>) => setBuild((prev) => ({ ...prev, ...changes }))

  return (
    <Stack gap={8}>
      <Group grow gap={8}>
        <NumberInput
          size='xs'
          label='Level'
          min={1}
          max={MAX_AGENT_LEVEL}
          allowDecimal={false}
          value={build.level}
          // The promotion an import gave belongs to the old level
          onChange={(value) => update({ level: Number(value) || 1, promotion: undefined })}
        />
        <Select
          size='xs'
          label='Core Skill'
          allowDeselect={false}
          value={String(buildCoreSkill(build))}
          onChange={(value) => update({ coreSkillLevel: Number(value ?? MAX_CORE_SKILL) })}
          data={CORE_SKILL_NAMES.map((label, i) => ({ value: String(i), label }))}
        />
      </Group>
      <Select
        size='xs'
        label='Mindscape'
        allowDeselect={false}
        value={String(build.mindscapeLevel)}
        onChange={(value) => update({ mindscapeLevel: Number(value ?? 0) })}
        data={range(0, 6).map((value) => ({ value, label: `M${value}` }))}
      />
      {AWAKENED_AGENTS.has(build.agentId) && (
        <Select
          size='xs'
          label='Awakened Potential'
          allowDeselect={false}
          value={String(clampPotential(build.agentId, build.potential))}
          onChange={(value) => update({ potential: Number(value ?? 0) })}
          data={range(0, MAX_POTENTIAL).map((value) => ({ value, label: value === '0' ? 'Not awakened' : `Level ${value}` }))}
        />
      )}
      <Stack gap={2}>
        <SimpleGrid cols={3} spacing={8} verticalSpacing={4}>
          {SKILL_CATEGORIES.map((category) => (
            <Select
              key={category}
              size='xs'
              label={SKILL_CATEGORY_LABELS[category].replace(' Attack', '')}
              allowDeselect={false}
              value={String(ownSkillLevel(build, category))}
              onChange={(value) => update({ skillLevels: { ...build.skillLevels, [category]: Number(value ?? MAX_OWN_SKILL_LEVEL) } })}
              data={range(1, MAX_OWN_SKILL_LEVEL)}
            />
          ))}
        </SimpleGrid>
        <Text size='xs' c='dimmed'>Skill levels without Mindscape 3 and 5: the 2 levels each of those gives are added for you.</Text>
      </Stack>
      <ZzzWEngineSelect
        size='xs'
        images={images}
        value={build.wEngineId ?? null}
        // Another W-Engine starts at level 60
        onChange={(value) =>
          update({ wEngineId: value ?? undefined, ...(value === build.wEngineId ? {} : { wEngineLevel: undefined, wEngineModification: undefined }) })}
      />
      <Group grow gap={8}>
        <NumberInput
          size='xs'
          label='W-Engine level'
          min={0}
          max={MAX_W_ENGINE_LEVEL}
          allowDecimal={false}
          disabled={!build.wEngineId}
          value={buildWEngineLevel(build)}
          onChange={(value) => update({ wEngineLevel: Number(value) || 0, wEngineModification: undefined })}
        />
        <Select
          size='xs'
          label='Refinement'
          allowDeselect={false}
          value={String(build.wEngineRefinement)}
          onChange={(value) => update({ wEngineRefinement: Number(value ?? 1) })}
          data={range(1, 5).map((value) => ({ value, label: `R${value}` }))}
        />
      </Group>
      <Group gap={8}>
        <Button size='xs' onClick={() => onSubmit(build)}>{submitLabel}</Button>
        {onCancel && <Button size='xs' variant='subtle' onClick={onCancel}>Cancel</Button>}
      </Group>
    </Stack>
  )
}
