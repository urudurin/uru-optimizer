import {
  resolveEffects,
  type WuwaCombatEffect,
  type WuwaResolvedCombat,
} from 'lib/games/wuwa/damage/combatEffects'
import type {
  HitType,
  LineBuff,
} from 'lib/games/wuwa/damage/damage'
import {
  answersUnison,
  castsEchoSkills,
  dealsEchoAndHeavy,
  dealsEchoSkillDmg,
  gainsShields,
  gainsUnison,
  hasCoordinatedAttacks,
  healsTeam,
  inflictsAeroErosion,
  inflictsElectroFlare,
  inflictsFusionBurst,
  inflictsGlacioChafe,
  inflictsHavocBane,
  inflictsNegativeStatus,
  inflictsSpectroFrazzle,
  playsTuneStrain,
  shiftsHack,
  shiftsTuneConcord,
  shiftsTuneRupture,
  spendsConcerto,
  teamWeaponUntriggered,
} from 'lib/games/wuwa/damage/setTriggers'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import type { WuwaAppliedBuff } from 'lib/games/wuwa/team/teamBuffs'
import type {
  CharacterState,
  ElementDmgKey,
} from 'lib/games/wuwa/types'

// What a Resonator's own weapon does for them in combat, at its Rank: the passives with a trigger, which the stat screen
// doesn't show. Always-on parts are the weapon's passiveStats (datamine.json, stats/computeStats.ts), the part for the rest of
// the team is team/weaponBuffs.ts. From the community datamine (Arikatsu/WutheringWaves_Data, branch 4.0:
// BinData/weapon/weaponconf.json Desc + DescParams, text from Textmaps/en/multi_text/MultiText.json), sourced, not checked in
// game. Counted only in rotation damage. Personal, non-commercial use.
//
// How long they last, our own estimates:
// - Buffs of 8s or more from an Intro, Skill or Liberation, and shorter ones the attacks themselves keep going, count for the
//   whole rotation, like full-set effects
// - A short buff from one cast counts for part of the time, as an Uptime toggle in percent
// - Stacks start at what an ordinary rotation keeps up
// - What ends when the wielder leaves the field doesn't reach Coordinated Attacks (LineScope.field)
// Conditions the kit can't meet start off (damage/setTriggers.ts).
//
// "Effects of the same name cannot be stacked": the wielder's share of a team passive only adds what a teammate with the same
// weapon doesn't give already, so the higher Rank counts, once.

type Gives = Pick<LineBuffs, 'lineBuffs'> & {
  bonus?: ReturnType<NonNullable<WuwaCombatEffect['bonus']>>,
  amplify?: ReturnType<NonNullable<WuwaCombatEffect['amplify']>>,
  resShred?: number,
  // For a switch only
  defIgnore?: number,
}
type LineBuffs = { lineBuffs?: LineBuff[] }

type Options = {
  // Whether the kit meets the condition; it starts off without it
  needs?: boolean,
  // Only helps a Resonator of this element
  element?: ElementDmgKey,
  // Starts off for another reason
  off?: boolean,
}

type WeaponEffect = WuwaCombatEffect & {
  needs?: boolean,
  element?: ElementDmgKey,
  // The effect that takes this one's place while it's on
  replacedBy?: string,
  // The team buff (team/weaponBuffs.ts) this is the wielder's share of, and what is left of it after the teammates' own
  shared?: string,
  left?: (setting: boolean | number) => number,
}

type Wielder = {
  id: string,
  team: string[],
  // Rank 1's amount and what each Rank adds, or the amounts of all five Ranks
  at: (...amounts: [base: number, step: number] | [number, number, number, number, number]) => number,
  // Whether a kit toggle is switched on by hand
  isOn: (settingId: string) => boolean,
  // What teammates with the same weapon give already, by team buff id
  fromTeam: (buffId: string) => number,
}

const count = (setting: boolean | number) => (typeof setting === 'number' ? setting : 1)

function entry(id: string, label: string, toggle: WuwaCombatEffect['toggle'], gives: (n: number) => Gives, { needs, element, off }: Options): WeaponEffect {
  return {
    id: `own-weapon-${id}`,
    label,
    toggle,
    needs,
    element,
    offByDefault: off,
    bonus: ({ setting }) => gives(count(setting)).bonus ?? {},
    amplify: ({ setting }) => gives(count(setting)).amplify ?? {},
    resShred: ({ setting }) => gives(count(setting)).resShred ?? 0,
    lineBuffs: ({ setting }) => gives(count(setting)).lineBuffs ?? [],
    defIgnore: toggle?.kind === 'switch' ? gives(1).defIgnore : undefined,
    confidence: 'sourced',
  }
}

const when = (id: string, label: string, condition: string, gives: Gives, options: Options = {}) =>
  entry(id, label, { kind: 'switch', label: condition }, () => gives, options)

const stacked = (id: string, label: string, max: number, gives: (n: number) => Gives, options: Options & { start?: number, what?: string } = {}) =>
  entry(id, label, { kind: 'stacks', label: options.what ?? 'Stacks', max, start: options.start }, (n) => gives(Math.min(max, n)), options)

// Up for part of the rotation, in percent
const partly = (id: string, label: string, uptime: number, gives: (share: number) => Gives, options: Options = {}) =>
  stacked(id, label, 100, (percent) => gives(percent / 100), { ...options, start: uptime, what: 'Uptime (%, our estimate)' })

// The wielder's share of a team passive
function shareOf(
  w: Wielder,
  buffId: string,
  label: string,
  toggle: { condition: string } | { what: string, max: number },
  amount: (n: number) => number,
  gives: (amount: number) => Gives,
  options: Options = {},
): WeaponEffect {
  const left = (n: number) => Math.max(0, amount(n) - w.fromTeam(buffId))
  const kind: WuwaCombatEffect['toggle'] = 'max' in toggle
    ? { kind: 'stacks', label: toggle.what, max: toggle.max }
    : { kind: 'switch', label: toggle.condition }
  return {
    ...entry(buffId.replace('weapon-', '') + '-team', label, kind, (n) => gives(left(n)), options),
    shared: buffId,
    left: (setting) => left(count(setting)),
  }
}

const lines = (types: HitType[], buff: Omit<LineBuff, 'types'>): LineBuff[] => [{ types, ...buff }]

type WeaponEntry = (w: Wielder) => WeaponEffect[]

// Weapons that share one passive
const sameFor = (ids: string[], effects: (id: string) => WeaponEntry): Record<string, WeaponEntry> => Object.fromEntries(ids.map((id) => [id, effects(id)]))

export const WEAPON_EFFECTS: Record<string, WeaponEntry> = {
  // 3-star and 4-star weapons
  // "When Intro Skill is cast, increases ATK by 8%, lasting for 10s"
  ...sameFor(['broadblade-of-night', 'sword-of-night', 'pistols-of-night', 'gauntlets-of-night', 'rectifier-of-night'], (id) => (w) => [
    when(id, 'ATK for 10s after Intro Skill', 'After Intro', { bonus: { atkPct: w.at(8, 2) } }),
  ]),
  // "Casting the Resonance Skill grants 6 Resonance Energy and increases ATK by 10%, lasting for 16s ... once every 20s"
  ...sameFor(['waning-redshift', 'endless-collapse', 'relativistic-jet', 'celestial-spiral', 'fusion-accretion'], (id) => (w) => [
    when(id, 'ATK for 16s after Resonance Skill', 'After Resonance Skill', { bonus: { atkPct: w.at(10, 2.5) } }),
  ]),
  // "Dealing DMG to enemies with Negative Statuses increases the wielder's ATK by 4% for 10s ... 1 time per second, stackable up to 4 times"
  ...sameFor(
    ['meditations-on-mercy', 'fables-of-wisdom', 'romance-in-farewell', 'legend-of-drunken-hero', 'waltz-in-masquerade'],
    (id) => (w) => [
      stacked(id, 'ATK per stack from hitting enemies with Negative Statuses', 4, (n) => ({ bonus: { atkPct: w.at(4, 1) * n } }), {
        needs: [w.id, ...w.team].some((one) => inflictsNegativeStatus(one, [w.id, ...w.team])),
      }),
    ],
  ),
  // "Increases ATK by 4% upon dealing Basic Attack DMG or Heavy Attack DMG, stacking up to 5 time(s). ... 7s ... 1 time(s) every 1s"
  'autumntrace': (w) => [stacked('autumntrace', 'ATK per stack after Basic or Heavy Attacks', 5, (n) => ({ bonus: { atkPct: w.at(4, 2.2) * n } }))],
  // "When Resonance Skill is cast, increases Basic Attack DMG Bonus and Heavy Attack DMG Bonus by 20% ... 10s"
  'lumingloss': (w) => [
    when('lumingloss', 'Basic and Heavy Attack DMG for 10s after Resonance Skill', 'After Resonance Skill', {
      bonus: { basicDmg: w.at(20, 11), heavyDmg: w.at(20, 11) },
    }),
  ],
  // "When hitting a target with Basic Attacks or Heavy Attacks, increases Resonance Skill DMG Bonus by 7%, stacking up to 3 time(s) ... 10s"
  'thunderbolt': (w) => [
    stacked('thunderbolt', 'Resonance Skill DMG per stack after Basic or Heavy Attacks', 3, (n) => ({ bonus: { skillDmg: w.at(7, 4) * n } })),
  ],
  // "Casting Resonance Skill increases the wielder's Resonance Liberation DMG Bonus by 18%, lasting for 15s"
  'stonard': (w) => [
    when('stonard', 'Resonance Liberation DMG for 15s after Resonance Skill', 'After Resonance Skill', { bonus: { libDmg: w.at(18, 9) } }),
  ],
  // "Casting Resonance Liberation increases the wielder's ATK by 15%, lasting for 15s"
  'augment': (w) => [when('augment', 'ATK for 15s after Resonance Liberation', 'After Resonance Liberation', { bonus: { atkPct: w.at(15, 8.25) } })],
  // "When the Resonator's HP is above 80%, increases ATK by 12%"
  'broadblade41': (w) => [when('broadblade41', 'ATK while HP is above 80%', 'HP above 80%', { bonus: { atkPct: w.at(12, 3) } })],
  // "When the Resonator's HP drops below 40%, increases Heavy Attack DMG Bonus by 18%"
  'sword18': (
    w,
  ) => [when('sword18', 'Heavy Attack DMG while HP is low', 'HP below 40% (80% at Rank 5)', { bonus: { heavyDmg: w.at(18, 4.5) } }, { off: true })],
  // "When the Resonator takes no damage, increases ATK by 6% every 5s, stacking up to 2 time(s)"
  'pistols26': (w) => [stacked('pistols26', 'ATK per 5s without taking damage', 2, (n) => ({ bonus: { atkPct: w.at(6, 1.5) * n } }))],
  // "When the Resonator dashes or dodges, increases ATK by 8%. Increases Dodge Counter DMG by 50%, lasting for 8s"
  'gauntlets21d': (w) => [
    when('gauntlets21d', 'ATK, and Dodge Counter DMG, for 8s after dashing or dodging', 'After a dash or dodge', {
      bonus: { atkPct: w.at(8, 2) },
      lineBuffs: [{ labelStart: 'Dodge Counter', dmgBonus: w.at(50, 12.5) }],
    }),
  ],
  // "When Resonance Skill is cast ... If the Resonator's HP is above 60%, increases ATK by 12%, lasting for 10s"
  'rectifier25': (w) => [
    when('rectifier25', 'ATK for 10s after Resonance Skill with HP above 60%', 'After Resonance Skill', { bonus: { atkPct: w.at(12, 3) } }),
  ],
  // "When Intro Skill is cast, increases ATK by 8% and DEF by 15%, lasting for 15s"
  'dauntless-evernight': (w) => [
    when('dauntless-evernight', 'ATK and DEF for 15s after Intro Skill', 'After Intro', { bonus: { atkPct: w.at(8, 2), defPct: w.at(15, 3.75) } }),
  ],
  // "When Intro Skill is cast, increases ATK by 15%, lasting for 15s"
  'commando-of-conviction': (w) => [when('commando-of-conviction', 'ATK for 15s after Intro Skill', 'After Intro', { bonus: { atkPct: w.at(15, 3.75) } })],
  // "When Intro Skill is cast, increases Resonance Skill DMG Bonus by 20% for 15s"
  'undying-flame': (w) => [when('undying-flame', 'Resonance Skill DMG for 15s after Intro Skill', 'After Intro', { bonus: { skillDmg: w.at(20, 5) } })],
  // "When Intro Skill is cast, increases Resonance Liberation DMG Bonus by 20%, lasting for 15s"
  'amity-accord': (w) => [when('amity-accord', 'Resonance Liberation DMG for 15s after Intro Skill', 'After Intro', { bonus: { libDmg: w.at(20, 5) } })],
  // "Casting Intro Skill increases the wielder's ATK by 8% and HP by 10%, lasting for 15s"
  'jinzhou-keeper': (w) => [
    when('jinzhou-keeper', 'ATK and HP for 15s after Intro Skill', 'After Intro', { bonus: { atkPct: w.at(8, 2), hpPct: w.at(10, 2.5) } }),
  ],
  // "Within 12s after Resonance Skill is cast, increases ATK by 3% every 2s, stacking up to 4 time(s) ... When the number of
  // stacks reaches 4, all stacks will be reset within 6s": about 2 on average while they build up and run out
  'helios-cleaver': (w) => [
    stacked('helios-cleaver', 'ATK per stack, building up over 12s after Resonance Skill', 4, (n) => ({ bonus: { atkPct: w.at(3, 0.75) * n } }), { start: 2 }),
  ],
  // "gains 6 stack(s) of Oath upon entering the battlefield. Each stack increases ATK by 2% ... loses 1 stack(s) of Oath every
  // 2s": gone after 12s, so about 2 on average over a rotation
  'lunar-cutter': (w) => [
    stacked('lunar-cutter', 'Oath: ATK per stack, 6 on coming in and one less every 2s', 6, (n) => ({ bonus: { atkPct: w.at(2, 0.5) * n } }), { start: 2 }),
  ],
  // "When the Resonator dashes or dodges, increases ATK by 4%, stacking up to 3 time(s). This effect lasts for 8s"
  'novaburst': (w) => [stacked('novaburst', 'ATK per dash or dodge', 3, (n) => ({ bonus: { atkPct: w.at(4, 1) * n } }), { start: 2 })],
  // "When Resonance Liberation is cast, grants 3 stack(s) of Iron Armor. Each stack increases ATK and DEF by 3% ... takes damage, reduces the number of stacks by 1"
  'hollow-mirage': (w) => [
    stacked('hollow-mirage', 'Iron Armor: ATK and DEF per stack after Resonance Liberation, one lost per hit taken', 3, (n) => ({
      bonus: { atkPct: w.at(3, 0.5) * n, defPct: w.at(3, 0.5) * n },
    })),
  ],
  // "Gain 1 stack of Hiss when dealing damage ... every 1s. Hiss: each stack increases the wielder's ATK by 2% for 3s, stacking up
  // to 10 times. Switching off the wielder clears all stacks. Gaining 10 stacks increases the wielder's Crit. Rate by 6%": ten
  // seconds to build up, about 8 on average over a rotation
  'somnoire-anchor': (w) => [
    stacked('somnoire-anchor', 'Hiss: ATK per stack while attacking on the field, Crit Rate at 10', 10, (n) => ({
      lineBuffs: [{ field: 'on', atkPct: w.at(2, 0.5) * n, ...(n >= 10 ? { critRate: w.at(6, 1.5) } : {}) }],
    }), { start: 8 }),
  ],
  // "Dealing DMG to enemies with Spectro Frazzle increases the wielder's Spectro DMG by 6%, gaining 1 stack per second for 6s, stacking up to 4 times"
  'oceans-gift': (w) => [
    stacked('oceans-gift', 'Spectro DMG per stack from hitting enemies with Spectro Frazzle', 4, (n) => ({ bonus: { spectroDmg: w.at(6, 1) * n } }), {
      element: 'spectroDmg',
      needs: [w.id, ...w.team].some(inflictsSpectroFrazzle),
    }),
  ],
  // "Casting Resonance Liberation increases ATK by 7.2% and grants 10.8% Heavy Attack DMG Bonus for 15s"
  'aureate-zenith': (w) => [
    when('aureate-zenith', 'ATK and Heavy Attack DMG for 15s after Resonance Liberation', 'After Resonance Liberation', {
      bonus: { atkPct: w.at(7.2, 11.1, 15.1, 19, 23), heavyDmg: w.at(10.8, 16.7, 22.6, 28.6, 34.5) },
    }),
  ],
  // The same with Resonance Liberation DMG
  ...sameFor(['feather-edge', 'aether-strike'], (id) => (w) => [
    when(id, 'ATK and Resonance Liberation DMG for 15s after Resonance Liberation', 'After Resonance Liberation', {
      bonus: { atkPct: w.at(7.2, 11.1, 15.1, 19, 23), libDmg: w.at(10.8, 16.7, 22.6, 28.6, 34.5) },
    }),
  ]),
  // "Dealing Basic Attack or Heavy Attack DMG increases ATK by 2.2% and grants 2.2% Heavy Attack DMG Bonus for 7s, stacking up to 4 times"
  'solar-flame': (w) => [
    stacked('solar-flame', 'ATK and Heavy Attack DMG per stack after Basic or Heavy Attacks', 4, (n) => {
      const amount = w.at(2.2, 3.4, 4.7, 5.9, 7.2) * n
      return { bonus: { atkPct: amount, heavyDmg: amount } }
    }),
  ],
  // "Casting Resonance Skill increases ATK by 9% and grants 9% Basic Attack DMG Bonus for 10s"
  'radiant-dawn': (w) => {
    const amount = w.at(9, 13.9, 18.9, 23.8, 28.8)
    return [
      when('radiant-dawn', 'ATK and Basic Attack DMG for 10s after Resonance Skill', 'After Resonance Skill', { bonus: { atkPct: amount, basicDmg: amount } }),
    ]
  },
  // "When Calcharo is the wielder: After he deals Resonance Liberation DMG, his Resonance Liberation Crit. DMG is increased by 12%
  // for 30s ... stacking up to 3 times. While in the Lawless Zone, Calcharo's Crit. Rate is increased by 100%". The Lawless Zone
  // is his Liberation's state: its attacks, not the cast or the Intro after it
  'old-fang': (w) =>
    w.id !== 'calcharo' ? [] : [
      stacked('old-fang-crit-dmg', 'Calcharo: Resonance Liberation Crit DMG per stack after his Resonance Liberation DMG', 3, (n) => ({
        lineBuffs: lines(['liberation'], { critDmg: w.at(12, 3) * n }),
      })),
      when('old-fang-crit-rate', 'Calcharo: Crit Rate +100% in the Lawless Zone', 'In the Lawless Zone', {
        lineBuffs: [
          { labelStart: '"Death Messenger"', critRate: 100 },
          { section: 'liberation', labelStart: ['Heavy Attack', 'Dodge Counter'], critRate: 100 },
        ],
      }),
    ],

  // 5-star weapons
  // "When Resonance Skill is cast, Resonance Liberation DMG Bonus is increased by 7%, stacking up to 3 times ... 12s": two casts
  // in 12s for most
  'lustrous-razor': (w) => [
    stacked('lustrous-razor', 'Resonance Liberation DMG per Resonance Skill cast within 12s', 3, (n) => ({ bonus: { libDmg: w.at(7, 1.75) * n } }), {
      start: 2,
    }),
  ],
  // "When Resonance Skill is cast, increases ATK by 6%, stacking up to 2 time(s) ... 10s"
  'emerald-of-genesis': (w) => [
    stacked('emerald-of-genesis', 'ATK per Resonance Skill cast within 10s', 2, (n) => ({ bonus: { atkPct: w.at(6, 1.5) * n } })),
  ],
  // "When hitting a target with Resonance Skill, increases Basic Attack DMG Bonus by 10% ... 8s. When hitting a target with Basic
  // Attacks, increases Resonance Skill DMG Bonus by 10% ... 8s"
  'abyss-surges': (w) => [
    when('abyss-surges', 'Basic Attack DMG after Resonance Skill hits, Resonance Skill DMG after Basic Attack hits, for 8s', 'Using both', {
      bonus: { basicDmg: w.at(10, 2.5), skillDmg: w.at(10, 2.5) },
    }),
  ],
  // "When dealing Basic Attack DMG, increases Basic Attack DMG Bonus by 3.2%, stacking up to 5 time(s) ... 8s"
  'cosmic-ripples': (w) => [
    stacked('cosmic-ripples', 'Basic Attack DMG per stack after Basic Attacks', 5, (n) => ({ bonus: { basicDmg: w.at(3.2, 0.8) * n } })),
  ],
  // "Every time Intro Skill or Resonance Liberation is cast, increases Heavy Attack DMG Bonus by 24%, stacking up to 2 time(s) ... 14s"
  'verdant-summit': (w) => [
    stacked('verdant-summit', 'Heavy Attack DMG per Intro Skill or Resonance Liberation within 14s', 2, (n) => ({ bonus: { heavyDmg: w.at(24, 6) * n } })),
  ],
  // "When dealing Resonance Skill DMG, increases ATK by 12%, stacking up to 2 times ... 5s. When the wielder is not on the field,
  // increases their ATK by an additional 12%"
  'stringmaster': (w) => [
    stacked('stringmaster', 'ATK per stack for 5s after Resonance Skill DMG', 2, (n) => ({ bonus: { atkPct: w.at(12, 3) * n } })),
    when('stringmaster-off-field', 'ATK for Coordinated Attacks while off the field', 'Off the field', {
      lineBuffs: [{ field: 'off', atkPct: w.at(12, 3) }],
    }, { needs: hasCoordinatedAttacks(w.id) }),
  ],
  // "Casting Intro Skill gives the equipper Ageless Marking, which grants 24% Resonance Skill DMG Bonus for 12s. Casting Resonance
  // Skill gives the equipper Ethereal Endowment, which grants 24% Resonance Skill DMG Bonus for 12s"
  'ages-of-harvest': (w) => [
    when('ages-of-harvest-intro', 'Ageless Marking: Resonance Skill DMG for 12s after Intro Skill', 'After Intro', { bonus: { skillDmg: w.at(24, 6) } }),
    when('ages-of-harvest-skill', 'Ethereal Endowment: Resonance Skill DMG for 12s after Resonance Skill', 'After Resonance Skill', {
      bonus: { skillDmg: w.at(24, 6) },
    }),
  ],
  // "gains 1 stack of Searing Feather upon dealing damage ... every 0.5s, and gains 5 stacks ... upon casting Resonance Skill. Each
  // stack gives 4% additional Resonance Skill DMG Bonus for up to 14 stacks. After reaching the max stacks, all stacks will be
  // removed in 12s": about 5s to fill up, then 12s full, 12 on average
  'blazing-brilliance': (w) => [
    stacked('blazing-brilliance', 'Searing Feather: Resonance Skill DMG per stack', 14, (n) => ({ bonus: { skillDmg: w.at(4, 1) * n } }), { start: 12 }),
  ],
  // "While the wielder is on the field, using Resonance Skill grants 12% Basic Attack DMG Bonus, stacking up to 3 times for 6s. At
  // 3 stacks or above, casting Outro Skill consumes all stacks ... and grants the wielder 52% Basic Attack DMG Bonus for 27s,
  // effective when the wielder is off the field"
  'rime-draped-sprouts': (w) => [
    stacked('rime-draped-sprouts', 'Basic Attack DMG on the field per Resonance Skill', 3, (n) => ({
      lineBuffs: lines(['basic'], { field: 'on', dmgBonus: w.at(12, 3) * n }),
    })),
    when('rime-draped-sprouts-off-field', 'Basic Attack DMG for Coordinated Attacks for 27s after Outro Skill with 3 stacks', 'After Outro', {
      lineBuffs: lines(['basic'], { field: 'off', dmgBonus: w.at(52, 13) }),
    }, { needs: hasCoordinatedAttacks(w.id) }),
  ],
  // "When using Resonance Liberation, the wielder gains 48% Resonance Liberation DMG Bonus for 8s ... extended by 5s each time
  // Resonance Skills are cast, up to 3 times"
  'veritys-handle': (w) => [
    when('veritys-handle', 'Resonance Liberation DMG for 8s after Resonance Liberation, longer with Resonance Skills', 'After Resonance Liberation', {
      bonus: { libDmg: w.at(48, 12) },
    }),
  ],
  // "When casting Resonance Skill that heals, increase nearby party members' ATK by 14% for 30s"
  'stellar-symphony': (w) => [
    shareOf(
      w,
      'weapon-stellar-symphony',
      'ATK for the team, the wielder too, for 30s after a Resonance Skill that heals',
      {
        condition: 'After a healing Resonance Skill',
      },
      () => w.at(14, 3.5),
      (atkPct) => ({ bonus: { atkPct } }),
      { needs: triggersTeamPart(w, 'stellar-symphony') },
    ),
  ],
  // "When dealing Basic Attack DMG, the wielder gains 10% Basic Attack DMG Bonus for 14s ... stacking up to 3 times. When the
  // wielder's Concerto Energy is consumed, gain 40% Basic DMG Bonus for 10[s] ... ends when the wielder is switched off the field":
  // an Outro spends it too, but then they leave
  'red-spring': (w) => [
    stacked('red-spring', 'Basic Attack DMG per stack after Basic Attacks', 3, (n) => ({ bonus: { basicDmg: w.at(10, 2.5) * n } })),
    when('red-spring-concerto', 'Basic Attack DMG on the field for 10s after the kit spends Concerto Energy', 'After spending Concerto Energy', {
      lineBuffs: lines(['basic'], { field: 'on', dmgBonus: w.at(40, 10) }),
    }, { needs: spendsConcerto(w.id, w.isOn) }),
  ],
  // "Every time Basic Attack or Intro Skill is cast, Heavy Attack DMG Bonus increases by 48% for 3s": Basic Attacks keep it going
  'tragicomedy': (w) => [
    when('tragicomedy', 'Heavy Attack DMG for 3s after Basic Attacks or Intro Skill', 'After a Basic Attack', { bonus: { heavyDmg: w.at(48, 12) } }),
  ],
  // "Every time Intro Skill or Resonance Liberation is cast, Resonance Skill DMG Bonus increases by 48% for 5s": Carlotta's
  // Resonance Skill DMG is mostly her Liberation's; anyone else has about 10s of a rotation
  'last-dance': (w) => [
    partly('last-dance', 'Resonance Skill DMG for 5s after Intro Skill or Resonance Liberation', w.id === 'carlotta' ? 100 : 45, (share) => ({
      bonus: { skillDmg: w.at(48, 12) * share },
    })),
  ],
  // "Casting Resonance Liberation gives 24% Basic Attack DMG Bonus for 10s. Dealing Basic Attack DMG gives 24% Basic Attack DMG Bonus for 4s"
  'unflickering-valor': (w) => [
    when('unflickering-valor-liberation', 'Basic Attack DMG for 10s after Resonance Liberation', 'After Resonance Liberation', {
      bonus: { basicDmg: w.at(24, 6) },
    }),
    when('unflickering-valor-basic', 'Basic Attack DMG for 4s after Basic Attack DMG', 'After a Basic Attack', { bonus: { basicDmg: w.at(24, 6) } }),
  ],
  // "Dealing DMG to targets with Spectro Frazzle grants the wielder 14% Basic Attack DMG Bonus and 14% Heavy Attack DMG Bonus,
  // stacking up to 3 for 6s. Casting Outro Skill Amplifies the Spectro Frazzle DMG on targets around the active Resonator by 30% for
  // 30s": still there when the wielder comes back
  'luminous-hymn': (w) => [
    stacked('luminous-hymn', 'Basic and Heavy Attack DMG per stack from hitting enemies with Spectro Frazzle', 3, (n) => ({
      bonus: { basicDmg: w.at(14, 3.5) * n, heavyDmg: w.at(14, 3.5) * n },
    }), { needs: [w.id, ...w.team].some(inflictsSpectroFrazzle) }),
    shareOf(
      w,
      'weapon-luminous-hymn',
      'Spectro Frazzle DMG Amplified for 30s after Outro Skill',
      { condition: 'After Outro' },
      () => w.at(30, 7.5),
      (frazzle) => ({
        amplify: { frazzle },
      }),
    ),
  ],
  // "Casting Echo Skill within 10s after casting Intro Skill or Basic Attacks grants 1 of Gentle Dream. Echoes with the same name can
  // only trigger this effect once, stacking up to 2 times, lasting for 10s ... Switching to another Resonator ends this effect early.
  // With 1: 40% Basic Attack DMG Bonus. With 2: Ignores 12% of the target's Havoc RES": one from the main echo, two for kits that
  // cast Echo Skills of their own
  'whispers-of-sirens': (w) => {
    const element = CHARACTER_INFO[w.id]?.element
    return [
      stacked('whispers-of-sirens', 'Gentle Dream, on the field: Basic Attack DMG at 1, Havoc RES ignored at 2', 2, (n) => ({
        lineBuffs: [
          ...(n >= 1 ? lines(['basic'], { field: 'on', dmgBonus: w.at(40, 10) }) : []),
          ...(n >= 2 && element === 'havocDmg' ? [{ field: 'on' as const, resIgnore: w.at(12, 3) }] : []),
        ],
      }), { start: castsEchoSkills(w.id) ? 2 : 1 }),
    ]
  },
  // "Providing Healing increases Resonance Skill DMG by 10% for 6s. When Rover: Aero casts Resonance Skill Unbound Flow, Aero DMG
  // dealt by nearby Resonators on the field is Amplified by 10% for 30s"
  'bloodpacts-pledge': (w) => [
    partly('bloodpacts-pledge', 'Resonance Skill DMG for 6s after healing', 50, (share) => ({ bonus: { skillDmg: w.at(10, 4) * share } }), {
      needs: healsTeam(w.id),
    }),
    shareOf(
      w,
      'weapon-bloodpacts-pledge',
      'Rover (Aero): Aero DMG Amplified for 30s after Unbound Flow',
      { condition: 'After Unbound Flow' },
      () => w.at(10, 4),
      (all) => ({
        amplify: { all },
      }),
      { element: 'aeroDmg', needs: triggersTeamPart(w, 'bloodpacts-pledge') },
    ),
  ],
  // "Casting Basic Attack grants the following effects: Dealing damage ignores 8% of the target's DEF and Amplifies Spectro Frazzle
  // DMG dealt by 50% for 6s"
  'blazing-justice': (w) => [
    when('blazing-justice', 'DEF ignored and Spectro Frazzle DMG Amplified for 6s after Basic Attacks', 'After a Basic Attack', {
      defIgnore: w.at(8, 2),
      amplify: { frazzle: w.at(50, 12.5) },
    }),
  ],
  // "Inflicting Aero Erosion on the target gives 24% Aero DMG Bonus for 10s. Hitting targets with Aero Erosion reduces their Aero
  // RES by 10% for 20s"
  'woodland-aria': (w) => [
    when('woodland-aria', 'Aero DMG for 10s after inflicting Aero Erosion', 'After inflicting Aero Erosion', { bonus: { aeroDmg: w.at(24, 6) } }, {
      element: 'aeroDmg',
      needs: inflictsAeroErosion(w.id, w.team),
    }),
    shareOf(
      w,
      'weapon-woodland-aria',
      'Aero RES of targets with Aero Erosion lowered for 20s',
      { condition: 'The target has Aero Erosion' },
      () => w.at(10, 1.5),
      (
        resShred,
      ) => ({ resShred }),
      { element: 'aeroDmg', needs: erosionOnTarget(w) },
    ),
  ],
  // "15s after casting Intro Skill or Basic Attacks, ignore 8% of the target's DEF when dealing damage. If the target has at least 1
  // stack of Aero Erosion, the DMG taken by the target is Amplified by 20%". Read as "for 15s after". Whether the 20% reaches
  // teammates is unclear (team/weaponBuffs.ts), the wielder's own damage it does; not counted for Aero Erosion's own ticks
  'defiers-thorn': (w) => [
    when('defiers-thorn', 'DEF ignored for 15s after Intro Skill or Basic Attacks', 'After Intro or a Basic Attack', { defIgnore: w.at(8, 2) }),
    shareOf(
      w,
      'weapon-defiers-thorn',
      'DMG Amplified against targets with Aero Erosion',
      { condition: 'The target has Aero Erosion' },
      () => w.at(20, 5),
      (all) => ({
        amplify: { all },
      }),
      { needs: erosionOnTarget(w) },
    ),
  ],
  // "Performing Intro Skill or Resonance Liberation increases Resonance Liberation DMG by 24% for 6s. Dealing Heavy Attack DMG
  // extends this effect by 4s, up to 1 time. Each successful extension gives 24% Fusion DMG Bonus to all Resonators in the team for 30s"
  'wildfire-mark': (w) => [
    when('wildfire-mark', 'Resonance Liberation DMG for 6-10s after Intro Skill or Resonance Liberation', 'After Resonance Liberation', {
      bonus: { libDmg: w.at(24, 6) },
    }),
    shareOf(
      w,
      'weapon-wildfire-mark',
      'Fusion DMG for the team, the wielder too, for 30s',
      { condition: 'After Heavy Attack DMG' },
      () => w.at(24, 6),
      (fusionDmg) => ({
        bonus: { fusionDmg },
      }),
      { element: 'fusionDmg' },
    ),
  ],
  // "Within 12s after dealing Echo Skill DMG, gain 32% Resonance Skill DMG Bonus and 32% Echo Skill DMG Amplification, and ignore 8%
  // of the target's DEF when dealing damage": the main echo sets it off too, but only for a part of the time
  'lethean-elegy': (w) => [
    when('lethean-elegy', 'Resonance Skill DMG, Echo Skill DMG Amplified and DEF ignored for 12s after Echo Skill DMG', 'After Echo Skill DMG', {
      bonus: { skillDmg: w.at(32, 8) },
      amplify: { echo: w.at(32, 8) },
      defIgnore: w.at(8, 2),
    }, { needs: dealsEchoSkillDmg(w.id) }),
  ],
  // "Casting Intro Skill or Resonance Liberation increases Resonance Liberation DMG by 20% for 15s. Obtaining Shield allows Resonance
  // Liberation DMG to ignore 7.2% of the target's DEF for 7s, stacking up to 5 times ... Upon casting Intro Skill, this effect reaches
  // max stacks immediately, lasting for 3s"
  'moongazers-sigil': (w) => [
    when('moongazers-sigil', 'Resonance Liberation DMG for 15s after Intro Skill or Resonance Liberation', 'After Intro or Resonance Liberation', {
      bonus: { libDmg: w.at(20, 5) },
    }),
    stacked('moongazers-sigil-shield', 'DEF ignored by Resonance Liberation DMG, per Shield gained', 5, (n) => ({
      lineBuffs: lines(['liberation'], { defIgnore: w.at(7.2, 1.2) * n }),
    }), { needs: gainsShields(w.id) }),
  ],
  // "Casting Intro Skill or Resonance Skill increases Heavy Attack DMG by 20% for 15s. Obtaining Shield allows Heavy Attack DMG to
  // ignore 7.2% of the target's DEF for 7s, stacking up to 5 times"
  'thunderflare-dominion': (w) => [
    when('thunderflare-dominion', 'Heavy Attack DMG for 15s after Intro Skill or Resonance Skill', 'After Intro or Resonance Skill', {
      bonus: { heavyDmg: w.at(20, 5) },
    }),
    stacked('thunderflare-dominion-shield', 'DEF ignored by Heavy Attack DMG, per Shield gained', 5, (n) => ({
      lineBuffs: lines(['heavy'], { defIgnore: w.at(7.2, 1.2) * n }),
    }), { needs: gainsShields(w.id) }),
  ],
  // "Upon dealing Echo Skill DMG, gain 24% Heavy Attack DMG Amplification for 6s. Upon dealing Heavy Attack DMG, gain 24% Echo Skill
  // DMG Amplification for 6s ... While both effects are active, dealing damage ignores 8% of the target's DEF"
  'lux-and-umbra': (w) => [
    when('lux-and-umbra', 'Heavy Attack and Echo Skill DMG Amplified and DEF ignored for 6s after dealing both', 'After both kinds of DMG', {
      amplify: { heavy: w.at(24, 6), echo: w.at(24, 6) },
      defIgnore: w.at(8, 2),
    }, { needs: dealsEchoAndHeavy(w.id) }),
  ],
  // "Casting Echo Skill within 10s after casting Intro Skill or Basic Attack grants 1 stack of Bamboo Cleaver, which grants 30% Heavy
  // Attack DMG Bonus to the wielder. ... Echoes of the same name once only, stacking up to 2 times, lasting for 12s ... ends early if the
  // wielder is switched off the field. Casting Intro Skill grants 20% Echo Skill DMG Bonus to all Resonators in the team for 30s"
  'emerald-sentence': (w) => [
    stacked('emerald-sentence', 'Bamboo Cleaver, on the field: Heavy Attack DMG per different Echo Skill cast', 2, (n) => ({
      lineBuffs: lines(['heavy'], { field: 'on', dmgBonus: w.at(30, 7.5) * n }),
    }), { start: castsEchoSkills(w.id) ? 2 : 1 }),
    shareOf(
      w,
      'weapon-emerald-sentence',
      'Echo Skill DMG for the team, the wielder too, for 30s after Intro Skill',
      { condition: 'After Intro' },
      () => w.at(20, 5),
      (
        echoDmg,
      ) => ({ bonus: { echoDmg } }),
    ),
  ],
  // "When the wielder casts Intro Skill or inflicts Negative Statuses, they gain 8% Resonance Liberation DMG Bonus, stacking up to 3
  // times for 15s. At max stacks, when Resonators in the team inflict Negative Statuses, they gain 24% All-Attribute DMG Bonus for 15s"
  'kumokiri': (w) => {
    const inflicts = inflictsNegativeStatus(w.id, [w.id, ...w.team])
    return [
      stacked('kumokiri', 'Resonance Liberation DMG per Intro Skill or Negative Status inflicted', 3, (n) => ({ bonus: { libDmg: w.at(8, 2) * n } }), {
        start: inflicts ? 3 : 1,
      }),
      shareOf(
        w,
        'weapon-kumokiri',
        'DMG Bonus for 15s after inflicting a Negative Status at 3 stacks',
        { condition: 'Inflicts Negative Statuses' },
        () => w.at(24, 6),
        (
          amount,
        ) => ({ bonus: ownElement(w, amount) }),
        { needs: inflicts },
      ),
    ]
  },
  // "Casting Intro Skill or dealing Basic Attack DMG to targets increases the wielder's Basic Attack DMG Bonus by 36% for 4s. Each time
  // the wielder inflicts Tune Rupture - Shifting or Tune Strain - Shifting during Basic Attacks, all DMG dealt by Resonators in the team
  // is increased by 8% for 30s, up to 3 stacks"
  'spectrum-blaster': (w) => [
    when('spectrum-blaster', 'Basic Attack DMG for 4s after Intro Skill or Basic Attacks', 'After a Basic Attack', { bonus: { basicDmg: w.at(36, 9) } }),
    shareOf(
      w,
      'weapon-spectrum-blaster',
      'DMG Bonus for the team, the wielder too, per stack',
      {
        what: 'Tune Rupture or Tune Strain inflicted',
        max: 3,
      },
      (n) => w.at(8, 2) * Math.min(3, n),
      (amount) => ({ bonus: ownElement(w, amount) }),
      { needs: triggersTeamPart(w, 'spectrum-blaster') },
    ),
  ],
  // "When the wielder heals Resonators, increases Crit. DMG of all nearby Resonators in the team by 20% for 4s": healers keep healing
  'starfield-calibrator': (w) => [
    shareOf(
      w,
      'weapon-starfield-calibrator',
      'Crit DMG for the team, the wielder too, for 4s after healing',
      { condition: 'Keeps healing' },
      () => w.at(20, 5),
      (
        critDmg,
      ) => ({ bonus: { critDmg } }),
      { needs: triggersTeamPart(w, 'starfield-calibrator') },
    ),
  ],
  // "Dealing damage to targets under Tune Strain - Interfered grants 24% Resonance Liberation Bonus for 3s"
  'radiance-cleaver': (w) => [
    when('radiance-cleaver', 'Resonance Liberation DMG against targets with Tune Strain - Interfered', 'Tune Strain on the target', {
      bonus: { libDmg: w.at(24, 3) },
    }, { needs: tuneStrainOnTarget(w) }),
  ],
  // The same with Resonance Skill DMG
  'laser-shearer': (w) => [
    when('laser-shearer', 'Resonance Skill DMG against targets with Tune Strain - Interfered', 'Tune Strain on the target', {
      bonus: { skillDmg: w.at(24, 3) },
    }, { needs: tuneStrainOnTarget(w) }),
  ],
  // "After a Resonator in the team casts a Tune Break skill, it grants 20% All-Attribute DMG Bonus to the wielder for 14s": one Tune
  // Break per rotation, like the default rotations' Responses, for teams that work with Tune or Hack states
  'phasic-homogenizer': (w) => [
    when('phasic-homogenizer', 'DMG Bonus for 14s after the team\'s Tune Break', 'After a Tune Break', { bonus: ownElement(w, w.at(20, 2.5)) }, {
      needs: teamTuneBreaks(w),
    }),
  ],
  // "Dealing damage to targets under Tune Strain - Interfered grants 6% Basic Attack DMG Bonus for 3s, stacking up to 4 times"
  'pulsation-bracer': (w) => [
    stacked('pulsation-bracer', 'Basic Attack DMG per stack against targets with Tune Strain - Interfered', 4, (n) => ({
      bonus: { basicDmg: w.at(6, 6.7, 7.5, 8.2, 9) * n },
    }), { needs: tuneStrainOnTarget(w) }),
  ],
  // "After a Resonator in the team casts a Tune Break skill, it grants a 12% ATK increase and 12% Basic Attack DMG Bonus to the wielder for 14s"
  'boson-astrolabe': (w) => [
    when('boson-astrolabe', 'ATK and Basic Attack DMG for 14s after the team\'s Tune Break', 'After a Tune Break', {
      bonus: { atkPct: w.at(12, 1.5), basicDmg: w.at(12, 1.5) },
    }, { needs: teamTuneBreaks(w) }),
  ],
  // "When inflicting Tune Rupture - Shifting or Fusion Burst, the wielder's Resonance Liberation DMG ignores 32% DEF and 10% Fusion RES
  // on targets for 8s"
  'everbright-polestar': (w) => [
    when(
      'everbright-polestar',
      'DEF and Fusion RES ignored by Resonance Liberation DMG for 8s after Tune Rupture - Shifting or Fusion Burst',
      'After Tune Rupture or Fusion Burst',
      {
        lineBuffs: lines(['liberation'], {
          defIgnore: w.at(32, 8),
          ...(CHARACTER_INFO[w.id]?.element === 'fusionDmg' ? { resIgnore: w.at(10, 5) } : {}),
        }),
      },
      { needs: shiftsTuneRupture(w.id, w.team) || inflictsFusionBurst(w.id, w.team) },
    ),
  ],
  // "After dealing Basic Attack DMG, the wielder gains 20% Spectro DMG Bonus for 4s. Each time after the wielder inflicts Tune Strain -
  // Shifting on the target, they gain 20% Basic Attack DMG Amplification and their Basic Attack DMG ignores 10% of the target's DEF for 6s"
  'daybreakers-spine': (w) => [
    when('daybreakers-spine', 'Spectro DMG for 4s after Basic Attack DMG', 'After a Basic Attack', { bonus: { spectroDmg: w.at(20, 5) } }, {
      element: 'spectroDmg',
    }),
    when('daybreakers-spine-strain', 'Basic Attack DMG Amplified and ignoring DEF for 6s after Tune Strain - Shifting', 'After Tune Strain - Shifting', {
      amplify: { basic: w.at(20, 5) },
      lineBuffs: lines(['basic'], { defIgnore: w.at(10, 2.5) }),
    }, { needs: playsTuneStrain(w.id, w.team) }),
  ],
  // "Casting Intro Skill or Echo Skill grants 32% Echo Skill DMG Amplification for 15s. When dealing Echo Skill DMG, Aero DMG ignores
  // 10% of the target's DEF for 6s"
  'solsworn-ciphers': (w) => [
    when('solsworn-ciphers', 'Echo Skill DMG Amplified for 15s after Intro Skill or Echo Skill', 'After Intro or Echo Skill', {
      amplify: { echo: w.at(32, 8) },
    }),
    when('solsworn-ciphers-def', 'DEF ignored by Aero DMG for 6s after Echo Skill DMG', 'After Echo Skill DMG', { defIgnore: w.at(10, 2.5) }, {
      element: 'aeroDmg',
      needs: dealsEchoSkillDmg(w.id),
    }),
  ],
  // "After the wielder inflicts Fusion Burst or Tune Strain - Shifting on the target, their Resonance Liberation DMG Bonus is increased
  // by 36% for 5s. While this effect lasts, after Resonators in the team inflict Fusion Burst or Tune Strain - Shifting, their ATK is
  // increased by 24% for 15s"
  'forged-dwarf-star': (w) => [
    when('forged-dwarf-star', 'Resonance Liberation DMG for 5s after Fusion Burst or Tune Strain - Shifting', 'After Fusion Burst or Tune Strain', {
      bonus: { libDmg: w.at(36, 9) },
    }, { needs: triggersTeamPart(w, 'forged-dwarf-star') }),
    shareOf(
      w,
      'weapon-forged-dwarf-star',
      'ATK for 15s after inflicting Fusion Burst or Tune Strain - Shifting',
      {
        condition: 'After Fusion Burst or Tune Strain',
      },
      () => w.at(24, 6),
      (atkPct) => ({ bonus: { atkPct } }),
      { needs: triggersTeamPart(w, 'forged-dwarf-star') },
    ),
  ],
  // "After the wielder applies Glacio Chafe, Glacio DMG is Amplified by 28%, and Resonance Liberation DMG ignores 10% of the target's
  // DEF. If the wielder is the active Resonator in the team, Glacio Chafe DMG dealt to all targets within a certain range is Amplified
  // by 20% for 6s"
  'frostburn': (w) => [
    when('frostburn', 'Glacio DMG Amplified, and DEF ignored by Resonance Liberation DMG, after Glacio Chafe', 'After Glacio Chafe', {
      amplify: { all: w.at(28, 7) },
      lineBuffs: lines(['liberation'], { defIgnore: w.at(10, 2.5) }),
    }, { element: 'glacioDmg', needs: inflictsGlacioChafe(w.id) }),
    shareOf(
      w,
      'weapon-frostburn',
      'Glacio Chafe DMG Amplified while the wielder is on the field',
      { condition: 'After Glacio Chafe' },
      () => w.at(20, 5),
      (chafe) => ({
        amplify: { chafe },
      }),
      { needs: inflictsGlacioChafe(w.id) },
    ),
  ],
  // "Casting Resonance Skill grants 20% Spectro DMG Bonus to the wielder for 14s, stacking up to 2 times. Inflicting Hack - Shifting
  // grants 30% Heavy Attack DMG Amplification to the wielder for 14s, during which Heavy Attack DMG ignores 10% of the target's DEF"
  'spectral-trigger': (w) => [
    stacked('spectral-trigger', 'Spectro DMG per Resonance Skill cast within 14s', 2, (n) => ({ bonus: { spectroDmg: w.at(20, 5) * n } }), {
      element: 'spectroDmg',
    }),
    when('spectral-trigger-hack', 'Heavy Attack DMG Amplified and ignoring DEF for 14s after Hack - Shifting', 'After Hack - Shifting', {
      amplify: { heavy: w.at(30, 7.5) },
      lineBuffs: lines(['heavy'], { defIgnore: w.at(10, 2.5) }),
    }, { needs: shiftsHack(w.id) }),
  ],
  // "Casting Intro Skill grants 24% Basic Attack DMG Bonus to the wielder for 14s. Inflicting Hack - Shifting grants 12% Basic Attack DMG
  // Bonus to the wielder for 14s, and increases the ATK of Resonators in the team by 24% for 30s"
  'skull-thrasher': (w) => [
    when('skull-thrasher', 'Basic Attack DMG for 14s after Intro Skill', 'After Intro', { bonus: { basicDmg: w.at(24, 6) } }),
    when('skull-thrasher-hack', 'Basic Attack DMG for 14s after Hack - Shifting', 'After Hack - Shifting', { bonus: { basicDmg: w.at(12, 3) } }, {
      needs: shiftsHack(w.id),
    }),
    shareOf(
      w,
      'weapon-skull-thrasher',
      'ATK for the team, the wielder too, for 30s after Hack - Shifting',
      { condition: 'After Hack - Shifting' },
      () => w.at(24, 6),
      (
        atkPct,
      ) => ({ bonus: { atkPct } }),
      { needs: triggersTeamPart(w, 'skull-thrasher') },
    ),
  ],
  // "After inflicting Glacio Chafe on the target, the wielder gains 30% Glacio DMG Bonus for 12s, and all Resonators in the team gain
  // 24% ATK increase for 30s"
  'freeze-frame': (w) => [
    when('freeze-frame', 'Glacio DMG for 12s after Glacio Chafe', 'After Glacio Chafe', { bonus: { glacioDmg: w.at(30, 7.5) } }, {
      element: 'glacioDmg',
      needs: inflictsGlacioChafe(w.id),
    }),
    shareOf(w, 'weapon-freeze-frame', 'ATK for the team, the wielder too, for 30s after Glacio Chafe', { condition: 'After Glacio Chafe' }, () => w.at(24, 6), (
      atkPct,
    ) => ({ bonus: { atkPct } }), { needs: triggersTeamPart(w, 'freeze-frame') }),
  ],
  // "After inflicting Havoc Bane, the wielder gains 36% Heavy Attack DMG Amplification and their Heavy Attack DMG ignores 12% of the
  // target's DEF, lasting for 8s"
  'azure-oath': (w) => [
    when('azure-oath', 'Heavy Attack DMG Amplified and ignoring DEF for 8s after Havoc Bane', 'After Havoc Bane', {
      amplify: { heavy: w.at(36, 9) },
      lineBuffs: lines(['heavy'], { defIgnore: w.at(12, 3) }),
    }, { needs: inflictsHavocBane(w.id) }),
  ],
  // "When the wielder has both Snow Taint and Ripples [Glacio Chafe and healing], the ATK of all nearby Resonators in the team is increased by 20%"
  'firstlights-herald': (w) => [
    shareOf(
      w,
      'weapon-firstlights-herald',
      'ATK for the team, the wielder too, with Snow Taint and Ripples',
      { condition: 'Snow Taint and Ripples' },
      () => w.at(20, 5),
      (
        atkPct,
      ) => ({ bonus: { atkPct } }),
      { needs: triggersTeamPart(w, 'firstlights-herald') },
    ),
  ],
  // "Casting Intro Skill or gaining a Shield as the active Resonator grants 1 stack of Nature's Order and 1 stack of Cradle of Life ...
  // stacking up to 6, lasting for 7s. Nature's Order: Crit. DMG is increased by 4% ... When Nature's Order reaches 6, the Crit. Rate of
  // Heavy Attack DMG is increased by 12%. Cradle of Life: Casting Heavy Attack consumes up to 2 stacks ... For every 1 consumed, Heavy
  // Attack DMG ignores 15% of the target's DEF ... The effect lasts for 2s": one stack from the Intro, more only with Shields
  'thousandfold-deliverance': (w) => [
    stacked('thousandfold-deliverance', 'Nature\'s Order: Crit DMG per stack, Heavy Attack Crit Rate at 6', 6, (n) => ({
      bonus: { critDmg: w.at(4, 1) * n, ...(n >= 6 ? { heavyCrit: w.at(12, 3) } : {}) },
    }), { start: gainsShields(w.id) ? 6 : 1 }),
    stacked('thousandfold-deliverance-def', 'Cradle of Life: DEF ignored by Heavy Attack DMG per stack spent', 2, (n) => ({
      lineBuffs: lines(['heavy'], { defIgnore: w.at(15, 2.5) * n }),
    }), { needs: gainsShields(w.id) }),
  ],
  // "Inflicting Tune Strain - Shifting grants 11.2% Aero DMG Bonus for 2s, stacking up to 5 times ... Upon reaching the max stack limit ...
  // duration is extended to 30s. Aero DMG ignores 10% of the target's DEF during this effect"
  'glint-of-clouds': (w) => [
    stacked('glint-of-clouds', 'Aero DMG per Tune Strain - Shifting inflicted, DEF ignored at 5', 5, (n) => ({
      bonus: { aeroDmg: w.at(11.2, 2.8) * n },
      ...(n >= 5 ? { lineBuffs: [{ defIgnore: w.at(10, 2.5) }] } : {}),
    }), { element: 'aeroDmg', needs: playsTuneStrain(w.id, w.team) }),
  ],
  // "When the wielder gains Unison ... they gain 30% Electro DMG Bonus for 30s ... and grant all Resonators in the team the Binding Mind
  // effect, granting 24% Electro DMG Bonus for 30s. When the wielder consumes fewer than 100 points of Concerto Energy, they remove
  // Binding Mind from all Resonators on the team and gain the Yearning Mind effect, additionally gaining 40% Electro DMG Bonus for 14s.
  // Switching to another Resonator ends this effect early"
  'unspoken-rue': (w) => [
    when('unspoken-rue', 'Electro DMG for 30s after gaining Unison', 'After gaining Unison', { bonus: { electroDmg: w.at(30, 7.5) } }, {
      element: 'electroDmg',
      needs: gainsUnison(w.id),
    }),
    {
      ...shareOf(
        w,
        'weapon-unspoken-rue',
        'Binding Mind: Electro DMG for the team, the wielder too, for 30s after gaining Unison',
        {
          condition: 'After gaining Unison',
        },
        () => w.at(24, 6),
        (electroDmg) => ({ bonus: { electroDmg } }),
        { element: 'electroDmg', needs: gainsUnison(w.id) },
      ),
      replacedBy: 'own-weapon-unspoken-rue-yearning',
    },
    when(
      'unspoken-rue-yearning',
      'Yearning Mind: Electro DMG on the field for 14s after the kit spends Concerto Energy (Suoming: as Seal Master), instead of Binding Mind',
      'After spending Concerto Energy',
      {
        lineBuffs: [{ field: 'on', dmgBonus: w.at(40, 10) }],
      },
      { element: 'electroDmg', needs: spendsConcerto(w.id, w.isOn) },
    ),
  ],
  // "After the wielder inflicts Electro Flare or triggers Unison Response, Resonance Skill DMG is Amplified by 36% and ignores 10% of the
  // target's Electro RES. While the wielder is the active Resonator, Electro Flare DMG taken by targets within a certain range is
  // Amplified by 30% for 30s"
  'blooming-jadehaven': (w) => {
    const needs = inflictsElectroFlare(w.id) || answersUnison(w.id)
    return [
      when(
        'blooming-jadehaven',
        'Resonance Skill DMG Amplified and ignoring Electro RES after Electro Flare or Unison Response',
        'After Electro Flare or Unison Response',
        {
          amplify: { skill: w.at(36, 9) },
          lineBuffs: CHARACTER_INFO[w.id]?.element === 'electroDmg' ? lines(['skill'], { resIgnore: w.at(10, 3.5) }) : [],
        },
        { needs },
      ),
      shareOf(
        w,
        'weapon-blooming-jadehaven',
        'Electro Flare DMG Amplified for 30s',
        { condition: 'After Electro Flare or Unison Response' },
        () => w.at(30, 7.5),
        (
          flare,
        ) => ({ amplify: { flare } }),
        { needs },
      ),
    ]
  },
  // "When Soothed Soul is active [the wielder healed with a Heavy Attack], if a Resonator in the team gains Unison or triggers Unison
  // Response, that Resonator gains 16% ATK ... the active Resonator also gains 24% Echo Skill DMG Bonus for 30s"
  'lullaby': (w) => {
    const heals = triggersTeamPart(w, 'lullaby')
    return [
      shareOf(
        w,
        'weapon-lullaby-unison',
        'Soothed Soul: ATK for 30s after gaining Unison',
        { condition: 'After gaining Unison' },
        () => w.at(16, 4),
        (atkPct) => ({
          bonus: { atkPct },
        }),
        { needs: heals && gainsUnison(w.id) },
      ),
      shareOf(
        w,
        'weapon-lullaby-echo',
        'Echo Skill DMG for 30s after a healing Heavy Attack',
        { condition: 'After a healing Heavy Attack' },
        () => w.at(24, 6),
        (
          echoDmg,
        ) => ({ bonus: { echoDmg } }),
        { needs: heals },
      ),
    ]
  },
  // "At 3 stacks of Final Blaze [each from losing 10% of Max HP to their own skills], consume all stacks ... to increase the ATK of all
  // nearby Resonators in the team by 20% for 30s"
  'meow': (w) => [
    shareOf(
      w,
      'weapon-meow',
      'ATK for the team, the wielder too, for 30s after spending their own HP',
      { condition: '3 stacks of Final Blaze' },
      () => w.at(20, 5),
      (
        atkPct,
      ) => ({ bonus: { atkPct } }),
      { needs: triggersTeamPart(w, 'meow') },
    ),
  ],
  // "Casting Resonance Skill grants the wielder 12% Basic Attack DMG Bonus for 8s. After the wielder inflicts Tune Concord - Shifting or
  // Tune Rupture - Shifting on a target, they gain 24% Fusion DMG Bonus, and Resonators in the team deal 24% more DMG ... 30s"
  'nightmares-desire': (w) => {
    const needs = shiftsTuneRupture(w.id) || shiftsTuneConcord(w.id)
    return [
      when('nightmares-desire', 'Basic Attack DMG for 8s after Resonance Skill', 'After Resonance Skill', { bonus: { basicDmg: w.at(12, 3) } }),
      when('nightmares-desire-fusion', 'Fusion DMG for 30s after Tune Concord or Tune Rupture - Shifting', 'After Tune Concord or Tune Rupture', {
        bonus: { fusionDmg: w.at(24, 6) },
      }, { element: 'fusionDmg', needs }),
      shareOf(
        w,
        'weapon-nightmares-desire',
        'DMG Bonus for the team, the wielder too, for 30s',
        { condition: 'After Tune Concord or Tune Rupture' },
        () => w.at(24, 6),
        (
          amount,
        ) => ({ bonus: ownElement(w, amount) }),
        { needs },
      ),
    ]
  },
}

const HEALS = 'Heals the wielder, no damage'
const ENERGY = 'Resonance or Concerto Energy only, which rotation damage doesn\'t take from the weapon'
const ALWAYS_ON = 'Always on: in its passiveStats'
const reason = (why: string, ...ids: string[]) => Object.fromEntries(ids.map((id) => [id, why]))

// Every other weapon, and why it has nothing here
export const WEAPONS_WITHOUT_EFFECTS: Record<string, string> = {
  ...reason(ENERGY, 'discord', 'overture', 'cadenza', 'marcato', 'variation', 'beguiling-melody'),
  ...reason(ENERGY, 'broadblade-of-voyager', 'sword-of-voyager', 'pistols-of-voyager', 'gauntlets-of-voyager', 'rectifier-of-voyager'),
  ...reason(HEALS, 'originite-type-i', 'originite-type-ii', 'originite-type-iii', 'originite-type-iv', 'originite-type-v'),
  ...reason(ALWAYS_ON, 'tyro-broadblade', 'tyro-sword', 'tyro-pistols', 'tyro-gauntlets', 'tyro-rectifier'),
  ...reason(ALWAYS_ON, 'training-broadblade', 'training-sword', 'training-pistols', 'training-gauntlets', 'training-rectifier'),
  ...reason(ALWAYS_ON, 'guardian-broadblade', 'guardian-sword', 'guardian-pistols', 'guardian-gauntlets', 'guardian-rectifier'),
  ...reason('Healing Bonus only, no damage', 'comet-flare', 'call-of-the-abyss'),
  ...reason('Its ATK goes to the incoming Resonator, never the wielder (team/weaponBuffs.ts)', 'static-mist'),
}

const triggersTeamPart = (w: Wielder, weaponId: string) => !teamWeaponUntriggered(weaponId, w.id, w.team)
const erosionOnTarget = (w: Wielder) => [w.id, ...w.team].some((one) => inflictsAeroErosion(one, [w.id, ...w.team]))
const tuneStrainOnTarget = (w: Wielder) => [w.id, ...w.team].some((one) => playsTuneStrain(one, [w.id, ...w.team]))
const teamTuneBreaks = (w: Wielder) =>
  [w.id, ...w.team].some((one) => shiftsTuneRupture(one) || playsTuneStrain(one, [w.id, ...w.team]) || shiftsTuneConcord(one) || shiftsHack(one))

// All-Attribute DMG Bonus and "all DMG dealt", as the team's is counted (team/buffs.ts elementDmg)
function ownElement(w: Wielder, amount: number): Gives['bonus'] {
  const element = CHARACTER_INFO[w.id]?.element
  return element ? { [element]: amount } : {}
}

export function resolveWuwaWeaponEffects(
  character: Pick<CharacterState, 'charId' | 'sequence' | 'weaponId' | 'refinement'>,
  settings: Record<string, boolean | number>,
  teammates: string[],
  fromTeam: WuwaAppliedBuff[] = [],
): WuwaResolvedCombat {
  const { charId, sequence, weaponId } = character
  const rank = Math.max(1, Math.min(5, character.refinement || 1))
  const given = (buffId?: string) => fromTeam.find((applied) => applied.weaponId && applied.counted && applied.buff.id === buffId)
  const effects = WEAPON_EFFECTS[weaponId ?? '']?.({
    id: charId,
    team: teammates.filter((id) => id !== charId),
    at: (...amounts) => (amounts.length === 2 ? amounts[0] + amounts[1] * (rank - 1) : amounts[rank - 1]),
    isOn: (settingId) => settings[settingId] !== undefined && settings[settingId] !== false && settings[settingId] !== 0,
    fromTeam: (buffId) => given(buffId)?.value ?? 0,
  }) ?? []
  const element = CHARACTER_INFO[charId]?.element
  const starts = Object.fromEntries(effects.filter((effect) => effect.needs === false).map((effect) => [effect.id, false]))
  const all = resolveEffects(effects, sequence, settings, starts).applied
  const counted = new Set(all.filter((applied) => applied.counted).map((applied) => applied.effect.id))
  const blocked = (effect: WeaponEffect, setting: boolean | number): string | undefined => {
    if (effect.element && effect.element !== element) return `Doesn't help a non-${effect.element.replace('Dmg', '')} Resonator`
    if (effect.replacedBy && counted.has(effect.replacedBy)) return 'Replaced by Yearning Mind'
    if (effect.left && effect.left(setting) <= 0) return `Same weapon effect as ${given(effect.shared)?.sourceName ?? 'a teammate'}'s`
    return undefined
  }
  const reasons = new Map(all.flatMap(({ effect, setting, counted: on }) => {
    const why = on ? blocked(effect as WeaponEffect, setting) : undefined
    return why ? [[effect.id, why] as const] : []
  }))
  return {
    ...resolveEffects(effects.filter((effect) => !reasons.has(effect.id)), sequence, settings, starts),
    applied: all.map((applied) => {
      const why = reasons.get(applied.effect.id)
      return why ? { ...applied, counted: false, reason: why } : applied
    }),
  }
}
