import {
  Button,
  Checkbox,
  Group,
  SegmentedControl,
  Stack,
  Table,
  Text,
  TextInput,
} from '@mantine/core'
import {
  IconSearch,
  IconUser,
} from '@tabler/icons-react'
import {
  orderByPriority,
  usePriority,
} from 'lib/games/shared/characterPriority'
import { CommittedNumberInput } from 'lib/games/shared/ui/CommittedNumberInput'
import {
  EmptyState,
  PageHeader,
  Panel,
} from 'lib/games/shared/ui/GameLayout'
import {
  characterName,
  CHARACTERS,
  WEAPON_TYPES,
} from 'lib/games/wuwa/data/gameData'
import { useWuwaStore } from 'lib/games/wuwa/state/wuwaStore'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  elementColor,
  elementName,
} from 'lib/games/wuwa/ui/EchoCard'
import { WuwaWeaponSelect } from 'lib/games/wuwa/ui/pickers'
import {
  memo,
  useState,
} from 'react'

// One table for what an echo scan doesn't know (importer/wutheringToolsScan.ts): every saved Resonator's level, Sequence,
// weapon and Rank, saved as they're changed

const MAX_LEVEL = 90

export function WuwaSetupPage({ onImport }: { onImport: () => void }) {
  const characters = useWuwaStore((s) => s.characters)
  const order = usePriority('wuwa')
  const [search, setSearch] = useState('')
  // The Resonators without a weapon when the filter was picked: a row stays after its weapon is set, so its Rank and level
  // can be too
  const [missing, setMissing] = useState<string[] | null>(null)

  const byId = new Map(characters.map((c) => [c.charId, c]))
  const rows = orderByPriority(characters.map((c) => c.charId), order)
    .filter((id) => !missing || missing.includes(id))
    .filter((id) => characterName(id).toLowerCase().includes(search.trim().toLowerCase()))
    .flatMap((id) => byId.get(id) ?? [])
  const armed = characters.filter((c) => c.weaponId).length

  return (
    <Stack gap='lg'>
      <PageHeader
        title='Quick setup'
        description='Level, Sequence and weapon for every Resonator you have saved, in one table. Echo scans leave these out. Changes are saved as you make them.'
      />
      {characters.length === 0
        ? (
          <EmptyState icon={<IconUser size={24} />} title='No Resonators saved yet' action={<Button onClick={onImport}>Import data</Button>}>
            Import an echo scan or a WuwaEchoScorer save first.
          </EmptyState>
        )
        : (
          <Panel>
            <Group mb='sm' gap='sm'>
              <TextInput
                size='xs'
                aria-label='Search Resonators'
                placeholder='Search'
                leftSection={<IconSearch size={14} />}
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
              />
              <SegmentedControl
                size='xs'
                value={missing ? 'missing' : 'all'}
                onChange={(value) => setMissing(value === 'missing' ? characters.filter((c) => !c.weaponId).map((c) => c.charId) : null)}
                data={[{ value: 'all', label: 'Everyone' }, { value: 'missing', label: 'No weapon yet' }]}
              />
              <Text size='xs' c='dimmed'>{`${armed} of ${characters.length} have a weapon`}</Text>
            </Group>
            {rows.length === 0
              ? <Text size='sm' c='dimmed'>{missing?.length === 0 ? 'Everyone has a weapon.' : 'Nothing matches.'}</Text>
              : (
                // Contained, or the page (as wide as its content) would grow instead of the table scrolling
                <Table.ScrollContainer minWidth={750} style={{ contain: 'inline-size' }}>
                  <Table verticalSpacing={6} horizontalSpacing={6}>
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Resonator</Table.Th>
                        <Table.Th w={62}>Level</Table.Th>
                        <Table.Th>Sequence</Table.Th>
                        <Table.Th miw={150}>Weapon</Table.Th>
                        <Table.Th w={62}>Weapon level</Table.Th>
                        <Table.Th>Rank</Table.Th>
                        <Table.Th>Minor fortes</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {rows.map((character) => <SetupRow key={character.charId} character={character} />)}
                    </Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              )}
          </Panel>
        )}
    </Stack>
  )
}

// Rows only redraw when their own Resonator changes
const SetupRow = memo(function SetupRow({ character }: { character: CharacterState }) {
  const saveCharacter = useWuwaStore((s) => s.saveCharacter)
  const { echoIds: _, ...details } = character
  const update = (changes: Partial<typeof details>) => saveCharacter({ ...details, ...changes })
  const name = characterName(character.charId)
  const data = CHARACTERS[character.charId]

  return (
    <Table.Tr>
      <Table.Td>
        <Text size='sm' fw={600}>{name}</Text>
        <Text size='xs' c={data?.element ? elementColor(data.element) : 'dimmed'}>
          {[data?.element && elementName(data.element), WEAPON_TYPES[data?.weaponType ?? 0]].filter(Boolean).join(' · ')}
        </Text>
      </Table.Td>
      <Table.Td>
        <LevelInput label={`${name} level`} value={character.level} onChange={(level) => update({ level })} />
      </Table.Td>
      <Table.Td>
        <NumberButtons label={`${name} Sequence`} prefix='S' from={0} to={6} value={character.sequence} onChange={(sequence) => update({ sequence })} />
      </Table.Td>
      <Table.Td>
        <WuwaWeaponSelect
          size='xs'
          label=''
          weaponType={data?.weaponType}
          value={character.weaponId ?? null}
          onChange={(id) => update({ weaponId: id ?? undefined })}
        />
      </Table.Td>
      <Table.Td>
        <LevelInput
          label={`${name} weapon level`}
          disabled={!character.weaponId}
          value={character.weaponLevel}
          onChange={(weaponLevel) => update({ weaponLevel })}
        />
      </Table.Td>
      <Table.Td>
        <NumberButtons
          label={`${name} weapon Rank`}
          prefix='R'
          from={1}
          to={5}
          disabled={!character.weaponId}
          value={character.refinement}
          onChange={(refinement) => update({ refinement })}
        />
      </Table.Td>
      <Table.Td>
        <Checkbox
          aria-label={`${name} minor fortes unlocked`}
          checked={character.minorFortes}
          onChange={(event) => update({ minorFortes: event.currentTarget.checked })}
        />
      </Table.Td>
    </Table.Tr>
  )
})

function LevelInput({ label, value, disabled, onChange }: { label: string, value: number, disabled?: boolean, onChange: (value: number) => void }) {
  return (
    <CommittedNumberInput
      size='xs'
      aria-label={label}
      hideControls
      min={1}
      max={MAX_LEVEL}
      allowDecimal={false}
      disabled={disabled}
      value={value}
      onChange={(next) => onChange(Math.min(MAX_LEVEL, Math.max(1, Math.round(Number(next)) || value)))}
    />
  )
}

function NumberButtons({ label, prefix, from, to, value, disabled, onChange }: {
  label: string,
  prefix: string,
  from: number,
  to: number,
  value: number,
  disabled?: boolean,
  onChange: (value: number) => void,
}) {
  return (
    <div role='group' aria-label={label}>
      <Button.Group>
        {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((n) => (
          <Button
            key={n}
            size='compact-xs'
            px={6}
            variant={n === value ? 'filled' : 'default'}
            aria-pressed={n === value}
            disabled={disabled}
            onClick={() => onChange(n)}
          >
            {`${prefix}${n}`}
          </Button>
        ))}
      </Button.Group>
    </div>
  )
}
