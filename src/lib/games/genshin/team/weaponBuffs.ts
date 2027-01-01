import {
  HEXEREI,
  type SpecialKind,
} from 'lib/games/genshin/damage/damage'
import { healing } from 'lib/games/genshin/data/healers'
import { makesShield } from 'lib/games/genshin/data/shielders'
import {
  reactsAbout,
  reactsWith,
} from 'lib/games/genshin/team/buffHelpers'
import type {
  BuffContext,
  BuffToggle,
  TeamBuff,
} from 'lib/games/genshin/team/buffs'
import {
  buff,
  stackCount,
} from 'lib/games/genshin/team/moreBuffs'
import {
  type Element,
  ELEMENT_DMG_STAT,
  type GenshinCharacter,
  type GenshinStatKey,
} from 'lib/games/genshin/types'

// What a teammate's weapon gives the team, at their refinement. Amounts, targets and what stacks from the in-game texts
// (R1, R2 and R5 read Dec 30 2026 from genshin-optimizer's English files, MIT, Copyright (c) 2020 frzyc) and its weapon
// sheets. `own` buffs reach the wearer too (team/ownShare.ts makes their own effect); the rest of what a weapon does
// for its wearer is in damage/combatEffects.ts WEAPON_EFFECTS. Needs a wearer who can set it off: a healer, someone
// who makes a shield, a team with the reaction. A new weapon with a party effect needs an entry here

const byRefinement = (r1: number, step: number) => (giver: GenshinCharacter) => r1 + step * ((giver.weapon?.refinement ?? 1) - 1)
const amount = (r1: number, step: number) => ({ giver }: BuffContext) => byRefinement(r1, step)(giver)
const stat = ({ giverStats }: BuffContext, key: GenshinStatKey) => giverStats[key] ?? 0

const elementDmg = ({ receiver }: BuffContext) => (receiver.element ? ELEMENT_DMG_STAT[receiver.element] : undefined)
const needsHealing = ({ giver }: BuffContext) => (healing(giver) ? undefined : `${giver.name} doesn't heal`)
const needsShield = ({ giver }: BuffContext) => (makesShield(giver) ? undefined : `${giver.name} doesn't make a shield`)

const needsReaction = ({ giver, elements }: BuffContext) => (reactsWith(giver.element, elements) ? undefined : `${giver.name} has no one to react with`)

const NORMAL_KINDS: GenshinStatKey[] = ['normalDmg', 'chargedDmg', 'plungingDmg']
const STELLAR: SpecialKind[] = ['stellarconduct', 'stellarswirl']
const STELLAR_LABELS: Partial<Record<SpecialKind, string>> = { stellarconduct: 'Stellar-Conduct', stellarswirl: 'Stellar Swirl' }

// The Millennial Movement weapons share their ATK bonus's group, whichever weapon it comes from
const movementAtk = (id: string, name: string, needs?: (context: BuffContext) => string | undefined): TeamBuff =>
  buff({
    id,
    label: `${name}: Millennial Movement ATK%`,
    needs,
    stat: 'atkPct',
    v: amount(20, 5),
    sw: 'Millennial Movement active',
    nonStacking: 'millennial-movement-atk',
    own: true,
  })

// A Leaf from the wearer's Dendro reactions, for whoever picks it up
const LEAF: BuffToggle = {
  kind: 'switch',
  label: 'Leaf picked up',
  onWith: ({ elements }, { element }) => reactsAbout(['Dendro'], element, elements),
}
const leafOfConsciousness = (id: string, name: string): TeamBuff => ({
  ...buff({
    id,
    label: `${name}: Leaf of Consciousness, Elemental Mastery for whoever picks it up after the wearer's Dendro reactions`,
    target: 'active',
    stat: 'elementalMastery',
    v: amount(60, 15),
    nonStacking: 'leaf-of-consciousness',
    own: true,
  }),
  toggle: LEAF,
})

// Every 10s: a share of the wearer's Elemental Mastery as ATK, 30% of it for the others
const evenstar = (id: string, name: string): TeamBuff =>
  buff({
    id,
    label: `${name}: the wearer's ATK from Elemental Mastery, 30% of it for the others`,
    target: 'others',
    stage: 'total',
    stat: 'atk',
    v: (c) => stat(c, 'elementalMastery') * amount(24, 6)(c) / 100 * 0.3,
  })

// Pyro, Hydro, Cryo and Dendro all react with Electro; an Electro wearer can't crystallize or swirl on their own
const HAKUSHIN_PARTNERS: Element[] = ['Pyro', 'Hydro', 'Cryo', 'Dendro']
function hakushinReaches({ giver, receiver, elements }: BuffContext): boolean {
  if (!receiver.element || !giver.element) return false
  if (giver.element !== 'Electro') return elements.includes('Electro') && (receiver.element === 'Electro' || receiver.element === giver.element)
  return receiver.element === 'Electro' ? elements.some((element) => HAKUSHIN_PARTNERS.includes(element)) : HAKUSHIN_PARTNERS.includes(receiver.element)
}

// ATK per stack above 40,000 Max HP, with the Max HP the stacks themselves give the wearer
const hymnAtk = (c: BuffContext, stacks: number) => {
  const hp = stat(c, 'hp') + (c.giverBaseHp ?? 0) * amount(4, 1)(c) / 100 * stacks
  return stacks * Math.min(amount(8, 2)(c), Math.max(0, hp - 40000) / 1000 * amount(0.4, 0.1)(c))
}

const angelosDmg = (c: BuffContext) => Math.min(amount(26, 8)(c), stat(c, 'atk') / 1000 * amount(10, 3)(c))

// Prayer of the Far North from a Hydro or Dendro Skill, New Moon Verse from the party's Lunar-Bloom
const needsNewMoon = ({ giver, reactions }: BuffContext) =>
  giver.element !== 'Hydro' && giver.element !== 'Dendro'
    ? 'Needs a Hydro or Dendro wearer'
    : reactions.includes('lunarbloom')
    ? undefined
    : 'The party can\'t trigger Lunar-Bloom'
const newMoon = { sw: 'Both of the wearer\'s Elemental Mastery bonuses active', needs: needsNewMoon, own: true }

// By GOOD weapon key
export const WEAPON_BUFFS: Record<string, TeamBuff[]> = {
  TorrentsOfSpring: [{
    id: 'torrents-of-spring',
    label: 'Torrents of Spring: Attendant\'s Measure, the active member\'s Stellar-Conduct DMG +20%, twice that once enhanced',
    target: 'active',
    stage: 'premod',
    stat: 'special:stellarconduct',
    value: ({ giver, setting }) => (typeof setting === 'number' && giver.element === 'Electro' ? setting * byRefinement(20, 5)(giver) : 0),
    blockedBy: ({ giver }) => (giver.element === 'Electro' ? undefined : 'Needs an Electro wearer'),
    toggle: {
      kind: 'stacks',
      label: '1 active, 2 enhanced',
      max: () => 2,
      step: 1,
      startWith: ({ elements, reactions }) => (reactions.includes('stellarconduct') && elements.includes('Cryo') ? 2 : 1),
    },
    confidence: 'sourced',
  }],
  ThrillingTalesOfDragonSlayers: [
    buff({
      id: 'ttds',
      label: 'Thrilling Tales of Dragon Slayers: ATK% for the next character on the field',
      target: 'next',
      stat: 'atkPct',
      v: amount(24, 6),
      sw: 'Switched in after the wearer',
      nonStacking: 'ttds',
    }),
  ],
  FreedomSworn: [
    movementAtk('freedom-sworn-atk', 'Freedom-Sworn', needsReaction),
    ...NORMAL_KINDS.map((kind, i) =>
      buff({
        id: i === 0 ? 'freedom-sworn-ncp' : `freedom-sworn-ncp-${kind}`,
        label: 'Freedom-Sworn: Millennial Movement Normal, Charged and Plunging Attack DMG',
        stat: kind,
        v: amount(16, 4),
        needs: needsReaction,
        sw: 'Millennial Movement active',
        nonStacking: `millennial-movement-${kind}`,
        own: true,
      })
    ),
  ],
  SongOfBrokenPines: [movementAtk('song-of-broken-pines-atk', 'Song of Broken Pines')],
  ElegyForTheEnd: [
    buff({
      id: 'elegy-em',
      label: 'Elegy for the End: Millennial Movement Elemental Mastery',
      stat: 'elementalMastery',
      v: amount(100, 25),
      sw: 'Millennial Movement active',
      nonStacking: 'millennial-movement-em',
      own: true,
    }),
    movementAtk('elegy-atk', 'Elegy for the End'),
  ],
  WolfsGravestone: [
    buff({
      id: 'wolfs-gravestone',
      label: 'Wolf\'s Gravestone: ATK% for the party after hitting an enemy below 30% HP',
      stat: 'atkPct',
      v: amount(40, 10),
      off: 'Enemy below 30% HP',
      nonStacking: 'wolfs-gravestone',
      own: true,
    }),
  ],
  XiphosMoonlight: [
    buff({
      id: 'xiphos-moonlight',
      label: 'Xiphos\' Moonlight: the wearer\'s Energy Recharge from Elemental Mastery, 30% of it for the others',
      target: 'others',
      stage: 'total',
      stat: 'energyRecharge',
      v: (c) => stat(c, 'elementalMastery') * amount(0.036, 0.009)(c) * 0.3,
    }),
  ],
  MakhairaAquamarine: [evenstar('makhaira-aquamarine', 'Makhaira Aquamarine')],
  WanderingEvenstar: [evenstar('wandering-evenstar', 'Wandering Evenstar')],
  KeyOfKhajNisut: [
    buff({
      id: 'khaj-nisut-team',
      label: 'Key of Khaj-Nisut: at 3 Grand Hymn stacks, Elemental Mastery for the party from the wearer\'s Max HP',
      stage: 'total',
      stat: 'elementalMastery',
      v: (c) => stat(c, 'hp') * amount(0.2, 0.05)(c) / 100,
      sw: '3 Grand Hymn stacks',
      nonStacking: 'khaj-nisut',
      own: 'final',
    }),
  ],
  PeakPatrolSong: [
    buff({
      id: 'peak-patrol-song',
      label: 'Peak Patrol Song: at 2 Ode to Flowers stacks, elemental DMG for the party from the wearer\'s DEF',
      stage: 'total',
      stat: elementDmg,
      // The two stacks raise the wearer's DEF as well
      v: (c) => Math.min(amount(25.6, 6.4)(c), (stat(c, 'def') + (c.giverBaseDef ?? 0) * 2 * amount(8, 2)(c) / 100) / 1000 * amount(8, 2)(c)),
      sw: '2 Ode to Flowers stacks',
      nonStacking: 'peak-patrol-song',
      own: 'final',
    }),
  ],
  AthameArtis: [
    buff({
      id: 'athame-artis',
      label: 'Athame Artis: the active member\'s ATK% after the wearer\'s Burst hits, x1.75 with 2 Hexerei members',
      target: 'active',
      stat: 'atkPct',
      v: (c) => amount(16, 4)(c) * (c.hexerei >= 2 ? 1.75 : 1),
      sw: 'Wearer\'s Burst hitting',
    }),
  ],
  FracturedHalo: [
    buff({
      id: 'fractured-halo',
      label: 'Fractured Halo: Electrifying Edict, the party\'s Lunar-Charged DMG after the wearer makes a shield',
      stat: 'special:lunarcharged',
      v: amount(40, 10),
      kind: 'lunarcharged',
      needs: needsShield,
      sw: 'Shield made after the wearer\'s Skill or Burst',
      // Our reading: the text doesn't say it stacks, genshin-optimizer counts it once
      nonStacking: 'fractured-halo',
      own: true,
    }),
  ],
  HakushinRing: [
    buff({
      id: 'hakushin-ring',
      label: 'Hakushin Ring: elemental DMG for members whose element is in the wearer\'s Electro reaction',
      stat: elementDmg,
      v: amount(10, 2.5),
      needs: (c) => (hakushinReaches(c) ? undefined : 'Not in an Electro reaction the wearer can trigger'),
      sw: 'After the wearer\'s Electro reaction',
      nonStacking: 'hakushin-ring',
      own: true,
    }),
  ],
  AThousandFloatingDreams: [
    buff({
      id: 'thousand-floating-dreams',
      label: 'A Thousand Floating Dreams: Elemental Mastery for everyone but the wearer',
      target: 'others',
      stat: 'elementalMastery',
      v: amount(40, 2),
    }),
  ],
  CranesEchoingCall: [
    buff({
      id: 'cranes-echoing-call',
      label: 'Crane\'s Echoing Call: Plunging Attack DMG for the party after the wearer\'s Plunging Attack hits',
      stat: 'plungingDmg',
      v: amount(28, 13),
      sw: 'After the wearer\'s Plunging Attack',
      nonStacking: 'cranes-echoing-call',
      own: true,
    }),
  ],
  StarcallersWatch: [
    buff({
      id: 'starcallers-watch',
      label: 'Starcaller\'s Watch: Mirror of Night, the active member\'s DMG after the wearer makes a shield',
      target: 'active',
      stat: 'allDmg',
      v: amount(28, 7),
      needs: needsShield,
      sw: 'After the wearer\'s shield',
      nonStacking: 'starcallers-watch',
      own: true,
    }),
  ],
  AngelosHeptades: [
    buff({
      id: 'angelos-heptades',
      label: 'Angelos\' Heptades: Pathfinder\'s Light, the active member\'s DMG by the wearer\'s ATK after their shield',
      target: 'active',
      stage: 'total',
      stat: 'allDmg',
      v: angelosDmg,
      needs: needsShield,
      sw: 'After the wearer\'s shield',
      nonStacking: 'angelos-heptades',
      own: 'final',
    }),
    buff({
      id: 'angelos-heptades-hexerei',
      label: 'Angelos\' Heptades (Hexerei): half of Pathfinder\'s Light for Hexerei members off the field',
      stage: 'total',
      stat: 'allDmg',
      v: (c) => angelosDmg(c) / 2,
      hex: true,
      needs: (c) => needsShield(c) ?? (HEXEREI.has(c.receiver.id) ? undefined : 'Only for Hexerei members'),
      sw: 'After the wearer\'s shield',
      // On the field the full amount counts instead
      nonStacking: 'angelos-heptades',
    }),
  ],
  NightweaversLookingGlass: [
    buff({
      id: 'nightweavers-lunarbloom',
      label: 'Nightweaver\'s Looking Glass: the party\'s Lunar-Bloom DMG',
      stat: 'special:lunarbloom',
      v: amount(40, 10),
      nonStacking: 'nightweavers-lunarbloom',
      ...newMoon,
    }),
    buff({
      id: 'nightweavers-bloom',
      label: 'Nightweaver\'s Looking Glass: the party\'s Bloom DMG',
      stat: 'reactionBonus',
      reactionKeys: ['bloom'],
      v: amount(120, 30),
      nonStacking: 'nightweavers-bloom',
      ...newMoon,
    }),
    buff({
      id: 'nightweavers-hyperbloom',
      label: 'Nightweaver\'s Looking Glass: the party\'s Hyperbloom and Burgeon DMG',
      stat: 'reactionBonus',
      reactionKeys: ['hyperbloom', 'burgeon'],
      v: amount(80, 20),
      nonStacking: 'nightweavers-hyperbloom',
      ...newMoon,
    }),
  ],
  HymnOfTheMaelstrom: [
    buff({
      id: 'hymn-of-the-maelstrom',
      label: 'Hymn of the Maelstrom: the active member\'s ATK% per stack by the wearer\'s Max HP above 40,000, after their healing',
      target: 'active',
      stat: 'atkPct',
      v: (c) => hymnAtk(c, stackCount(c)),
      needs: needsHealing,
      count: ['Stacks', 3],
    }),
    {
      ...buff({
        id: 'hymn-of-the-maelstrom-reaction',
        label: 'Hymn of the Maelstrom: 75% more of it (at 3 stacks) after a Frozen or Stellar Swirl',
        target: 'active',
        stat: 'atkPct',
        v: (c) => 0.75 * hymnAtk(c, 3),
        needs: needsHealing,
      }),
      toggle: {
        kind: 'switch',
        label: 'After Frozen or Stellar Swirl',
        onWith: ({ elements, reactions }) => reactions.includes('stellarswirl') || (elements.includes('Hydro') && elements.includes('Cryo')),
      },
    },
  ],
  SymphonistOfScents: [
    buff({
      id: 'symphonist-of-scents',
      label: 'Symphonist of Scents: Sweet Echoes, ATK% for the wearer and whoever they heal',
      stat: 'atkPct',
      v: amount(32, 8),
      needs: needsHealing,
      sw: 'Healed in the last 3s',
      nonStacking: 'symphonist-of-scents',
      own: true,
    }),
  ],
  GoldenFrostboundOath: [
    buff({
      id: 'golden-frostbound-geo',
      label: 'Golden Frostbound Oath: Frost Fae\'s Mischief, Geo DMG for the others while Moondrifts are near the wearer',
      target: 'others',
      stat: 'geoDmg',
      v: amount(20, 5),
      kind: 'lunarcrystallize',
      els: ['Geo'],
      sw: 'Moondrifts nearby',
      nonStacking: 'golden-frostbound-geo',
    }),
    buff({
      id: 'golden-frostbound-lunarcrystallize',
      label: 'Golden Frostbound Oath: Frost Fae\'s Mischief, Lunar-Crystallize DMG for the others while Moondrifts are near the wearer',
      target: 'others',
      stat: 'special:lunarcrystallize',
      v: amount(20, 5),
      kind: 'lunarcrystallize',
      sw: 'Moondrifts nearby',
      nonStacking: 'golden-frostbound-lunarcrystallize',
    }),
  ],
  BreezeborneRefrain: STELLAR.map((kind) =>
    buff({
      id: `breezeborne-refrain-${kind}`,
      label: `Breezeborne Refrain: Thus Lied the Viper, the party's ${STELLAR_LABELS[kind]} DMG after 3 of the wearer's Skill or Burst hits`,
      stat: `special:${kind}`,
      v: amount(24, 6),
      kind,
      sw: 'After the wearer\'s Skill or Burst hits',
      nonStacking: `breezeborne-refrain-${kind}`,
      own: true,
    })
  ),
  SapwoodBlade: [leafOfConsciousness('sapwood-blade', 'Sapwood Blade')],
  ForestRegalia: [leafOfConsciousness('forest-regalia', 'Forest Regalia')],
  Moonpiercer: [{
    ...buff({
      id: 'moonpiercer',
      label: 'Moonpiercer: Leaf of Revival, ATK% for whoever picks it up after the wearer\'s Dendro reactions',
      target: 'active',
      stat: 'atkPct',
      v: amount(16, 4),
      nonStacking: 'leaf-of-revival',
      own: true,
    }),
    toggle: LEAF,
  }],
}
