import type { ZzzCombatEffect } from 'lib/games/zzz/damage/combatEffects'
import type { KindBonus } from 'lib/games/zzz/damage/damage'
import type { WEngineData } from 'lib/games/zzz/data/dataTypes'
import {
  AFTERSHOCKS,
  REFRINGE,
} from 'lib/games/zzz/data/triggers'
import { W_ENGINE_TEAM_BUFFS } from 'lib/games/zzz/team/buffs'
import { ZzzStats } from 'lib/games/zzz/types'

// What disc sets and W-Engines do to some hits only (Basic Attack DMG, Ultimate DMG, Anomaly DMG...), on top of their
// stat effects in data/sets.ts, data/wEngines.ts and data/wEnginePassives.ts. From genshin-optimizer's disc and W-Engine
// sheets and the R1-R5 values in its generated stats (libs/zzz/formula/src/data/disc/sheets and wengine/sheets,
// libs/zzz/stats/src/allStat_gen.json; https://github.com/frzyc/genshin-optimizer, MIT, Copyright (c) 2020 frzyc).
// They count in rotation damage only. A set counts when the optimizer's set filter picks it (like Genshin's 4-piece
// effects), since its bonus differs build to build; the W-Engine is the one picked for the search, and its effects need
// an agent of its specialty. Personal, non-commercial use.

export type SetEffects = { pieces: 2 | 4, effects: ZzzCombatEffect[] }

export const SET_EFFECTS: Record<string, SetEffects[]> = {
  'chaos-jazz': [{
    pieces: 4,
    effects: [{
      id: 'chaos-jazz-off-field',
      label: 'Chaos Jazz 4pc: Special Attack and Assist DMG +20% while off field',
      toggle: { kind: 'switch', label: 'Off field' },
      kinds: () => ({ special: 20, quickAssist: 20, assist: 20, assistFollowUp: 20 }),
      confidence: 'sourced',
    }],
  }],
  'dawns-bloom': [
    {
      pieces: 2,
      effects: [{ id: 'dawns-bloom-2', label: 'Dawn\'s Bloom 2pc: Basic Attack DMG +15%', kinds: () => ({ basic: 15 }), confidence: 'sourced' }],
    },
    {
      pieces: 4,
      effects: [
        { id: 'dawns-bloom-4', label: 'Dawn\'s Bloom 4pc: Basic Attack DMG +20%', kinds: () => ({ basic: 20 }), confidence: 'sourced' },
        {
          id: 'dawns-bloom-4-attack',
          label: 'Dawn\'s Bloom 4pc: Basic Attack DMG +20% more for Attack agents after an EX Special or Ultimate',
          specialty: 'Attack',
          toggle: { kind: 'switch', label: 'After EX Special or Ultimate' },
          kinds: () => ({ basic: 20 }),
          confidence: 'sourced',
        },
      ],
    },
  ],
  'monument-of-the-star': [{
    pieces: 4,
    effects: [{
      id: 'monument-of-the-star-4',
      label: 'Monument of the Star 4pc: Fire Sharp DMG ignores 20% of the enemy\'s DEF',
      specialty: 'Armorer',
      element: 'Fire',
      defIgnore: () => 20,
      confidence: 'sourced',
    }],
  }],
  // The Lumiflux part; the Anomaly Proficiency is in data/sets.ts
  'feathered-fate': [{
    pieces: 4,
    effects: [{
      id: 'feathered-fate-lumiflux',
      label: 'Feathered Fate 4pc: Attribute Anomaly DMG +15% for Lumiflux agents (a multiplier of its own)',
      element: 'Lumiflux',
      anomalies: () => ({ anomaly: { buff: 15 } }),
      confidence: 'sourced',
    }],
  }],
  // Only an Ice agent can set off a Freeze
  'notes-from-the-chained': [{
    pieces: 4,
    effects: [{
      id: 'notes-from-the-chained-freeze',
      element: 'Ice',
      label: 'Notes From the Chained 4pc: Anomaly and Disorder DMG +16% (a multiplier of its own) after Freeze',
      toggle: { kind: 'switch', label: 'After Freeze' },
      anomalies: () => ({ anomaly: { buff: 16 }, disorder: { buff: 16 } }),
      confidence: 'sourced',
    }, {
      id: 'notes-from-the-chained-abloom',
      label: 'Notes From the Chained 4pc: Anomaly Proficiency +48 after Abloom',
      needsAbloom: true,
      toggle: { kind: 'switch', label: 'After Abloom' },
      stats: () => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: 48 }],
      confidence: 'sourced',
    }],
  }],
  'polar-metal': [{
    pieces: 4,
    effects: [
      {
        id: 'polar-metal-4',
        label: 'Polar Metal 4pc: Basic Attack and Dash Attack DMG +20%',
        kinds: () => ({ basic: 20, dash: 20 }),
        confidence: 'sourced',
      },
      {
        id: 'polar-metal-4-freeze',
        label: 'Polar Metal 4pc: another +20% after a squad member Freezes or Shatters',
        onWithAgentOf: 'Ice',
        toggle: { kind: 'switch', label: 'After Freeze or Shatter' },
        kinds: () => ({ basic: 20, dash: 20 }),
        confidence: 'sourced',
      },
    ],
  }],
  'puffer-electro': [{
    pieces: 4,
    effects: [{ id: 'puffer-electro-4', label: 'Puffer Electro 4pc: Ultimate DMG +20%', kinds: () => ({ ult: 20 }), confidence: 'sourced' }],
  }],
  'shadow-harmony': [{
    pieces: 2,
    effects: [{
      id: 'shadow-harmony-2',
      label: 'Shadow Harmony 2pc: Dash Attack and Aftershock DMG +15%',
      kinds: () => ({ dash: 15, aftershock: 15 }),
      confidence: 'sourced',
    }],
  }],
  'yunkui-tales': [{
    pieces: 4,
    effects: [{
      id: 'yunkui-tales-sheer',
      label: 'Yunkui Tales 4pc: Sheer DMG +10% at 3 stacks (its CRIT Rate is in data/sets.ts)',
      sheerDmg: () => 10,
      confidence: 'sourced',
    }],
  }],
  'shining-aria': [{
    pieces: 4,
    effects: [{
      id: 'shining-aria-4',
      label: 'Shining Aria 4pc: DMG +25% against a stunned enemy (the Enemy card\'s Stunned switch)',
      stats: ({ enemyStunned }) => [{ stat: ZzzStats.ELEMENT_DMG, value: enemyStunned ? 25 : 0 }],
      confidence: 'sourced',
    }],
  }],
}

// By W-Engine id; values by refinement (R1-R5)
const at = (values: number[], refinement: number) => values[Math.min(5, Math.max(1, refinement)) - 1]

export const W_ENGINE_EFFECTS: Record<string, (refinement: number) => ZzzCombatEffect[]> = {
  // Big Cylinder: ready every 7.5s, so up to 4 in a rotation of about 25; 2 is our own estimate of how often the agent gets hit
  '13112': (r) => [{
    id: 'big-cylinder',
    label: `Big Cylinder: ${at([600, 690, 780, 870, 960], r)}% of DEF as additional DMG after being attacked, always a CRIT`,
    specialty: 'Defense',
    toggle: { kind: 'stacks', label: 'Times triggered in the rotation', max: 4, start: 2 },
    ownHits: ({ setting }) => ({
      key: 'own:big-cylinder',
      label: 'Big Cylinder: additional DMG after being attacked',
      group: 'W-Engine',
      count: Number(setting),
      percent: { def: at([600, 690, 780, 870, 960], r) },
      critRate: 100,
    }),
    confidence: 'sourced',
  }],
  // Gilded Blossom
  '13013': (r) => [{
    id: 'gilded-blossom-ex',
    label: `Gilded Blossom: EX Special Attack DMG +${at([15, 17.2, 19.5, 21.8, 24], r)}%`,
    specialty: 'Attack',
    kinds: () => ({ exSpecial: at([15, 17.2, 19.5, 21.8, 24], r) }),
    confidence: 'sourced',
  }],
  // Radiowave Journey: starts at 2, a Chain Attack and an Ultimate within 12s
  '13014': (r) => [{
    id: 'radiowave-journey',
    label: `Radiowave Journey: Sheer Force +${at([80, 92, 104, 116, 128], r)} per Chain Attack or Ultimate`,
    specialty: 'Rupture',
    toggle: { kind: 'stacks', label: 'Stacks', max: 3, start: 2 },
    stats: ({ setting }) => [{ stat: ZzzStats.SHEER_FORCE_FLAT, value: at([80, 92, 104, 116, 128], r) * Number(setting) }],
    confidence: 'sourced',
  }],
  // Bloodmarrow Coffer
  '13021': (r) => [{
    id: 'bloodmarrow-coffer',
    label: `Bloodmarrow Coffer: DMG +${at([0.48, 0.56, 0.64, 0.72, 0.8], r)}% per 1% CRIT Rate above 100% (up to ${at([24, 28, 32, 36, 40], r)}%)`,
    specialty: 'Armorer',
    stats: () => [{
      stat: ZzzStats.ELEMENT_DMG,
      value: 0,
      fromStat: { stat: 'critRate', above: 100, per: at([0.48, 0.56, 0.64, 0.72, 0.8], r), max: at([24, 28, 32, 36, 40], r) },
    }],
    confidence: 'sourced',
  }],
  // Candlelit Scheme
  '13022': (r) => [{
    id: 'candlelit-scheme-low-hp',
    label: `Candlelit Scheme: DMG +${at([15, 17.3, 19.5, 21.8, 24], r)}% on an enemy below 50% HP`,
    specialty: 'Armorer',
    toggle: { kind: 'switch', label: 'Enemy below 50% HP' },
    stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: at([15, 17.3, 19.5, 21.8, 24], r) }],
    confidence: 'sourced',
  }],
  // The Restrained
  '14114': (r) => [{
    id: 'the-restrained-basic',
    label: `The Restrained: Basic Attack DMG +${at([6, 7.5, 9, 10.5, 12], r)}% per stack`,
    specialty: 'Stun',
    toggle: { kind: 'stacks', label: 'Stacks', max: 5 },
    kinds: ({ setting }) => ({ basic: at([6, 7.5, 9, 10.5, 12], r) * Number(setting) }),
    confidence: 'sourced',
  }],
  // Angel in the Shell
  '14150': (r) => [{
    id: 'angel-in-the-shell-anomaly',
    label: `Angel in the Shell: Ether Anomaly and Disorder DMG +${at([10, 11.5, 13, 14.5, 16], r)}% (a multiplier of its own)`,
    specialty: 'Anomaly',
    element: 'Ether',
    toggle: { kind: 'switch', label: 'On field or after a Special' },
    anomalies: () => ({ anomaly: { buff: at([10, 11.5, 13, 14.5, 16], r) }, disorder: { buff: at([10, 11.5, 13, 14.5, 16], r) } }),
    confidence: 'sourced',
  }],
  // Joyau Dore
  '14156': (r) => [{
    id: 'joyau-dore-vortex',
    label: `Joyau Dore: Vortex and Wind anomaly DMG +${at([7, 8, 9, 10, 11], r)}% per Wind EX Special stack (a multiplier of its own)`,
    specialty: 'Anomaly',
    element: 'Wind',
    toggle: { kind: 'stacks', label: 'Stacks', max: 2 },
    anomalies: ({ setting }) => {
      const buff = at([7, 8, 9, 10, 11], r) * Number(setting)
      return { vortex: { buff }, wind: { buff } }
    },
    confidence: 'sourced',
  }],
  '14154': (r) => [{
    id: 'frostfall-sickle-abloom',
    label: `Frostfall Sickle: Abloom DMG +${at([35, 38.5, 42, 45.5, 50], r)}% at 2 Special Attack stacks (a multiplier of its own)`,
    specialty: 'Anomaly',
    element: 'Ice',
    needsAbloom: true,
    toggle: { kind: 'switch', label: '2 stacks' },
    anomalies: () => ({ abloom: { buff: at([35, 38.5, 42, 45.5, 50], r) } }),
    confidence: 'sourced',
  }],
  '14137': (r) => [{
    id: 'qingming-birdcage-sheer',
    label: `Qingming Birdcage: EX Special and Ultimate Ether Sheer DMG +${at([10, 11.5, 13, 14.5, 16], r)}% per Qingming Companion`,
    specialty: 'Rupture',
    element: 'Ether',
    toggle: { kind: 'stacks', label: 'Qingming Companion', max: 2 },
    kindSheerDmg: ({ setting }) => {
      const more = at([10, 11.5, 13, 14.5, 16], r) * Number(setting)
      return { exSpecial: more, ult: more }
    },
    confidence: 'sourced',
  }],
  // Ode of Resurrected Wings
  '14158': (r) => [{
    id: 'ode-of-resurrected-wings-anomaly',
    label: `Ode of Resurrected Wings: Anomaly DMG +${at([20, 23, 26, 29, 32], r)}% after Refringe (a multiplier of its own)`,
    specialty: 'Anomaly',
    needs: REFRINGE,
    toggle: { kind: 'switch', label: 'After Refringe' },
    anomalies: () => ({ anomaly: { buff: at([20, 23, 26, 29, 32], r) } }),
    confidence: 'sourced',
  }],

  // DMG Bonus for some hits
  '12001': (
    r,
  ) => [
    kindEffect(
      'lunar-pleniluna',
      '[Lunar] Pleniluna',
      'Attack',
      ['basic', 'dash', 'dodgeCounter'],
      at([12, 14, 16, 18, 20], r),
      'Basic, Dash Attack and Dodge Counter',
    ),
  ],
  '12016': (r) => [
    kindEffect('lunar-semiluna', '[Lunar] Semiluna', 'Armorer', ['basic'], at([18, 21, 24, 27, 30], r), 'Basic Attack', {
      toggle: { kind: 'switch', label: 'After an EX Special' },
    }),
  ],
  '13001': (r) => [{
    id: 'street-superstar-ult',
    label: `Street Superstar: Ultimate DMG +${at([15, 17.2, 19.5, 21.7, 24], r)}% per Charge`,
    specialty: 'Attack',
    toggle: { kind: 'stacks', label: 'Charge', max: 3 },
    kinds: ({ setting }) => ({ ult: at([15, 17.2, 19.5, 21.7, 24], r) * Number(setting) }),
    confidence: 'sourced',
  }],
  '13012': (r) => [
    kindEffect('puzzle-sphere', 'Puzzle Sphere', 'Rupture', ['exSpecial'], at([20, 23, 26, 29, 32], r), 'EX Special Attack', {
      toggle: { kind: 'switch', label: 'Enemy below 50% HP' },
    }),
  ],
  '13111': (r) => [
    kindEffect('drill-rig-red-axis', 'Drill Rig - Red Axis', 'Attack', ['basic', 'dash'], at([50, 57.5, 65, 72.5, 80], r), 'Electric Basic and Dash Attack', {
      element: 'Electric',
      toggle: { kind: 'switch', label: 'After an EX Special or Chain' },
    }),
  ],
  '13142': (
    r,
  ) => [
    kindEffect('tremor-trigram-vessel', 'Tremor Trigram Vessel', 'Defense', ['exSpecial', 'ult'], at([25, 28.7, 32.5, 36.2, 40], r), 'EX Special and Ultimate'),
  ],
  '14102': (r) => [{
    id: 'steel-cushion-behind',
    label: `Steel Cushion: DMG +${at([25, 31.5, 38, 44, 50], r)}% hitting from behind`,
    specialty: 'Attack',
    toggle: { kind: 'switch', label: 'From behind' },
    stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: at([25, 31.5, 38, 44, 50], r) }],
    confidence: 'sourced',
  }],
  '14120': (
    r,
  ) => [kindEffect('zanshin-herb-case', 'Zanshin Herb Case', 'Attack', ['dash'], at([40, 46, 52, 58, 64], r), 'Electric Dash Attack', { element: 'Electric' })],
  '14124': (r) => [
    kindEffect('riot-suppressor', 'Riot Suppressor Mark VI', 'Attack', ['basic', 'dash'], at([35, 43.5, 52, 60.5, 70], r), 'Ether Basic and Dash Attack', {
      element: 'Ether',
      toggle: { kind: 'switch', label: 'Charge' },
    }),
  ],

  // Anomaly-only
  '14122': (r) => [{
    id: 'timeweaver-disorder',
    label: `Timeweaver: Disorder DMG +${at([25, 27.5, 30, 32.5, 35], r)}% at 375+ Anomaly Proficiency (a multiplier of its own)`,
    specialty: 'Anomaly',
    anomalies: () => ({ disorder: { buffAtAp: at([25, 27.5, 30, 32.5, 35], r), buffApFrom: 375 } }),
    confidence: 'sourced',
  }],

  // RES and DEF ignore
  '14132': (r) => [{
    id: 'heartstring-nocturne',
    label: `Heartstring Nocturne: Chain Attack and Ultimate ignore ${at([12.5, 14.5, 16.5, 18.5, 20], r)}% of the enemy's Fire RES per stack`,
    specialty: 'Attack',
    element: 'Fire',
    toggle: { kind: 'stacks', label: 'Heartstring', max: 2 },
    kindResIgnore: ({ setting }) => {
      const ignored = at([12.5, 14.5, 16.5, 18.5, 20], r) * Number(setting)
      return { chain: ignored, ult: ignored }
    },
    confidence: 'sourced',
  }],
  '14146': (r) => [{
    id: 'cordis-germina-def',
    label: `Cordis Germina: Basic Attack and Ultimate ignore ${at([20, 23, 26, 29, 32], r)}% of the enemy's DEF at 2 stacks`,
    specialty: 'Attack',
    toggle: { kind: 'switch', label: '2 stacks' },
    kindDefIgnore: () => ({ basic: at([20, 23, 26, 29, 32], r), ult: at([20, 23, 26, 29, 32], r) }),
    confidence: 'sourced',
  }],
  '14155': (r) => [
    ignoreEffect('sol-exuvia', 'Sol Exuvia', 'Attack', 'res', at([16, 17.5, 19, 20.5, 22], r), {
      element: 'Ether',
      wearer: { id: '1551', name: 'Pyrois' },
      toggle: { kind: 'switch', label: 'Eclipse' },
    }),
  ],
  '14143': (r) => [ignoreEffect('cloudcleave-radiance', 'Cloudcleave Radiance', 'Attack', 'res', at([20, 22, 24, 26, 28], r), { element: 'Physical' })],
  '14157': (r) => [ignoreEffect('chief-sidekick', 'Chief Sidekick', 'Stun', 'res', at([15, 17.2, 19.5, 21.7, 24], r), { element: 'Fire' })],
  '14159': (r) => [
    ignoreEffect('knights-extolment', 'Knight\'s Extolment', 'Attack', 'res', at([20, 23, 26, 29, 32], r), {
      element: 'Ice',
      toggle: { kind: 'switch', label: '2 Battle Edge stacks' },
    }),
  ],
  '14162': (r) => [ignoreEffect('crimson-moon-casket', 'Crimson Moon Casket', 'Stun', 'res', at([15, 17.3, 19.5, 21.8, 24], r), { element: 'Wind' })],
  '14163': (r) => [
    ignoreEffect('incarcerating-grip', 'Incarcerating Grip', 'Attack', 'res', at([15, 17.3, 19.5, 21.8, 24], r), {
      element: 'Wind',
      toggle: { kind: 'switch', label: 'After Basic Attack hits' },
    }),
  ],
  '14129': (r) => [
    ignoreEffect('myriad-eclipse', 'Myriad Eclipse', 'Attack', 'def', at([25, 28.75, 32.5, 36.25, 40], r), {
      toggle: { kind: 'switch', label: 'Death Sentence' },
    }),
  ],
  '14136': (r) => [
    ignoreEffect('spectral-gaze', 'Spectral Gaze', 'Stun', 'def', at([25, 28.75, 32.5, 36.25, 40], r), {
      element: 'Electric',
      needs: AFTERSHOCKS,
      toggle: { kind: 'switch', label: 'After an Electric Aftershock' },
    }),
  ],
  '14152': (r) => [
    ignoreEffect('serpentine-seeker', 'Serpentine Seeker', 'Attack', 'def', at([28, 31.5, 35, 38.5, 42], r), {
      element: 'Electric',
      toggle: { kind: 'switch', label: 'After spending Energy' },
    }),
  ],
  // All the wearer's attacks by the text (English and Chinese); genshin-optimizer counts it for the Aftershocks only
  '14130': (r) => [
    ignoreEffect('bellicose-blaze-aftershock', 'Bellicose Blaze', 'Attack', 'def', at([15, 17.2, 19.5, 21.7, 24], r) * 2, {
      element: 'Fire',
      needs: AFTERSHOCKS,
      toggle: { kind: 'switch', label: 'After 2 Fire Aftershocks' },
    }),
  ],

  // Sheer and Sharp DMG
  '14105': (r) => [sheerEffect('krakens-cradle', 'Kraken\'s Cradle', 'Ice', at([6, 7, 8, 9, 10], r), 3)],
  '14147': (r) => [sheerEffect('wrathful-vajra', 'Wrathful Vajra', 'Fire', at([9, 10.35, 11.7, 13.05, 14.4], r), 2)],
  '14153': (r) => [sheerEffect('starlight-rider-faceplate', 'Starlight Rider Faceplate', 'Physical', at([10, 11.5, 13, 14.5, 16], r), 2)],
  '14160': (r) => [{
    id: 'dragonfire-mirage-sharp',
    label: `Dragonfire Mirage: Fire Sharp DMG +${at([10, 11.5, 13, 14.5, 16], r)}% after an EX Special or entering combat`,
    specialty: 'Armorer',
    element: 'Fire',
    toggle: { kind: 'switch', label: 'After an EX Special' },
    sharpDmg: () => at([10, 11.5, 13, 14.5, 16], r),
    confidence: 'sourced',
  }],
  '14165': (r) => [{
    id: 'requiem-araneae-disorder',
    label: `Requiem Araneae: Disorder DMG +${at([15, 17, 20, 22, 24], r)}% (a multiplier of its own) at 3 stacks`,
    specialty: 'Anomaly',
    element: 'Electric',
    toggle: { kind: 'switch', label: '3 stacks' },
    anomalies: () => ({ disorder: { buff: at([15, 17, 20, 22, 24], r) } }),
    confidence: 'sourced',
  }],
  '14161': (r) => [{
    id: 'crimson-thirst-sharp',
    label: `Crimson Thirst: Electric Sharp DMG +${at([10, 11.5, 13, 14.5, 16], r)}% after an EX Special`,
    specialty: 'Armorer',
    element: 'Electric',
    toggle: { kind: 'switch', label: 'After an EX Special' },
    sharpDmg: () => at([10, 11.5, 13, 14.5, 16], r),
    confidence: 'sourced',
  }],
}

function kindEffect(
  id: string,
  name: string,
  specialty: string,
  kinds: (keyof KindBonus)[],
  value: number,
  what: string,
  extra: Partial<ZzzCombatEffect> = {},
): ZzzCombatEffect {
  return {
    id,
    label: `${name}: ${what} DMG +${value}%`,
    specialty,
    kinds: () => Object.fromEntries(kinds.map((kind) => [kind, value])),
    ...extra,
    confidence: 'sourced',
  }
}

function ignoreEffect(id: string, name: string, specialty: string, kind: 'res' | 'def', value: number, extra: Partial<ZzzCombatEffect> = {}): ZzzCombatEffect {
  const what = kind === 'res' ? `${extra.element ? `${extra.element} ` : ''}RES` : `${extra.element ? `${extra.element} agents: ` : ''}DEF`
  return {
    id,
    label: `${name}: ignores ${value}% of the enemy's ${what}`,
    specialty,
    ...(kind === 'res' ? { resIgnore: () => value } : { defIgnore: () => value }),
    ...extra,
    confidence: 'sourced',
  }
}

function sheerEffect(id: string, name: string, element: string, perStack: number, stacks: number): ZzzCombatEffect {
  return {
    id,
    label: `${name}: ${element} Sheer DMG +${perStack}% per stack`,
    specialty: 'Rupture',
    element,
    toggle: { kind: 'stacks', label: 'Stacks', max: stacks },
    sheerDmg: ({ setting }) => perStack * Number(setting),
    confidence: 'sourced',
  }
}

// W-Engines whose passive adds no damage: Energy, Decibels, Daze or DMG reduction, none of which damage counts
export const NO_DAMAGE_W_ENGINES: Record<string, string> = {
  '12003': 'Energy', // [Lunar] Noviluna
  '12007': 'Daze', // [Vortex] Revolver
  '12008': 'Daze', // [Vortex] Arrow
  '12012': 'Energy', // [Magnetic Storm] Charlie
  '12014': 'DMG reduction', // [Identity] Inflection
  '13002': 'Decibels and Energy', // Slice of Time
  '13006': 'Daze', // Precious Fossilized Core
  '13011': 'DMG reduction and Energy', // Spring Embrace
  '13016': 'DMG reduction', // Reel Projector
  '13127': 'Energy and Anomaly Buildup', // Peacekeeper - Specialized
  '14003': 'Daze', // Six Shooter
}

// A W-Engine whose passive we have nothing for: the page says so
export function wEngineLeftOut(engine: WEngineData | undefined): string[] {
  if (!engine || engine.id in NO_DAMAGE_W_ENGINES) return []
  if (engine.passive(1).length > 0 || W_ENGINE_EFFECTS[engine.id] || W_ENGINE_TEAM_BUFFS[engine.id]) return []
  return [`${engine.name}'s passive`]
}
