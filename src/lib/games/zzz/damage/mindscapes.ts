import type { ZzzCombatEffect } from 'lib/games/zzz/damage/combatEffects'
import { ZzzStats } from 'lib/games/zzz/types'

// Mindscape damage effects the kits in combatEffects.ts lacked, found by comparing every agent's in-game text and stat data with ours
// (Dec 30 2026; genshin-optimizer libs/zzz/dm-localization char_<Name>_gen.json and libs/zzz/stats, MIT). They are joined to
// KIT_EFFECTS there. What the squad gets from them is in team/mindscapeBuffs.ts. NOT_MODELLED below says what is still left out:
// shared/completeness.test.ts wants every Mindscape 1, 2, 4 and 6 in one of the two

type Effect = Omit<ZzzCombatEffect, 'id' | 'label' | 'minMindscape' | 'confidence'>

const at = (agent: string, mindscape: number, label: string, effect: Effect, suffix = 'more'): ZzzCombatEffect => ({
  id: `${agent}-m${mindscape}-${suffix}`,
  label: `Mindscape ${mindscape}: ${label}`,
  minMindscape: mindscape,
  confidence: 'sourced',
  ...effect,
})
const sw = (label: string) => ({ kind: 'switch' as const, label })
const stacks = (label: string, max: number, start?: number) => ({ kind: 'stacks' as const, label, max, ...(start === undefined ? {} : { start }) })

export const MINDSCAPE_EFFECTS: Record<string, ZzzCombatEffect[]> = {
  '1051': [
    at('yidhari', 4, 'Max HP +5% in her Ether Veil', { toggle: sw('Ether Veil: Wellspring'), stats: () => [{ stat: ZzzStats.HP_P, value: 5 }] }),
  ],
  '1371': [
    at('yixuan', 2, 'EX Special and Ultimate ignore 15% Ether RES', { kindResIgnore: () => ({ exSpecial: 15, ult: 15 }) }),
    at('yixuan', 4, 'Cloud-Shaper and Ashen Ink Becomes Shadows DMG +30% per Tranquility (one per Ultimate, up to 2)', {
      toggle: stacks('Tranquility', 2, 1),
      skills: ({ setting }) => ({ EXSpecialAttackCloudShaper: 30 * Number(setting), EXSpecialAttackAshenInkBecomesShadows: 30 * Number(setting) }),
    }),
    at('yixuan', 6, 'Sheer DMG +20% in Meditation', { toggle: sw('Meditation'), sheerDmg: () => 20 }),
  ],
  '1071': [at('caesar', 1, 'the enemy\'s RES -15% near the shield', { toggle: sw('Shielded'), resIgnore: () => 15 })],
  '1211': [
    at('rina', 2, 'DMG +15% on taking the field', { toggle: sw('Just took the field'), stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 15 }] }),
    at('rina', 6, 'Electric DMG +15% after her EX Special, Chain Attack or Ultimate', {
      toggle: sw('After her EX Special'),
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 15 }],
    }),
  ],
  '1131': [at('soukaku', 4, 'the enemy\'s Ice RES -10% after Fly the Flag', { toggle: sw('Hit by Fly the Flag'), resIgnore: () => 10 })],
  '1221': [
    at('yanagi', 1, 'Anomaly Proficiency +80 with Clarity', { toggle: sw('Clarity'), stats: () => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: 80 }] }),
    at('yanagi', 4, 'PEN Ratio +16% against Exposed enemies', { toggle: sw('Exposed'), stats: () => [{ stat: ZzzStats.PEN_RATIO, value: 16 }] }),
    at('yanagi', 6, 'EX Special DMG +20% in Shinrabanshou', { toggle: sw('Shinrabanshou'), kinds: () => ({ exSpecial: 20 }) }),
  ],
  '1611': [
    at('claret', 1, 'Maim deals x1.3', { hitScale: () => ({ Maim: 1.3 }) }),
    at('claret', 2, 'ignores 18% Electric RES with Crimson Inscription', { toggle: sw('Crimson Inscription'), resIgnore: () => 18 }),
    at('claret', 4, 'Starforging\'s 3rd hit, Chain Attack and Ultimate DMG +20%', {
      kinds: () => ({ chain: 20, ult: 20 }),
      skills: () => ({ 'BasicAttackBloodbloomOathStarforging:2': 20 }),
    }),
  ],
  '1401': [
    at('alice', 1, 'the enemy\'s DEF -20% after her Assault', { toggle: sw('After an Assault'), defIgnore: () => 20 }),
    at('alice', 2, 'Assault and Physical Disorder DMG +15% (a multiplier of its own)', {
      anomalies: () => ({ assault: { buff: 15 }, disorder: { buff: 15 } }),
    }),
  ],
  '1331': [
    at('vivian', 2, 'Abloom x1.3 and ignores 15% RES', { anomalies: () => ({ abloom: { buff: 30, resIgnore: 15 } }) }),
    at('vivian', 4, 'Suspension, Plunge and Featherbloom always CRIT; ATK +12% after them', {
      kindCritRate: () => ({ BasicAttackFlutteringFrockSuspension: 100, EXSpecialAttackFlutteringFrockPlunge: 100, BasicAttackFeatherbloom: 100 }),
      stats: () => [{ stat: ZzzStats.ATK_P, value: 12 }],
    }),
    at('vivian', 6, 'Ether DMG +40%', { stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 40 }] }),
  ],
  // Once a second, up to 12 times, after a squadmate comes in with the Ultimate she hands them (Chain Attack: Welcome Mat, Get Lost!)
  '1481': [
    at('dialyn', 6, 'Aftertone, 480% of ATK as EX Special DMG while the squadmate she gave an Ultimate attacks: once a second, up to 12 for each Ultimate', {
      toggle: stacks('Aftertone hits', 99, 12),
      extraHits: ({ setting }) => ({ key: 'Aftertone:0', count: Number(setting), needs: ['ChainAttackWelcomeMat:0', 'EXSpecialAttackGetLost:0'] }),
    }),
  ],
  '1261': [
    at('jane', 1, 'DMG +0.1% per point of Anomaly Proficiency in Passion (up to 30%)', {
      toggle: sw('Passion'),
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 0, fromStat: { stat: 'anomalyProficiency', above: 0, per: 0.1, max: 30 } }],
    }),
    at('jane', 4, 'attribute anomaly DMG +18% after Assault or Disorder', {
      toggle: sw('After Assault or Disorder'),
      anomalies: () => ({ anomaly: { dmg: 18 } }),
    }),
    at('jane', 6, 'CRIT Rate +20% and CRIT DMG +40% in Passion', {
      toggle: sw('Passion'),
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 20 }, { stat: ZzzStats.CRIT_DMG, value: 40 }],
    }),
  ],
  '1091': [
    at('miyabi', 1, 'Shimotsuki ignores 6% DEF per Fallen Frost (up to 6)', {
      toggle: stacks('Fallen Frost', 6),
      kindDefIgnore: ({ setting }) => ({ BasicAttackShimotsuki: 6 * Number(setting) }),
    }),
    at('miyabi', 6, 'Shimotsuki DMG +30%', { skills: () => ({ BasicAttackShimotsuki: 30 }) }),
  ],
  '1301': [
    at('orphie', 2, 'ATK +20% after the Ultimate', { toggle: sw('After the Ultimate'), stats: () => [{ stat: ZzzStats.ATK_P, value: 20 }] }),
    at('orphie', 4, 'Heat Charge and Ultimate DMG +40%', { kinds: () => ({ ult: 40 }), skills: () => ({ EXSpecialAttackHeatCharge: 40 }) }),
  ],
  '1171': [
    at('burnice', 2, 'PEN Ratio +4% per Thermal Penetration (up to 5)', {
      toggle: stacks('Thermal Penetration', 5),
      stats: ({ setting }) => [{ stat: ZzzStats.PEN_RATIO, value: 4 * Number(setting) }],
    }),
    at('burnice', 6, 'Double Shot and Burn ignore 25% Fire RES', {
      kindResIgnore: () => ({ EXSpecialAttackIntenseHeatStirringMethodDoubleShot: 25 }),
      anomalies: () => ({ burn: { resIgnore: 25 } }),
    }),
  ],
  '1561': [
    at('velina', 1, 'Vortex and Windswept ignore 20% RES', { anomalies: () => ({ vortex: { resIgnore: 20 }, wind: { resIgnore: 20 } }) }),
    at('velina', 2, 'Windswept and Vortex DMG +15% more', { toggle: sw('Squad qualifies'), anomalies: () => ({ wind: { dmg: 15 }, vortex: { dmg: 15 } }) }),
    at('velina', 4, 'ATK +15% after an EX Special', { toggle: sw('After an EX Special'), stats: () => [{ stat: ZzzStats.ATK_P, value: 15 }] }),
  ],
  '1061': [
    at('corin', 2, 'the enemy\'s Physical RES -0.5% per hit (up to 20)', { toggle: stacks('Hits', 20), resIgnore: ({ setting }) => 0.5 * Number(setting) }),
    at('corin', 6, 'her EX Special\'s detonation deals 3% of ATK more per Charge (up to 40)', {
      toggle: stacks('Charge', 40, 20),
      hitAdd: ({ setting }) => ({ 'EXSpecialAttackSkirtAlert:2': 3 * Number(setting) }),
    }),
  ],
  '1081': [
    at('billy', 4, 'EX Special CRIT Rate +32% up close', { toggle: sw('Up close'), kindCritRate: () => ({ exSpecial: 32 }) }),
  ],
  '1181': [
    at('grace', 2, 'the enemy\'s Electric RES -8.5% after a grenade', { toggle: sw('Grenade hit'), resIgnore: () => 8.5 }),
    at('grace', 6, 'Special and EX Special Attacks deal x2 with full Zap', { toggle: sw('Zap spent'), hitScale: () => ({ special: 2, exSpecial: 2 }) }),
  ],
  '1431': [
    at('ye', 6, 'Return to Dust and Cleaving Heavens deal 1,500% of ATK more', {
      hitAdd: () => ({ EXSpecialAttackEnlightenedMindReturnToDust: 1500, UltimateCleavingHeavens: 1500 }),
    }),
  ],
  '1441': [
    at('manato', 1, 'Basic Attack and Assist Follow-Up DMG +20% (0.4% per 1% of HP lost)', {
      toggle: sw('Lost 50% HP in all'),
      kinds: () => ({ basic: 20, assistFollowUp: 20 }),
    }),
    at('manato', 6, 'Fire DMG +3% per Assist Follow-Up (up to 5)', {
      toggle: stacks('Follow-Ups in 8s', 5, 1),
      stats: ({ setting }) => [{ stat: ZzzStats.ELEMENT_DMG, value: 3 * Number(setting) }],
    }),
  ],
  '1341': [
    at('zhao', 2, 'ATK +20% after she recovers HP', { toggle: sw('After recovering HP'), stats: () => [{ stat: ZzzStats.ATK_P, value: 20 }] }),
    at('zhao', 4, 'Ultimate, Chain Attack and Final Verdict CRIT DMG +40%', { kindCritDmg: () => ({ ult: 40, chain: 40, BasicAttackFinalVerdict: 40 }) }),
  ],
  '1351': [
    at('pulchra', 1, 'CRIT Rate +10% against an enemy in her Binding Trap', {
      toggle: sw('Binding Trap'),
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 10 }],
    }),
    at('pulchra', 2, 'ATK +10% in Hunter\'s Gait', { toggle: sw('Hunter\'s Gait'), stats: () => [{ stat: ZzzStats.ATK_P, value: 10 }] }),
    // The Binding Trap's 30% reaches all her damage, so it moves from the Aftershocks to every hit
    at('pulchra', 6, 'Nightmare Shadow DMG +15%, and the Binding Trap\'s 30% counts for every hit', {
      toggle: sw('Binding Trap'),
      skills: () => ({ SpecialAttackRendingClawNightmareShadow: 15 }),
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 30 }],
      kinds: () => ({ aftershock: -30 }),
    }),
  ],
  '1641': [
    at('phoenix', 6, 'her Abloom ignores 40% DEF', { anomalies: () => ({ abloom: { defIgnore: 40 } }) }, 'abloom'),
  ],
  '1501': [
    at('aria', 1, 'Abloom can CRIT: CRIT Rate 25% + 0.5% per point of Anomaly Mastery above 100, CRIT DMG 25%', {
      anomalies: () => ({ abloom: { critRate: 25, critRatePerAm: 0.5, critRateAmAbove: 100, critDmg: 25 } }),
    }),
    at('aria', 2, 'ignores 16% DEF', { defIgnore: () => 16 }),
    at('aria', 2, 'ignores 8% DEF more in Moment of Delusion', { toggle: sw('Moment of Delusion'), defIgnore: () => 8 }, 'delusion'),
    at('aria', 6, 'Perfect Pitch and Ultimate DMG +40%', { kinds: () => ({ ult: 40 }), skills: () => ({ BasicAttackPerfectPitch: 40 }) }),
  ],
  '1471': [
    at('banyue', 6, 'Vidyaraja\'s Fire DMG +8% more, and Crushing Peaks deals 600% of Sheer Force more', {
      toggle: sw('Vidyaraja'),
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 8 }],
      hitAdd: () => ({ 'BasicAttackCrushingPeaks:0': 600 }),
    }),
  ],
  '1571': [
    at('norma', 1, 'the enemy\'s RES -15% after a warhead hits', { toggle: sw('Warhead hit'), resIgnore: () => 15 }),
    at('norma', 2, 'Tech Divide gives 3% more per stack', { toggle: stacks('Tech Divide stacks', 10), stunBonus: ({ setting }) => 3 * Number(setting) }),
  ],
  '1511': [
    at('nangong', 1, 'the enemy\'s RES -18% after her Basic Attack or EX Special', { toggle: sw('After her Basic or EX Special'), resIgnore: () => 18 }),
    at('nangong', 2, 'Vibrato Abloom ratio +10% more per stack', {
      toggle: stacks('Vibrato stacks', 4),
      anomalies: ({ setting }) => ({ abloom: { buff: 10 * Number(setting) } }),
    }),
    at('nangong', 2, 'Misstep gives 30% more', { toggle: sw('Misstep'), stunBonus: () => 30 }, 'misstep'),
    at('nangong', 4, 'Anomaly Proficiency +40', { stats: () => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: 40 }] }),
  ],
  '1361': [
    at('trigger', 1, 'the enemy\'s stun multiplier +20% more after her Aftershocks hit, stunned or not', {
      toggle: sw('Aftershock hit'),
      stunAlways: () => 20,
    }),
  ],
}

// Mindscape effects that change damage and are still left out, by agent and Mindscape, with why. 'none' = nothing that changes damage
// here (Energy, Daze, Anomaly Buildup, Decibels, shields, healing)
export const NOT_MODELLED: Record<string, Partial<Record<'m1' | 'm2' | 'm4' | 'm6' | 'potential' | 'kit', string>>> = {
  '1021': { m2: 'none' },
  '1031': { m1: 'her EX Special\'s DMG +16%', m2: 'none', m4: 'none' },
  '1041': { m1: 'none', m4: 'none' },
  '1061': { m4: 'none' },
  '1071': { m2: 'none', m4: 'none' },
  '1081': { m1: 'none' },
  '1101': { m1: 'none', m2: 'none', m6: 'the extra 360% hits need a count' },
  '1111': { m1: 'none', m2: 'none' },
  '1121': { m1: 'none', m2: 'the 300% counter needs a count', m6: 'none' },
  '1011': { m1: 'none', m4: 'none' },
  '1131': { m1: 'none', m2: 'none', m6: 'the stronger Frosted Banner attacks (+45%)' },
  '1151': { m1: 'none', m2: 'none', m6: 'the guard boar\'s 300% hits' },
  '1251': { m4: 'none' },
  '1271': { m1: 'none', m2: 'none', m4: 'none', m6: 'the 500% extra hit needs a count' },
  '1281': { m4: 'none', m6: 'none' },
  '1311': { m2: 'the extra Tone Clusters', m4: 'none' },
  '1411': { m4: 'her Assist Follow-Ups\' DMG +30%', m6: 'the extra 300% shells' },
  '1421': { m2: 'none', m4: 'none' },
  '1451': { m4: 'none' },
  '1541': { m4: 'none' },
  '1551': { m2: 'none', m4: 'none', m6: 'its text is still hidden in the game data' },
  '1141': { m1: 'none', m2: 'none', m4: 'none' },
  '1161': { m4: 'none', m6: 'the extra 250% hits need a count' },
  '1181': { m1: 'none', m4: 'none' },
  '1191': { m4: 'none' },
  '1201': { m1: 'none', m4: 'none' },
  '1211': { m1: 'none', m4: 'none' },
  '1221': { m2: 'Polarity Disorder at 20% and up to 50% needs the number of extra thrusts' },
  '1241': { m1: 'none', m6: 'the extra 220% shots need a count' },
  '1301': { m6: 'the lasers\' extra 250% hits need a count' },
  '1331': { m6: 'the special Abloom from 5 Guard Feathers' },
  '1351': { m4: 'none' },
  '1321': { m6: 'the extra 375% Chain Attack hits (up to 16) need a count' },
  '1371': { m2: 'Endless Talisman Suppression - Break (1,200% Sheer Force) needs a count' },
  '1381': { m1: 'the extra White Thunder hits need a count', m6: 'the 1,000% vortex needs a count' },
  '1401': { m6: 'the extra hits from Anomaly Proficiency' },
  '1361': { m4: 'the extra 200% hits need a count', m6: 'the 1,200% Armor Break Rounds need a count' },
  '1431': { m6: 'Lantern Wish\'s extra Ultimate' },
  '1501': { m4: 'none' },
  '1511': { m6: 'Vibrato: Modified\'s extra Ablooms' },
  '1561': { m6: 'the stronger second Windswept' },
  '1571': { m4: 'none', m6: 'the 200% missiles need a count' },
  '1581': {
    m1: 'the 3 special Voidflares on entering combat',
    m4: 'none',
    m6: 'the special Voidflares from her 4th Basic Attack hit',
  },
  '1601': { m4: 'the 65% more Embermark on one skill, once in 180s' },
  '1651': { m4: 'the extra Lightning Surge at 60% of Disorder, once per stun, needs a count' },
  '1611': { m6: 'the extra Maims need a count' },
  '1641': { m4: 'the extra Abloom at 600% needs a count' },
}

// What the page says is left out of an agent's damage at this Mindscape
export function leftOut(agentId: string, mindscape: number, potential = 0): string[] {
  return Object.entries(NOT_MODELLED[agentId] ?? {}).flatMap(([part, reason]) => {
    if (reason === 'none') return []
    if (part === 'kit') return [reason]
    if (part === 'potential') return potential >= 1 ? [reason] : []
    return mindscape >= Number(part.slice(1)) ? [`Mindscape ${part.slice(1)}: ${reason}`] : []
  })
}
