import type { AmplifyKind } from 'lib/games/wuwa/damage/damage'
import {
  annaInConcord,
  answersUnison,
  dealsEchoSkillDmg,
  differentEchoSkills,
  echoSkillsOf,
  gainsShields,
  gainsUnison,
  inflictsFusionBurst,
  inflictsHavocBane,
  inflictsNegativeStatus,
  isFlareTeam,
  isInConcord,
  isStrainTeam,
  offTuneRate,
  shiftsHack,
  shiftsTuneRupture,
  shiftsTuneStrain,
  spendsSnowfall,
  unisonBoonStacks,
} from 'lib/games/wuwa/damage/setTriggers'
import { dealsStatus } from 'lib/games/wuwa/damage/statusDamage'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import type { WuwaStats } from 'lib/games/wuwa/stats/computeStats'
import type {
  CharacterState,
  ElementDmgKey,
  StatKey,
} from 'lib/games/wuwa/types'

// Buffs a WuWa Resonator gives the team, like genshin/team/buffs.ts and zzz/team/buffs.ts. Read from the skill text and
// numbers in the community datamine we already use (Arikatsu/WutheringWaves_Data, branch 3.7: BinData/skill/skill.json
// SkillDescribe + SkillDetailNum, text from Textmaps/en/multi_text/MultiText.json); each entry quotes it. Personal,
// non-commercial use.
//
// Buffs to stats the calculator has (ATK%, Crit, Energy Regen, element and skill-type DMG Bonus) go to the stat
// calculator; DMG Amplified from Outro Skills (OUTRO_BUFFS: for everything, one element, or one kind of hit) and DEF
// ignore / RES shred go to rotation damage only. Amplification of one kind of hit changes which loadout ranks best
// (Sanhua's Basic Attack 38% favours Basic Attack DMG Bonus). Negative Status amplification and Tune Break Boost are in
// team/statusBuffs.ts.

export type WuwaBuffToggle =
  | { kind: 'switch', label: string }
  // Stacks start at the max, or at start
  | { kind: 'stacks', label: string, max: number, start?: number }

export type WuwaBuffSetting = boolean | number

export type WuwaBuffContext = {
  giver: CharacterState,
  // The giver's own overview screen (their saved echoes), shown values (Energy Regen 250 = 250%)
  giverStats: WuwaStats,
  receiver: CharacterState,
  setting: WuwaBuffSetting,
}

// DMG Amplified for every hit or one kind, and enemy DEF ignore / RES shred, in percent: rotation damage only
export type AmplifyKey = `amplify:${Exclude<AmplifyKind, 'none'>}`
// echoDmg: Echo Skill DMG Bonus, rotation damage only. elementDmg: DMG Bonus for whatever element the receiver is (the game's All-Attribute DMG Bonus and plain DMG Bonus)
export type WuwaDamageKey = AmplifyKey | 'defIgnore' | 'resShred' | 'elementDmg' | 'echoDmg' | 'echoCrit' | 'echoCritDmg' | 'tuneBreakBoost'

export type WuwaTeamBuff = {
  id: string,
  label: string,
  stat: StatKey | WuwaDamageKey,
  // Starts off: the buff needs a mode or state the giver isn't usually in, always or with this receiver
  offByDefault?: boolean | ((receiverId: string, giverId: string, team: string[], giverSequence: number) => boolean),
  // Where its stacks start when that depends on the team (the receiver and the giver's other teammate); sequences by
  // Resonator id
  startWith?: (others: string[], giverId: string, giverSequence: number, sequences: Record<string, number>) => number,
  // A set's buff for the whole team, its wearer included: a loadout completing the same set doesn't get it twice
  wearerToo?: boolean,
  // Only for "the incoming Resonator", so only the teammate who leaves right before can give it (teamBuffs.ts)
  incoming?: boolean,
  // Names one Resonator (Rover): left out of everyone else's list
  onlyFor?: (receiverId: string) => boolean,
  // Only counts for Resonators of this element
  element?: ElementDmgKey,
  // From the giver's Resonance Chain (damage/sequences.ts)
  minSequence?: number,
  value: (context: WuwaBuffContext) => number,
  toggle?: WuwaBuffToggle,
  confidence: 'confirmed' | 'sourced' | 'unverified',
}

const on = (context: WuwaBuffContext) => context.setting !== false
const stacks = (context: WuwaBuffContext) => (typeof context.setting === 'number' ? context.setting : 0)

// Unison Boon only reaches Resonators who can trigger Unison Response
const noUnisonBoon = (receiverId: string) => !answersUnison(receiverId)

// Lucilla's Echo mode buffs: on for Resonators who deal Echo Skill DMG
const notEchoDealer = (receiverId: string) => !dealsEchoSkillDmg(receiverId)

// Suoming's Sequence 6: "The effect of each stack of Unison Boon on all Resonators in the team is increased by 50%"
export const unisonBoonFactor = (c: WuwaBuffContext) => ([c.giver, c.receiver].some((one) => one.charId === 'suoming' && one.sequence >= 6) ? 1.5 : 1)
const boonStart: WuwaTeamBuff['startWith'] = (others, giverId, _, sequences) => unisonBoonStacks([...others, giverId], sequences.hsin)

// Unison Boon: "Each stack of Unison Boon increases the total DMG dealt by Resonators who can trigger Unison Response in the
// team by 3%, stacking up to 2 times"; 3 with Hsin in Resonance Mode - Unison, 4 with her Sequence 6 (setTriggers.ts)
const UNISON_BOON: WuwaTeamBuff = {
  id: 'unison-boon',
  label: 'Unison Boon: total DMG +3% per stack (4.5% with Suoming\'s Sequence 6), for Resonators with Unison Response (counted as DMG Amplified)',
  stat: 'amplify:all',
  toggle: { kind: 'stacks', label: 'Unison Boon stacks (0-4)', max: 4 },
  startWith: boonStart,
  offByDefault: noUnisonBoon,
  value: (c) => 3 * unisonBoonFactor(c) * Math.min(4, stacks(c)),
  confidence: 'sourced',
}

// A buff that grows with the giver's Crit Rate above 50%
const critAbove = (c: WuwaBuffContext, per: number, max: number) => Math.min(max, Math.max(0, c.giverStats.critRate - 50) * per)

// A buff that grows with the giver's Energy Regen above a threshold and is worth max after range more points
const erAbove = (c: WuwaBuffContext, above: number, range: number, max: number) => max * Math.min(1, Math.max(0, c.giverStats.energyRegen - above) / range)

// Sigrika's Blessing of Runes: one per different Echo Skill the team casts
const runesOf = (others: string[], giverId: string) => Math.min(6, differentEchoSkills([...others, giverId]))

const dealsOrInflictsStatus = (id: string, team: string[]) => dealsStatus(id) || inflictsNegativeStatus(id, team)

// By the datamine's character id
export const RESONATOR_BUFFS: Record<string, WuwaTeamBuff[]> = {
  // End Loop (Resonance Liberation): "for every 0.2% of Shorekeeper's Energy Regen, all party members gain a 0.01%
  // increase of Crit. Rate, up to 12.5%" (Inner Stellarealm) and "for every 0.1% ... Crit. DMG, up to 25%" (Supernal)
  'the-shorekeeper': [
    {
      id: 'inner-stellarealm',
      label: 'Inner Stellarealm: Crit Rate from her Energy Regen',
      stat: 'critRate',
      toggle: { kind: 'switch', label: 'In the Inner Stellarealm' },
      value: (c) => (on(c) ? Math.min(12.5, c.giverStats.energyRegen / 20) : 0),
      confidence: 'sourced',
    },
    {
      id: 'supernal-stellarealm',
      label: 'Supernal Stellarealm: Crit DMG from her Energy Regen',
      stat: 'critDmg',
      toggle: { kind: 'switch', label: 'In the Supernal Stellarealm' },
      value: (c) => (on(c) ? Math.min(25, c.giverStats.energyRegen / 10) : 0),
      confidence: 'sourced',
    },
    // Self Gravitation: in a Stellarealm "Rover's Energy Regen is also increased by 10% if Rover is on the team"
    {
      id: 'self-gravitation-rover',
      label: 'Self Gravitation: Rover\'s Energy Regen +10%',
      stat: 'energyRegen',
      onlyFor: (receiver) => receiver.startsWith('rover-'),
      toggle: { kind: 'switch', label: 'In a Stellarealm' },
      value: (c) => (on(c) ? 10 : 0),
      confidence: 'sourced',
    },
  ],
  // Gift of Nature: "all team members' ATK are increased by 20% for 20s"
  'verina': [{
    id: 'gift-of-nature',
    label: 'Gift of Nature: ATK',
    stat: 'atkPct',
    toggle: { kind: 'switch', label: 'After her Heavy Attack, Liberation or Outro' },
    value: (c) => (on(c) ? 20 : 0),
    confidence: 'sourced',
  }],
  // Harmonic Range: "ATK of the Resonators who pick up Euphonia is increased by 15% for 20s"
  'baizhi': [{
    id: 'euphonia',
    label: 'Harmonic Range: ATK for picking up Euphonia',
    stat: 'atkPct',
    toggle: { kind: 'switch', label: 'They pick up Euphonia' },
    value: (c) => (on(c) ? 15 : 0),
    confidence: 'sourced',
  }],
  // Left an Opening!: "the ATK of all nearby Resonators in the team is increased by 20% for 30s"
  'rebecca': [{
    id: 'party-til-dawn',
    label: 'Left an Opening!: ATK after her Resonance Liberation',
    stat: 'atkPct',
    toggle: { kind: 'switch', label: 'After her Resonance Liberation' },
    value: (c) => (on(c) ? 20 : 0),
    confidence: 'sourced',
  }],
  // Quadruple Time Steps: "give 24% Aero DMG Bonus to all nearby Resonators in the team"
  'ciaccona': [{
    id: 'solo-concert',
    label: 'Solo Concert: Aero DMG Bonus',
    stat: 'aeroDmg',
    element: 'aeroDmg',
    toggle: { kind: 'switch', label: 'During Solo Concert' },
    value: (c) => (on(c) ? 24 : 0),
    confidence: 'sourced',
  }],
  // Etched Colors: "Resonance Mode - Fusion Burst: All Resonators in the team gain 30% Fusion DMG Bonus"
  'denia': [{
    id: 'etched-colors',
    // She plays Resonance Mode - Tune Strain with those who do
    offByDefault: (receiver, _, team) => isStrainTeam([receiver, ...team]),
    label: 'Etched Colors: Fusion DMG Bonus (Fusion Burst, Entropy Shift)',
    stat: 'fusionDmg',
    element: 'fusionDmg',
    toggle: { kind: 'switch', label: 'In Entropy Shift' },
    value: (c) => (on(c) ? 30 : 0),
    confidence: 'sourced',
  }],
  // Thunder Begets Life: "Yin and Yang grants 10% Resonance Skill DMG Bonus ... Heaven, Earth, Mind grants 25%"
  'buling': [{
    id: 'thunder-spell',
    label: 'Thunder Spell: Resonance Skill DMG Bonus (1: Yin and Yang 10%, 2: Heaven, Earth, Mind 25%)',
    stat: 'skillDmg',
    toggle: { kind: 'stacks', label: 'Thunder Spell (0-2)', max: 2 },
    value: (c) => [0, 10, 25][stacks(c)] ?? 0,
    confidence: 'sourced',
  }],
  // Sunken Seal, Forged Lock: "her Outro Skill grants the incoming Resonator 30% Electro DMG Bonus, plus an additional
  // 20% for each stack of Unison Boon they have, up to 40%"
  'suoming': [UNISON_BOON, {
    id: 'aligned-seals',
    incoming: true,
    label: 'Outro with Aligned Seals: Electro DMG Bonus, +20% per Unison Boon stack',
    stat: 'electroDmg',
    element: 'electroDmg',
    toggle: { kind: 'stacks', label: 'Unison Boon stacks (0-2)', max: 2 },
    offByDefault: noUnisonBoon,
    value: (c) => 30 + 20 * Math.min(2, stacks(c)),
    confidence: 'sourced',
  }],
  // Applause of Victory, Glory: "Attacks of all Resonators in the team ignore 3% of the target's Fusion RES. For each Fusion
  // Resonator in the team other than Lupa, this effect increases by 3%, up to the maximum of 9%. When there are 3 Fusion
  // Resonators in the team, Resonators' attacks further ignore 6% Fusion RES."
  // Pack Hunt (Fire-Kissed Glory, 35s): "a 6% ATK increase, and 10% Fusion DMG Bonus when they attack Overlord Class or
  // Calamity Class targets ... If there are 3 Fusion Resonators in the team, the Fusion DMG Bonus ... additionally increases by
  // 10%. When the active Resonator casts Intro Skill ... an additional 6% ATK increase ... up to a maximum of 18%"
  'lupa': [{
    id: 'pack-hunt',
    label: 'Pack Hunt: ATK +6%, and 6% more per Intro Skill cast during it, up to 18%',
    stat: 'atkPct',
    toggle: { kind: 'stacks', label: 'Pack Hunt (0-3), 6% each', max: 3 },
    value: (c) => 6 * Math.min(3, stacks(c)),
    confidence: 'sourced',
  }, {
    id: 'pack-hunt-fusion',
    label: 'Pack Hunt: Fusion DMG +10% against Overlord and Calamity targets (2: +20% with 3 Fusion Resonators)',
    stat: 'fusionDmg',
    element: 'fusionDmg',
    toggle: { kind: 'stacks', label: '1, or 2 with 3 Fusion Resonators', max: 2 },
    startWith: (others) => (others.filter((id) => CHARACTER_INFO[id]?.element === 'fusionDmg').length >= 2 ? 2 : 1),
    value: (c) => 10 * Math.min(2, stacks(c)),
    confidence: 'sourced',
  }, {
    id: 'glory-res',
    label: 'Glory: Fusion RES ignored (always 15% at Sequence 3)',
    stat: 'resShred',
    element: 'fusionDmg',
    toggle: { kind: 'stacks', label: 'Fusion Resonators besides Lupa (0-2)', max: 2 },
    startWith: (others) => others.filter((id) => CHARACTER_INFO[id]?.element === 'fusionDmg').length,
    value: (c) => (c.giver.sequence >= 3 ? 15 : [3, 6, 15][stacks(c)] ?? 0),
    confidence: 'sourced',
  }],
  // Slow Motion, after Resonance Skill - Spotlight: "Glacio RES of targets within a certain range around the active
  // Resonator is reduced by 8% for 30s" (Glacio Chafe) or "Resonators in the team gain 25% Echo Skill DMG Bonus for 30s"
  // (Echo). Zoom: "increases the Crit. DMG of the active Resonator's Echo Skill by 10%" per stack, up to 4
  'lucilla': [
    {
      id: 'slow-motion',
      label: 'Slow Motion: Glacio RES -8% (Resonance Mode - Glacio Chafe)',
      stat: 'resShred',
      element: 'glacioDmg',
      toggle: { kind: 'switch', label: 'Glacio Chafe mode, after Spotlight' },
      value: (c) => (on(c) ? 8 : 0),
      confidence: 'sourced',
    },
    {
      id: 'slow-motion-echo',
      label: 'Slow Motion: Echo Skill DMG Bonus (Resonance Mode - Echo)',
      stat: 'echoDmg',
      toggle: { kind: 'switch', label: 'Echo mode, after Spotlight' },
      offByDefault: notEchoDealer,
      value: (c) => (on(c) ? 25 : 0),
      confidence: 'sourced',
    },
    {
      id: 'zoom',
      label: 'Zoom: Echo Skill Crit DMG +10% per stack (Resonance Mode - Echo)',
      stat: 'echoCritDmg',
      toggle: { kind: 'stacks', label: 'Zoom stacks', max: 4 },
      offByDefault: notEchoDealer,
      value: (c) => 10 * Math.min(4, stacks(c)),
      confidence: 'sourced',
    },
  ],
  // True Names Aligned: "Each stack of Blessing of Runes grants the active Resonator in the team 3% Aero DMG Bonus"
  'sigrika': [{
    id: 'blessing-of-runes',
    label: 'Blessing of Runes: Aero DMG Bonus per stack',
    stat: 'aeroDmg',
    element: 'aeroDmg',
    toggle: { kind: 'stacks', label: 'Blessing of Runes (0-6)', max: 6 },
    startWith: runesOf,
    value: (c) => 3 * stacks(c),
    confidence: 'sourced',
  }, {
    id: 'blessing-of-runes-echo',
    label: 'Blessing of Runes: Echo Skill DMG Bonus per stack',
    stat: 'echoDmg',
    toggle: { kind: 'stacks', label: 'Blessing of Runes (0-6)', max: 6 },
    startWith: runesOf,
    value: (c) => 3 * stacks(c),
    confidence: 'sourced',
  }],
  // Spoofing Programs on every enemy she marked, for whoever hits them
  'lucy': [{
    id: 'cyberware-malfunction',
    label: 'Cyberware Malfunction: targets take 5% more DMG for 30s (counted as DMG Amplified)',
    stat: 'amplify:all',
    toggle: { kind: 'switch', label: 'Marked' },
    value: (c) => (on(c) ? 5 : 0),
    confidence: 'sourced',
  }, {
    id: 'breach-protocol',
    label: 'Breach Protocol: DEF -5% for 30s',
    stat: 'defIgnore',
    toggle: { kind: 'switch', label: 'Marked' },
    value: (c) => (on(c) ? 5 : 0),
    confidence: 'sourced',
  }],
  // Prismatic Overblast (Liberation): "increases the DMG dealt by all nearby Resonators in the team by 24% for 30s"
  'lynae': [{
    id: 'prismatic-overblast',
    label: 'Prismatic Overblast: DMG dealt +24% for 30s (counted as DMG Amplified, like her own part)',
    stat: 'amplify:all',
    toggle: { kind: 'switch', label: 'After her Liberation' },
    value: (c) => (on(c) ? 24 : 0),
    confidence: 'sourced',
  }],
  // Commedia Improvviso! (Liberation): "For every 0.1% of Roccia's Crit. Rate over 50%, this skill increases the ATK of all
  // Resonators in the team by 1 for 30s, up to 200 points"
  'roccia': [{
    id: 'commedia-improvviso',
    label: 'Commedia Improvviso!: ATK from her Crit Rate above 50% (200 at 70%), for 30s',
    stat: 'atkFlat',
    toggle: { kind: 'switch', label: 'After her Liberation' },
    value: (c) => (on(c) ? critAbove(c, 10, 200) : 0),
    confidence: 'sourced',
  }],
  // Sundering Strike (Liberation): "For every 1% of Qiuyuan's Crit. Rate over 50%, this skill increases the Crit. DMG of all
  // nearby active Resonators in the team by 2% for 30s, up to 30%". Verdant Edge: "gains the Bamboo's Shade effect, granting
  // all nearby active Resonators in the team 30% Echo Skill DMG Bonus for 30s"
  'qiuyuan': [
    {
      id: 'sundering-strike',
      label: 'Sundering Strike: Crit DMG from his Crit Rate above 50% (30% at 65%), for 30s',
      stat: 'critDmg',
      toggle: { kind: 'switch', label: 'After his Liberation' },
      value: (c) => (on(c) ? critAbove(c, 2, 30) : 0),
      confidence: 'sourced',
    },
    {
      id: 'bamboos-shade',
      label: 'Bamboo\'s Shade: Echo Skill DMG Bonus',
      stat: 'echoDmg',
      toggle: { kind: 'switch', label: 'In Bamboo\'s Shade' },
      value: (c) => (on(c) ? 30 : 0),
      confidence: 'sourced',
    },
  ],
  // Full Moon Domain: "Gaining a Shield inside the domain grants 1 stack of Blessing of the Wan Light ... once every 0.5s ...
  // 4% all DMG Amplification for 10s, stacking up to 10 times ... ends early if the receiving Resonator is switched off"
  'iuno': [{
    id: 'wan-light',
    label: 'Blessing of the Wan Light: all DMG Amplified 4% per Shield they gain in the Full Moon Domain, up to 10',
    stat: 'amplify:all',
    toggle: { kind: 'stacks', label: 'Stacks (0-10)', max: 10 },
    offByDefault: (receiver) => !gainsShields(receiver),
    value: (c) => 4 * Math.min(10, stacks(c)),
    confidence: 'sourced',
  }],
  // Tides of Succession: "if Rover: Electro is in the same team, when Rover: Electro casts Intro Skill - Thunderous Fury, both
  // Hsin and Rover: Electro gain 20% Electro DMG Bonus for 30s"
  'hsin': [UNISON_BOON, {
    id: 'tides-rover',
    label: 'Tides of Succession: Electro DMG for Rover: Electro after their Intro Skill (Resonance Mode - Electro Flare)',
    stat: 'electroDmg',
    element: 'electroDmg',
    toggle: { kind: 'switch', label: 'Electro Flare mode' },
    offByDefault: (receiver, _, team) => receiver !== 'rover-electro' || !isFlareTeam([receiver, ...team]),
    value: (c) => (on(c) && c.receiver.charId === 'rover-electro' ? 20 : 0),
    confidence: 'sourced',
  }],
  // Myriad Omens' Mandate: a tapped Overshock that clears Electric Surge gives the team ATK +10% for 20s
  'rover-electro': [{
    id: 'myriad-omens',
    label: 'Myriad Omens\' Mandate: ATK after a tapped Overshock clears Electric Surge',
    stat: 'atkPct',
    toggle: { kind: 'switch', label: 'After a tapped Overshock' },
    offByDefault: true,
    value: (c) => (on(c) ? 10 : 0),
    confidence: 'sourced',
  }],
  // Unraveling - Law Zero (Outro): "Inflicting Negative Status or dealing Negative Status DMG grants Thread of Bane for 15s":
  // "When dealing damage to targets affected by Unseen Snare, ignore 18% of their DEF"
  'chisa': [{
    id: 'thread-of-bane',
    label: 'Thread of Bane: ignores 18% DEF of targets with Unseen Snare, after they inflict a Negative Status',
    stat: 'defIgnore',
    toggle: { kind: 'switch', label: 'With Thread of Bane' },
    offByDefault: (receiver, _, team) => !dealsOrInflictsStatus(receiver, team),
    value: (c) => (on(c) ? 18 : 0),
    confidence: 'sourced',
  }],
  // Bloodmoon Elegy: "Each stack of Bloodthirst consumed grants them 1% DMG Bonus, up to 40%" (16s, until switched out)
  'anna': [{
    id: 'bloodbathed',
    incoming: true,
    label: 'Bloodbathed: DMG Bonus for the incoming Resonator, 1% per Bloodthirst stack consumed',
    stat: 'elementDmg',
    toggle: { kind: 'stacks', label: 'Bloodthirst consumed (0-40)', max: 40 },
    value: (c) => Math.min(40, stacks(c)),
    confidence: 'sourced',
  }],
  // Stormfront: "When the Resonator has Reel-In Ready, their ATK is increased by 0.1% for every 0.8% of Lucielle's Energy
  // Regen exceeding 100%, up to 20%", once for Heartforge - Synchrony and once for Pursuit
  'lucielle': [
    {
      id: 'heartforge-synchrony',
      label:
        'Heartforge - Synchrony: ATK from her Energy Regen (20% at 260%), after they inflict Tune Rupture - Shifting or anyone inflicts Tune Concord - Shifting',
      stat: 'atkPct',
      toggle: { kind: 'switch', label: 'With a Tune Rupture or Tune Concord team' },
      // Sequence 1: her Liberation gives it to everyone
      offByDefault: (receiver, _, team, sequence) =>
        sequence < 1 && !shiftsTuneRupture(receiver, [receiver, ...team]) && ![receiver, ...team].some((id) => isInConcord(id, [receiver, ...team])),
      value: (c) => (on(c) ? erAbove(c, 100, 160, 20) : 0),
      confidence: 'sourced',
    },
    {
      id: 'heartforge-pursuit',
      label: 'Heartforge - Pursuit: ATK from her Energy Regen (20% at 260%), only after they inflict the Shifting themselves',
      stat: 'atkPct',
      toggle: { kind: 'switch', label: 'They inflict Tune Rupture or Tune Concord - Shifting' },
      offByDefault: (receiver, _, team, sequence) =>
        sequence < 1 && !shiftsTuneRupture(receiver, [receiver, ...team]) && !isInConcord(receiver, [receiver, ...team]),
      value: (c) => (on(c) ? erAbove(c, 100, 160, 20) : 0),
      confidence: 'sourced',
    },
  ],
  // Into the Dream Cradle: "Each stack increases the ATK of all Resonators in the team by 0.1% for every 1% of Lily's
  // Energy Regen exceeding 190%, up to 7%". Dreamland of Flowers, Silvered Dream: the same per stack of Unison Boon, for a
  // Resonator who can trigger Unison Response. Its Echo Skill Crit is for whoever is on the field
  'lily': [
    {
      id: 'dream-aroma',
      label: 'Dream Aroma: ATK from her Energy Regen (7% per stack at 260%), a stack per Intro Skill during Cradle Lullaby',
      stat: 'atkPct',
      toggle: { kind: 'stacks', label: 'Dream Aroma stacks (0-4)', max: 4 },
      // One Intro Skill each before Lily is back, two stacks for each from Sequence 1. Two who gain Unison swap more often
      startWith: (others, _, sequence) => (sequence >= 1 || (others.length > 0 && others.every(gainsUnison)) ? 4 : 2),
      value: (c) => stacks(c) * erAbove(c, 190, 70, 7),
      confidence: 'sourced',
    },
    {
      id: 'silvered-dream',
      label: 'Silvered Dream: ATK from her Energy Regen (7% per Unison Boon at 260%), for Resonators with Unison Response',
      stat: 'atkPct',
      toggle: { kind: 'stacks', label: 'Unison Boon stacks (0-4)', max: 4 },
      startWith: boonStart,
      // A Unison Response takes another Resonator's Unison
      offByDefault: (receiver, _, team) => noUnisonBoon(receiver) || !team.some((id) => id !== receiver && gainsUnison(id)),
      value: (c) => stacks(c) * erAbove(c, 190, 70, 7),
      confidence: 'sourced',
    },
    {
      id: 'silvered-dream-echo-crit',
      label: 'Silvered Dream: Echo Skill Crit Rate from her Energy Regen (10% at 260%)',
      stat: 'echoCrit',
      toggle: { kind: 'switch', label: 'After her Outro with Sillage' },
      value: (c) => (on(c) ? erAbove(c, 190, 70, 10) : 0),
      confidence: 'sourced',
    },
    {
      id: 'silvered-dream-echo-crit-dmg',
      label: 'Silvered Dream: Echo Skill Crit DMG from her Energy Regen (20% at 260%)',
      stat: 'echoCritDmg',
      toggle: { kind: 'switch', label: 'After her Outro with Sillage' },
      value: (c) => (on(c) ? erAbove(c, 190, 70, 20) : 0),
      confidence: 'sourced',
    },
  ],
  // Critical Protocol: "Increases the DEF of all nearby Resonators in the team within the High Syntony Field by 20%".
  // Mass-Energy Equivalence, Interfered Marker: "For every 1% of Mornye's Energy Regen exceeding 100%, their DMG is
  // increased by 0.25%, up to 40%" (counted from 90%, since her computed stats don't have
  // Blueprint's own 10% Energy Regen; counted as DMG Amplified)
  'mornye': [
    {
      id: 'high-syntony-field',
      label: 'High Syntony Field: DEF',
      stat: 'defPct',
      toggle: { kind: 'switch', label: 'In the High Syntony Field' },
      value: (c) => (on(c) ? 20 : 0),
      confidence: 'sourced',
    },
    {
      // 8s after each Tune Break: about 40% of the damage, since a rotation saves its big hits for it (our own estimate)
      id: 'interfered-marker-uptime',
      label:
        'Interfered Marker: DMG from her Energy Regen (40% at 250%, plus Blueprint\'s 10%), 8s after a Tune Break, on Tune Rupture or Tune Strain - Interfered targets',
      stat: 'amplify:all',
      toggle: { kind: 'stacks', label: 'Uptime (%, our estimate)', max: 100, start: 40 },
      // Sequence 1: on any target with the marker
      offByDefault: (receiver, _, team, sequence) =>
        sequence < 1 && ![receiver, ...team].some((id) => shiftsTuneRupture(id, [receiver, ...team]) || shiftsTuneStrain(id)),
      // Sequence 1: it lasts 150% longer
      value: (c) => erAbove(c, 90, 160, 40) * Math.min(100, stacks(c) * (c.giver.sequence >= 1 ? 2.5 : 1)) / 100,
      confidence: 'unverified',
    },
  ],
  // Rippling Waters: "For every 1% of Suisui's Energy Regen over 200%, the Resonator deals 0.2% more DMG, up to 12%" (400+
  // Floral Epistle; counted as DMG Amplified) and "For every 0.12% of Suisui's Energy Regen over 200%, the Resonator's ATK is
  // increased by 0.1% for 6s, up to 50%" (600). Song of Thoroughfare: Havoc DMG ignores 6% DEF and 12% Havoc RES
  'suisui': [
    {
      id: 'reflecting-shadows',
      label: 'Reflecting Shadows: DMG from her Energy Regen (12% at 260%)',
      stat: 'amplify:all',
      toggle: { kind: 'switch', label: 'Outro with 400+ Floral Epistle' },
      value: (c) => (on(c) ? erAbove(c, 200, 60, 12) : 0),
      confidence: 'unverified',
    },
    {
      id: 'undulating-mist',
      label: 'Undulating Mist: ATK from her Energy Regen (50% at 260%), 6s after consuming Negative Status or Electro Rage stacks',
      stat: 'atkPct',
      toggle: { kind: 'switch', label: 'They consume Negative Status stacks' },
      // Xuanling spends Havoc Bane, which sets off Ceaseless Landscape below too, and Hsin Electro Rage in her Electro Flare mode.
      // Cartethyia only spends Aero Erosion with her last hit. Sequence 1: inflicting or dealing a Negative Status is enough
      offByDefault: (receiver, _, team, sequence) =>
        receiver !== 'yangyang-xuanling' && !(receiver === 'hsin' && isFlareTeam([receiver, ...team]))
        && !(sequence >= 1 && dealsOrInflictsStatus(receiver, team)),
      value: (c) => (on(c) ? erAbove(c, 200, 60, 50) : 0),
      confidence: 'sourced',
    },
    {
      id: 'ceaseless-landscape-def',
      label: 'Ceaseless Landscape: Havoc DMG ignores DEF after consuming Havoc Bane',
      stat: 'defIgnore',
      element: 'havocDmg',
      toggle: { kind: 'switch', label: 'They consume Havoc Bane' },
      offByDefault: (receiver) => receiver !== 'yangyang-xuanling',
      value: (c) => (on(c) ? 6 : 0),
      confidence: 'sourced',
    },
    {
      id: 'ceaseless-landscape-res',
      label: 'Ceaseless Landscape: Havoc RES ignored after consuming Havoc Bane',
      stat: 'resShred',
      element: 'havocDmg',
      toggle: { kind: 'switch', label: 'They consume Havoc Bane' },
      offByDefault: (receiver) => receiver !== 'yangyang-xuanling',
      value: (c) => (on(c) ? 12 : 0),
      confidence: 'sourced',
    },
  ],
}

// Sonata sets whose full effect helps the team, counted while the teammate wears the full set in the save or has it picked
// as an override, once per set. From BinData/phantom/phantomfetter.json (branch 4.0).
export const SET_TEAM_BUFFS: Record<string, WuwaTeamBuff[]> = {
  // "Inflicting Tune Rupture - Shifting or Tune Strain - Shifting on enemies increases the Tune Break Boost of Resonators in the
  // team by 20 for 30s"
  'reel-of-spliced-memories': [{
    id: 'set-reel-of-spliced-memories',
    label: 'Reel of Spliced Memories 5pc: Tune Break Boost +20 for the team',
    stat: 'tuneBreakBoost',
    toggle: { kind: 'switch', label: 'After Tune Rupture or Tune Strain' },
    wearerToo: true,
    value: (c) => (on(c) ? 20 : 0),
    confidence: 'sourced',
  }],
  // "Increases the ATK of all party members by 15% for 30s upon healing allies"
  'rejuvenating-glow': [
    {
      id: 'set-rejuvenating-glow',
      label: 'Rejuvenating Glow 5pc: ATK for the team after healing',
      stat: 'atkPct',
      wearerToo: true,
      toggle: { kind: 'switch', label: 'After healing' },
      value: (c) => (on(c) ? 15 : 0),
      confidence: 'sourced',
    },
  ],
  // "Upon using Outro Skill, increases the ATK of the next Resonator by 22.5% for 15s"
  'moonlit-clouds': [
    {
      id: 'set-moonlit-clouds',
      incoming: true,
      label: 'Moonlit Clouds 5pc: ATK for the incoming Resonator',
      stat: 'atkPct',
      toggle: { kind: 'switch', label: 'After their Outro' },
      value: (c) => (on(c) ? 22.5 : 0),
      confidence: 'sourced',
    },
  ],
  // "When Outro Skill is triggered, ... grant the incoming Resonator 15% Havoc DMG Bonus for 15s" (its extra hit is not counted)
  'midnight-veil': [
    {
      id: 'set-midnight-veil',
      incoming: true,
      label: 'Midnight Veil 5pc: Havoc DMG for the incoming Resonator',
      stat: 'havocDmg',
      element: 'havocDmg',
      toggle: { kind: 'switch', label: 'After their Outro' },
      value: (c) => (on(c) ? 15 : 0),
      confidence: 'sourced',
    },
  ],
  // "Upon a critical hit of Coordinated Attack, increase the active Resonator's ATK by 20% for 4s"
  'empyrean-anthem': [
    {
      id: 'set-empyrean-anthem',
      label: 'Empyrean Anthem 5pc: ATK for the active Resonator after a Coordinated Attack crit',
      stat: 'atkPct',
      toggle: { kind: 'switch', label: 'Coordinated Attacks landing' },
      value: (c) => (on(c) ? 20 : 0),
      confidence: 'sourced',
    },
  ],
  // "Inflicting Aero Erosion upon enemies increases Aero DMG for all Resonators in the team by 15%"
  'gusts-of-welkin': [
    {
      id: 'set-gusts-of-welkin',
      label: 'Gusts of Welkin 5pc: Aero DMG for the team after Aero Erosion',
      stat: 'aeroDmg',
      element: 'aeroDmg',
      wearerToo: true,
      toggle: { kind: 'switch', label: 'After Aero Erosion' },
      value: (c) => (on(c) ? 15 : 0),
      confidence: 'sourced',
    },
  ],
  // "Casting Resonance Liberation grants all Resonators in the team 15% Fusion DMG Bonus ... lasting for 35s"
  'flaming-clawprint': [
    {
      id: 'set-flaming-clawprint',
      label: 'Flaming Clawprint 5pc: Fusion DMG for the team after their Liberation',
      stat: 'fusionDmg',
      element: 'fusionDmg',
      wearerToo: true,
      toggle: { kind: 'switch', label: 'After their Liberation' },
      value: (c) => (on(c) ? 15 : 0),
      confidence: 'sourced',
    },
  ],
  // "all Resonators in the team gain 4% Echo Skill DMG Bonus for 30s, stacking up to 4 times. Echoes of the same name can
  // only trigger this effect once" (one stack per different Echo Skill the wearer casts)
  'law-of-harmony': [
    {
      id: 'set-law-of-harmony',
      wearerToo: true,
      label: 'Law of Harmony 3pc: Echo Skill DMG +4% for the team per different Echo Skill they cast, up to 4',
      stat: 'echoDmg',
      toggle: { kind: 'stacks', label: 'Stacks', max: 4, start: 1 },
      // The main echo, and skills that count as casting another one: Lucilla's three Oblivions in her Echo mode, Qiuyuan's To
      // Teach, To Save and To Sacrifice
      startWith: (others, giver) => Math.min(4, echoSkillsOf(giver, others)),
      value: (c) => 4 * Math.min(4, stacks(c)),
      confidence: 'sourced',
    },
  ],
  // "Casting Outro Skill increases the ATK of the incoming Resonator who casts Intro Skill by 15%. Each point of Tune Break
  // Boost the incoming Resonator has additionally increases their ATK by 0.3%, up to 15%"
  'pact-of-neonlight-leap': [
    {
      id: 'set-pact-of-neonlight-leap',
      incoming: true,
      label: 'Pact of Neonlight Leap 5pc: ATK for the incoming Resonator',
      stat: 'atkPct',
      toggle: { kind: 'switch', label: 'After their Outro' },
      value: (c) => (on(c) ? 15 : 0),
      confidence: 'sourced',
    },
    {
      id: 'set-pact-of-neonlight-leap-tune',
      incoming: true,
      label: 'Pact of Neonlight Leap 5pc: ATK +0.3% per point of this Resonator\'s Tune Break Boost, up to 15%',
      stat: 'atkPct',
      toggle: { kind: 'stacks', label: 'Tune Break Boost (0-50)', max: 50, start: 0 },
      value: (c) => 0.3 * Math.min(50, stacks(c)),
      confidence: 'sourced',
    },
  ],
  // "every 1% of Off-Tune Buildup Rate grants a 0.2% ATK increase to all Resonators in the team for 4s, up to 25%". The rate
  // is 100% for everyone, 50% more with Mornye or Lucielle
  'halo-of-starry-radiance': [
    {
      id: 'set-halo-of-starry-radiance',
      label: 'Halo of Starry Radiance 5pc: ATK for the team after healing, 0.2% per 1% of their Off-Tune Buildup Rate, up to 25%',
      stat: 'atkPct',
      wearerToo: true,
      toggle: { kind: 'stacks', label: 'Their Off-Tune Buildup Rate, %', max: 125 },
      startWith: (others, giver) => Math.min(125, offTuneRate([...others, giver])),
      value: (c) => 0.2 * Math.min(125, stacks(c)),
      confidence: 'sourced',
    },
  ],
  // "While this effect is active, casting an Outro Skill grants the incoming Resonator 25% Fusion DMG Bonus for 15s"
  'chromatic-foam': [
    {
      id: 'set-chromatic-foam',
      incoming: true,
      label: 'Chromatic Foam 5pc: Fusion DMG for the incoming Resonator after Fusion Burst',
      stat: 'fusionDmg',
      element: 'fusionDmg',
      toggle: { kind: 'switch', label: 'Outro after Fusion Burst' },
      value: (c) => (on(c) ? 25 : 0),
      confidence: 'sourced',
    },
  ],
  // "Casting Outro Skill removes Snowfall and grants 25% Glacio DMG Bonus to the incoming Resonator for 15s", or the wearer's
  // own Resonance Liberation uses Snowfall up first
  'wishes-of-quiet-snowfall': [
    {
      id: 'set-wishes-of-quiet-snowfall',
      incoming: true,
      label: 'Wishes of Quiet Snowfall 5pc: Glacio DMG for the incoming Resonator',
      stat: 'glacioDmg',
      element: 'glacioDmg',
      toggle: { kind: 'switch', label: 'Snowfall kept for their Outro' },
      offByDefault: (_, giver) => spendsSnowfall(giver),
      value: (c) => (on(c) ? 25 : 0),
      confidence: 'sourced',
    },
  ],
  // "Upon inflicting Glacio Chafe, ... a 0.1% increase in ATK to Resonators in the team for every 1% of the Resonator's
  // Energy Regen, up to 25%, lasting 10s"
  'song-of-feathered-trace': [
    {
      id: 'set-song-of-feathered-trace',
      label: 'Song of Feathered Trace 5pc: ATK for the team from their Energy Regen (25% at 250%)',
      stat: 'atkPct',
      wearerToo: true,
      toggle: { kind: 'switch', label: 'After they inflict Glacio Chafe' },
      value: (c) => (on(c) ? Math.min(25, c.giverStats.energyRegen / 10) : 0),
      confidence: 'sourced',
    },
  ],
  // "While this effect is active, casting Outro Skill grants the incoming Resonator 25% Electro DMG Bonus for 15s"
  'flash-of-electric-reflection': [
    {
      id: 'set-flash-of-electric-reflection',
      incoming: true,
      label: 'Flash of Electric Reflection 5pc: Electro DMG for the incoming Resonator after Electro Flare',
      stat: 'electroDmg',
      element: 'electroDmg',
      toggle: { kind: 'switch', label: 'Outro after Electro Flare' },
      value: (c) => (on(c) ? 25 : 0),
      confidence: 'sourced',
    },
  ],
  // "Healing a Resonator in the team increases the ATK of all Resonators in the team by 10% for 30s. ... While the effect is
  // active, if the Resonator gains Unison or triggers Unison Response, their ATK is further increased by 15%"
  'flower-of-tinged-yearning': [
    {
      id: 'set-flower-of-tinged-yearning',
      label: 'Flower of Tinged Yearning 5pc: ATK for the team after healing',
      stat: 'atkPct',
      wearerToo: true,
      toggle: { kind: 'switch', label: 'After healing' },
      value: (c) => (on(c) ? 10 : 0),
      confidence: 'sourced',
    },
    {
      id: 'set-flower-of-tinged-yearning-unison',
      label: 'Flower of Tinged Yearning 5pc: ATK +15% more for a Resonator with Unison',
      stat: 'atkPct',
      wearerToo: true,
      toggle: { kind: 'switch', label: 'This Resonator gets Unison' },
      offByDefault: (receiver) => !gainsUnison(receiver),
      value: (c) => (on(c) ? 15 : 0),
      confidence: 'sourced',
    },
  ],
  // "When the Resonator has both Truce and Compulsion, casting Outro Skill removes both and increases the incoming
  // Resonator's ATK by 40% for 15s or until they're switched out"
  'thorns-of-ambition': [{
    id: 'set-thorns-of-ambition',
    incoming: true,
    label: 'Thorns of Ambition 5pc: ATK for the incoming Resonator after an Outro with Truce and Compulsion',
    stat: 'atkPct',
    toggle: { kind: 'switch', label: 'Healed themselves and inflicted Tune Concord - Shifting' },
    value: (c) => (on(c) ? 40 : 0),
    confidence: 'sourced',
  }],
  // "all nearby Resonators in the team gain 0.01% All-Attribute DMG Bonus for every 0.1% of the wearer's Energy Regen, up
  // to 25%"
  'vow-for-tomorrow': [{
    id: 'set-vow-for-tomorrow',
    label: 'Vow for Tomorrow 5pc: DMG Bonus from their Energy Regen (25% at 250%)',
    stat: 'elementDmg',
    wearerToo: true,
    toggle: { kind: 'switch', label: 'Healed and drained the team\'s HP' },
    value: (c) => (on(c) ? Math.min(25, c.giverStats.energyRegen / 10) : 0),
    confidence: 'sourced',
  }],
}

// Outro Skills: what the giver's Outro gives the incoming (or every) Resonator, from the same skill text. An element's
// DMG Amplified counts for every hit of a Resonator of that element
type Outro = {
  id: string,
  label: string,
  amplify: AmplifyKey,
  value: number | ((context: WuwaBuffContext) => number),
  incoming?: boolean,
  element?: ElementDmgKey,
  toggle?: WuwaBuffToggle,
  offByDefault?: WuwaTeamBuff['offByDefault'],
}

// An Outro for "the incoming Resonator" only; outro() is for the whole team
const incoming = (entries: Outro[]) => outro(entries.map((entry) => ({ ...entry, incoming: true })))

function outro(entries: Outro[]): WuwaTeamBuff[] {
  return entries.map(({ amplify, value, ...entry }) => ({
    ...entry,
    stat: amplify,
    value: (c) => (!on(c) ? 0 : typeof value === 'number' ? value : value(c)),
    toggle: entry.toggle ?? { kind: 'switch', label: 'After their Outro' },
    confidence: 'sourced',
  }))
}

// Same for each "<element> DMG Amplified by 20% and <kind> DMG Amplified by 25%" Outro
function elementAndKind(name: string, element: ElementDmgKey, kind: AmplifyKey, kindLabel: string): WuwaTeamBuff[] {
  const elementName = element.replace('Dmg', '')
  return incoming([
    {
      id: 'outro-element',
      label: `${name}: ${elementName.charAt(0).toUpperCase()}${elementName.slice(1)} DMG Amplified 20%`,
      amplify: 'amplify:all',
      value: 20,
      element,
    },
    { id: 'outro-kind', label: `${name}: ${kindLabel} DMG Amplified 25%`, amplify: kind, value: 25 },
  ])
}

export const OUTRO_BUFFS: Record<string, WuwaTeamBuff[]> = {
  'verina': outro([{ id: 'outro-all', label: 'Blossom: all DMG Amplified 15%', amplify: 'amplify:all', value: 15 }]),
  // "Heal the incoming Resonator ... The healed Resonator has their DMG Amplified by 15% for 6s"
  'baizhi': incoming([{ id: 'outro-all', label: 'Rejuvinating Flow: all DMG Amplified 15% (6s after healing)', amplify: 'amplify:all', value: 15 }]),
  'the-shorekeeper': outro([{ id: 'outro-all', label: 'Binary Butterfly: all DMG Amplified 15%', amplify: 'amplify:all', value: 15 }]),
  'buling': outro([{ id: 'outro-all', label: 'Exorcism Spell: all DMG Amplified 15%', amplify: 'amplify:all', value: 15 }]),
  'augusta': incoming([{ id: 'outro-all', label: 'Battlesong of the Unyielding: all DMG Amplified 15%', amplify: 'amplify:all', value: 15 }]),
  'mornye': outro([{ id: 'outro-all', label: 'Recursion: all DMG Amplified 25%', amplify: 'amplify:all', value: 25 }]),
  'suisui': outro([{ id: 'outro-all', label: 'Rippling Waters: all DMG Amplified 25%', amplify: 'amplify:all', value: 25 }]),
  'lucielle': outro([{ id: 'outro-all', label: 'Justice Calls: all DMG Amplified 25%', amplify: 'amplify:all', value: 25 }]),
  'lily': outro([{ id: 'outro-all', label: 'Blooming Fragrance: all DMG Amplified 25%', amplify: 'amplify:all', value: 25 }]),
  // Resonance Mode - Tune Concord gives the Basic Attack part, Tune Rupture raises the 15% to 40% after a Shifting
  'anna': incoming([
    { id: 'outro-all', label: 'Lingering Scent: all DMG Amplified 15%', amplify: 'amplify:all', value: 15 },
    {
      id: 'outro-basic',
      label: 'Lingering Scent: Basic Attack DMG Amplified 25% (Resonance Mode - Tune Concord)',
      amplify: 'amplify:basic',
      value: 25,
      toggle: { kind: 'switch', label: 'Tune Concord mode Outro' },
      offByDefault: (receiver, _, team) => !annaInConcord([receiver, ...team]),
    },
    {
      id: 'outro-rupture',
      label: 'Lingering Scent: 25% more after they inflict Tune Rupture - Shifting (Resonance Mode - Tune Rupture, turn the Basic Attack part off)',
      amplify: 'amplify:all',
      value: 25,
      toggle: { kind: 'switch', label: 'Tune Rupture mode, after Shifting' },
      offByDefault: (receiver, _, team) => !shiftsTuneRupture(receiver) || annaInConcord([receiver, ...team]),
    },
  ]),
  'lynae': incoming([
    { id: 'outro-all', label: 'Let\'s Hit the Road!: all DMG Amplified 15%', amplify: 'amplify:all', value: 15 },
    { id: 'outro-liberation', label: 'Let\'s Hit the Road!: Resonance Liberation DMG Amplified 25%', amplify: 'amplify:liberation', value: 25 },
  ]),
  'rebecca': incoming([
    { id: 'outro-all', label: 'Preem Choom: all DMG Amplified 15% (Edgerunner Bonds)', amplify: 'amplify:all', value: 15 },
    {
      id: 'outro-heavy',
      label: 'Preem Choom: Heavy Attack DMG Amplified up to 35% (Overlimit grows over the 14s: half on average, all of it for Lucy)',
      amplify: 'amplify:heavy',
      value: (c) => (c.receiver.charId === 'lucy' ? 35 : 17.5),
    },
  ]),
  'sanhua': incoming([{ id: 'outro-basic', label: 'Silversnow: Basic Attack DMG Amplified 38%', amplify: 'amplify:basic', value: 38 }]),
  'taoqi': incoming([{ id: 'outro-skill', label: 'Iron Will: Resonance Skill DMG Amplified 38%', amplify: 'amplify:skill', value: 38 }]),
  'lumi': incoming([{ id: 'outro-skill', label: 'Escorting: Resonance Skill DMG Amplified 38%', amplify: 'amplify:skill', value: 38 }]),
  'mortefi': incoming([{ id: 'outro-heavy', label: 'Rage Transposition: Heavy Attack DMG Amplified 38%', amplify: 'amplify:heavy', value: 38 }]),
  'jianxin': incoming([{ id: 'outro-liberation', label: 'Transcendence: Resonance Liberation DMG Amplified 38%', amplify: 'amplify:liberation', value: 38 }]),
  'iuno': incoming([{ id: 'outro-heavy', label: 'From Gloom to Gleam: Heavy Attack DMG Amplified 50%', amplify: 'amplify:heavy', value: 50 }]),
  'lucy': [
    ...incoming([{ id: 'outro-basic', label: 'Countermeasure Program: Basic Attack DMG Amplified 25%', amplify: 'amplify:basic', value: 25 }]),
    ...outro([{
      id: 'outro-all',
      label: 'Countermeasure Program: all DMG Amplified 20% after they inflict Hack - Shifting',
      amplify: 'amplify:all',
      value: 20,
      toggle: { kind: 'switch', label: 'After Hack - Shifting' },
      offByDefault: (receiver) => !shiftsHack(receiver),
    }]),
  ],
  'youhu': incoming([{
    id: 'outro-coordinated',
    label: 'Timeless Classics: Coordinated Attack DMG Amplified 100% for 28s',
    amplify: 'amplify:coordinated',
    value: 100,
  }]),
  'qiuyuan': incoming([{ id: 'outro-echo', label: 'Strike Before Ready: Echo Skill DMG Amplified 50%', amplify: 'amplify:echo', value: 50 }]),
  'lucilla': incoming([{
    id: 'outro-echo',
    label: 'Montage: Echo Skill DMG Amplified 50% (Resonance Mode - Echo)',
    amplify: 'amplify:echo',
    value: 50,
    toggle: { kind: 'switch', label: 'Echo mode Outro' },
    offByDefault: notEchoDealer,
  }]),
  'danjin': incoming([{ id: 'outro-element', label: 'Duality: Havoc DMG Amplified 23%', amplify: 'amplify:all', value: 23, element: 'havocDmg' }]),
  'aalto': incoming([{ id: 'outro-element', label: 'Dissolving Mist: Aero DMG Amplified 23%', amplify: 'amplify:all', value: 23, element: 'aeroDmg' }]),
  'yinlin': elementAndKind('Strategist', 'electroDmg', 'amplify:liberation', 'Resonance Liberation'),
  'changli': elementAndKind('Strategy of Duality', 'fusionDmg', 'amplify:liberation', 'Resonance Liberation'),
  'zhezhi': elementAndKind('Carve and Draw', 'glacioDmg', 'amplify:skill', 'Resonance Skill'),
  'roccia': elementAndKind('Applause, Please!', 'havocDmg', 'amplify:basic', 'Basic Attack'),
  'brant': elementAndKind('The Course is Set!', 'fusionDmg', 'amplify:skill', 'Resonance Skill'),
  'cantarella': elementAndKind('Gentle Tentacles', 'havocDmg', 'amplify:skill', 'Resonance Skill'),
  'lupa': elementAndKind('Stand by Me, Warrior', 'fusionDmg', 'amplify:basic', 'Basic Attack'),
  'phrolova': elementAndKind('Unfinished Piece', 'havocDmg', 'amplify:heavy', 'Heavy Attack'),
  'suoming': incoming([
    { id: 'outro-element', label: 'Canopy Rumble: Electro DMG Amplified 20%', amplify: 'amplify:all', value: 20, element: 'electroDmg' },
    {
      id: 'outro-skill',
      label: 'Canopy Rumble: Resonance Skill DMG Amplified 25% with Unison Boon',
      amplify: 'amplify:skill',
      value: 25,
      toggle: { kind: 'switch', label: 'With Unison Boon' },
      offByDefault: noUnisonBoon,
    },
  ]),
  'zani': outro([{
    id: 'outro-element',
    label: 'Beacon For the Future: Spectro DMG Amplified 20% against targets with Heliacal Ember',
    amplify: 'amplify:all',
    value: 20,
    element: 'spectroDmg',
  }]),
  'hiyuki': outro([{
    id: 'outro-element',
    label: 'Snowlight Blessing: Glacio DMG Amplified 20% against targets with Glacio Chafe',
    amplify: 'amplify:all',
    value: 20,
    element: 'glacioDmg',
  }]),
  'cartethyia': outro([{
    id: 'outro-element',
    label: 'Wind\'s Divine Blessing: Aero DMG Amplified 17.5% against targets with Negative Statuses',
    amplify: 'amplify:all',
    value: 17.5,
    element: 'aeroDmg',
  }]),
  'yangyang-xuanling': outro([{
    id: 'outro-element',
    label: 'As the Wind Wills: Havoc DMG Amplified 20% after inflicting Havoc Bane',
    amplify: 'amplify:all',
    value: 20,
    element: 'havocDmg',
    offByDefault: (receiver) => !inflictsHavocBane(receiver),
  }]),
  'rover-electro': incoming([{
    id: 'outro-all',
    label: 'Rumbling Thunders: all DMG Amplified 25% after inflicting a Negative Status',
    amplify: 'amplify:all',
    value: 25,
    offByDefault: (receiver, _, team) => !inflictsNegativeStatus(receiver, team),
  }]),
  'aemeath': outro([
    { id: 'outro-all', label: 'Silent Protection: all DMG Amplified 10%', amplify: 'amplify:all', value: 10 },
    {
      id: 'outro-more',
      label: 'Silent Protection: 10% more for Resonators who inflict her mode\'s Tune Rupture - Shifting or Fusion Burst',
      amplify: 'amplify:all',
      value: 10,
      toggle: { kind: 'switch', label: 'After Shifting or Fusion Burst' },
      offByDefault: (receiver, _, team) => !shiftsTuneRupture(receiver, team) && !inflictsFusionBurst(receiver, team),
    },
  ]),
  'denia': incoming([{
    id: 'outro-all',
    label: 'Unfinished Lies: all DMG Amplified 15% (Resonance Mode - Tune Strain)',
    amplify: 'amplify:all',
    value: 15,
    toggle: { kind: 'switch', label: 'Tune Strain Outro' },
    // Resonators who inflict Tune Strain play with her in that mode
    offByDefault: (receiver, _, team) => !shiftsTuneStrain(receiver) && !isStrainTeam(team),
  }, {
    id: 'outro-more',
    label: 'Unfinished Lies: 25% more after they inflict Tune Strain - Shifting (Resonance Mode - Tune Strain)',
    amplify: 'amplify:all',
    value: 25,
    toggle: { kind: 'switch', label: 'Tune Strain Outro, after Shifting' },
    offByDefault: (receiver) => !shiftsTuneStrain(receiver),
  }]),
  'hsin': outro([{
    id: 'outro-all',
    label: 'Herself a Thousand Lanterns: all DMG Amplified 20% with Shared Light (Resonance Mode - Unison)',
    amplify: 'amplify:all',
    value: 20,
    toggle: { kind: 'switch', label: 'This Resonator gets Unison' },
    offByDefault: (receiver, _, team) => !gainsUnison(receiver) || isFlareTeam([receiver, ...team]),
  }, {
    id: 'outro-flare',
    label: 'Herself a Thousand Lanterns: Electro DMG Amplified 20% (Resonance Mode - Electro Flare, instead of Shared Light)',
    amplify: 'amplify:all',
    value: 20,
    element: 'electroDmg',
    toggle: { kind: 'switch', label: 'Electro Flare mode Outro' },
    offByDefault: (receiver, _, team) => !isFlareTeam([receiver, ...team]),
  }]),
  // Confession Enhancement: "reducing the Spectro RES of nearby targets by 10%"
  'phoebe': [{
    id: 'outro-res',
    label: 'Attentive Heart (Confession): Spectro RES -10%',
    stat: 'resShred',
    element: 'spectroDmg',
    toggle: { kind: 'switch', label: 'Confession Outro' },
    // Zani lives off her Spectro Frazzle, so she plays Confession for her
    offByDefault: (receiver) => receiver !== 'zani',
    value: (c) => (on(c) ? 10 : 0),
    confidence: 'sourced',
  }],
}
