import {
  Button,
  Group,
  Modal,
  Stack,
  Text,
  Textarea,
  TextInput,
} from '@mantine/core'
import type { Rotation } from 'lib/games/genshin/damage/damage'
import {
  importMember,
  type MemberImport,
  parseStellarRotation,
} from 'lib/games/genshin/importer/stellarRotation'
import type { GenshinCharacter } from 'lib/games/genshin/types'
import { saveRotation } from 'lib/games/shared/savedRotations'
import {
  useMemo,
  useState,
} from 'react'

// "Import" on the Rotation card: paste a team rotation copied from Stellar Optimizer (importer/stellarRotation.ts), see
// what matched, and save it to every member's saved rotations. The character on the page also gets it loaded.

export function ImportRotation({ character, onImport }: {
  character: GenshinCharacter,
  // The character's own rotation when the file has one; the saved lists changed either way
  onImport: (rotation: Rotation | undefined) => void,
}) {
  const [opened, setOpened] = useState(false)
  return (
    <>
      <Button size='xs' variant='subtle' onClick={() => setOpened(true)}>Import</Button>
      <Modal opened={opened} onClose={() => setOpened(false)} title='Import a rotation' size='lg' centered>
        {opened && (
          <ImportForm
            character={character}
            onImport={(rotation) => {
              onImport(rotation)
              setOpened(false)
            }}
            onCancel={() => setOpened(false)}
          />
        )}
      </Modal>
    </>
  )
}

function ImportForm({ character, onImport, onCancel }: {
  character: GenshinCharacter,
  onImport: (rotation: Rotation | undefined) => void,
  onCancel: () => void,
}) {
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const parsed = useMemo(() => (text.trim() ? parseStellarRotation(text) : undefined), [text])
  const rotation = parsed && 'rotation' in parsed ? parsed.rotation : undefined
  const members = useMemo(
    () => rotation?.members.map((member) => importMember(member, member.id === character.id ? character.element : undefined)) ?? [],
    [rotation, character.id, character.element],
  )
  const ready = members.filter((member) => member.rotation)
  const own = ready.find((member) => member.id === character.id)
  const saveAs = name.trim() || `Stellar: ${members.map((member) => member.name).join(', ')}`

  return (
    <Stack gap='sm'>
      <Textarea
        label='Stellar Optimizer rotation'
        description="On stellaroptimizer.com, open your team's Team optimize tab, press Export attacks and paste it here."
        placeholder='{"type":"StellarOptimizer.TeamRotation", ...}'
        autosize
        minRows={4}
        maxRows={8}
        value={text}
        onChange={(event) => setText(event.currentTarget.value)}
        error={parsed && 'error' in parsed ? parsed.error : undefined}
        data-autofocus
      />
      {rotation && (
        <>
          {rotation.rotationTime && <Text size='xs' c='dimmed'>{`One rotation takes ${Math.round(rotation.rotationTime * 10) / 10}s.`}</Text>}
          {members.map((member) => <MemberSummary key={member.id} member={member} />)}
          <TextInput
            size='xs'
            label='Save as'
            description='Saved for every character above that matched. A rotation with the same name is replaced.'
            placeholder={saveAs}
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
          />
          <Text size='xs' c='dimmed'>
            {own
              ? `${character.name}'s rotation is loaded on import. Buff timing doesn't carry over: buffs here cover the whole rotation.`
              : `${character.name} isn't in this rotation, so the one on the page stays as it is.`}
          </Text>
        </>
      )}
      <Group justify='flex-end' gap='xs'>
        <Button variant='default' onClick={onCancel}>Cancel</Button>
        <Button
          disabled={ready.length === 0}
          onClick={() => {
            for (const member of ready) saveRotation('genshin', member.id, saveAs, member.rotation)
            onImport(own?.rotation)
          }}
        >
          Import
        </Button>
      </Group>
    </Stack>
  )
}

function MemberSummary({ member }: { member: MemberImport }) {
  return (
    <Stack gap={2}>
      <Text size='sm' fw={600}>{member.name}</Text>
      <Text size='xs'>{member.rotation ? `${member.matched} hits matched` : 'Nothing to import'}</Text>
      {member.leftOut.length > 0 && <Text size='xs' c='yellow'>{`Left out: ${member.leftOut.map((entry) => `${entry.path} (${entry.hits})`).join(', ')}`}
      </Text>}
      {member.notes.map((note) => <Text key={note} size='xs' c='dimmed'>{note}</Text>)}
    </Stack>
  )
}
