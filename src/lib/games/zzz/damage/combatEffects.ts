import {
  addAnomalyBonuses,
  agentHits,
  type AnomalyBonuses,
  anomalyHits,
  type AtkShare,
  type BonusFromStat,
  type DefIgnoreFromStat,
  hitKey,
  type HitScoped,
  type KindBonus,
  type OwnHit,
  type Rotation,
  SCREENSHOT_SKILL_KEYS,
  stunnedCount,
} from 'lib/games/zzz/damage/damage'
import type { DazeEffect } from 'lib/games/zzz/damage/daze'
import {
  DAZE_KIT_EFFECTS,
  DAZE_SET_EFFECTS,
  DAZE_W_ENGINE_EFFECTS,
} from 'lib/games/zzz/damage/dazeEffects'
import {
  SET_EFFECTS,
  W_ENGINE_EFFECTS,
} from 'lib/games/zzz/damage/gearEffects'
import { MINDSCAPE_EFFECTS } from 'lib/games/zzz/damage/mindscapes'
import { POTENTIAL_EFFECTS } from 'lib/games/zzz/damage/potentialEffects'
import {
  abilityMet,
  type SquadAgent,
} from 'lib/games/zzz/data/additionalAbilities'
import type { StatEffect } from 'lib/games/zzz/data/dataTypes'
import {
  type SkillLevels,
  TOP_SKILL_LEVELS,
} from 'lib/games/zzz/data/skillLevels'
import {
  bringsAnomalies,
  type Trigger,
} from 'lib/games/zzz/data/triggers'
import {
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'

// What an agent's own kit does in combat, on top of the stat screen and the Core Skill stats in data/agents.ts: the
// buffs that make the rotation damage line up with the game, after genshin-optimizer's ZZZ character sheets
// (https://github.com/frzyc/genshin-optimizer, libs/zzz/formula/src/data/char/sheets and libs/zzz/stats, MIT).
// Core Skill values are lists by its level, not enhanced to F (the sheets' stat data, coreParams), and labels say what F
// gives; Mindscape effects need the build's Mindscape. Each effect gives
//   - stats: stat bonuses for the stat calculator (ATK, CRIT Rate, Element DMG...)
//   - kinds: DMG Bonus for one kind of hit (Ultimate DMG, EX Special Attack DMG...)
//   - skills: DMG Bonus for one skill's hits only, by skill key (Miyabi's Shimotsuki)
//   - aftershockCritDmg / aftershockDefIgnore: CRIT DMG and DEF ignore for Aftershock hits only
//   - resIgnore / defIgnore: RES and DEF ignore for the whole rotation, in percent (added to the team's shred)
//   - sheerDmg / sharpDmg: Sheer or Sharp DMG Bonus, a multiplier of its own on Rupture or Armorer skill hits
//   - anomalies: bonuses to some anomalies only (Shock DMG, Disorder multiplier, Assault CRIT)
// Only the optimizer counts them, and only when ranking by rotation damage. Agents whose sheet in genshin-optimizer is
// still a placeholder (Aria, Velina, Nangong Yu, Norma, Pyrois, Remielle) have kits from the user's in-game screenshots.
// Personal, non-commercial use.

// start: where stacks begin, when that isn't the most
export type ZzzEffectToggle = { kind: 'switch', label: string } | { kind: 'stacks', label: string, max: number, start?: number }

// Hits a Mindscape adds to the rotation, by hit key, while the rotation has the hit that sets them off
// each: count for every one of those hits in the rotation, not for all of them together. noDaze: they don't build up any
export type ExtraHits = { key: string, count: number, needs: string[], each?: boolean, noDaze?: boolean }

export type ZzzCombatContext = {
  mindscape: number,
  // Awakened Potential level (0-6)
  potential: number,
  // true/false for a switch, the stack count for stacks
  setting: boolean | number,
  // The Enemy card's Stunned switch, for effects that only work on a stunned enemy
  enemyStunned: boolean,
  // The agent's skill levels, and the Core Skill's again on its own (0-6), which most effects go by
  levels: SkillLevels,
  core: number,
}

export type ZzzCombatEffect = {
  id: string,
  label: string,
  toggle?: ZzzEffectToggle,
  // A switch that starts off, for states the squad has to bring (Contamination)
  offByDefault?: boolean,
  // From the agent's Additional Ability: starts on only with a squad that meets it (data/additionalAbilities.ts), or no squad picked yet
  byAbility?: true,
  // Starts on only with an agent of this attribute in the squad, the agent themself included
  onWithAgentOf?: string,
  // Where the setting starts with these squadmates, once a squad is picked (Hugo's Stun agents)
  startWith?: (squadmates: SquadAgent[]) => boolean | number,
  // Mindscape it needs
  minMindscape?: number,
  // Awakened Potential level it needs (damage/potentialEffects.ts), and the last one it counts at
  minPotential?: number,
  maxPotential?: number,
  stats?: (context: ZzzCombatContext) => Pick<StatEffect, 'stat' | 'value' | 'fromStat'>[],
  kinds?: (context: ZzzCombatContext) => KindBonus,
  skills?: (context: ZzzCombatContext) => Record<string, number>,
  // Sharp damage (Armorer agents): Laceration DMG in percent
  laceration?: (context: ZzzCombatContext) => number,
  // Aftershock hits only: CRIT DMG as a fraction of the agent's CRIT DMG, and DEF ignore in percent
  aftershockCritDmg?: (context: ZzzCombatContext) => number,
  aftershockDefIgnore?: number,
  // Bonuses to some anomalies only (damage.ts AnomalyBonuses)
  anomalies?: (context: ZzzCombatContext) => AnomalyBonuses,
  resIgnore?: (context: ZzzCombatContext) => number,
  defIgnore?: (context: ZzzCombatContext) => number,
  // Points on the enemy's stun multiplier (Nangong Yu's Misstep), added to the team's
  stunBonus?: (context: ZzzCombatContext) => number,
  // The same, but on an enemy that isn't stunned too (Trigger)
  stunAlways?: (context: ZzzCombatContext) => number,
  // Percent on some hits' multiplier once CRIT Rate reaches a value, checked on every build (Evelyn)
  critScale?: { atLeast: number, hits: HitScoped },
  // Points on direct DMG, next to Windswept's (Roxy), added to the team's
  directDmg?: (context: ZzzCombatContext) => number,
  // DMG Bonus of one skill's hits that grows with a stat, by skill key (damage.ts BonusFromStat)
  skillsFromStat?: Record<string, BonusFromStat>,
  // DEF ignore for some kinds of hits only, in percent (damage.ts rotationSkills)
  kindDefIgnore?: (context: ZzzCombatContext) => HitScoped,
  // CRIT DMG and CRIT Rate for some hits only (by kind, skill key or hit key), in percent (damage.ts rotationSkills)
  kindCritDmg?: (context: ZzzCombatContext) => HitScoped,
  kindCritRate?: (context: ZzzCombatContext) => HitScoped,
  // RES ignore for some hits only, in percent; multiplier scale (GO mv_mult_, a factor: 2.5 = x2.5); flat additional DMG
  // as percent of HP (GO flat_dmg)
  kindResIgnore?: (context: ZzzCombatContext) => HitScoped,
  hitScale?: (context: ZzzCombatContext) => HitScoped,
  flatHp?: (context: ZzzCombatContext) => HitScoped,
  // PEN Ratio and Sheer DMG Bonus for some hits only, and points added to their multiplier, in percent
  kindPenRatio?: (context: ZzzCombatContext) => HitScoped,
  kindSheerDmg?: (context: ZzzCombatContext) => HitScoped,
  hitAdd?: (context: ZzzCombatContext) => HitScoped,
  // Hits it adds to the rotation (withExtraHits)
  extraHits?: (context: ZzzCombatContext) => ExtraHits | ExtraHits[],
  // Additional DMG that goes by another stat than the agent's skills
  ownHits?: (context: ZzzCombatContext) => OwnHit,
  // Skills whose hits get the agent's own ATK share a second time (Lucy's guard boars); one per agent
  atkShareTwice?: (context: ZzzCombatContext) => AtkShare & { skills: string[] },
  // DEF ignore that grows with a stat (DamageSetup.defIgnoreFromStat); one per agent
  defIgnoreFromStat?: (context: ZzzCombatContext) => DefIgnoreFromStat,
  // The enemy takes more DMG, in percent (added to the team's)
  dmgTaken?: (context: ZzzCombatContext) => number,
  // Ether Veil vulnerability cap in percent (DamageSetup.veilVulnerabilityCap); the largest one counts
  veilVulnerabilityCap?: (context: ZzzCombatContext) => number,
  sheerDmg?: (context: ZzzCombatContext) => number,
  sharpDmg?: (context: ZzzCombatContext) => number,
  // Daze and Impact for the stun buildup only (damage/dazeEffects.ts)
  daze?: (context: ZzzCombatContext) => DazeEffect,
  // Goes by another effect's setting (its id) instead of a toggle of its own
  follows?: string,
  // Gear effects for agents of one specialty or attribute only
  specialty?: string,
  element?: string,
  // Only for one agent (Sol Exuvia's RES ignore), with their name for the page
  wearer?: { id: string, name: string },
  // Only for the agents who can set it off
  needs?: Trigger,
  // Only for agents who trigger Abloom
  needsAbloom?: boolean,
  confidence: 'confirmed' | 'sourced' | 'unverified',
}

// Astra Yao's Mindscape 6 hits and Lucia's Harmony hits (genshin-optimizer's sheets)
const ASTRA_M6_HITS: Record<string, number> = {
  BasicAttackInterlude: 2,
  BasicAttackChorus: 2,
  BasicAttackFinale: 2,
  SpecialAttackWindchimesOaths: 2,
  Chord: 2,
}
const LUCIA_HARMONY_HITS = [
  'BasicAttackOrbitalCombo:5',
  'BasicAttackOrbitalCombo:6',
  'DodgeCounterStardustEcho:1',
  'SpecialAttackSymphonyOfTheReaperStorm:1',
  'SpecialAttackSymphonyOfTheReaperStorm:2',
  'EXSpecialAttackSymphonyOfTheReaperDaybreak:0',
  'QuickAssistCrushingMist:1',
  'QuickAssistCrushingMist:2',
  'AssistFollowUpHarmonyOfPaintedDreams:0',
  'ChainAttackStageOfBrilliance:0',
  'UltimateChargeGreatArmor:0',
]

// Sunbringer's Embermark (Core Skill, the user's screenshots): these skills, and Maim, add a share of their actual DMG
// to the target, all of it dealt again as Emberburst when Torch of Eternal Day or "This Wish" lands. Counted as a
// scale on the hits (1 + share), assuming every Embermark gets burst. Mindscape 2: every other skill adds 30%, and all
// Embermark is 35% more
const SUNBRINGER_EMBERMARK_SKILLS = [
  'BasicAttackFlagbearerGatheringBlades',
  'EXSpecialAttackNightburnEternalDarknessDemise',
  'EXSpecialAttackKindledLightTorchOfEternalDay',
  'UltimateFaceTheRoadAheadTogether',
  'UltimateThisWishShallReshapeTheWorld',
]
function sunbringerEmbermark(mindscape: number): HitScoped {
  const more = mindscape >= 2 ? 1.35 : 1
  const scale: HitScoped = {}
  for (const skill of SCREENSHOT_SKILL_KEYS['1601'] ?? []) {
    const share = SUNBRINGER_EMBERMARK_SKILLS.includes(skill) ? 0.6 : skill === 'Maim' ? 0.4 : mindscape >= 2 ? 0.3 : 0
    // Mindscape 6: "This Wish" bursts 80% of its own Embermark a second time
    const again = mindscape >= 6 && skill === 'UltimateThisWishShallReshapeTheWorld' ? 1.8 : 1
    if (share) scale[skill] = 1 + share * more * again
  }
  return scale
}

// Burnice's and Rina's 3 more seconds of Burn (two 50% ticks a second) and Shock (one 125% tick), in percent of ATK
export const BURNICE_BURN_TICKS = 6 * 50
export const RINA_SHOCK_TICKS = 3 * 125
// Aria's 3 more seconds of Corruption (two 62.5% ticks a second), and Promeia's of Frostbite, which only Disorder counts (one 7.5% tick)
export const ARIA_CORRUPTION_TICKS = 6 * 62.5
export const PROMEIA_FROSTBITE_TICKS = 3 * 7.5
// Soldier 0 - Anby's Aftershock CRIT DMG against marked enemies as a share of her CRIT DMG, by Core Skill level
export const ANBY0_AFTERSHOCK_CRIT = [0.15, 0.175, 0.2, 0.225, 0.25, 0.275, 0.3].map((share) => share + 0.05)
// Jane's 5 more seconds of Flinch, which only Disorder counts (one 7.5% tick a second)
export const JANE_FLINCH_SECONDS = 5
export const JANE_FLINCH_TICKS = JANE_FLINCH_SECONDS * 7.5

// Lucy's Cheer On!: percent of her initial ATK plus a flat part, by EX Special level (her squad's is in team/buffs.ts)
export const lucyCheerOn = (special: number): AtkShare => ({ share: 0.13 + 0.008 * special, flat: 40 + 4 * special, max: 600 })

// What Hugo's Totalize adds to the skill that sets it off: both on a stunned enemy, from Mindscape 6 his EX Special on any
const hugoTotalize = ({ enemyStunned, mindscape }: ZzzCombatContext, value: number) => ({
  exSpecial: enemyStunned || mindscape >= 6 ? value : 0,
  ult: enemyStunned ? value : 0,
})

const YIXUAN_LIGHTNING = 'PerfectAssistLightning:0'
const YIXUAN_OWN_HITS = agentHits('1371').map(hitKey).filter((key) => key !== YIXUAN_LIGHTNING)

const corrodeBones = (count: boolean | number): ExtraHits => ({ key: 'CorrodeBone:0', count: Number(count), needs: ['CorrodeBone:0'] })

// Sigrid's Converging Spear stages, and the hits her Core Skill calls Unbridled Spear attacks
const SIGRID_CONVERGING = ['BasicAttackConvergingSpear1stStage', 'BasicAttackConvergingSpear2ndStage', 'BasicAttackConvergingSpear3rdStage']
const SIGRID_EXTRA = 'ConvergingSpearExtra'
const SIGRID_UNBRIDLED = ['BasicAttackFrostTippedSpear:3', 'exSpecial', 'assistFollowUp', 'chain', 'ult', 'dodgeCounter']

// By agent id
const CORE_KIT_EFFECTS: Record<string, ZzzCombatEffect[]> = {
  // Miyabi
  '1091': [
    {
      id: 'miyabi-ult-ice',
      label: 'Ice DMG +30% after the Ultimate',
      toggle: { kind: 'switch', label: 'After the Ultimate' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 30 }],
      confidence: 'sourced',
    },
    {
      id: 'miyabi-ability',
      byAbility: true,
      label: 'Additional Ability: Shimotsuki DMG +60% with another Support, Anomaly or Section 6 agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      skills: () => ({ BasicAttackShimotsuki: 60 }),
      confidence: 'sourced',
    },
    // Only the next Shimotsuki Stance after a Disorder: one of the default rotation's two
    {
      id: 'miyabi-ability-res',
      label: 'Additional Ability: Shimotsuki ignores 30% Ice RES in the stance after a Disorder',
      toggle: { kind: 'stacks', label: 'Shimotsuki after a Disorder, of 2', max: 2, start: 1 },
      byAbility: true,
      // Her Frost goes with any attribute, but someone else has to bring the second anomaly
      startWith: (squadmates) => (squadmates.some(bringsAnomalies) ? 1 : 0),
      kindResIgnore: ({ setting }) => ({ BasicAttackShimotsuki: 15 * Number(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'miyabi-m2',
      label: 'Mindscape 2: Kazahana and Dodge Counter DMG +30%, CRIT Rate +15%',
      minMindscape: 2,
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 15 }],
      kinds: () => ({ dodgeCounter: 30 }),
      skills: () => ({ BasicAttackKazahana: 30 }),
      confidence: 'sourced',
    },
    {
      id: 'miyabi-m4',
      label: 'Mindscape 4: Frostburn - Break DMG +30%',
      minMindscape: 4,
      skills: () => ({ FrostburnBreak: 30 }),
      confidence: 'sourced',
    },
  ],
  // Ye Shunguang: the Core Skill CRIT Rate is in data/agents.ts already
  // GO's sheet was a placeholder until its 2.5 update (Oct 25, 2026); the rest is from that full sheet
  '1431': [
    {
      id: 'ye-core-dmg',
      label: 'Core Skill: DMG +25%',
      stats: ({ core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [10, 12.5, 15, 17.5, 20, 22.5, 25][core] }],
      confidence: 'sourced',
    },
    {
      id: 'ye-core-vulnerability',
      label: 'Core Skill: in the Ether Veil, hits count the enemy\'s stun multiplier even when it isn\'t stunned, up to 210% (310% at Mindscape 4)',
      toggle: { kind: 'switch', label: 'Ether Veil' },
      veilVulnerabilityCap: ({ mindscape }) => (mindscape >= 4 ? 200 : 110),
      confidence: 'sourced',
    },
    {
      id: 'ye-m1',
      label: 'Mindscape 1: DMG +10% and 20% of the enemy\'s DEF ignored',
      minMindscape: 1,
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 10 }],
      defIgnore: () => 20,
      confidence: 'sourced',
    },
    {
      id: 'ye-m2',
      label: 'Mindscape 2: EX Special Attack and Ultimate ignore 40% of the enemy\'s DEF',
      minMindscape: 2,
      kindDefIgnore: () => ({ exSpecial: 40, ult: 40 }),
      confidence: 'sourced',
    },
  ],
  // Yixuan: Meditation's CRIT DMG is in data/agents.ts already
  '1371': [
    {
      id: 'yixuan-core',
      label: 'Core Skill: Auric Array, Qingming Eruption, EX Special Attack, Assist Follow-Up, Chain Attack and Ultimate DMG +60%',
      kinds: ({ core }) => ({
        exSpecial: [30, 35, 40, 45, 50, 55, 60][core],
        assistFollowUp: [30, 35, 40, 45, 50, 55, 60][core],
        chain: [30, 35, 40, 45, 50, 55, 60][core],
        ult: [30, 35, 40, 45, 50, 55, 60][core],
      }),
      skills: ({ core }) => ({ BasicAttackAuricArray: [30, 35, 40, 45, 50, 55, 60][core], BasicAttackQingmingEruption: [30, 35, 40, 45, 50, 55, 60][core] }),
      confidence: 'sourced',
    },
    {
      id: 'yixuan-ability-stunned',
      byAbility: true,
      label: 'Additional Ability: Cloud-Shaper and Ashen Ink Becomes Shadows DMG +30% on a stunned enemy, with a Stun, Support or Defense agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      skills: ({ enemyStunned }): Record<string, number> => enemyStunned ? { EXSpecialAttackCloudShaper: 30, EXSpecialAttackAshenInkBecomesShadows: 30 } : {},
      confidence: 'sourced',
    },
    // The default rotation has her Ultimate and EX Specials; one Perfect Assist in it is our estimate
    {
      id: 'yixuan-ability-lightning',
      byAbility: true,
      label:
        'Additional Ability: a lightning strike of 225% Sheer Force when a Perfect Assist switches her out, with a Stun, Support or Defense agent in the squad',
      toggle: { kind: 'stacks', label: 'Perfect Assists in the rotation', max: 5, start: 1 },
      extraHits: ({ setting }) => ({ key: YIXUAN_LIGHTNING, count: Number(setting), needs: YIXUAN_OWN_HITS }),
      confidence: 'sourced',
    },
    {
      id: 'yixuan-m1',
      label: 'Mindscape 1: CRIT Rate +10%',
      minMindscape: 1,
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 10 }],
      confidence: 'sourced',
    },
  ],
  // Lucy: what her squad gets from Cheer On! is in team/buffs.ts
  '1151': [
    {
      id: 'lucy-cheer-on',
      label: 'EX Special: Cheer On!, ATK from her initial ATK (up to 600), twice that for her guard boars (Core Skill)',
      toggle: { kind: 'switch', label: 'Cheer On!' },
      stats: ({ levels }) => {
        const { share, flat, max } = lucyCheerOn(levels.special)
        return [{ stat: ZzzStats.ATK, value: flat, fromStat: { stat: 'atk', above: 0, per: share, max } }]
      },
      atkShareTwice: ({ levels }) => ({ ...lucyCheerOn(levels.special), skills: ['GuardBoarsToArms', 'GuardBoarsSpinningSwing', 'GuardBoarsExplosion'] }),
      confidence: 'sourced',
    },
    {
      id: 'lucy-m4',
      label: 'Mindscape 4: CRIT DMG +10% with Cheer On!',
      minMindscape: 4,
      toggle: { kind: 'switch', label: 'Cheer On!' },
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 10 }],
      confidence: 'sourced',
    },
  ],
  // Soldier 0 - Anby: Voltage Surge's CRIT Rate is in data/agents.ts already
  '1381': [
    {
      id: 'anby0-core',
      label: 'Core Skill: DMG +25% against enemies Marked with Silver Star',
      toggle: { kind: 'switch', label: 'Marked with Silver Star' },
      stats: ({ core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [12.5, 14.5, 16.5, 18.8, 20.8, 23, 25][core] }],
      confidence: 'sourced',
    },
    {
      id: 'anby0-m2',
      label: 'Mindscape 2: CRIT Rate +12% against marked enemies',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Marked with Silver Star' },
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 12 }],
      confidence: 'sourced',
    },
    {
      id: 'anby0-core-aftershock-crit',
      label: 'Core Skill: Aftershock CRIT DMG +35% of her CRIT DMG against marked enemies',
      toggle: { kind: 'switch', label: 'Marked with Silver Star' },
      aftershockCritDmg: ({ core }) => ANBY0_AFTERSHOCK_CRIT[core],
      confidence: 'sourced',
    },
    {
      id: 'anby0-ability-aftershock',
      byAbility: true,
      label: 'Additional Ability: Aftershock DMG +25% against marked enemies, with a Stun or Support agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      kinds: () => ({ aftershock: 25 }),
      confidence: 'sourced',
    },
    {
      id: 'anby0-m4-res-ignore',
      label: 'Mindscape 4: ignores 12% of the enemy\'s Electric RES',
      minMindscape: 4,
      resIgnore: () => 12,
      confidence: 'sourced',
    },
  ],
  // Orphie & Magus
  '1301': [
    {
      id: 'orphie-core-crit',
      label: 'Core Skill: CRIT Rate +25%',
      stats: ({ core }) => [{ stat: ZzzStats.CRIT_RATE, value: [12.5, 14.6, 16.7, 18.8, 20.8, 22.9, 25][core] }],
      confidence: 'sourced',
    },
    {
      id: 'orphie-zeroed-in',
      label: 'Core Skill: Zeroed In: ATK +280 for the squad, +20 per 0.1 Energy Regen above 1.6, at most 700',
      toggle: { kind: 'switch', label: 'Zeroed In' },
      stats: (
        { core },
      ) => [{
        stat: ZzzStats.ATK,
        value: [130, 155, 180, 205, 230, 255, 280][core],
        fromStat: { stat: 'energyRegen', above: 1.6, per: 200, max: [340, 400, 460, 520, 580, 640, 700][core] },
      }],
      confidence: 'sourced',
    },
    {
      id: 'orphie-core-aftershock',
      label: 'Core Skill: Aftershock DMG +85%',
      kinds: ({ core }) => ({ aftershock: [42.5, 49.6, 56.7, 63.7, 70.8, 77.9, 85][core] }),
      confidence: 'sourced',
    },
    {
      id: 'orphie-ability-def-ignore',
      byAbility: true,
      label: 'Additional Ability: Aftershock ignores 25% of the enemy\'s DEF while Zeroed In',
      toggle: { kind: 'switch', label: 'Zeroed In' },
      aftershockDefIgnore: 25,
      confidence: 'sourced',
    },
    {
      id: 'orphie-m1-dmg',
      label: 'Mindscape 1: squad DMG +20% while Zeroed In',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Zeroed In' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 20 }],
      confidence: 'sourced',
    },
    {
      id: 'orphie-m1-res-ignore',
      label: 'Mindscape 1: ignores 15% of the enemy\'s Fire RES',
      minMindscape: 1,
      resIgnore: () => 15,
      confidence: 'sourced',
    },
  ],
  // Pulchra
  '1351': [{
    id: 'pulchra-ability-aftershock',
    byAbility: true,
    label: 'Additional Ability: Aftershock DMG +30% while the enemy is in her Binding Trap',
    toggle: { kind: 'switch', label: 'Binding Trap' },
    kinds: () => ({ aftershock: 30 }),
    confidence: 'sourced',
  }],
  // Jane: Gnawed's Assault CRIT (Core Skill), Mindscape 2's Assault CRIT DMG
  '1261': [
    {
      id: 'jane-passion-atk',
      label: 'Passion: ATK +2 per point of Anomaly Proficiency above 120 (up to 600)',
      toggle: { kind: 'switch', label: 'Passion' },
      stats: () => [{ stat: ZzzStats.ATK, value: 0, fromStat: { stat: 'anomalyProficiency', above: 120, per: 2, max: 600 } }],
      confidence: 'sourced',
    },
    // The stat data has the enhanced attacks only: 482.1% and 322.7% Daze at level 1, where zzz_calculator (official wiki) has
    // 300.8% and 229.2% without Awakened Potential
    {
      id: 'jane-salchow-unawakened',
      label: 'Salchow Jump\'s consecutive attacks deal 62% as much DMG without Awakened Potential',
      maxPotential: 0,
      hitScale: () => ({ 'BasicAttackSalchowJump:0': 300.8 / 482.1 }),
      daze: () => ({ bonus: { 'BasicAttackSalchowJump:0': (229.2 / 322.7 - 1) * 100 } }),
      confidence: 'sourced',
    },
    {
      id: 'jane-core-assault-crit',
      label: 'Core Skill: Assault can CRIT against Gnawed enemies: CRIT Rate 40% + 0.16% per Anomaly Proficiency, CRIT DMG 50%',
      toggle: { kind: 'switch', label: 'Gnawed' },
      anomalies: ({ core }) => ({
        assault: { critRate: [20, 25, 28, 31, 34, 37, 40][core], critRatePerAp: [0.1, 0.11, 0.12, 0.13, 0.14, 0.15, 0.16][core], critDmg: 50 },
      }),
      confidence: 'sourced',
    },
    {
      id: 'jane-core-flinch',
      label: 'Core Skill: Flinch lasts 5s longer on Gnawed enemies (5 more ticks of 7.5% in Disorder)',
      toggle: { kind: 'switch', label: 'Gnawed' },
      anomalies: () => ({ disorder: { add: JANE_FLINCH_TICKS, secondsLonger: JANE_FLINCH_SECONDS } }),
      confidence: 'sourced',
    },
    {
      id: 'jane-m2-assault-crit-dmg',
      label: 'Mindscape 2: Assault CRIT DMG +50%',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Gnawed' },
      anomalies: () => ({ assault: { critDmg: 50 } }),
      confidence: 'sourced',
    },
    {
      id: 'jane-m2-def-ignore',
      label: 'Mindscape 2: ignores 15% of the enemy\'s DEF',
      minMindscape: 2,
      defIgnore: () => 15,
      confidence: 'sourced',
    },
  ],
  // Alice
  '1401': [
    {
      id: 'alice-core-disorder',
      label: 'Core Skill: Physical Disorder multiplier +18% per second the Assault had left (up to 180%)',
      anomalies: () => ({ disorder: { addPerSecondLeft: 18 } }),
      confidence: 'sourced',
    },
    // The default rotation's five Assaults renew the same 10 seconds, so they share about 26 hits in 25 seconds
    {
      id: 'alice-core-physical',
      label: 'Core Skill: 2.5% of the Assault\'s DMG again every 0.95s while the Physical anomaly lasts',
      toggle: { kind: 'stacks', label: 'Extra hits per Assault', max: 10, start: 5 },
      anomalies: ({ setting }) => ({ assault: { add: 713 * 0.025 * Number(setting) } }),
      confidence: 'sourced',
    },
    {
      id: 'alice-ability-ap',
      byAbility: true,
      label: 'Additional Ability: Anomaly Proficiency +1.6 per point of Anomaly Mastery above 140, with another Anomaly or Support agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: () => [
        { stat: ZzzStats.ANOMALY_PROFICIENCY, value: 0, fromStat: { stat: 'anomalyMastery', above: 140, per: 1.6, max: Number.POSITIVE_INFINITY } },
      ],
      confidence: 'sourced',
    },
    {
      id: 'alice-m4-res-ignore',
      label: 'Mindscape 4: ignores 10% of the enemy\'s Physical RES',
      minMindscape: 4,
      resIgnore: () => 10,
      confidence: 'sourced',
    },
  ],
  // Grace
  '1181': [{
    id: 'grace-ability-shock',
    byAbility: true,
    label: 'Additional Ability: Shock DMG +18% per EX Special Attack hit (2 stacks), with Electric, Belobog or Anomaly agents in the squad',
    toggle: { kind: 'stacks', label: 'EX Special hits', max: 2 },
    // Her Abloom comes from her own Shock
    anomalies: ({ setting }) => ({ 'shock': { dmg: 18 * Number(setting) }, 'anomaly:abloom:pulse': { dmg: 18 * Number(setting) } }),
    confidence: 'sourced',
  }, {
    id: 'grace-pulse-abloom',
    label: 'Pulse Grenade: Abloom, 357% of ATK, on an enemy with an attribute anomaly (Awakened Potential 1)',
    extraHits: () => ({ key: 'anomaly:abloom:pulse', count: 1, needs: ['PulseGrenadeMultiplier:0'], each: true }),
    confidence: 'sourced',
  }],
  // Vivian
  '1331': [
    {
      id: 'vivian-ability-corruption',
      byAbility: true,
      label: 'Additional Ability: Corruption and Ether Disorder DMG +12% (a multiplier of its own)',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      anomalies: () => ({ corruption: { buff: 12 }, disorder: { buff: 12 } }),
      confidence: 'sourced',
    },
    {
      id: 'vivian-m1-anomaly',
      label: 'Mindscape 1: Anomaly and Disorder DMG +16% with Prophecy',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Prophecy' },
      anomalies: () => ({ anomaly: { buff: 16 }, disorder: { buff: 16 } }),
      confidence: 'sourced',
    },
  ],
  // Yanagi
  '1221': [
    // The buff of the stance she leaves lasts 8s more, so switching back and forth keeps both
    {
      id: 'yanagi-jougen',
      label: 'Jougen stance: Electric DMG +10% (and for 8s after it)',
      toggle: { kind: 'switch', label: 'Jougen' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 10 }],
      confidence: 'sourced',
    },
    {
      id: 'yanagi-kagen',
      label: 'Kagen stance: PEN Ratio +10% (and for 8s after it)',
      toggle: { kind: 'switch', label: 'Kagen' },
      stats: () => [{ stat: ZzzStats.PEN_RATIO, value: 10 }],
      confidence: 'sourced',
    },
    {
      id: 'yanagi-core-disorder',
      label: 'Core Skill: Disorder multiplier +250% after an EX Special Attack',
      toggle: { kind: 'switch', label: 'After an EX Special' },
      anomalies: ({ core }) => ({ disorder: { add: [125, 145, 166, 188, 208, 230, 250][core] } }),
      confidence: 'sourced',
    },
    {
      id: 'yanagi-core-electric',
      label: 'Core Skill: Electric DMG +20% after an EX Special Attack',
      toggle: { kind: 'switch', label: 'After an EX Special' },
      stats: ({ core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [10, 11.6, 13.3, 15, 16.6, 18.3, 20][core] }],
      confidence: 'sourced',
    },
  ],
  // Aria: in-game text at Core Skill level 7 (the user's screenshot, Oct 30 2026); GO's sheet is a placeholder. Her
  // Abloom lines are in damage.ts (ariaAbloomPerAm)
  '1501': [
    {
      id: 'aria-core-ap',
      label: 'Core Skill: Anomaly Proficiency +90',
      stats: ({ core }) => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: [45, 52, 60, 67, 75, 82, 90][core] }],
      confidence: 'confirmed',
    },
    {
      id: 'aria-core-abloom-stunned',
      label: 'Core Skill: Abloom +50% (a multiplier of its own) when the enemy is stunned (the Enemy card\'s Stunned switch)',
      anomalies: ({ enemyStunned }) => (enemyStunned ? { abloom: { buff: 50 } } : {}),
      confidence: 'confirmed',
    },
    {
      id: 'aria-veil-atk',
      label: 'Ultimate: squad ATK +50 in Ether Veil: Delusion Reprise',
      toggle: { kind: 'switch', label: 'Delusion Reprise' },
      stats: () => [{ stat: ZzzStats.ATK, value: 50 }],
      confidence: 'sourced',
    },
    {
      id: 'aria-ability-corruption',
      byAbility: true,
      label:
        'Additional Ability: Corruption lasts 3s longer (6 more ticks of 62.5%, also in Disorder), with a Stun, Support or Anomaly agent or her faction in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      anomalies: () => ({ corruption: { add: ARIA_CORRUPTION_TICKS }, disorder: { add: ARIA_CORRUPTION_TICKS } }),
      confidence: 'confirmed',
    },
  ],
  // Velina: in-game text at Core Skill level 7 (the user's screenshots, Oct 30 2026); GO's sheet is a placeholder. Her
  // Abloom lines are in damage.ts (VELINA_ABLOOM), her cyclones' own hits in the skill data
  '1561': [
    {
      id: 'velina-core-energy',
      label: 'Core Skill: DMG +0.21% and Anomaly Mastery +0.5 per 0.01 Energy Regen above 1.2 (up to 35% and 84)',
      stats: () => [
        { stat: ZzzStats.ELEMENT_DMG, value: 0, fromStat: { stat: 'energyRegen', above: 1.2, per: 21, max: 35 } },
        { stat: ZzzStats.ANOMALY_MASTERY_FLAT, value: 0, fromStat: { stat: 'energyRegen', above: 1.2, per: 50, max: 84 } },
      ],
      confidence: 'confirmed',
    },
    {
      id: 'velina-core-windbite',
      label:
        'Core Skill: every third Vortex spends 2 Windbite for +150% Vortex multiplier (counted as +50% on each Vortex), and summons a Sweeping Cyclone instead of a Condensed one',
      toggle: { kind: 'switch', label: 'Windbite' },
      anomalies: ({ core }) => ({ vortex: { add: [90, 100, 110, 120, 130, 140, 150][core] / 3 } }),
      confidence: 'confirmed',
    },
    {
      id: 'velina-ability',
      byAbility: true,
      label: 'Additional Ability: Windswept and Vortex DMG +10%, and her Ultimate\'s Abloom, with an Anomaly or Wind agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      anomalies: () => ({ wind: { dmg: 10 }, vortex: { dmg: 10 } }),
      confidence: 'confirmed',
    },
  ],
  // Nangong Yu: in-game text at Core Skill level 7 (the user's screenshots, Oct 30 2026); GO's sheet is a placeholder.
  // Her Vibrato Abloom and Polarity Disorder lines are in damage.ts; what she gives the squad is in team/buffs.ts too
  '1511': [
    {
      id: 'nangong-core-ap',
      label: 'Core Skill: Anomaly Proficiency +120',
      stats: ({ core }) => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: [60, 70, 80, 90, 100, 110, 120][core] }],
      confidence: 'confirmed',
    },
    {
      id: 'nangong-veil-atk',
      label: 'Ultimate: squad ATK +50 in Ether Veil: Delusion Reprise',
      toggle: { kind: 'switch', label: 'Delusion Reprise' },
      stats: () => [{ stat: ZzzStats.ATK, value: 50 }],
      confidence: 'sourced',
    },
    {
      id: 'nangong-core-squad-dmg',
      label: 'Core Skill: squad DMG +25% for 30s after her Basic Attack: Adorable Explosive Impact or EX Special hits',
      toggle: { kind: 'switch', label: 'After her Basic or EX Special' },
      stats: ({ core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [13, 15, 17, 19, 21, 23, 25][core] }],
      confidence: 'confirmed',
    },
    {
      id: 'nangong-core-vibrato',
      label: 'Core Skill: Vibrato Abloom ratio +25% per Vibrato stack on the enemy when it clears (a multiplier of its own)',
      toggle: { kind: 'stacks', label: 'Vibrato stacks', max: 4 },
      anomalies: ({ setting }) => ({ abloom: { buff: 25 * Number(setting) } }),
      confidence: 'confirmed',
    },
    {
      id: 'nangong-misstep',
      byAbility: true,
      label: 'Additional Ability: Misstep, the enemy\'s stun multiplier +30% (after her Basic Attack\'s third hit or Ultimate)',
      toggle: { kind: 'switch', label: 'Misstep' },
      stunBonus: () => 30,
      confidence: 'confirmed',
    },
  ],
  // Norma: in-game text at Core Skill level 7 (the user's screenshots, Oct 30 2026); GO's sheet is a placeholder. Not
  // counted: Preheated Chamber. She has no Sheer Force of her own (her stat screen), only what the squad gives her (Lucia, Pan Yinhu)
  '1571': [
    {
      id: 'norma-core-sheer-atk',
      label: 'Core Skill: ATK +1.25 per Sheer Force from her squad (up to 1,200)',
      stats: () => [{ stat: ZzzStats.ATK, value: 0, fromStat: { stat: 'sheerForce', above: 0, per: 1.25, max: 1200 } }],
      confidence: 'confirmed',
    },
    {
      id: 'norma-core-crit-dmg',
      label: 'Core Skill: CRIT DMG +1.7% per 1% CRIT Rate above 50% (up to 85%)',
      stats: (
        { core },
      ) => [{
        stat: ZzzStats.CRIT_DMG,
        value: 0,
        fromStat: { stat: 'critRate', above: 50, per: [0.86, 1, 1.14, 1.28, 1.42, 1.56, 1.7][core], max: [43, 50, 57, 64, 71, 78, 85][core] },
      }],
      confidence: 'confirmed',
    },
    {
      id: 'norma-ability-tech-divide',
      byAbility: true,
      label: 'Additional Ability: Tech Divide, the enemy\'s stun multiplier +3% per stack (up to 10)',
      toggle: { kind: 'stacks', label: 'Tech Divide stacks', max: 10 },
      stunBonus: ({ setting }) => 3 * Number(setting),
      confidence: 'confirmed',
    },
    {
      id: 'norma-ability-barrage',
      byAbility: true,
      label: 'Additional Ability: during En-Nah Barrage, ATK +870 (at level 60) and squad DMG +20%',
      toggle: { kind: 'switch', label: 'En-Nah Barrage' },
      stats: () => [{ stat: ZzzStats.ATK, value: 870 }, { stat: ZzzStats.ELEMENT_DMG, value: 20 }],
      confidence: 'confirmed',
    },
  ],
  // Pyrois: in-game text at Core Skill level 7 and Mindscapes 1-4 (the user's screenshots, Oct 30 2026); GO's sheet is
  // a placeholder, its skill multipliers are used. Her Contaminated and Totalize hits are rotation lines (damage.ts
  // EXTRA_SKILLS). Not counted: Solar Prominence, Decibels, Energy, shields, Mindscape 3's skill levels (set the
  // Rotation card's skill level)
  '1551': [
    {
      id: 'pyrois-core-mirage',
      label: 'Core Skill: Mirage (after Total Annihilation), Ultimate CRIT DMG +40% against a stunned enemy (the Enemy card\'s Stunned switch)',
      toggle: { kind: 'switch', label: 'Mirage' },
      kindCritDmg: ({ enemyStunned }) => ({ ult: enemyStunned ? 40 : 0 }),
      confidence: 'confirmed',
    },
    {
      id: 'pyrois-core-sunflare',
      label: 'Core Skill: Sunflare (after Triumphant Return), DMG +40%',
      toggle: { kind: 'switch', label: 'Sunflare' },
      stats: ({ core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [20, 23.4, 26.8, 30.2, 33.6, 37, 40][core] }],
      confidence: 'confirmed',
    },
    {
      id: 'pyrois-ability-crit-dmg',
      byAbility: true,
      label: 'Additional Ability: CRIT DMG +40% with a Stun or Support agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 40 }],
      confidence: 'confirmed',
    },
    {
      id: 'pyrois-m1-crit-rate',
      label: 'Mindscape 1: CRIT Rate +8%',
      minMindscape: 1,
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 8 }],
      confidence: 'confirmed',
    },
  ],
  // Remielle: in-game text at Core Skill level 7 (the user's screenshots, Oct 30 2026); GO's sheet is a placeholder. Her
  // Refringe strengthens teammates' anomalies (team/buffs.ts); her own Luminize goes by their
  // anomalies' strength (optimizer/luminize.ts)
  '1581': [{
    id: 'remielle-phase-flow',
    label: 'Special Attack: squad DMG +18% for 60s after entering Phase Flow (1.5% per level)',
    toggle: { kind: 'switch', label: 'After Phase Flow' },
    stats: ({ levels }) => [{ stat: ZzzStats.ELEMENT_DMG, value: 1.5 * levels.special }],
    confidence: 'sourced',
  }, {
    id: 'remielle-squad-atk',
    label: 'Additional Ability: ATK +6% / 12% / 40% of her initial ATK with 1 / 2 / 3 Anomaly agents in the squad (up to 1,600)',
    toggle: { kind: 'stacks', label: 'Anomaly agents in the squad', max: 3 },
    byAbility: true,
    startWith: (squadmates) => 1 + squadmates.filter((mate) => mate.specialty === 'Anomaly').length,
    stats: ({ setting }) => [{
      stat: ZzzStats.ATK,
      value: 0,
      fromStat: { stat: 'atk', above: 0, per: [0, 0.06, 0.12, 0.4][Math.min(3, Number(setting))] ?? 0, max: 1600 },
    }],
    confidence: 'confirmed',
  }],
  // Kafka, Sunna, Sigrid, Cissia, Promeia and Starlight Billy (Dec 29 2026): the in-game text and numbers at Core Skill level 7 in
  // pingwinekZ/zenless-optimizer-0delay, compared with ZztIsolation/zzz_calculator (both MIT); not checked in game. Where the first
  // project's own formula differs from the text, the text wins
  // Kafka: her Disorders and Lightning Surges are rotation lines (damage.ts KAFKA_DISORDER). Not counted: Anomaly Buildup, Surge bounces
  '1651': [
    {
      id: 'kafka-core-ap',
      label: 'Core Skill: Anomaly Proficiency +90',
      stats: ({ core }) => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: [45, 53, 60, 68, 75, 83, 90][core] }],
      confidence: 'sourced',
    },
    {
      id: 'kafka-core-stun',
      label: 'Core Skill: squad Disorder DMG gets a +35% stun multiplier on an enemy that isn\'t stunned, and at least 135% on one that is',
      anomalies: ({ core }) => ({ disorder: { stun: [18, 20, 23, 26, 29, 32, 35][core] } }),
      confidence: 'sourced',
    },
    {
      id: 'kafka-ability-shock',
      byAbility: true,
      label: 'Additional Ability: her Shock lasts 3s longer (3 more ticks, also in Disorder), with another Support or Anomaly agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      anomalies: () => ({ shock: { add: 3 * 125 }, disorder: { add: 3 * 125 } }),
      confidence: 'sourced',
    },
    {
      id: 'kafka-ability-mastery',
      byAbility: true,
      label: 'Additional Ability: Anomaly Mastery +10 per 0.12 Energy Regen above 1.2 (up to 140)',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: () => [{ stat: ZzzStats.ANOMALY_MASTERY_FLAT, value: 0, fromStat: { stat: 'energyRegen', above: 1.2, per: 10 / 0.12, max: 140 } }],
      confidence: 'sourced',
    },
    {
      id: 'kafka-m1-disorder',
      label: 'Mindscape 1: squad Disorder DMG +25% (a multiplier of its own); her Lightning Surge ignores 15% RES',
      minMindscape: 1,
      anomalies: () => ({
        'disorder': { buff: 25 },
        'anomaly:surge:recitative': { resIgnore: 15 },
        'anomaly:surge:torture': { resIgnore: 15 },
        'anomaly:surge:core': { resIgnore: 15 },
        'anomaly:surge:chain': { resIgnore: 15 },
      }),
      confidence: 'sourced',
    },
    {
      id: 'kafka-m2-overture',
      label: 'Mindscape 2: Anomaly Proficiency +35 and DMG +25% in Hunter\'s Overture and for 20s after',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Hunter\'s Overture' },
      stats: () => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: 35 }, { stat: ZzzStats.ELEMENT_DMG, value: 25 }],
      confidence: 'sourced',
    },
    {
      id: 'kafka-m6-recitative',
      label: 'Mindscape 6: Recitative and its Lightning Surge ignore 30% DEF',
      minMindscape: 6,
      kindDefIgnore: () => ({ EXSpecialAttackNocturneHuntRecitative: 30 }),
      anomalies: () => ({ 'anomaly:surge:recitative': { defIgnore: 30 } }),
      confidence: 'sourced',
    },
  ],
  // Sunna: what she gives the squad is in team/buffs.ts too, with the Cat's Gaze hits Attack and Anomaly agents trigger
  '1491': [
    {
      id: 'sunna-core-atk',
      label: 'Core Skill: Angelic Chord-ination, squad ATK +30% of her initial ATK (up to 1,050 at 3,500 ATK)',
      toggle: { kind: 'switch', label: 'Angelic Chord-ination' },
      stats: ({ core }) => [{ stat: ZzzStats.ATK, value: 0, fromStat: { stat: 'atk', above: 0, per: 0.3, max: [525, 615, 705, 795, 885, 975, 1050][core] } }],
      confidence: 'sourced',
    },
    {
      id: 'sunna-veil-atk',
      label: 'EX Special: squad ATK +50 in Ether Veil: Delusion Reprise',
      toggle: { kind: 'switch', label: 'Delusion Reprise' },
      stats: () => [{ stat: ZzzStats.ATK, value: 50 }],
      confidence: 'sourced',
    },
    {
      id: 'sunna-ability-stun',
      byAbility: true,
      label: 'Additional Ability: the enemy\'s stun multiplier +30%, with another Attack agent or member of her faction in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stunBonus: () => 30,
      confidence: 'sourced',
    },
    {
      id: 'sunna-m1-def',
      label: 'Mindscape 1: the enemy\'s DEF -7% per Cat\'s Gaze (up to 3 stacks)',
      minMindscape: 1,
      toggle: { kind: 'stacks', label: 'Cat\'s Gaze stacks', max: 3 },
      defIgnore: ({ setting }) => 7 * Number(setting),
      confidence: 'sourced',
    },
    {
      id: 'sunna-m2-atk',
      label: 'Mindscape 2: squad ATK +10% while she is in an Ether Veil',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Ether Veil' },
      stats: () => [{ stat: ZzzStats.ATK_P, value: 10 }],
      confidence: 'sourced',
    },
    {
      id: 'sunna-m2-gaze',
      label: 'Mindscape 2: Cat\'s Gaze +200% of ATK',
      minMindscape: 2,
      hitAdd: () => ({ CatsGaze: 200 }),
      confidence: 'sourced',
    },
    {
      id: 'sunna-m6-gaze',
      label: 'Mindscape 6: Focused Creation!, Cat\'s Gaze DMG +50% (a multiplier of its own)',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'Focused Creation!' },
      hitScale: () => ({ CatsGaze: 1.5 }),
      confidence: 'sourced',
    },
    {
      id: 'sunna-m4-dmg',
      label: 'Mindscape 4: squad DMG +18% after her Ultimate',
      minMindscape: 4,
      toggle: { kind: 'switch', label: 'After her Ultimate' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 18 }],
      confidence: 'sourced',
    },
    {
      id: 'sunna-m6-crit',
      label: 'Mindscape 6: Focused Creation!, her hits always CRIT and CRIT DMG +0.03% per point of her initial ATK (up to 105%)',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'Focused Creation!' },
      stats: () => [
        { stat: ZzzStats.CRIT_RATE, value: 100 },
        { stat: ZzzStats.CRIT_DMG, value: 0, fromStat: { stat: 'atk', above: 0, per: 0.03, max: 105 } },
      ],
      confidence: 'sourced',
    },
  ],
  // Sigrid. Her Dash Attack is Physical but counts as Ice here.
  '1591': [
    {
      id: 'sigrid-core-crit',
      label: 'Core Skill: CRIT Rate +66% in Aerial Patrol Spear',
      toggle: { kind: 'switch', label: 'Aerial Patrol Spear' },
      stats: ({ core }) => [{ stat: ZzzStats.CRIT_RATE, value: [33, 39, 44, 50, 55, 61, 66][core] }],
      confidence: 'sourced',
    },
    {
      id: 'sigrid-core-stun',
      label: 'Core Skill: +20% stun multiplier for her DMG on a stunned enemy in Aerial Patrol Spear',
      toggle: { kind: 'switch', label: 'Aerial Patrol Spear' },
      stunBonus: () => 20,
      confidence: 'sourced',
    },
    {
      id: 'sigrid-tempered',
      label: 'Chain Attack: Tempered, Converging Spear DMG +20%',
      toggle: { kind: 'switch', label: 'After a Chain Attack' },
      skills: () => Object.fromEntries([...SIGRID_CONVERGING, SIGRID_EXTRA].map((key) => [key, 20])),
      confidence: 'sourced',
    },
    {
      id: 'sigrid-ability-atk',
      byAbility: true,
      label: 'Additional Ability: ATK +840 (at level 60), with another Support or Stun agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: () => [{ stat: ZzzStats.ATK, value: 840 }],
      confidence: 'sourced',
    },
    {
      id: 'sigrid-ability-contamination',
      label: 'Additional Ability: DMG +15% on an enemy with Contamination, with another Support or Stun agent in the squad',
      toggle: { kind: 'switch', label: 'Enemy has Contamination' },
      offByDefault: true,
      byAbility: true,
      // Windswept on another attribute's anomaly: hers will do, with a Wind agent for the Windswept
      startWith: (squadmates) => squadmates.some((mate) => mate.element === 'Wind'),
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 15 }],
      confidence: 'sourced',
    },
    {
      id: 'sigrid-m1-atk',
      label: 'Mindscape 1: ATK +25%',
      minMindscape: 1,
      stats: () => [{ stat: ZzzStats.ATK_P, value: 25 }],
      confidence: 'sourced',
    },
    {
      id: 'sigrid-m1-extra',
      label:
        'Mindscape 1: a Converging Spear after a 3rd stage deals 100% of ATK more when she already had one stored. Starts at our estimate of two in the default rotation',
      minMindscape: 1,
      toggle: { kind: 'stacks', label: 'Times in the rotation', max: 99, start: 2 },
      extraHits: ({ setting }) => ({ key: `${SIGRID_EXTRA}:0`, count: Number(setting), needs: SIGRID_CONVERGING.map((key) => `${key}:0`) }),
      confidence: 'unverified',
    },
    {
      id: 'sigrid-m2-pen',
      label: 'Mindscape 2: Unbridled Spear and Converging Spear hits get PEN Ratio +24%',
      minMindscape: 2,
      kindPenRatio: () => Object.fromEntries([...SIGRID_UNBRIDLED, ...SIGRID_CONVERGING, SIGRID_EXTRA].map((key) => [key, 24])),
      confidence: 'sourced',
    },
    {
      id: 'sigrid-m4-dmg',
      label: 'Mindscape 4: DMG +18% after gaining Aerial Patrol Spear',
      minMindscape: 4,
      toggle: { kind: 'switch', label: 'Aerial Patrol Spear' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 18 }],
      confidence: 'sourced',
    },
    {
      id: 'sigrid-m6-converging',
      label: 'Mindscape 6: Converging Spear stages 1 / 2 / 3 add 80% / 90% / 100% of ATK',
      minMindscape: 6,
      hitAdd: () => Object.fromEntries(SIGRID_CONVERGING.map((key, i) => [key, 80 + 10 * i])),
      confidence: 'sourced',
    },
  ],
  // Cissia: squad buffs in team/buffs.ts too. The extra Corrode Bones of her Mindscapes are counted per
  // rotation, on top of the Rotation card's; how many is our estimate for the default rotation
  '1521': [
    {
      id: 'cissia-core-def',
      label: 'Core Skill: with Venom, squad Electric DMG ignores 6% DEF, +1% per 0.12 Energy Regen above 1.4 (up to 25%; x1.4 at Mindscape 1)',
      toggle: { kind: 'switch', label: 'Venom' },
      defIgnoreFromStat: ({ mindscape, core }) => ({
        stat: 'energyRegen',
        base: [3, 3.5, 4, 4.5, 5, 5.5, 6][core],
        above: 1.4,
        per: [0.52, 0.6, 0.68, 0.76, 0.84, 0.92, 1][core] / 0.12,
        max: [12.88, 14.9, 16.92, 18.94, 20.96, 22.98, 25][core],
        scale: mindscape >= 1 ? 1.4 : 1,
      }),
      confidence: 'sourced',
    },
    {
      id: 'cissia-core-corrode',
      label: 'Core Skill: Corrode Bone adds 335% of ATK',
      hitAdd: ({ core }) => ({ CorrodeBone: [227, 245, 263, 281, 299, 317, 335][core] }),
      confidence: 'sourced',
    },
    {
      id: 'cissia-corrode-crit',
      label: 'Basic Attack: CRIT Rate +6% per Corrode Bone (up to 3 stacks)',
      toggle: { kind: 'stacks', label: 'Corrode Bones', max: 3 },
      stats: ({ setting }) => [{ stat: ZzzStats.CRIT_RATE, value: 6 * Number(setting) }],
      confidence: 'sourced',
    },
    {
      id: 'cissia-veil-crit-dmg',
      label: 'Ultimate: squad CRIT DMG +5% in Ether Veil: Cold-Blooded',
      toggle: { kind: 'switch', label: 'Cold-Blooded' },
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 5 }],
      confidence: 'sourced',
    },
    {
      id: 'cissia-ability-crit-dmg',
      byAbility: true,
      label: 'Additional Ability: with Venom, squad CRIT DMG +40% and hers 10% more, with another Stun or Electric agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 50 }],
      confidence: 'sourced',
    },
    {
      id: 'cissia-m1-res',
      label: 'Mindscape 1: squad ignores 5% Electric RES, Corrode Bone 10% more',
      minMindscape: 1,
      resIgnore: () => 5,
      kindResIgnore: () => ({ CorrodeBone: 10 }),
      confidence: 'sourced',
    },
    {
      id: 'cissia-m1-corrode',
      label: 'Mindscape 1: 3 more Venom at the start of a fight, one Corrode Bone each. Starts at 0, since it is once per fight',
      minMindscape: 1,
      toggle: { kind: 'stacks', label: 'Extra Corrode Bones', max: 3, start: 0 },
      extraHits: ({ setting }) => corrodeBones(setting),
      confidence: 'sourced',
    },
    {
      id: 'cissia-m2-corrode',
      label: 'Mindscape 2: 3 more Corrode Bones per Chain Attack or Ultimate on a stunned enemy (the Enemy card\'s Stunned switch)',
      minMindscape: 2,
      toggle: { kind: 'stacks', label: 'Extra Corrode Bones', max: 99, start: 6 },
      extraHits: ({ setting, enemyStunned }) => corrodeBones(enemyStunned ? setting : 0),
      confidence: 'sourced',
    },
    {
      id: 'cissia-m4-corrode',
      label: 'Mindscape 4: Serpent\'s Kiss triggers a Corrode Bone for each EX Special, Chain Attack or Ultimate before it, up to 3 a time',
      minMindscape: 4,
      toggle: { kind: 'stacks', label: 'Extra Corrode Bones', max: 99, start: 4 },
      extraHits: ({ setting }) => ({ ...corrodeBones(setting), noDaze: true }),
      confidence: 'sourced',
    },
    {
      id: 'cissia-m6-corrode',
      label: 'Mindscape 6: one more Corrode Bone every 3s at most, after earlier ones. Starts at our estimate of 6 in about 20s',
      minMindscape: 6,
      toggle: { kind: 'stacks', label: 'Extra Corrode Bones', max: 99, start: 6 },
      extraHits: ({ setting }) => ({ ...corrodeBones(setting), noDaze: true }),
      confidence: 'unverified',
    },
    {
      id: 'cissia-m2-kiss',
      label: 'Mindscape 2: Serpent\'s Kiss DMG +35%',
      minMindscape: 2,
      skills: () => ({ BasicAttackSerpentsKiss: 35 }),
      confidence: 'sourced',
    },
  ],
  // Promeia: her Abloom is rotation lines (damage.ts PROMEIA_ABLOOM), squad buffs in team/buffs.ts too. Not counted: Anomaly Buildup
  '1541': [
    {
      id: 'promeia-core-ap',
      label: 'Core Skill: Anomaly Proficiency +1.5 and squad Abloom DMG +0.35% (a multiplier of its own) per point of Anomaly Mastery above 150',
      stats: () => [
        { stat: ZzzStats.ANOMALY_PROFICIENCY, value: 0, fromStat: { stat: 'anomalyMastery', above: 150, per: 1.5, max: Number.POSITIVE_INFINITY } },
      ],
      anomalies: () => ({ abloom: { buffPerAm: 0.35, buffAmAbove: 150 } }),
      confidence: 'sourced',
    },
    {
      id: 'promeia-ability-frostbite',
      byAbility: true,
      label: 'Additional Ability: Frostbite lasts 3s longer (3 more ticks of 7.5% in Disorder), with another Anomaly or Support agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      anomalies: () => ({ disorder: { add: PROMEIA_FROSTBITE_TICKS } }),
      confidence: 'sourced',
    },
    {
      id: 'promeia-ability-guilt',
      byAbility: true,
      label: 'Additional Ability: Presumption of Guilt, squad Abloom ignores 40% DEF (60% at Mindscape 1)',
      toggle: { kind: 'switch', label: 'Presumption of Guilt' },
      anomalies: ({ mindscape }) => ({ abloom: { defIgnore: mindscape >= 1 ? 60 : 40 } }),
      confidence: 'sourced',
    },
    {
      id: 'promeia-m2-ap',
      label: 'Mindscape 2: Anomaly Proficiency +40, and Merciless Judgment\'s Abloom 635% -> 755%',
      minMindscape: 2,
      stats: () => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: 40 }],
      anomalies: () => ({ 'anomaly:abloom:trial': { add: 120 } }),
      confidence: 'sourced',
    },
    {
      id: 'promeia-m6-res',
      label: 'Mindscape 6: her attribute anomalies, Abloom and Disorder ignore 15% RES',
      minMindscape: 6,
      anomalies: () => ({ anomaly: { resIgnore: 15 }, disorder: { resIgnore: 15 } }),
      confidence: 'sourced',
    },
  ],
  // Starlight Billy: Sheer Force from HP is in data/enkaGameData.ts
  '1531': [
    {
      id: 'starlight-billy-core-crit-dmg',
      label: 'Core Skill: CRIT DMG +90% after Drive Suppression',
      toggle: { kind: 'switch', label: 'After Drive Suppression' },
      stats: ({ core }) => [{ stat: ZzzStats.CRIT_DMG, value: [45, 53, 60, 68, 75, 83, 90][core] }],
      confidence: 'sourced',
    },
    {
      id: 'starlight-billy-ability',
      byAbility: true,
      label:
        'Additional Ability: Starlight, Chain Attack, Ultimate, EX Special and Full-Throttle Starlight DMG +20% per stack, with a Stun, Defense or Support agent in the squad',
      toggle: { kind: 'stacks', label: 'Starlight stacks', max: 2 },
      kinds: ({ setting }) => ({ chain: 20 * Number(setting), ult: 20 * Number(setting), exSpecial: 20 * Number(setting) }),
      skills: ({ setting }) => ({ BasicAttackFullThrottleStarlight: 20 * Number(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'starlight-billy-m1-res',
      label: 'Mindscape 1: ignores 18% Physical RES after an EX Special',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'After an EX Special' },
      resIgnore: () => 18,
      confidence: 'sourced',
    },
    {
      id: 'starlight-billy-m2-dmg',
      label: 'Mindscape 2: Full-Throttle Starlight, Cool Wheelie and Ultimate DMG +50%',
      minMindscape: 2,
      skills: () => ({ BasicAttackFullThrottleStarlight: 50, EXSpecialAttackCoolWheelie: 50, UltimateStarlightKnightFlyingKick: 50 }),
      confidence: 'sourced',
    },
    {
      id: 'starlight-billy-m2-turbo',
      label: 'Mindscape 2: Turbocharged, Cool Wheelie CRIT DMG +50%',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Turbocharged' },
      kindCritDmg: () => ({ EXSpecialAttackCoolWheelie: 50 }),
      confidence: 'sourced',
    },
    {
      id: 'starlight-billy-m4-crit-dmg',
      label: 'Mindscape 4: CRIT DMG +8% per Drive Suppression (up to 2 stacks)',
      minMindscape: 4,
      toggle: { kind: 'stacks', label: 'Drive Suppressions', max: 2 },
      stats: ({ setting }) => [{ stat: ZzzStats.CRIT_DMG, value: 8 * Number(setting) }],
      confidence: 'sourced',
    },
    {
      id: 'starlight-billy-m6-sheer',
      label: 'Mindscape 6: Ultimate and Full-Throttle Starlight Sheer DMG +18%',
      minMindscape: 6,
      kindSheerDmg: () => ({ BasicAttackFullThrottleStarlight: 18, ult: 18 }),
      confidence: 'sourced',
    },
    {
      id: 'starlight-billy-m6-brilliant',
      label: 'Mindscape 6: Brilliant Starlight, Ultimate and Full-Throttle Starlight add 100% of Sheer Force per stack used (up to 2)',
      minMindscape: 6,
      toggle: { kind: 'stacks', label: 'Stacks used per hit', max: 2 },
      hitAdd: ({ setting }) => ({ BasicAttackFullThrottleStarlight: 100 * Number(setting), ult: 100 * Number(setting) }),
      confidence: 'sourced',
    },
  ],
  // From here to Claret: genshin-optimizer's ZZZ sheets (MIT, Oct 26 2026), Core Skill F, read by hand. Not counted:
  // Daze, Anomaly Buildup, Energy, shields, and stacks GO counts per hit
  // Anby
  '1011': [
    {
      id: 'anby-m2-basic',
      label: 'Mindscape 2: Thunderbolt DMG +30% against a stunned enemy (the Enemy card\'s Stunned switch)',
      minMindscape: 2,
      skills: ({ enemyStunned }) => ({ BasicAttackThunderbolt: enemyStunned ? 30 : 0 }),
      confidence: 'sourced',
    },
    {
      id: 'anby-m6-charge',
      label: 'Mindscape 6: Basic and Dash Attack DMG +45%, each hit spending a Charge (8 per EX Special)',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'Charge spent' },
      kinds: () => ({ basic: 45, dash: 45 }),
      confidence: 'sourced',
    },
  ],
  // Anton
  '1111': [
    {
      id: 'anton-core-piledriver',
      label: 'Core Skill: Piledriver hits DMG +24%',
      skills: ({ core }) =>
        Object.fromEntries(
          [
            'BasicAttackEnthusiasticDrills:3',
            'BasicAttackEnthusiasticDrillsBurstMode:2',
            'SpecialAttackSpinBro:0',
            'EXSpecialAttackSmashTheHorizonBro:0',
            'SpecialAttackExplosiveDrillBurstMode:0',
            'ChainAttackGoGoGo:0',
            'UltimateGoGoGoGoGo:0',
          ].map((key) => [key, [12, 14, 16, 18, 20, 22, 24][core]]),
        ),
      confidence: 'sourced',
    },
    {
      id: 'anton-core-drill',
      label: 'Core Skill: Drill hits DMG +40%',
      skills: ({ core }) =>
        Object.fromEntries(
          [
            'BasicAttackEnthusiasticDrillsBurstMode:1',
            'DodgeCounterOverloadDrillBurstMode:0',
            'QuickAssistProtectiveDrillBurstMode:0',
            'AssistFollowUpLimitBurst:0',
          ].map((key) => [key, [20, 23.3, 26.6, 30, 33.3, 36.6, 40][core]]),
        ),
      confidence: 'sourced',
    },
    {
      id: 'anton-ability-shock',
      byAbility: true,
      label: 'Additional Ability: Shock +45% (a multiplier of its own) in Burst Mode, with another Electric or Belobog agent in the squad',
      toggle: { kind: 'switch', label: 'Burst Mode, squad qualifies' },
      anomalies: () => ({ shock: { buff: 45 } }),
      confidence: 'sourced',
    },
    {
      id: 'anton-m4-crit',
      label: 'Mindscape 4: CRIT Rate +10% for the squad after a Chain Attack or Ultimate',
      minMindscape: 4,
      toggle: { kind: 'switch', label: 'After a Chain Attack or Ultimate' },
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 10 }],
      confidence: 'sourced',
    },
    {
      id: 'anton-m6-drill',
      label: 'Mindscape 6: Burst Mode drill hits DMG +4% per Piledriver CRIT (up to 6)',
      minMindscape: 6,
      toggle: { kind: 'stacks', label: 'Piledriver CRITs', max: 6 },
      skills: ({ setting }) =>
        Object.fromEntries(
          [
            'BasicAttackEnthusiasticDrillsBurstMode:0',
            'BasicAttackEnthusiasticDrillsBurstMode:1',
            'BasicAttackEnthusiasticDrillsBurstMode:2',
            'DodgeCounterOverloadDrillBurstMode:0',
          ]
            .map((key) => [key, 4 * Number(setting)]),
        ),
      confidence: 'sourced',
    },
  ],
  // Astra Yao: Idyllic Cadenza counts for her too (her squad gets it from team/buffs.ts)
  '1311': [{
    id: 'astra-idyllic-cadenza',
    label: 'Idyllic Cadenza: DMG +20%, CRIT DMG +25% (skill level 12) and ATK +35% of her initial ATK (up to 1,200; x1.19 and 1,600 at Mindscape 2)',
    toggle: { kind: 'switch', label: 'Idyllic Cadenza' },
    stats: ({ core, levels, mindscape }) => [
      { stat: ZzzStats.ELEMENT_DMG, value: 8 + levels.special },
      { stat: ZzzStats.CRIT_DMG, value: 7 + 1.5 * levels.special },
      {
        stat: ZzzStats.ATK,
        value: 0,
        fromStat: {
          stat: 'atk',
          above: 0,
          per: [0.22, 0.24, 0.26, 0.28, 0.3, 0.32, 0.35][core] * (mindscape >= 2 ? 1.19 : 1),
          max: mindscape >= 2 ? 1600 : 1200,
        },
      },
    ],
    confidence: 'sourced',
  }, {
    id: 'astra-m6',
    label: 'Mindscape 6: during Idyllic Cadenza, her Basic Attacks, Windchimes and Chords deal x2 and get CRIT Rate +80%',
    minMindscape: 6,
    toggle: { kind: 'switch', label: 'Idyllic Cadenza' },
    hitScale: () => ASTRA_M6_HITS,
    kindCritRate: () => Object.fromEntries(Object.keys(ASTRA_M6_HITS).map((key) => [key, 80])),
    confidence: 'sourced',
  }],
  // Banyue (her Sheer Force from HP is in data/enkaGameData.ts)
  '1471': [
    {
      id: 'banyue-core',
      label: 'Core Skill: Sheer Force +300, Fire DMG +36% and CRIT DMG +36% after her EX Special follow-up',
      toggle: { kind: 'switch', label: 'After the EX Special follow-up' },
      stats: ({ core }) => [
        { stat: ZzzStats.SHEER_FORCE_FLAT, value: [150, 175, 200, 225, 250, 275, 300][core] },
        { stat: ZzzStats.ELEMENT_DMG, value: [18, 21, 24, 27, 30, 33, 36][core] },
        { stat: ZzzStats.CRIT_DMG, value: [18, 21, 24, 27, 30, 33, 36][core] },
      ],
      confidence: 'sourced',
    },
    {
      id: 'banyue-ability',
      byAbility: true,
      label: 'Additional Ability: Fire DMG +5% per Vidyaraja stack (up to 3), with a Support or Stun agent in the squad',
      toggle: { kind: 'stacks', label: 'Vidyaraja stacks', max: 3 },
      stats: ({ setting, mindscape }) => [{ stat: ZzzStats.ELEMENT_DMG, value: (mindscape >= 6 ? 13 : 5) * Number(setting) }],
      confidence: 'sourced',
    },
    {
      id: 'banyue-m1-res',
      label: 'Mindscape 1: the enemy\'s Fire RES -10% (Tremor)',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Tremor' },
      resIgnore: () => 10,
      confidence: 'sourced',
    },
    {
      id: 'banyue-m1-sheer',
      label: 'Mindscape 1: Lion\'s Roar, Mountain Tremor, Toppling Mountain and Crushing Peaks Sheer DMG +10% against Tremor',
      minMindscape: 1,
      follows: 'banyue-m1-res',
      kindSheerDmg: () => ({
        EXSpecialAttackLionsRoar: 10,
        EXSpecialAttackLionsRoarWrath: 10,
        EXSpecialAttackMountainTremor: 10,
        EXSpecialAttackMountainTremorWrath: 10,
        BasicAttackTopplingMountain: 10,
        BasicAttackCrushingPeaks: 10,
      }),
      confidence: 'sourced',
    },
    {
      id: 'banyue-m2',
      label: 'Mindscape 2: CRIT DMG +15% and Fire DMG +15% after her EX Special follow-up',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'After the EX Special follow-up' },
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 15 }, { stat: ZzzStats.ELEMENT_DMG, value: 15 }],
      confidence: 'sourced',
    },
    {
      id: 'banyue-m4',
      label: 'Mindscape 4: Basic Attack and EX Special DMG +30%',
      minMindscape: 4,
      kinds: () => ({ basic: 30, exSpecial: 30 }),
      confidence: 'sourced',
    },
  ],
  // Ben
  '1121': [
    {
      id: 'ben-core-atk',
      label: 'Core Skill: ATK +80% of his DEF',
      stats: (
        { core },
      ) => [{
        stat: ZzzStats.ATK,
        value: 0,
        fromStat: { stat: 'def', above: 0, per: [0.4, 0.46, 0.52, 0.6, 0.66, 0.72, 0.8][core], max: Number.POSITIVE_INFINITY },
      }],
      confidence: 'sourced',
    },
    {
      id: 'ben-ability-crit',
      byAbility: true,
      label: 'Additional Ability: CRIT Rate +16% for the squad while shielded, with another Fire or Belobog agent in the squad',
      toggle: { kind: 'switch', label: 'Shielded, squad qualifies' },
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 16 }],
      confidence: 'sourced',
    },
    {
      id: 'ben-m4',
      label: 'Mindscape 4: his counter hits DMG +30% after blocking',
      minMindscape: 4,
      toggle: { kind: 'switch', label: 'Blocked an attack' },
      skills: () => ({ 'SpecialAttackFiscalFist:1': 30, 'EXSpecialAttackCashflowCounter:2': 30 }),
      confidence: 'sourced',
    },
  ],
  // Billy
  '1081': [
    {
      id: 'billy-core',
      label: 'Core Skill: Full Firepower\'s last two hits DMG +50%',
      skills: ({ core }) => ({
        'BasicAttackFullFirepower:2': [25, 29.1, 33.3, 37.5, 41.6, 45.8, 50][core],
        'BasicAttackFullFirepower:3': [25, 29.1, 33.3, 37.5, 41.6, 45.8, 50][core],
      }),
      confidence: 'sourced',
    },
    {
      id: 'billy-ability',
      byAbility: true,
      label: 'Additional Ability: Ultimate DMG +50% per Chain Attack before it (up to 2), with another Physical or Cunning Hares agent in the squad',
      toggle: { kind: 'stacks', label: 'Chain Attacks before the Ultimate', max: 2, start: 1 },
      kinds: ({ setting }) => ({ ult: 50 * Number(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'billy-m2',
      label: 'Mindscape 2: Dodge Counter DMG +25%',
      minMindscape: 2,
      kinds: () => ({ dodgeCounter: 25 }),
      confidence: 'sourced',
    },
    {
      id: 'billy-m6',
      label: 'Mindscape 6: DMG +6% per stack (up to 5)',
      minMindscape: 6,
      toggle: { kind: 'stacks', label: 'Stacks', max: 5 },
      stats: ({ setting }) => [{ stat: ZzzStats.ELEMENT_DMG, value: 6 * Number(setting) }],
      confidence: 'sourced',
    },
  ],
  // Burnice
  '1171': [{
    id: 'burnice-core-afterburn',
    label: 'Core Skill: Afterburn DMG +1% per 10 Anomaly Proficiency (up to 30%)',
    skillsFromStat: { Afterburn: { stat: 'anomalyProficiency', per: 0.1, max: 30 } },
    confidence: 'sourced',
  }, {
    id: 'burnice-ability-burn',
    byAbility: true,
    label:
      'Additional Ability: Burn lasts 3s longer (6 more ticks of 50%, also in Disorder), with another Anomaly agent or Sons of Calydon member in the squad',
    toggle: { kind: 'switch', label: 'Squad qualifies' },
    anomalies: () => ({ burn: { add: BURNICE_BURN_TICKS }, disorder: { add: BURNICE_BURN_TICKS } }),
    confidence: 'sourced',
  }, {
    id: 'burnice-toss-abloom',
    label: 'EX Special Attack: Tossing Method: Abloom, 300% of ATK, on an enemy with an attribute anomaly',
    extraHits: () => ({ key: 'anomaly:abloom:toss', count: 1, needs: ['EXSpecialAttackIntenseHeatTossingMethod:0'], each: true }),
    confidence: 'sourced',
  }, {
    id: 'burnice-m1',
    label: 'Mindscape 1: Afterburn deals 100% of ATK more',
    minMindscape: 1,
    hitAdd: () => ({ Afterburn: 100 }),
    confidence: 'sourced',
  }, {
    id: 'burnice-m4',
    label: 'Mindscape 4: EX Special and Assist CRIT Rate +30%',
    minMindscape: 4,
    kindCritRate: () => ({ exSpecial: 30, quickAssist: 30, assist: 30, assistFollowUp: 30 }),
    confidence: 'sourced',
  }],
  // Caesar (her squad gets the ATK and DMG taken from team/buffs.ts)
  '1071': [
    {
      id: 'caesar-core-atk',
      label: 'Core Skill: Radiant Aegis, ATK +1,000 (+1,500 at Mindscape 2)',
      toggle: { kind: 'switch', label: 'Radiant Aegis' },
      stats: ({ mindscape, core }) => [{ stat: ZzzStats.ATK, value: [40, 135, 240, 400, 650, 900, 1000][core] * (mindscape >= 2 ? 1.5 : 1) }],
      confidence: 'sourced',
    },
    {
      id: 'caesar-ability',
      byAbility: true,
      label: 'Additional Ability: the enemy takes 25% more DMG (Debuff), with a Defensive Assist or Sons of Calydon member',
      toggle: { kind: 'switch', label: 'Debuff, squad qualifies' },
      dmgTaken: () => 25,
      confidence: 'sourced',
    },
    {
      id: 'caesar-m1',
      label: 'Mindscape 1: the enemy\'s RES -15% during Radiant Aegis',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Radiant Aegis' },
      resIgnore: () => 15,
      confidence: 'sourced',
    },
    {
      id: 'caesar-m6',
      label: 'Mindscape 6: Shield Bash and Aiding Blade DMG +50%; CRIT Rate +30% and CRIT DMG +60% after them',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'After Shield Bash or Aiding Blade' },
      skills: () => ({ 'EXSpecialAttackOverpoweredShieldBash:0': 50, 'AssistFollowUpAidingBlade:0': 50 }),
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 30 }, { stat: ZzzStats.CRIT_DMG, value: 60 }],
      confidence: 'sourced',
    },
  ],
  // Corin
  '1061': [
    {
      id: 'corin-core',
      label: 'Core Skill: extended hits DMG +37.5%',
      skills: ({ core }) =>
        Object.fromEntries(
          [
            'BasicAttackWipeout:2',
            'BasicAttackWipeout:4',
            'DashAttackOopsyDaisy:0',
            'DodgeCounterNope:1',
            'SpecialAttackCleanSweep:1',
            'EXSpecialAttackSkirtAlert:1',
            'ChainAttackSorry:0',
            'UltimateVeryVerySorry:0',
            'QuickAssistEmergencyMeasures:1',
            'AssistFollowUpQuickSweep:0',
          ].map((key) => [key, [18.7, 21.8, 25, 28.1, 31.2, 34.3, 37.5][core]]),
        ),
      confidence: 'sourced',
    },
    {
      id: 'corin-ability',
      byAbility: true,
      label: 'Additional Ability: DMG +35% against a stunned enemy, with another Physical or Victoria Housekeeping agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: ({ enemyStunned }) => [{ stat: ZzzStats.ELEMENT_DMG, value: enemyStunned ? 35 : 0 }],
      confidence: 'sourced',
    },
    {
      id: 'corin-m1',
      label: 'Mindscape 1: DMG +12% after her Chain Attack or Ultimate hits',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'After a Chain Attack or Ultimate' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 12 }],
      confidence: 'sourced',
    },
  ],
  // Dialyn
  '1481': [
    {
      id: 'dialyn-core-stun',
      label: 'Core Skill: Malicious Complaint, the enemy\'s stun multiplier +30% (+50% at Mindscape 2)',
      toggle: { kind: 'switch', label: 'Malicious Complaint' },
      stunBonus: ({ mindscape, core }) => [15, 17.5, 20, 22.5, 25, 27.5, 30][core] + (mindscape >= 2 ? 20 : 0),
      confidence: 'sourced',
    },
    {
      id: 'dialyn-ability',
      byAbility: true,
      label: 'Additional Ability: EX Special CRIT DMG +50%, and squad DMG +40% with Overwhelmingly Positive',
      toggle: { kind: 'switch', label: 'Squad qualifies, Overwhelmingly Positive' },
      kindCritDmg: () => ({ exSpecial: 50 }),
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 40 }],
      confidence: 'sourced',
    },
    {
      id: 'dialyn-additional',
      byAbility: true,
      label:
        'Additional Ability: Rock, Scissors and Paper deal 320% of the ATK of the Attack agent before her, or 400% of a Rupture agent\'s Sheer Force, as additional DMG',
      toggle: { kind: 'switch', label: 'An Attack or Rupture agent before her' },
      ownHits: () => ({
        key: 'own:dialyn-additional',
        label: 'Rock, Scissors, Paper: additional DMG from the agent before her',
        group: 'Additional Ability',
        count: ['EXSpecialAttackRock:0', 'EXSpecialAttackScissors:0', 'EXSpecialAttackPaper:0'],
        percent: { attack: 320, rupture: 400 },
        kind: 'exSpecial',
      }),
      confidence: 'sourced',
    },
    {
      id: 'dialyn-m1',
      byAbility: true,
      label: 'Mindscape 1: squad RES ignore 15% with Overwhelmingly Positive',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Overwhelmingly Positive' },
      resIgnore: () => 15,
      confidence: 'sourced',
    },
    {
      id: 'dialyn-m2',
      label: 'Mindscape 2: squad DMG +15% with Malicious Complaint',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Malicious Complaint' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 15 }],
      confidence: 'sourced',
    },
    {
      id: 'dialyn-m4',
      byAbility: true,
      label: 'Mindscape 4: ATK +500 with Overwhelmingly Positive',
      minMindscape: 4,
      toggle: { kind: 'switch', label: 'Overwhelmingly Positive' },
      stats: () => [{ stat: ZzzStats.ATK, value: 500 }],
      confidence: 'sourced',
    },
  ],
  // Ellen
  '1191': [
    {
      id: 'ellen-core',
      label: 'Core Skill: CRIT DMG +100% for her Flash Freeze Basic Attacks, Arctic Ambush, Chain Attack and Ultimate',
      kindCritDmg: ({ core }) => ({
        BasicAttackFlashFreezeTrimming: [50, 58.3, 66.6, 75, 83.3, 91.6, 100][core],
        BasicAttackGlacialBladeWave: [50, 58.3, 66.6, 75, 83.3, 91.6, 100][core],
        BasicAttackIcyBlade: [50, 58.3, 66.6, 75, 83.3, 91.6, 100][core],
        DashAttackArcticAmbush: [50, 58.3, 66.6, 75, 83.3, 91.6, 100][core],
        chain: [50, 58.3, 66.6, 75, 83.3, 91.6, 100][core],
        ult: [50, 58.3, 66.6, 75, 83.3, 91.6, 100][core],
      }),
      confidence: 'sourced',
    },
    {
      id: 'ellen-ability',
      byAbility: true,
      label: 'Additional Ability: Ice DMG +3% per Ice attack (up to 10), with another Ice or Victoria Housekeeping agent in the squad',
      toggle: { kind: 'stacks', label: 'Ice attacks', max: 10 },
      stats: ({ setting }) => [{ stat: ZzzStats.ELEMENT_DMG, value: 3 * Number(setting) }],
      confidence: 'sourced',
    },
    {
      id: 'ellen-m1',
      label: 'Mindscape 1: CRIT Rate +2% per Flash Freeze charge spent (up to 6)',
      minMindscape: 1,
      toggle: { kind: 'stacks', label: 'Charges spent', max: 6 },
      stats: ({ setting }) => [{ stat: ZzzStats.CRIT_RATE, value: 2 * Number(setting) }],
      confidence: 'sourced',
    },
    {
      id: 'ellen-m2',
      label: 'Mindscape 2: EX Special CRIT DMG +20% per Flash Freeze charge (up to 3)',
      minMindscape: 2,
      toggle: { kind: 'stacks', label: 'Flash Freeze charges', max: 3 },
      kindCritDmg: ({ setting }) => ({ exSpecial: 20 * Number(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'ellen-m6',
      label: 'Mindscape 6: PEN Ratio +20% after an EX Special, Chain Attack or quick charge',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'After an EX Special or Chain Attack' },
      stats: () => [{ stat: ZzzStats.PEN_RATIO, value: 20 }],
      confidence: 'sourced',
    },
    {
      id: 'ellen-m6-arctic-ambush',
      label: 'Mindscape 6: Arctic Ambush deals x2.5 when The Feast Begins',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'The Feast Begins' },
      hitScale: () => ({ DashAttackArcticAmbush: 2.5 }),
      confidence: 'sourced',
    },
  ],
  // Evelyn
  '1321': [
    {
      id: 'evelyn-core',
      label: 'Core Skill: CRIT Rate +25% with Binding Seal',
      toggle: { kind: 'switch', label: 'Binding Seal' },
      stats: ({ core }) => [{ stat: ZzzStats.CRIT_RATE, value: [12.5, 14.6, 16.7, 18.8, 20.8, 23, 25][core] }],
      confidence: 'sourced',
    },
    {
      id: 'evelyn-ability',
      byAbility: true,
      label: 'Additional Ability: Chain Attack and Ultimate DMG +30%, with a Stun or Support agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      kinds: () => ({ chain: 30, ult: 30 }),
      confidence: 'sourced',
    },
    {
      id: 'evelyn-ability-multiplier',
      byAbility: true,
      label: 'Additional Ability: Chain Attacks and Ultimates deal x1.25 at 80% CRIT Rate or more, with a Stun or Support agent',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      critScale: { atLeast: 80, hits: { chain: 25, ult: 25 } },
      confidence: 'sourced',
    },
    {
      id: 'evelyn-m1',
      label: 'Mindscape 1: ignores 12% of a bound enemy\'s DEF',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Enemy bound' },
      defIgnore: () => 12,
      confidence: 'sourced',
    },
    {
      id: 'evelyn-m2',
      label: 'Mindscape 2: ATK +15%',
      minMindscape: 2,
      stats: () => [{ stat: ZzzStats.ATK_P, value: 15 }],
      confidence: 'sourced',
    },
    {
      id: 'evelyn-m4',
      label: 'Mindscape 4: CRIT DMG +40% while shielded',
      minMindscape: 4,
      toggle: { kind: 'switch', label: 'Shielded' },
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 40 }],
      confidence: 'sourced',
    },
  ],
  // Harumasa
  '1201': [
    {
      id: 'harumasa-core-crit',
      label: 'Core Skill: Hiten no Tsuru Slash, Chasing Thunder and Ultimate CRIT Rate +25%',
      kindCritRate: ({ core }) => ({
        DashAttackHitenNoTsuruSlash: [10.6, 13, 15.4, 17.8, 20.2, 22.6, 25][core],
        ChasingThunder: [10.6, 13, 15.4, 17.8, 20.2, 22.6, 25][core],
        ult: [10.6, 13, 15.4, 17.8, 20.2, 22.6, 25][core],
      }),
      confidence: 'sourced',
    },
    {
      id: 'harumasa-core-crit-dmg',
      label: 'Core Skill: Hiten no Tsuru Slash, Chasing Thunder and Ultimate CRIT DMG +12% per Gleaming Edge (up to 6)',
      toggle: { kind: 'stacks', label: 'Gleaming Edge', max: 6 },
      kindCritDmg: ({ setting, core }) => ({
        DashAttackHitenNoTsuruSlash: [6, 7, 8, 9, 10, 11, 12][core] * Number(setting),
        ChasingThunder: [6, 7, 8, 9, 10, 11, 12][core] * Number(setting),
        ult: [6, 7, 8, 9, 10, 11, 12][core] * Number(setting),
      }),
      confidence: 'sourced',
    },
    {
      id: 'harumasa-ability',
      byAbility: true,
      label: 'Additional Ability: DMG +40% against a stunned or anomaly-afflicted enemy, with a Stun or Anomaly agent in the squad',
      toggle: { kind: 'switch', label: 'Enemy stunned or afflicted, squad qualifies' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 40 }],
      confidence: 'sourced',
    },
    {
      id: 'harumasa-m2',
      label: 'Mindscape 2: Hiten no Tsuru Slash DMG +50% with Electro Blitz',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Electro Blitz' },
      skills: () => ({ DashAttackHitenNoTsuruSlash: 50 }),
      confidence: 'sourced',
    },
    {
      id: 'harumasa-m6',
      label: 'Mindscape 6: Electric RES ignore 15% with Ha-oto no Ya',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'Ha-oto no Ya' },
      resIgnore: () => 15,
      confidence: 'sourced',
    },
  ],
  // Hugo
  '1291': [
    {
      id: 'hugo-core',
      label: 'Core Skill: CRIT Rate +12% and CRIT DMG +25% with Dark Abyss Reverb',
      toggle: { kind: 'switch', label: 'Dark Abyss Reverb' },
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 12 }, { stat: ZzzStats.CRIT_DMG, value: 25 }],
      confidence: 'sourced',
    },
    {
      id: 'hugo-core-totalize',
      label:
        'Core Skill: Totalize, on a stunned enemy the last hit of his EX Special and Ultimate gets +1,000% of ATK, +280% per second of stun left up to 5 and +100% per second after that up to 15',
      toggle: { kind: 'stacks', label: 'Seconds of stun left', max: 15 },
      // Points on the multiplier: the text says it "increases by 1,000%", up to 3,400% in all (a real factor reads "increases to 125% of the
      // original value", Evelyn). genshin-optimizer multiplies by 34 instead
      hitAdd: ({ setting, enemyStunned, core }): HitScoped => {
        if (!enemyStunned) return {}
        const left = Number(setting)
        const add = [5, 5.83, 6.67, 7.5, 8.33, 9.17, 10][core] + [1.4, 1.63, 1.87, 2.1, 2.33, 2.57, 2.8][core] * Math.min(left, 5)
          + [0.5, 0.58, 0.67, 0.75, 0.83, 0.92, 1][core] * Math.max(0, Math.min(left, 15) - 5)
        return { 'EXSpecialAttackSoulHunterPunishment:1': add * 100, 'UltimateBlaspheme:0': add * 100 }
      },
      confidence: 'sourced',
    },
    {
      id: 'hugo-core-atk',
      label: 'Core Skill: ATK +300 with one Stun agent in the squad, +900 with two',
      toggle: { kind: 'stacks', label: 'Stun agents in the squad', max: 2, start: 1 },
      startWith: (squadmates) => squadmates.filter((mate) => mate.specialty === 'Stun').length,
      stats: (
        { setting, core },
      ) => [{ stat: ZzzStats.ATK, value: [0, [25, 50, 80, 120, 180, 270, 300][core], [75, 150, 240, 360, 540, 810, 900][core]][Math.min(2, Number(setting))] }],
      confidence: 'sourced',
    },
    {
      id: 'hugo-ability',
      byAbility: true,
      label:
        'Additional Ability: Chain Attack DMG +15% (+35% more against normal enemies); EX Special and Ultimate DMG +40% when they set off Totalize (on a stunned enemy)',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      kinds: (context) => ({ chain: 15, ...hugoTotalize(context, 40) }),
      confidence: 'sourced',
    },
    {
      id: 'hugo-m1',
      label: 'Mindscape 1: EX Special and Ultimate CRIT Rate +12% and CRIT DMG +30% when they set off Totalize',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Dark Abyss Reverb' },
      kindCritRate: (context) => hugoTotalize(context, 12),
      kindCritDmg: (context) => hugoTotalize(context, 30),
      confidence: 'sourced',
    },
    {
      id: 'hugo-m2',
      label: 'Mindscape 2: EX Special and Ultimate ignore 15% of DEF when they set off Totalize',
      minMindscape: 2,
      kindDefIgnore: (context) => hugoTotalize(context, 15),
      confidence: 'sourced',
    },
    {
      id: 'hugo-m4',
      label: 'Mindscape 4: Ice RES ignore 12% after a charged shot hits',
      minMindscape: 4,
      toggle: { kind: 'switch', label: 'Charged shot hit' },
      resIgnore: () => 12,
      confidence: 'sourced',
    },
    {
      id: 'hugo-m6',
      label: 'Mindscape 6: EX Special and Ultimate DMG +60% when they set off Totalize',
      minMindscape: 6,
      kinds: (context) => hugoTotalize(context, 60),
      confidence: 'sourced',
    },
    {
      id: 'hugo-m6-unstunned',
      label: 'Mindscape 6: his EX Special sets off Totalize on an enemy that isn\'t stunned too, +1,000% of ATK on its last hit',
      minMindscape: 6,
      hitAdd: ({ enemyStunned }): HitScoped => (enemyStunned ? {} : { 'EXSpecialAttackSoulHunterPunishment:1': 1000 }),
      confidence: 'sourced',
    },
  ],
  // Ju Fufu (her squad buffs count for her too)
  '1391': [
    {
      id: 'jufufu-core',
      label: 'Core Skill: Tiger\'s Roar, CRIT DMG +20% (+0.05% per ATK above 2,800, up to 30% more), Chain Attack DMG +20%, Ultimate DMG +40%',
      toggle: { kind: 'switch', label: 'Tiger\'s Roar' },
      stats: ({ core }) => [
        { stat: ZzzStats.CRIT_DMG, value: [10, 11.7, 13.3, 15, 16.7, 18.3, 20][core] },
        { stat: ZzzStats.CRIT_DMG, value: 0, fromStat: { stat: 'atk', above: 2800, per: 0.05, max: 30 } },
      ],
      kinds: ({ core }) => ({ chain: [10, 11.7, 13.3, 15, 16.7, 18.3, 20][core], ult: [20, 23.3, 26.7, 30, 33.3, 36.7, 40][core] }),
      confidence: 'sourced',
    },
    {
      id: 'jufufu-m1',
      label: 'Mindscape 1: CRIT Rate +12%; the enemy\'s stun multiplier +35% after her Chain Attack hits',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'After her Chain Attack' },
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 12 }],
      stunBonus: () => 35,
      confidence: 'sourced',
    },
    {
      id: 'jufufu-m2',
      label: 'Mindscape 2: CRIT DMG +22% (squad)',
      minMindscape: 2,
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 22 }],
      confidence: 'sourced',
    },
    {
      id: 'jufufu-m4',
      label: 'Mindscape 4: CRIT DMG +35%',
      minMindscape: 4,
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 35 }],
      confidence: 'sourced',
    },
    {
      id: 'jufufu-m6',
      label: 'Mindscape 6: Chain Attack DMG +30%',
      minMindscape: 6,
      kinds: () => ({ chain: 30 }),
      confidence: 'sourced',
    },
  ],
  // Koleda
  '1101': [
    {
      id: 'koleda-ability',
      byAbility: true,
      label:
        'Additional Ability: Chain Attack DMG +35% per EX Special debuff (up to 2) on a stunned enemy, with another Fire, Belobog, Rupture or Armorer agent',
      toggle: { kind: 'stacks', label: 'EX Special debuffs', max: 2 },
      kinds: ({ setting, enemyStunned }) => ({ chain: enemyStunned ? 35 * Number(setting) : 0 }),
      confidence: 'sourced',
    },
    {
      id: 'koleda-m4',
      label: 'Mindscape 4: Chain Attack and Ultimate DMG +18% per charge (up to 2)',
      minMindscape: 4,
      toggle: { kind: 'stacks', label: 'Charges', max: 2 },
      kinds: ({ setting }) => ({ chain: 18 * Number(setting), ult: 18 * Number(setting) }),
      confidence: 'sourced',
    },
  ],
  // Lighter
  '1161': [
    {
      id: 'lighter-core-res',
      label: 'Core Skill: the enemy\'s Fire and Ice RES -15% after Morale Burst hits',
      toggle: { kind: 'switch', label: 'Morale Burst hit' },
      resIgnore: () => 15,
      confidence: 'sourced',
    },
    {
      id: 'lighter-ability',
      byAbility: true,
      label:
        'Additional Ability: Fire and Ice DMG +25% at 20 Elation stacks, +0.5% per Impact above 170 (up to 75% in all; 20% more of it at Mindscape 2), with another Attack or Sons of Calydon agent',
      toggle: { kind: 'switch', label: '20 Elation, squad qualifies' },
      stats: ({ mindscape }) => [
        { stat: ZzzStats.ELEMENT_DMG, value: mindscape >= 2 ? 30 : 25 },
        { stat: ZzzStats.ELEMENT_DMG, value: 0, fromStat: { stat: 'impact', above: 170, per: mindscape >= 2 ? 0.6 : 0.5, max: mindscape >= 2 ? 60 : 50 } },
      ],
      confidence: 'sourced',
    },
    {
      id: 'lighter-m1',
      label: 'Mindscape 1: the enemy\'s Fire and Ice RES -10% more (Collapse); his finishing move DMG +30%',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Collapse' },
      resIgnore: () => 10,
      skills: () => ({ 'BasicAttackLFormThunderingFist:15': 30 }),
      confidence: 'sourced',
    },
    {
      id: 'lighter-m2',
      label: 'Mindscape 2: the enemy\'s stun multiplier +25% (Collapse)',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Collapse' },
      stunBonus: () => 25,
      confidence: 'sourced',
    },
  ],
  // Lucia (her squad buffs count for her too)
  '1451': [
    {
      id: 'lucia-wellspring',
      label: 'Ether Veil: Wellspring, Max HP +5% (not when a teammate gives it)',
      toggle: { kind: 'switch', label: 'Ether Veil: Wellspring' },
      startWith: (squadmates) => !squadmates.some((mate) => ['1341', '1051'].includes(mate.id)),
      stats: () => [{ stat: ZzzStats.HP_P, value: 5 }],
      confidence: 'sourced',
    },
    {
      id: 'lucia-harmony',
      label: 'EX Special: her Harmony hits add 70% of her HP as DMG (skill level 12)',
      flatHp: ({ levels }) => Object.fromEntries(LUCIA_HARMONY_HITS.map((key) => [key, 34 + 3 * levels.special])),
      confidence: 'sourced',
    },
    {
      id: 'lucia-m2-harmony',
      label: 'Mindscape 2: Harmony hits DMG +15% in an Ether Veil',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Ether Veil' },
      skills: () => Object.fromEntries(LUCIA_HARMONY_HITS.map((key) => [key, 15])),
      confidence: 'sourced',
    },
    {
      id: 'lucia-m6-harmony',
      label: 'Mindscape 6: Harmony hits CRIT Rate +100% and CRIT DMG +30% in an Ether Veil',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'Ether Veil' },
      kindCritRate: () => Object.fromEntries(LUCIA_HARMONY_HITS.map((key) => [key, 100])),
      kindCritDmg: () => Object.fromEntries(LUCIA_HARMONY_HITS.map((key) => [key, 30])),
      confidence: 'sourced',
    },
    {
      id: 'lucia-core',
      label: 'Core Skill: Dreamer\'s Nursery Rhyme, DMG +20%',
      toggle: { kind: 'switch', label: 'Dreamer\'s Nursery Rhyme' },
      stats: ({ core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [10, 11.7, 13.3, 15, 16.7, 18.3, 20][core] }],
      confidence: 'sourced',
    },
    {
      id: 'lucia-ability',
      byAbility: true,
      label: 'Additional Ability: CRIT DMG +30% with Darkbreaker, with a Rupture or Stun agent in the squad',
      toggle: { kind: 'switch', label: 'Darkbreaker, squad qualifies' },
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 30 }],
      confidence: 'sourced',
    },
    {
      id: 'lucia-m1',
      label: 'Mindscape 1: RES ignore 18% with Dreamer\'s Nursery Rhyme',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Dreamer\'s Nursery Rhyme' },
      resIgnore: () => 18,
      confidence: 'sourced',
    },
  ],
  // Lycaon
  '1141': [
    {
      id: 'lycaon-core',
      label: 'Core Skill: the enemy\'s Ice RES -25% after his EX Special or Assist Follow-Up hits',
      toggle: { kind: 'switch', label: 'After his EX Special or Follow-Up' },
      resIgnore: () => 25,
      confidence: 'sourced',
    },
    {
      id: 'lycaon-ability',
      byAbility: true,
      label: 'Additional Ability: the stunned enemy\'s stun multiplier +35%, with another Ice, Victoria Housekeeping or Anomaly agent',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stunBonus: () => 35,
      confidence: 'sourced',
    },
    {
      id: 'lycaon-m6',
      label: 'Mindscape 6: DMG +10% per charged hit (up to 5)',
      minMindscape: 6,
      toggle: { kind: 'stacks', label: 'Charged hits', max: 5 },
      stats: ({ setting }) => [{ stat: ZzzStats.ELEMENT_DMG, value: 10 * Number(setting) }],
      confidence: 'sourced',
    },
  ],
  // Manato (his Sheer Force from HP is in data/enkaGameData.ts)
  '1441': [
    {
      id: 'manato-core-strikes',
      label: 'Core Skill: Blazing Wind Misty Slash and Assist Follow-Up CRIT DMG +50% while spending HP',
      toggle: { kind: 'switch', label: 'Spending HP' },
      kindCritDmg: ({ core }) => ({
        BasicAttackBlazingWindMistySlash: [25, 29.2, 33.3, 37.5, 41.7, 45.8, 50][core],
        assistFollowUp: [25, 29.2, 33.3, 37.5, 41.7, 45.8, 50][core],
      }),
      confidence: 'sourced',
    },
    {
      id: 'manato-core-molten-edge',
      label: 'Core Skill: Molten Edge, CRIT Rate +10% and Fire DMG +20%',
      toggle: { kind: 'switch', label: 'Molten Edge' },
      stats: ({ core }) => [{ stat: ZzzStats.CRIT_RATE, value: 10 }, { stat: ZzzStats.ELEMENT_DMG, value: [10, 11.7, 13.3, 15, 16.7, 18.3, 20][core] }],
      confidence: 'sourced',
    },
    {
      id: 'manato-m2',
      label: 'Mindscape 2: Fire RES ignore 8% with Molten Edge',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Molten Edge' },
      resIgnore: () => 8,
      confidence: 'sourced',
    },
    {
      id: 'manato-m4',
      label: 'Mindscape 4: HP +8%',
      minMindscape: 4,
      stats: () => [{ stat: ZzzStats.HP_P, value: 8 }],
      confidence: 'sourced',
    },
  ],
  // Nekomata
  '1021': [
    {
      id: 'nekomata-core',
      label: 'Core Skill: DMG +60% after a Dodge Counter or Quick Assist hits',
      toggle: { kind: 'switch', label: 'After a Dodge Counter or Quick Assist' },
      stats: ({ core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [30, 35, 40, 45, 50, 55, 60][core] }],
      confidence: 'sourced',
    },
    {
      id: 'nekomata-ability',
      byAbility: true,
      label: 'Additional Ability: EX Special and Dodge Counter DMG +35% per Assault inflicted (up to 2), with another Support, Physical or Cunning Hares agent',
      toggle: { kind: 'stacks', label: 'Assaults inflicted', max: 2 },
      kinds: ({ setting }) => ({ exSpecial: 35 * Number(setting), dodgeCounter: 35 * Number(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'nekomata-m1',
      label: 'Mindscape 1: Physical RES ignore 16% attacking from behind',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'From behind' },
      resIgnore: () => 16,
      confidence: 'sourced',
    },
    {
      id: 'nekomata-m4',
      label: 'Mindscape 4: CRIT Rate +7% per EX Special used (up to 2)',
      minMindscape: 4,
      toggle: { kind: 'stacks', label: 'EX Specials used', max: 2 },
      stats: ({ setting }) => [{ stat: ZzzStats.CRIT_RATE, value: 7 * Number(setting) }],
      confidence: 'sourced',
    },
    {
      id: 'nekomata-m6',
      label: 'Mindscape 6: CRIT DMG +18% per Chain Attack or Ultimate used (up to 3)',
      minMindscape: 6,
      toggle: { kind: 'stacks', label: 'Chain Attacks or Ultimates', max: 3 },
      stats: ({ setting }) => [{ stat: ZzzStats.CRIT_DMG, value: 18 * Number(setting) }],
      confidence: 'sourced',
    },
  ],
  // Piper
  // Seth's own Shield of Firm Resolve; the squad's is in team/buffs.ts
  '1271': [
    {
      id: 'seth-core',
      label: 'Core Skill: Anomaly Proficiency +100 with his own shield',
      toggle: { kind: 'switch', label: 'Shielded' },
      stats: ({ core }) => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: [50, 62, 75, 85, 90, 95, 100][core] }],
      confidence: 'sourced',
    },
  ],
  '1281': [
    {
      id: 'piper-ability',
      byAbility: true,
      label: 'Additional Ability: squad DMG +18% at 20 Power, with another Anomaly, Physical or Sons of Calydon member',
      toggle: { kind: 'switch', label: '20 Power, squad qualifies' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 18 }],
      confidence: 'sourced',
    },
    {
      id: 'piper-m2',
      label: 'Mindscape 2: One Trillion Tons, Really Heavy and Ultimate DMG +10%, +1% per Power (up to 20, 30 at Mindscape 1)',
      minMindscape: 2,
      toggle: { kind: 'stacks', label: 'Power', max: 30 },
      skills: ({ setting, mindscape }) => {
        const value = 10 + Math.min(Number(setting), mindscape >= 1 ? 30 : 20)
        return { SpecialAttackOneTrillionTons: value, EXSpecialAttackReallyHeavy: value, UltimateHoldOnTight: value }
      },
      confidence: 'sourced',
    },
  ],
  // Qingyi
  '1251': [
    {
      id: 'qingyi-flash-connect',
      label: 'Enchanted Moonlit Blossoms DMG +1% per Flash Connect Voltage spent (up to 25)',
      toggle: { kind: 'stacks', label: 'Voltage spent', max: 25 },
      skills: ({ setting }) => ({ BasicAttackEnchantedMoonlitBlossoms: Number(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'qingyi-core',
      label: 'Core Skill: Subjugation, the enemy\'s stun multiplier +4% per stack (up to 20; x1.35 at Mindscape 2); her Chain Attack DMG +3% per stack',
      toggle: { kind: 'stacks', label: 'Subjugation', max: 20 },
      stunBonus: ({ setting, mindscape, core }) => [2, 2.4, 2.7, 3, 3.4, 3.7, 4][core] * Number(setting) * (mindscape >= 2 ? 1.35 : 1),
      skills: ({ setting }) => ({ 'ChainAttackTranquilSerenade:0': 3 * Number(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'qingyi-ability',
      byAbility: true,
      label: 'Additional Ability: ATK +6 per Impact above 120 (up to 600)',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: () => [{ stat: ZzzStats.ATK, value: 0, fromStat: { stat: 'impact', above: 120, per: 6, max: 600 } }],
      confidence: 'sourced',
    },
    {
      id: 'qingyi-m1',
      label: 'Mindscape 1: after spending 25 Voltage, ignores 15% of the enemy\'s DEF and CRIT Rate +20%',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Spent 25 Voltage' },
      defIgnore: () => 15,
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 20 }],
      confidence: 'sourced',
    },
    {
      id: 'qingyi-m6',
      label: 'Mindscape 6: the enemy\'s RES -20% after Moonlit Blossoms hit; Enchanted Moonlit Blossoms CRIT DMG +100%',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'Moonlit Blossoms hit' },
      resIgnore: () => 20,
      kindCritDmg: () => ({ BasicAttackEnchantedMoonlitBlossoms: 100 }),
      confidence: 'sourced',
    },
  ],
  // Roxy
  '1621': [
    {
      id: 'roxy-core-atk',
      label: 'Core Skill: ATK +5 per 0.01 Energy Regen above 1.2 (up to 960)',
      stats: (
        { core },
      ) => [{ stat: ZzzStats.ATK, value: 0, fromStat: { stat: 'energyRegen', above: 1.2, per: 500, max: [480, 560, 640, 720, 800, 880, 960][core] } }],
      confidence: 'sourced',
    },
    {
      id: 'roxy-core-contamination',
      label: 'Core Skill: Contamination, the squad\'s CRIT DMG +0.4% per 1% of her CRIT Rate (up to 40%)',
      toggle: { kind: 'switch', label: 'Contamination' },
      // A Contamination has another attribute than Wind
      startWith: (squadmates) => squadmates.some((mate) => mate.element !== 'Wind'),
      stats: ({ core }) => [{ stat: ZzzStats.CRIT_DMG, value: 0, fromStat: { stat: 'critRate', above: 0, per: 0.4, max: [22, 25, 28, 31, 34, 37, 40][core] } }],
      confidence: 'sourced',
    },
    {
      id: 'roxy-ability',
      byAbility: true,
      label: 'Additional Ability: DMG +80% (8% + 1.2% per level), and the enemy\'s stun multiplier +30%, with an Attack, Rupture or Armorer agent',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 80 }],
      stunBonus: () => 30,
      confidence: 'sourced',
    },
    {
      id: 'roxy-ability-windswept',
      byAbility: true,
      label: 'Additional Ability: direct Wind and Contamination attribute DMG +8% on a Windswept enemy',
      toggle: { kind: 'switch', label: 'Windswept' },
      directDmg: () => 8,
      confidence: 'sourced',
    },
    {
      id: 'roxy-m1',
      label: 'Mindscape 1: CRIT DMG +40%; the enemy\'s RES -15%',
      minMindscape: 1,
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 40 }],
      resIgnore: () => 15,
      confidence: 'sourced',
    },
    {
      id: 'roxy-m2',
      label: 'Mindscape 2: the enemy\'s stun multiplier +30% more',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Chill hits' },
      stunBonus: () => 30,
      confidence: 'sourced',
    },
    {
      id: 'roxy-m4',
      label: 'Mindscape 4: Ultimate DMG +20%',
      minMindscape: 4,
      kinds: () => ({ ult: 20 }),
      confidence: 'sourced',
    },
    {
      id: 'roxy-m6',
      label: 'Mindscape 6: Wind RES ignore 15%; her Giant Windstorm deals x2.5',
      minMindscape: 6,
      resIgnore: () => 15,
      hitScale: () => ({ 'EyeOfTheStorm:2': 2.5 }),
      confidence: 'sourced',
    },
  ],
  // Sunbringer (her Core Skill, Additional Ability and Mindscapes from the user's screenshots, Dec 12 2026)
  '1601': [
    {
      id: 'sunbringer-core-crit-from-crit-dmg',
      label: 'Core Skill: CRIT Rate +0.35% per 1% CRIT DMG (already in her CRIT Rate; her Sharp damage uses it with Laceration, not CRIT DMG)',
      confidence: 'sourced',
    },
    {
      id: 'sunbringer-eternal-day',
      label: 'Core Skill: Eternal Day, CRIT Rate +40% and DEF ignore 20% (from entering combat, renewed by EX Specials and Gathering Blades)',
      toggle: { kind: 'switch', label: 'Eternal Day' },
      stats: ({ core }) => [{ stat: ZzzStats.CRIT_RATE, value: [22, 25, 28, 31, 34, 37, 40][core] }],
      defIgnore: ({ core }) => [11, 12.5, 14, 15.5, 17, 18.5, 20][core],
      confidence: 'sourced',
    },
    {
      id: 'sunbringer-core-assist-follow-up',
      label: 'Core Skill: Eldreda\'s and Lindverne\'s Assist Follow-Ups DMG +20%',
      skills: () => ({ AssistFollowUpUnfalteringZeal: 20, AssistFollowUpUnwaveringDevotion: 20 }),
      confidence: 'sourced',
    },
    {
      id: 'sunbringer-emberburst',
      label:
        'Core Skill: Emberburst deals 60% of Gathering Blades, Eternal Darkness\'s Demise, Torch of Eternal Day and both Ultimates again, and 40% of Maim (more at Mindscape 2)',
      toggle: { kind: 'switch', label: 'Emberburst' },
      hitScale: (context) => sunbringerEmbermark(context.mindscape),
      confidence: 'sourced',
    },
    {
      id: 'sunbringer-ability-laceration',
      byAbility: true,
      label: 'Additional Ability: All Wishes United, Laceration DMG +25% with another Stun, Defense or Armorer agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      laceration: () => 25,
      confidence: 'sourced',
    },
    {
      id: 'sunbringer-m1',
      label: 'Mindscape 1: Fire RES ignore 15%',
      minMindscape: 1,
      resIgnore: () => 15,
      confidence: 'sourced',
    },
    // Mindscapes 4 and 6: in-game text from genshin-optimizer's pull request 3366 (MIT, read Dec 30 2026)
    {
      id: 'sunbringer-m4',
      label: 'Mindscape 4: DMG +10%',
      minMindscape: 4,
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 10 }],
      confidence: 'sourced',
    },
    {
      id: 'sunbringer-m6',
      label: 'Mindscape 6: ignores 15% of the enemy\'s DEF (and a second Emberburst after "This Wish", counted with Emberburst)',
      minMindscape: 6,
      defIgnore: () => 15,
      confidence: 'sourced',
    },
  ],
  // Robin (the user's screenshots). Her skills' multipliers aren't known yet, so she has no hits to rank by
  '1661': [
    {
      id: 'robin-rousing-aria',
      label: 'Core Skill: Rousing Aria, DMG +20% for 20s after gaining Harmonic Shield',
      toggle: { kind: 'switch', label: 'Harmonic Shield gained' },
      stats: ({ core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [10, 11.7, 13.3, 15, 16.7, 18.3, 20][core] }],
      confidence: 'confirmed',
    },
    {
      id: 'robin-seismic-chorus-hp',
      label: 'EX Special: Seismic Chorus adds 140% of her HP as DMG (skill level 12; doubled at Mindscape 6)',
      flatHp: ({ mindscape, levels }) => ({ EXSpecialAttackSeismicChorus: (44 + 8 * levels.special) * (mindscape >= 6 ? 2 : 1) }),
      confidence: 'sourced',
    },
    {
      id: 'robin-m1',
      label: 'Mindscape 1: ignores 20% of the enemy\'s DEF after spending Accent Beat',
      minMindscape: 1,
      toggle: { kind: 'switch', label: 'Accent Beat spent' },
      defIgnore: () => 20,
      confidence: 'sourced',
    },
    {
      id: 'robin-m2',
      label: 'Mindscape 2: ignores 15% of the enemy\'s RES after an Aftershock',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'After an Aftershock' },
      resIgnore: () => 15,
      confidence: 'sourced',
    },
    {
      id: 'robin-m4',
      label: 'Mindscape 4: DMG +10%',
      minMindscape: 4,
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 10 }],
      confidence: 'sourced',
    },
    {
      id: 'robin-m6',
      label: 'Mindscape 6: Seismic Chorus always CRITs',
      minMindscape: 6,
      kindCritRate: () => ({ EXSpecialAttackSeismicChorus: 100 }),
      confidence: 'sourced',
    },
  ],
  // Severian
  '1631': [
    {
      id: 'severian-core',
      label: 'Core Skill: CRIT DMG +60% and DMG +25%',
      stats: (
        { core },
      ) => [{ stat: ZzzStats.CRIT_DMG, value: [30, 35, 40, 45, 50, 55, 60][core] }, {
        stat: ZzzStats.ELEMENT_DMG,
        value: [12.5, 14.6, 16.7, 18.8, 20.8, 22.9, 25][core],
      }],
      confidence: 'sourced',
    },
    {
      id: 'severian-core-wind',
      label: 'Core Skill: DMG +30% more with another Wind agent in the squad',
      toggle: { kind: 'switch', label: 'Another Wind agent' },
      startWith: (squadmates) => squadmates.some((mate) => mate.element === 'Wind'),
      stats: ({ core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [15, 17.5, 20, 22.5, 25, 27.5, 30][core] }],
      confidence: 'sourced',
    },
    {
      id: 'severian-ability',
      byAbility: true,
      label: 'Additional Ability: ATK +8.5 per 1% of her CRIT Rate (up to 850), with a Support or Stun agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: () => [{ stat: ZzzStats.ATK, value: 0, fromStat: { stat: 'critRate', above: 0, per: 8.5, max: 850 } }],
      confidence: 'sourced',
    },
    {
      id: 'severian-m1',
      label: 'Mindscape 1: Wind RES ignore 15%',
      minMindscape: 1,
      resIgnore: () => 15,
      confidence: 'sourced',
    },
    {
      id: 'severian-m2',
      label: 'Mindscape 2: PEN Ratio +20% after a dodge into a Basic Attack',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'After a dodge Basic Attack' },
      stats: () => [{ stat: ZzzStats.PEN_RATIO, value: 20 }],
      confidence: 'sourced',
    },
    {
      id: 'severian-m4',
      label: 'Mindscape 4: ATK +10% in combat',
      minMindscape: 4,
      toggle: { kind: 'switch', label: 'In combat' },
      stats: () => [{ stat: ZzzStats.ATK_P, value: 10 }],
      confidence: 'sourced',
    },
    {
      // GO adds 350% to the multiplier (addlMult_); as a scale at skill level 12 (4,056.1% -> 4,406.1%)
      id: 'severian-m6',
      label: 'Mindscape 6: Azure Winds: Shadowhunt multiplier +350% (taken at skill level 12)',
      minMindscape: 6,
      hitScale: () => ({ BasicAttackAzureWindsShadowhunt: 4406.1 / 4056.1 }),
      confidence: 'sourced',
    },
  ],
  // Phoenix. Her Abloom hits are rotation lines (damage.ts PHOENIX_ABLOOM); Sear's anomaly CRIT for the squad counts for
  // her own anomalies only (team buffs don't carry anomaly CRIT yet). Not yet: Mindscape 4's extra Abloom and Mindscape
  // 6's Abloom DEF ignore
  '1641': [
    {
      id: 'phoenix-core-ap',
      label: 'Core Skill: Anomaly Proficiency +85',
      stats: ({ core }) => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: [43, 50, 57, 64, 71, 78, 85][core] }],
      confidence: 'sourced',
    },
    {
      id: 'phoenix-sear',
      label: 'Core Skill: Sear, anomalies can CRIT: CRIT Rate 30% + 0.7% per point of Anomaly Mastery above 155 (up to 100%), CRIT DMG 25%',
      toggle: { kind: 'switch', label: 'Sear' },
      anomalies: ({ core }) => {
        const crit = { critRate: 30, critRatePerAm: 0.7, critRateAmAbove: 155, critDmg: [12.5, 14.6, 16.7, 18.8, 20.8, 22.9, 25][core] }
        return { anomaly: crit, disorder: crit }
      },
      confidence: 'sourced',
    },
    {
      id: 'phoenix-abloom-crit',
      label: 'Basic Attack and Ultimate: their Abloom CRIT DMG +40%',
      anomalies: () => ({ abloom: { critDmg: 40 } }),
      confidence: 'sourced',
    },
    {
      id: 'phoenix-ability',
      byAbility: true,
      label: 'Additional Ability: with Sear, anomaly CRIT DMG +15% with another Anomaly or Krampus Compliance Authority agent',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      anomalies: () => ({ anomaly: { critDmg: 15 }, disorder: { critDmg: 15 } }),
      confidence: 'sourced',
    },
    {
      id: 'phoenix-m1',
      label: 'Mindscape 1: with Sear, anomaly CRIT DMG +25%',
      minMindscape: 1,
      anomalies: () => ({ anomaly: { critDmg: 25 }, disorder: { critDmg: 25 } }),
      confidence: 'sourced',
    },
    {
      id: 'phoenix-m2',
      label: 'Mindscape 2: DMG +30% with Sear',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Sear' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 30 }],
      confidence: 'sourced',
    },
    {
      id: 'phoenix-m6',
      label: 'Mindscape 6: RES ignore 15%',
      minMindscape: 6,
      resIgnore: () => 15,
      confidence: 'sourced',
    },
  ],
  // Seed
  '1461': [
    {
      id: 'seed-core-onslaught',
      byAbility: true,
      label: 'Core Skill: Onslaught, ATK +1,000 and CRIT DMG +30%',
      toggle: { kind: 'switch', label: 'Onslaught' },
      stats: (
        { core },
      ) => [{ stat: ZzzStats.ATK, value: [100, 225, 350, 475, 600, 725, 1000][core] }, {
        stat: ZzzStats.CRIT_DMG,
        value: [15, 17.5, 20, 22.5, 25, 27.5, 30][core],
      }],
      confidence: 'sourced',
    },
    {
      id: 'seed-core-besiege',
      byAbility: true,
      label: 'Core Skill: Besiege, DMG +25%',
      toggle: { kind: 'switch', label: 'Besiege' },
      stats: ({ core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [12.5, 14.5, 16.5, 18.5, 20.5, 22.5, 25][core] }],
      confidence: 'sourced',
    },
    {
      id: 'seed-ability',
      byAbility: true,
      label: 'Additional Ability: Falling Petals Basic Attacks and Ultimate DMG +30% and Electric RES ignore 25%',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      skills: () => ({
        BasicAttackFallingPetalsDownfallFirstForm: 30,
        BasicAttackFallingPetalsDownfallSecondForm: 30,
        BasicAttackFallingPetalsSlaughter: 30,
      }),
      kinds: () => ({ ult: 30 }),
      kindResIgnore: () => ({
        BasicAttackFallingPetalsDownfallFirstForm: 25,
        BasicAttackFallingPetalsDownfallSecondForm: 25,
        BasicAttackFallingPetalsSlaughter: 25,
        ult: 25,
      }),
      confidence: 'sourced',
    },
    {
      id: 'seed-m1',
      label: 'Mindscape 1: Falling Petals Downfall CRIT DMG +30%',
      minMindscape: 1,
      kindCritDmg: () => ({ BasicAttackFallingPetalsDownfallFirstForm: 30, BasicAttackFallingPetalsDownfallSecondForm: 30 }),
      confidence: 'sourced',
    },
    {
      id: 'seed-m2',
      byAbility: true,
      label: 'Mindscape 2: ignores 20% of the enemy\'s DEF with Besiege',
      minMindscape: 2,
      toggle: { kind: 'switch', label: 'Besiege' },
      defIgnore: () => 20,
      confidence: 'sourced',
    },
    {
      id: 'seed-m4',
      byAbility: true,
      label: 'Mindscape 4: Ultimate DMG +20% with Besiege',
      minMindscape: 4,
      toggle: { kind: 'switch', label: 'Besiege' },
      kinds: () => ({ ult: 20 }),
      confidence: 'sourced',
    },
    {
      id: 'seed-m6',
      label: 'Mindscape 6: CRIT DMG +50%',
      minMindscape: 6,
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 50 }],
      confidence: 'sourced',
    },
  ],
  // Soldier 11
  '1041': [
    {
      id: 'soldier11-core',
      label: 'Core Skill: Fire Suppression Basic and Dash Attack DMG +70%',
      skills: ({ core }) => ({
        BasicAttackFireSuppression: [35, 40.8, 46.6, 52.5, 58.3, 64.1, 70][core],
        DashAttackFireSuppression: [35, 40.8, 46.6, 52.5, 58.3, 64.1, 70][core],
      }),
      confidence: 'sourced',
    },
    {
      id: 'soldier11-ability',
      byAbility: true,
      label: 'Additional Ability: Fire DMG +10% (+22.5% more against a stunned enemy), with another Fire or Defense Force agent',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: ({ enemyStunned }) => [{ stat: ZzzStats.ELEMENT_DMG, value: enemyStunned ? 32.5 : 10 }],
      confidence: 'sourced',
    },
    {
      id: 'soldier11-m2',
      label: 'Mindscape 2: Basic Attack, Dash Attack and Dodge Counter DMG +3% per stack (up to 12)',
      minMindscape: 2,
      toggle: { kind: 'stacks', label: 'Stacks', max: 12 },
      kinds: ({ setting }) => ({ basic: 3 * Number(setting), dash: 3 * Number(setting), dodgeCounter: 3 * Number(setting) }),
      confidence: 'sourced',
    },
    {
      id: 'soldier11-m6',
      label: 'Mindscape 6: Fire RES ignore 25% after spending a charge',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'Charge spent' },
      resIgnore: () => 25,
      confidence: 'sourced',
    },
  ],
  // Trigger (her squad gets her other buffs from team/buffs.ts)
  '1361': [
    {
      id: 'trigger-core-stun',
      label: 'Core Skill: the enemy\'s stun multiplier +35% after her Aftershocks hit, stunned or not',
      toggle: { kind: 'switch', label: 'Aftershock hit' },
      stunAlways: ({ core }) => [20, 22.5, 25, 27.5, 30, 32.5, 35][core],
      confidence: 'sourced',
    },
    {
      id: 'trigger-m2',
      label: 'Mindscape 2: squad CRIT DMG +6% per Hunter\'s Gaze (up to 4)',
      minMindscape: 2,
      toggle: { kind: 'stacks', label: 'Hunter\'s Gaze', max: 4 },
      stats: ({ setting }) => [{ stat: ZzzStats.CRIT_DMG, value: 6 * Number(setting) }],
      confidence: 'sourced',
    },
  ],
  // Yidhari (her Sheer Force from HP is in data/enkaGameData.ts)
  '1051': [
    // It takes the Decibels of an Ultimate, and Lucia's and Zhao's give her the same 5% (team/buffs.ts)
    {
      id: 'yidhari-wellspring',
      label: 'Chain Attack skill: Max HP +5% in her own Ether Veil: Wellspring (not when a teammate gives it)',
      toggle: { kind: 'switch', label: 'Her own Wellspring' },
      // Lucia's and Zhao's is the same one (team/buffs.ts)
      startWith: (squadmates) => !squadmates.some((mate) => mate.id === '1451' || mate.id === '1341'),
      stats: () => [{ stat: ZzzStats.HP_P, value: 5 }],
      confidence: 'sourced',
    },
    {
      id: 'yidhari-charged-strike',
      label: 'Basic Attack: Crushing Strike\'s 3rd hit DMG +30% right after a charged Frostbite Embrace',
      toggle: { kind: 'switch', label: 'After a charged Frostbite Embrace' },
      skills: () => ({ 'BasicAttackCrushingStrike:3': 30 }),
      confidence: 'sourced',
    },
    {
      id: 'yidhari-core',
      label: 'Core Skill: DMG +2% per 1% of HP missing (up to 50%)',
      toggle: { kind: 'stacks', label: 'HP missing (%)', max: 50 },
      stats: ({ setting, core }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [50, 58, 66, 74, 82, 90, 100][core] / 50 * Number(setting) }],
      confidence: 'sourced',
    },
    {
      id: 'yidhari-ability',
      byAbility: true,
      label: 'Additional Ability: CRIT DMG +30% at 50% HP missing, with a Stun or Support agent in the squad',
      toggle: { kind: 'switch', label: '50% HP missing, squad qualifies' },
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 30 }],
      confidence: 'sourced',
    },
    {
      id: 'yidhari-m1',
      label: 'Mindscape 1: Basic Attack and EX Special Ice RES ignore 20%',
      minMindscape: 1,
      kindResIgnore: () => ({ basic: 20, exSpecial: 20 }),
      confidence: 'sourced',
    },
    {
      id: 'yidhari-m2',
      label: 'Mindscape 2: CRIT DMG +40%',
      minMindscape: 2,
      stats: () => [{ stat: ZzzStats.CRIT_DMG, value: 40 }],
      confidence: 'sourced',
    },
    {
      id: 'yidhari-m6',
      label: 'Mindscape 6: Sheer DMG +25% with Erudition',
      minMindscape: 6,
      toggle: { kind: 'switch', label: 'Erudition' },
      sheerDmg: () => 25,
      confidence: 'sourced',
    },
  ],
  // Zhu Yuan
  '1241': [
    {
      id: 'zhuyuan-core',
      label: 'Core Skill: Enhanced Shotshell hits DMG +40% (+40% more against a stunned enemy)',
      skills: ({ enemyStunned, core }) =>
        Object.fromEntries(
          ['BasicAttackPleaseDoNotResist:3', 'BasicAttackPleaseDoNotResist:4', 'BasicAttackPleaseDoNotResist:5', 'DashAttackOverwhelmingFirepower:1']
            .map((key) => [key, [20, 23.3, 26.6, 30, 33.3, 36.6, 40][core] * (enemyStunned ? 2 : 1)]),
        ),
      confidence: 'sourced',
    },
    {
      id: 'zhuyuan-ability',
      byAbility: true,
      label: 'Additional Ability: CRIT Rate +30% after an EX Special, Chain Attack or Ultimate, with another Support or Criminal Investigation agent',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 30 }],
      confidence: 'sourced',
    },
    {
      id: 'zhuyuan-m2',
      label: 'Mindscape 2: Enhanced Shotshell DMG +10% per Shotshell hit (up to 5)',
      minMindscape: 2,
      toggle: { kind: 'stacks', label: 'Shotshell hits', max: 5 },
      skills: ({ setting }) =>
        Object.fromEntries(
          ['BasicAttackPleaseDoNotResist:3', 'BasicAttackPleaseDoNotResist:4', 'BasicAttackPleaseDoNotResist:5', 'DashAttackOverwhelmingFirepower:1']
            .map((key) => [key, 10 * Number(setting)]),
        ),
      confidence: 'sourced',
    },
    {
      id: 'zhuyuan-m4',
      label: 'Mindscape 4: Enhanced Shotshell Ether RES ignore 25%',
      minMindscape: 4,
      kindResIgnore: () =>
        Object.fromEntries(
          ['BasicAttackPleaseDoNotResist:3', 'BasicAttackPleaseDoNotResist:4', 'BasicAttackPleaseDoNotResist:5', 'DashAttackOverwhelmingFirepower:1']
            .map((key) => [key, 25]),
        ),
      confidence: 'sourced',
    },
  ],
  // Zhao (her squad buffs are in team/buffs.ts)
  '1341': [{
    id: 'zhao-charge',
    label: 'Basic Attack: her Basic Attacks, Chain Attack and Assist Follow-Up add 24% of her HP as DMG per second charged (up to 5; x1.4 at Mindscape 6)',
    toggle: { kind: 'stacks', label: 'Seconds charged', max: 5 },
    flatHp: ({ setting, mindscape, levels }) => {
      const share = (12 + levels.basic) * Number(setting) * (mindscape >= 6 ? 1.4 : 1)
      return { basic: share, chain: share, assistFollowUp: share }
    },
    confidence: 'sourced',
  }, {
    id: 'zhao-core-crit',
    label: 'Core Skill: CRIT Rate +1.4% per 1,000 of her HP (x1.25 at Mindscape 6)',
    stats: (
      { mindscape, core },
    ) => [{
      stat: ZzzStats.CRIT_RATE,
      value: 0,
      fromStat: { stat: 'hp', above: 0, per: [0.0008, 0.0009, 0.001, 0.0011, 0.0012, 0.0013, 0.0014][core] * (mindscape >= 6 ? 1.25 : 1), max: 100 },
    }],
    confidence: 'sourced',
  }, {
    id: 'zhao-wellspring-atk',
    label: 'Core Skill: ATK +1,000 after she opens Ether Veil: Wellspring',
    toggle: { kind: 'switch', label: 'Ether Veil: Wellspring' },
    stats: ({ core }) => [{ stat: ZzzStats.ATK, value: [100, 250, 400, 550, 700, 850, 1000][core] }],
    confidence: 'sourced',
  }, {
    id: 'zhao-wellspring',
    label: 'Ether Veil: Wellspring, Max HP +5% (not when a teammate gives it)',
    toggle: { kind: 'switch', label: 'Ether Veil: Wellspring' },
    startWith: (squadmates) => !squadmates.some((mate) => ['1451', '1051'].includes(mate.id)),
    stats: () => [{ stat: ZzzStats.HP_P, value: 5 }],
    confidence: 'sourced',
  }, {
    id: 'zhao-ability',
    byAbility: true,
    label: 'Additional Ability: DMG +10% in an Ether Veil, +1% per 400 of her HP above 15,000 (up to 40%), with another Attack, Anomaly or Support agent',
    toggle: { kind: 'switch', label: 'In an Ether Veil, squad qualifies' },
    stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 10, fromStat: { stat: 'hp', above: 15000, per: 1 / 400, max: 40 } }],
    confidence: 'sourced',
  }],
  // Claret
  '1611': [
    {
      id: 'claret-core-crit-from-crit-dmg',
      label: 'Core Skill: CRIT Rate +0.35% per 1% CRIT DMG (already in her CRIT Rate; her Sharp damage uses it with Laceration, not CRIT DMG)',
      confidence: 'sourced',
    },
    {
      id: 'claret-ability-laceration',
      byAbility: true,
      label: 'Additional Ability: Laceration DMG +25% with Remnant Edge, with another Stun, Armorer or Electric agent in the squad',
      toggle: { kind: 'switch', label: 'Squad qualifies' },
      laceration: () => 25,
      confidence: 'sourced',
    },
    {
      id: 'claret-core-crit',
      label: 'Core Skill: CRIT Rate +30% with Crimson Inscription',
      toggle: { kind: 'switch', label: 'Crimson Inscription' },
      stats: ({ core }) => [{ stat: ZzzStats.CRIT_RATE, value: [15, 17.5, 20, 22.5, 25, 27.5, 30][core] }],
      confidence: 'sourced',
    },
    {
      id: 'claret-core-basic',
      label: 'Core Skill: Basic Attack DMG +15% after a Perfect Dodge',
      toggle: { kind: 'switch', label: 'After a Perfect Dodge' },
      kinds: () => ({ basic: 15 }),
      confidence: 'sourced',
    },
  ],
  // What these six give the squad reaches them too (team/buffs.ts): the text says "all units", "all squad members" or lowers the
  // enemy's stats. Nicole
  '1031': [
    {
      id: 'nicole-core',
      label: 'Core Skill: the enemy\'s DEF -40% after her enhanced bullets or Energy Field hit',
      toggle: { kind: 'switch', label: 'Enemy hit by her field' },
      defIgnore: ({ core }) => [20, 25, 30, 34, 36, 38, 40][core],
      confidence: 'sourced',
    },
    {
      id: 'nicole-ability',
      byAbility: true,
      label: 'Additional Ability: Ether DMG +25% against that enemy, with another Ether agent or Cunning Hares member',
      toggle: { kind: 'switch', label: 'Hit by her field, squad qualifies' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 25 }],
      confidence: 'sourced',
    },
  ],
  // Soukaku
  '1131': [
    {
      id: 'soukaku-fly-the-flag',
      label: 'Core Skill: Fly the Flag, ATK +20% of her initial ATK (up to 500), doubled after consuming Vortex',
      toggle: { kind: 'stacks', label: 'Vortex consumed (0 or 1)', max: 1 },
      stats: ({ core, setting }) => {
        const times = Number(setting) >= 1 ? 2 : 1
        const per = [0.1, 0.125, 0.15, 0.17, 0.18, 0.19, 0.2][core] * times
        return [{ stat: ZzzStats.ATK, value: 0, fromStat: { stat: 'atk', above: 0, per, max: 500 * times } }]
      },
      confidence: 'sourced',
    },
    {
      id: 'soukaku-ability',
      byAbility: true,
      label: 'Additional Ability: Ice DMG +20% after consuming Vortex, with another Ice agent or Section 6 member',
      toggle: { kind: 'switch', label: 'Vortex consumed, squad qualifies' },
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 20 }],
      confidence: 'sourced',
    },
  ],
  // Yuzuha
  '1411': [
    {
      id: 'yuzuha-tanuki-wish',
      label: 'Core Skill: Tanuki Wish, ATK +40% of her initial ATK (up to 1,200) and DMG +15% (+30% at Mindscape 2)',
      toggle: { kind: 'switch', label: 'Tanuki Wish' },
      stats: ({ core, mindscape }) => [
        { stat: ZzzStats.ATK, value: 0, fromStat: { stat: 'atk', above: 0, per: 0.4, max: [600, 700, 800, 900, 1000, 1100, 1200][core] } },
        { stat: ZzzStats.ELEMENT_DMG, value: mindscape >= 2 ? 30 : 15 },
      ],
      confidence: 'sourced',
    },
    {
      id: 'yuzuha-ability',
      byAbility: true,
      label:
        'Additional Ability: anomalies and Disorder +0.2% per point of her Anomaly Mastery above 100 (up to 20%, x1.3 at Mindscape 1), with another Anomaly agent or Spook Shack member',
      toggle: { kind: 'switch', label: 'Tanuki Wish, squad qualifies' },
      anomalies: ({ mindscape }) => {
        const more = mindscape >= 1 ? 1.3 : 1
        const buff = { buffPerAm: 0.2 * more, buffAmAbove: 100, buffAmMax: 20 * more }
        return { anomaly: buff, disorder: buff }
      },
      confidence: 'sourced',
    },
  ],
  // Pan Yinhu. His Meridian Flow is for the next agent only
  '1421': [
    {
      id: 'panyinhu-ability',
      byAbility: true,
      label: 'Additional Ability: the enemy takes 20% more DMG with Depleted Qi (+10% at Mindscape 1), with another Rupture or Yunkui Summit agent',
      toggle: { kind: 'switch', label: 'Depleted Qi, squad qualifies' },
      dmgTaken: ({ mindscape }) => (mindscape >= 1 ? 30 : 20),
      confidence: 'sourced',
    },
  ],
  // Rina. Her PEN Ratio buff is for the others
  '1211': [{
    id: 'rina-ability',
    byAbility: true,
    label: 'Additional Ability: Shock lasts 3s longer (3 more ticks of 125%, also in Disorder), with another Electric or Victoria Housekeeping agent',
    toggle: { kind: 'switch', label: 'Squad qualifies' },
    anomalies: () => ({ shock: { add: RINA_SHOCK_TICKS }, disorder: { add: RINA_SHOCK_TICKS } }),
    confidence: 'sourced',
  }, {
    id: 'rina-ability-electric',
    byAbility: true,
    label: 'Additional Ability: Electric DMG +10% while an enemy is Shocked',
    toggle: { kind: 'switch', label: 'Shocked enemy, squad qualifies' },
    stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 10 }],
    confidence: 'sourced',
  }, {
    id: 'rina-m2',
    label: 'Mindscape 2: DMG +15% for 12s after Rina takes the field',
    minMindscape: 2,
    toggle: { kind: 'switch', label: 'Just took the field' },
    stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 15 }],
    confidence: 'sourced',
  }],
}

export type ZzzAppliedEffect = { effect: ZzzCombatEffect, setting: boolean | number, counted: boolean, reason?: string }

// Each agent's kit with the Mindscapes in damage/mindscapes.ts and Awakened Potential in damage/potentialEffects.ts
export const KIT_EFFECTS: Record<string, ZzzCombatEffect[]> = Object.fromEntries(
  [...new Set([CORE_KIT_EFFECTS, MINDSCAPE_EFFECTS, POTENTIAL_EFFECTS].flatMap(Object.keys))].map((id) => [
    id,
    [...(CORE_KIT_EFFECTS[id] ?? []), ...(MINDSCAPE_EFFECTS[id] ?? []), ...(POTENTIAL_EFFECTS[id] ?? [])],
  ]),
)

export type ZzzResolvedCombat = {
  // The Awakened Potential level that counted
  potential: number,
  applied: ZzzAppliedEffect[],
  // Stat bonuses as effects for computeStats (ComputeInput.teamEffects)
  statEffects: StatEffect[],
  kindBonus: KindBonus,
  skillBonus: Record<string, number>,
  // Sharp damage: extra Laceration DMG
  lacerationBonus: number,
  // Aftershock hits only: CRIT DMG as a fraction of CRIT DMG, DEF ignore in percent
  aftershockCritDmg: number,
  aftershockDefIgnore: number,
  anomalyBonus: AnomalyBonuses,
  // RES and DEF ignore for every hit, Sheer and Sharp DMG Bonus, in percent
  resIgnore: number,
  defIgnore: number,
  stunBonus: number,
  stunAlways: number,
  critScale: HitScoped,
  critScaleAt?: number,
  directDmg: number,
  skillsFromStat: Record<string, BonusFromStat>,
  kindDefIgnore: HitScoped,
  kindCritDmg: HitScoped,
  kindCritRate: HitScoped,
  kindResIgnore: HitScoped,
  hitScale: HitScoped,
  flatHp: HitScoped,
  kindPenRatio: HitScoped,
  kindSheerDmg: HitScoped,
  hitAdd: HitScoped,
  extraHits: ExtraHits[],
  ownHits: OwnHit[],
  atkShareTwice?: AtkShare & { skills: string[] },
  defIgnoreFromStat?: DefIgnoreFromStat,
  dmgTaken: number,
  veilVulnerabilityCap: number,
  sheerDmg: number,
  sharpDmg: number,
  daze: DazeEffect[],
}

export function defaultEffectSetting(effect: ZzzCombatEffect): boolean | number {
  return effect.toggle?.kind === 'stacks' ? effect.toggle.start ?? effect.toggle.max : !effect.offByDefault
}

// The rotation with the hits the kit adds. They land on a stunned enemy as often as the line's own hits do,
// or as the hits that set them off when it has none
export function withExtraHits(rotation: Rotation, extraHits: ExtraHits[]): Rotation {
  const added = extraHits.filter(({ needs }) => needs.some((key) => (rotation.counts[key] ?? 0) > 0))
  if (added.length === 0) return rotation
  const counts = { ...rotation.counts }
  const stunned = { ...rotation.stunned }
  const total = (keys: string[], of: (key: string) => number) => keys.reduce((sum, key) => sum + of(key), 0)
  for (const { key, count: times, needs, each } of added) {
    const count = each ? times * total(needs, (hit) => rotation.counts[hit] ?? 0) : times
    const from = counts[key] > 0 ? [key] : needs
    const share = total(from, (hit) => stunnedCount({ counts, stunned }, hit)) / (total(from, (hit) => counts[hit] ?? 0) || 1)
    // Ye Shunguang's Mindscape 6 trades one skill for another, so a count can go down
    counts[key] = Math.max(0, (counts[key] ?? 0) + count)
    if (share > 0) stunned[key] = share * counts[key]
  }
  return { ...rotation, counts, ...(rotation.stunned ? { stunned } : {}) }
}

// The hits a kit only adds on a stunned enemy (Cissia's Mindscape 2), for a rotation with some hits on one: what the kit
// resolved for a stunned enemy has more than the usual one. They land on the stunned enemy too
export function withStunnedExtraHits(rotation: Rotation, usual: ExtraHits[], stunned: ExtraHits[]): Rotation {
  const left = usual.map((extra) => JSON.stringify(extra))
  const added = stunned.filter((extra) => {
    const index = left.indexOf(JSON.stringify(extra))
    if (index < 0) return extra.needs.some((key) => (rotation.counts[key] ?? 0) > 0)
    left.splice(index, 1)
    return false
  })
  const marked = { ...rotation.stunned }
  for (const { key, count } of added) marked[key] = stunnedCount(rotation, key) + count
  return added.length > 0 ? { ...withExtraHits(rotation, added), stunned: marked } : rotation
}

// The gear the rotation is worked out with: the W-Engine picked for the search and the sets the set filter picks
// (damage/gearEffects.ts)
export type ZzzCombatGear = {
  wEngineId?: string,
  refinement: number,
  // Set ids with the pieces counted (4 for the 4-piece filter, 2 for the 2-piece one)
  sets: { setId: string, pieces: 2 | 4 }[],
  // The agent's, for effects that need a specialty or attribute
  specialty: string,
  element: string,
}

// Each source's effects, with the prefix that keeps their settings apart
function effectSources(agentId: string, gear: ZzzCombatGear | undefined): { effect: ZzzCombatEffect, source: string }[] {
  const kit = [...(KIT_EFFECTS[agentId] ?? []), ...(DAZE_KIT_EFFECTS[agentId] ?? [])].map((effect) => ({ effect, source: 'Kit' }))
  if (!gear) return kit
  const engine = gear.wEngineId
    ? [...(W_ENGINE_EFFECTS[gear.wEngineId]?.(gear.refinement) ?? []), ...(DAZE_W_ENGINE_EFFECTS[gear.wEngineId]?.(gear.refinement) ?? [])]
    : []
  const sets = gear.sets.flatMap(({ setId, pieces }) =>
    [...(SET_EFFECTS[setId] ?? []), ...(DAZE_SET_EFFECTS[setId] ?? [])].filter((entry) => entry.pieces <= pieces).flatMap((entry) => entry.effects)
  )
  return [
    ...kit,
    ...engine.map((effect) => ({ effect, source: 'W-Engine' })),
    ...sets.map((effect) => ({ effect, source: 'Disc set' })),
  ]
}

function addScoped(into: HitScoped, from: HitScoped | undefined) {
  for (const [key, value] of Object.entries(from ?? {})) into[key] = (into[key] ?? 0) + value
}

export function resolveZzzCombat(
  agentId: string,
  mindscape: number,
  settings: Record<string, boolean | number>,
  gear?: ZzzCombatGear,
  enemyStunned = false,
  squadmates: SquadAgent[] = [],
  levels: SkillLevels = TOP_SKILL_LEVELS,
  // Awakened Potential level (data/awakenedPotential.ts countedPotential)
  potential = 0,
): ZzzResolvedCombat {
  const resolved: ZzzResolvedCombat = {
    potential,
    applied: [],
    statEffects: [],
    kindBonus: {},
    skillBonus: {},
    lacerationBonus: 0,
    aftershockCritDmg: 0,
    aftershockDefIgnore: 0,
    anomalyBonus: {},
    resIgnore: 0,
    defIgnore: 0,
    stunBonus: 0,
    stunAlways: 0,
    critScale: {},
    directDmg: 0,
    skillsFromStat: {},
    kindDefIgnore: {},
    kindCritDmg: {},
    kindCritRate: {},
    kindResIgnore: {},
    hitScale: {},
    flatHp: {},
    kindPenRatio: {},
    kindSheerDmg: {},
    hitAdd: {},
    extraHits: [],
    ownHits: [],
    dmgTaken: 0,
    veilVulnerabilityCap: 0,
    sheerDmg: 0,
    sharpDmg: 0,
    daze: [],
  }
  const sources = effectSources(agentId, gear)
  const settingOf = (effect: ZzzCombatEffect): boolean | number => {
    const followed = effect.follows && sources.find((other) => other.effect.id === effect.follows)
    if (followed) return settingOf(followed.effect)
    const own = settings[effect.id]
    if (own !== undefined) return own
    const usual = defaultEffectSetting(effect)
    if (effect.onWithAgentOf && gear && ![gear.element, ...squadmates.map((mate) => mate.element)].includes(effect.onWithAgentOf)) return false
    if (squadmates.length === 0) return usual
    if (effect.byAbility && !abilityMet(agentId, squadmates)) return effect.toggle?.kind === 'stacks' ? 0 : false
    return effect.startWith ? effect.startWith(squadmates) : usual
  }
  for (const { effect, source } of sources) {
    const setting = settingOf(effect)
    if ((effect.minMindscape ?? 0) > mindscape) {
      resolved.applied.push({ effect, setting, counted: false, reason: `Needs Mindscape ${effect.minMindscape}` })
      continue
    }
    if ((effect.minPotential ?? 0) > potential) {
      resolved.applied.push({ effect, setting, counted: false, reason: `Needs Awakened Potential ${effect.minPotential}` })
      continue
    }
    // Not listed at all: Awakened Potential replaces it
    if (effect.maxPotential !== undefined && potential > effect.maxPotential) continue
    if (effect.wearer && effect.wearer.id !== agentId) {
      resolved.applied.push({ effect, setting, counted: false, reason: `Only for ${effect.wearer.name}` })
      continue
    }
    if (effect.specialty && gear && effect.specialty !== gear.specialty) {
      resolved.applied.push({ effect, setting, counted: false, reason: `Only for ${effect.specialty} agents` })
      continue
    }
    if (effect.element && gear && effect.element !== gear.element) {
      resolved.applied.push({ effect, setting, counted: false, reason: `Only for ${effect.element} agents` })
      continue
    }
    if (effect.needs && !effect.needs.agents.includes(agentId)) {
      resolved.applied.push({ effect, setting, counted: false, reason: `Only for ${effect.needs.label}` })
      continue
    }
    if (effect.needsAbloom && gear && !anomalyHits(agentId, gear.element).some((hit) => hit.kind === 'abloom')) {
      resolved.applied.push({ effect, setting, counted: false, reason: 'Only for agents who trigger Abloom' })
      continue
    }
    const counted = setting !== false && setting !== 0
    resolved.applied.push({ effect, setting, counted, reason: counted ? undefined : 'Turned off' })
    if (!counted) continue
    const context = { mindscape, potential, setting, enemyStunned, levels, core: levels.core }
    for (const { stat, value, fromStat } of effect.stats?.(context) ?? []) {
      resolved.statEffects.push({ stat, value, ...(fromStat ? { fromStat } : {}), source: `${source}: ${effect.label}`, confidence: effect.confidence })
    }
    for (const [kind, value] of Object.entries(effect.kinds?.(context) ?? {}) as [keyof KindBonus, number][]) {
      resolved.kindBonus[kind] = (resolved.kindBonus[kind] ?? 0) + value
    }
    resolved.lacerationBonus += effect.laceration?.(context) ?? 0
    resolved.aftershockCritDmg += effect.aftershockCritDmg?.(context) ?? 0
    resolved.aftershockDefIgnore += effect.aftershockDefIgnore ?? 0
    addAnomalyBonuses(resolved.anomalyBonus, effect.anomalies?.(context) ?? {})
    resolved.resIgnore += effect.resIgnore?.(context) ?? 0
    resolved.defIgnore += effect.defIgnore?.(context) ?? 0
    resolved.stunBonus += effect.stunBonus?.(context) ?? 0
    resolved.stunAlways += effect.stunAlways?.(context) ?? 0
    if (effect.critScale) {
      addScoped(resolved.critScale, effect.critScale.hits)
      resolved.critScaleAt = effect.critScale.atLeast
    }
    resolved.directDmg += effect.directDmg?.(context) ?? 0
    Object.assign(resolved.skillsFromStat, effect.skillsFromStat)
    addScoped(resolved.kindDefIgnore, effect.kindDefIgnore?.(context))
    addScoped(resolved.kindCritDmg, effect.kindCritDmg?.(context))
    addScoped(resolved.kindCritRate, effect.kindCritRate?.(context))
    addScoped(resolved.kindResIgnore, effect.kindResIgnore?.(context))
    addScoped(resolved.hitScale, effect.hitScale?.(context))
    addScoped(resolved.flatHp, effect.flatHp?.(context))
    addScoped(resolved.kindPenRatio, effect.kindPenRatio?.(context))
    addScoped(resolved.kindSheerDmg, effect.kindSheerDmg?.(context))
    addScoped(resolved.hitAdd, effect.hitAdd?.(context))
    resolved.extraHits.push(...[effect.extraHits?.(context) ?? []].flat().filter(({ count }) => count !== 0))
    if (effect.ownHits) resolved.ownHits.push(effect.ownHits(context))
    if (effect.atkShareTwice) resolved.atkShareTwice = effect.atkShareTwice(context)
    resolved.defIgnoreFromStat = effect.defIgnoreFromStat?.(context) ?? resolved.defIgnoreFromStat
    resolved.dmgTaken += effect.dmgTaken?.(context) ?? 0
    resolved.veilVulnerabilityCap = Math.max(resolved.veilVulnerabilityCap, effect.veilVulnerabilityCap?.(context) ?? 0)
    resolved.sheerDmg += effect.sheerDmg?.(context) ?? 0
    resolved.sharpDmg += effect.sharpDmg?.(context) ?? 0
    if (effect.daze) resolved.daze.push(effect.daze(context))
    for (const [skill, value] of Object.entries(effect.skills?.(context) ?? {})) {
      resolved.skillBonus[skill] = (resolved.skillBonus[skill] ?? 0) + value
    }
  }
  return resolved
}
