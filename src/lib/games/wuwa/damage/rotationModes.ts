import {
  AEMEATH_BURST_SETTINGS,
  hsinFlareSettings,
  LUCILLA_ECHO_SETTINGS,
} from 'lib/games/wuwa/damage/combatEffects'
import {
  AEMEATH_BURST,
  ANNA_CONCORD_LINE,
  ANNA_RUPTURE_LINE,
  characterHits,
  CONCORD_STACKS,
  defaultRotation,
  hsinFlareRotation,
  LUCILLA_ECHO_CHAFE,
  type Rotation,
  rotationFrom,
} from 'lib/games/wuwa/damage/damage'
import { DEFAULT_ROTATIONS } from 'lib/games/wuwa/damage/defaultRotations'
import {
  annaInConcord,
  bloodthirstPerRotation,
  offTuneRate,
  ownUnisonBoonStacks,
  type ResonanceMode,
  strainLimit,
  unisonBoonStacks,
  usualMode,
} from 'lib/games/wuwa/damage/setTriggers'

// Resonators with two ways of playing (Resonance Modes, Phoebe's Absolution and Confession): the Rotation card shows a button
// for each instead of Default. A mode is its rotation plus the kit and Sequence toggles that go with it, every one of them
// set in every mode so switching back leaves nothing behind. The first mode is what the Resonator starts with.
// Skill text: datamine branch 4.0 (damage/statusKits.ts). Counts are our own estimates, unverified, reviewed 2026-12-29

export type RotationMode = {
  id: string,
  label: string,
  description: string,
  // Counts and stacks; the skill level and main echo stay as they are
  rotation: Pick<Rotation, 'counts' | 'statusStacks'>,
  combatSettings: Record<string, boolean | number>,
}

const standard = (charId: string): RotationMode['rotation'] => {
  const { counts, statusStacks } = defaultRotation(charId)
  return { counts, statusStacks }
}

const MODES: Record<string, (teammates: string[], sequence: number) => RotationMode[]> = {
  lucilla: (): RotationMode[] => {
    const { counts } = defaultRotation('lucilla')
    return [
      {
        id: 'glacio-chafe',
        label: 'Glacio Chafe',
        description: 'Resonance Mode - Glacio Chafe: Basic Attack DMG, and Glacio Chafe for the team',
        rotation: standard('lucilla'),
        combatSettings: {
          'lucilla-clear-as-day': true,
          'lucilla-slow-motion': true,
          'lucilla-echo-mode': false,
          'lucilla-slow-motion-echo': false,
          'lucilla-zoom': 0,
          'lucilla-s2': false,
          'lucilla-montage-chafe': true,
          'lucilla-montage-chafe-s2': true,
          'set-law-of-harmony-echo': 1,
        },
      },
      {
        id: 'echo',
        label: 'Echo',
        description: 'Resonance Mode - Echo: Clear As Day, Letting It Go and Oblivion are Echo Skill DMG, with buffs for a team that deals it',
        rotation: { counts: { ...counts, ...LUCILLA_ECHO_CHAFE.counts }, statusStacks: LUCILLA_ECHO_CHAFE.statusStacks },
        combatSettings: {
          ...LUCILLA_ECHO_SETTINGS,
          // The main echo and three Oblivions, each a different Echo Skill
          'set-law-of-harmony-echo': 4,
        },
      },
    ]
  },
  phoebe: () => {
    const { skill, intro, outro } = DEFAULT_ROTATIONS.phoebe
    return [
      {
        id: 'absolution',
        label: 'Absolution',
        description: 'Heavy Attack Absolution Litany: she deals the damage herself',
        rotation: standard('phoebe'),
        combatSettings: {
          'phoebe-absolution-liberation': true,
          'phoebe-absolution-starflash': true,
          'phoebe-s1': true,
          'phoebe-s1-2': false,
          'phoebe-s2': true,
          'phoebe-s3': true,
          'phoebe-s3-2': false,
          'phoebe-silent-prayer': false,
          'phoebe-silent-prayer-s2': false,
        },
      },
      {
        id: 'confession',
        label: 'Confession',
        description: 'Resonance Skill Utter Confession: she stacks Spectro Frazzle for the team',
        rotation: {
          // Starflash costs twice the Divine Voice here. 1 + 5 + 5 + 8 stacks keep the target near the limit of 10
          counts: {
            ...rotationFrom('phoebe', { skill, liberation: { Skill: 1 }, intro, forte: { 'Utter Confession': 1, 'Heavy Attack: Starflash': 2 }, outro }),
            'status:frazzle': 8,
          },
          statusStacks: { frazzle: 8 },
        },
        combatSettings: {
          'phoebe-absolution-liberation': false,
          'phoebe-absolution-starflash': false,
          'phoebe-s1': false,
          'phoebe-s1-2': true,
          'phoebe-s2': false,
          'phoebe-s3': false,
          'phoebe-s3-2': true,
          'phoebe-silent-prayer': true,
          'phoebe-silent-prayer-s2': true,
        },
      },
    ]
  },
  hsin: (teammates, sequence) => [
    {
      id: 'unison',
      label: 'Unison',
      description: 'Resonance Mode - Unison: Manifold Unison Intro Skills',
      rotation: standard('hsin'),
      combatSettings: {
        'hsin-tides-atk': true,
        'hsin-tides-electro': 0,
        'hsin-tides-rover': false,
        'hsin-heart-of-thunder': 0,
        'hsin-s1-2': unisonBoonStacks(teammates.length > 0 ? ['hsin', ...teammates] : ['hsin', 'suoming'], sequence),
        'hsin-s3-2': true,
        'hsin-s3-3': unisonBoonStacks(teammates.length > 0 ? ['hsin', ...teammates] : ['hsin', 'suoming'], sequence),
        'hsin-s3-flare': false,
        'hsin-unison-boon': ownUnisonBoonStacks('hsin', teammates, sequence),
      },
    },
    {
      id: 'electro-flare',
      label: 'Electro Flare',
      description: 'Resonance Mode - Electro Flare: her stacks stay on the target, and what goes over the limit feeds Heartward by Moon',
      rotation: hsinFlareRotation(teammates),
      combatSettings: hsinFlareSettings(teammates),
    },
  ],
  aemeath: () => {
    const { counts } = defaultRotation('aemeath')
    const response = characterHits('aemeath').find((hit) => hit.label.startsWith('Tune Rupture Response'))
    return [
      {
        id: 'tune-rupture',
        label: 'Tune Rupture',
        description: 'Resonance Mode - Tune Rupture: Seraphic Duet adds Tune Rupture hits',
        rotation: standard('aemeath'),
        combatSettings: {
          'aemeath-between-the-stars': 1,
          'aemeath-rupturous-trail': 10,
          'aemeath-stardust-tune': true,
          'aemeath-between-the-stars-burst': 0,
          'aemeath-fusion-trail': 0,
        },
      },
      {
        id: 'fusion-burst',
        label: 'Fusion Burst',
        description: 'Resonance Mode - Fusion Burst: Seraphic Duet sets off Fusion Burst',
        rotation: {
          counts: { ...Object.fromEntries(Object.entries(counts).filter(([key]) => key !== response?.key)), ...AEMEATH_BURST.counts },
          statusStacks: AEMEATH_BURST.statusStacks,
        },
        combatSettings: AEMEATH_BURST_SETTINGS,
      },
    ]
  },
  denia: (teammates) => {
    const { counts } = defaultRotation('denia')
    return [
      {
        id: 'fusion-burst',
        label: 'Fusion Burst',
        description: 'Resonance Mode - Fusion Burst',
        rotation: standard('denia'),
        combatSettings: {
          'denia-etched-colors': true,
          'denia-tune-strain': 0,
          'denia-tune-boost': false,
          'denia-tune-rate': 0,
          'denia-s2': true,
          'denia-s2-2': 2,
          'denia-s6-burst': true,
        },
      },
      {
        id: 'tune-strain',
        label: 'Tune Strain',
        description: 'Resonance Mode - Tune Strain: more damage per stack of Tune Strain - Interfered, no Fusion Burst',
        rotation: { counts: Object.fromEntries(Object.entries(counts).filter(([key]) => key !== 'status:burst')), statusStacks: undefined },
        combatSettings: {
          'denia-etched-colors': false,
          'denia-tune-strain': strainLimit(['denia', ...teammates]),
          'denia-tune-boost': true,
          'denia-tune-rate': Math.min(40, 0.8 * (offTuneRate(teammates) - 100)),
          'denia-s2': false,
          'denia-s2-2': 0,
          'denia-s6-burst': false,
        },
      },
    ]
  },
  anna: (teammates) => {
    const { counts } = defaultRotation('anna')
    // Every mode sets the same toggles; the stacks are what one rotation gives her
    const settings = (others: string[]) => {
      const stacks = bloodthirstPerRotation(others)
      return { 'anna-bloodthirst': stacks, 'anna-s6-2': stacks }
    }
    const others = teammates.filter((id) => id !== 'anna')
    return [
      {
        id: 'tune-rupture',
        label: 'Tune Rupture',
        description: 'Resonance Mode - Tune Rupture: one big Tune Rupture Response',
        rotation: standard('anna'),
        combatSettings: settings(annaInConcord(others) ? [] : others),
      },
      {
        id: 'tune-concord',
        label: 'Tune Concord',
        description: 'Resonance Mode - Tune Concord: five smaller responses that ignore DEF, and a better Outro for Basic Attacks',
        rotation: {
          counts: { ...Object.fromEntries(Object.entries(counts).filter(([key]) => key !== ANNA_RUPTURE_LINE)), [ANNA_CONCORD_LINE]: CONCORD_STACKS },
          statusStacks: undefined,
        },
        combatSettings: settings(annaInConcord(others) ? others : []),
      },
    ]
  },
}

// The Resonance Mode these settings play: the one whose own lines the rotation has (the card's buttons set both), and the usual one
// for the team where it has neither
export function modeInUse(charId: string, { teammates, rotation, combatSettings = {} }: {
  teammates: string[],
  rotation: Pick<Rotation, 'counts'>,
  combatSettings?: Record<string, boolean | number>,
}): ResonanceMode | undefined {
  const usual = usualMode(charId, teammates)
  const has = (key: string) => (rotation.counts[key] ?? 0) > 0
  switch (charId) {
    case 'aemeath':
      return has('status:burst') ? 'fusion-burst' : usual
    case 'anna':
      return has(ANNA_CONCORD_LINE) ? 'tune-concord' : has(ANNA_RUPTURE_LINE) ? 'tune-rupture' : usual
    case 'denia':
      if (has('status:burst')) return 'fusion-burst'
      return combatSettings['denia-tune-boost'] === true ? 'tune-strain' : usual
    case 'hsin':
      return has('status:flare') ? 'electro-flare' : combatSettings['hsin-tides-atk'] === true ? 'unison' : usual
    case 'lucilla':
      return 'lucilla-echo-mode' in combatSettings ? (combatSettings['lucilla-echo-mode'] ? 'echo' : 'glacio-chafe') : usual
    default:
      return usual
  }
}

export const MODE_RESONATORS = Object.keys(MODES)

export const rotationModes = (charId: string, teammates: string[] = [], sequence = 0): RotationMode[] => MODES[charId]?.(teammates, sequence) ?? []

// A mode's rotation with the skill level and main echo of the one it replaces
export function modeRotation(mode: RotationMode, { skillLevel, echo }: Rotation): Rotation {
  const { counts, statusStacks } = mode.rotation
  return { counts, skillLevel, ...(statusStacks ? { statusStacks } : {}), ...(echo ? { echo } : {}) }
}
