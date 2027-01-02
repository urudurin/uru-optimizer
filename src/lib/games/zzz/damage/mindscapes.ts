import type {
  ExtraHits,
  ZzzCombatEffect,
} from 'lib/games/zzz/damage/combatEffects'
import {
  agentHits,
  hitKey,
} from 'lib/games/zzz/damage/damage'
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

// Hits a Mindscape adds (EXTRA_SKILLS in damage.ts): as many as the setting says, or some for each of these hits in the rotation. The
// text gives them no Daze unless it says so. How many land where the text doesn't settle it is our estimate, on a toggle
const some = (key: string, count: number | boolean, needs: string[]): ExtraHits => ({ key, count: Number(count), needs, noDaze: true })
const each = (key: string, count: number, needs: string[]): ExtraHits => ({ key, count, needs, each: true, noDaze: true })
// Whatever is in the rotation, for hits something else than one skill sets off
const anyOf = (agentId: string) => agentHits(agentId).map(hitKey)

// Claret's Maim is Cleaving Gold and Iron's third hit
const CLARET_MAIM = 'SpecialAttackBloodbloomOathCleavingGoldAndIron:2'
const GEKKA_THRUST = 'EXSpecialAttackGekkaRuten:0'
const GEKKA_DOWNWARD = 'EXSpecialAttackGekkaRuten:1'
// Yanagi's extra thrusts: 15% more of the Disorder each
const yanagiThrusts = (setting: number | boolean): Pick<ZzzCombatEffect, 'extraHits' | 'anomalies'> => ({
  extraHits: () => ({ key: GEKKA_THRUST, count: Number(setting), needs: [GEKKA_DOWNWARD], each: true }),
  anomalies: () => ({ 'anomaly:polarity': { share: 0.15 * Number(setting) } }),
})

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
    at('yixuan', 6, 'Sheer DMG +20% in Meditation', { byAbility: true, toggle: sw('Meditation'), sheerDmg: () => 20 }),
    at('yixuan', 2, 'Endless Talisman Suppression - Break, 1,200% of Sheer Force after each Endless Talisman Suppression', {
      extraHits: () => each('EXSpecialAttackEndlessTalismanSuppressionBreak:0', 1, ['UltimateEndlessTalismanSuppression:0']),
    }, 'break'),
  ],
  '1211': [
    at('rina', 6, 'Electric DMG +15% after her EX Special, Chain Attack or Ultimate', {
      toggle: sw('After her EX Special'),
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 15 }],
    }),
  ],
  '1131': [
    at('soukaku', 4, 'the enemy\'s Ice RES -10% after Fly the Flag', { toggle: sw('Hit by Fly the Flag'), resIgnore: () => 10 }),
    at('soukaku', 6, 'Frosted Banner Basic and Dash Attack DMG +45%', {
      skills: () => ({ BasicAttackMakingRiceCakesFrostedBanner: 45, DashAttack5050FrostedBanner: 45 }),
    }),
  ],
  '1221': [
    at('yanagi', 1, 'Anomaly Proficiency +80 with Clarity', { toggle: sw('Clarity'), stats: () => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: 80 }] }),
    at('yanagi', 4, 'PEN Ratio +16% against Exposed enemies', { toggle: sw('Exposed'), stats: () => [{ stat: ZzzStats.PEN_RATIO, value: 16 }] }),
    at('yanagi', 6, 'EX Special DMG +20% in Shinrabanshou', { toggle: sw('Shinrabanshou'), kinds: () => ({ exSpecial: 20 }) }),
    at('yanagi', 2, 'Polarity Disorder at 20% of the Disorder instead of 15%', { anomalies: () => ({ 'anomaly:polarity': { share: 0.05 } }) }),
    at('yanagi', 2, 'extra thrusts in each EX Special, 15% more of the Disorder each (10 Energy each)', {
      toggle: stacks('Extra thrusts', 2),
      extraHits: (context) => yanagiThrusts(context.setting).extraHits!(context),
      anomalies: (context) => yanagiThrusts(context.setting).anomalies!(context),
    }, 'thrusts'),
    at('yanagi', 6, 'two more extra thrusts in each EX Special', {
      toggle: stacks('Extra thrusts past 2', 2),
      extraHits: (context) => yanagiThrusts(context.setting).extraHits!(context),
      anomalies: (context) => yanagiThrusts(context.setting).anomalies!(context),
    }, 'thrusts'),
  ],
  '1611': [
    at('claret', 1, 'Maim deals x1.3', { hitScale: () => ({ [CLARET_MAIM]: 1.3 }) }),
    at('claret', 2, 'ignores 18% Electric RES with Crimson Inscription', { toggle: sw('Crimson Inscription'), resIgnore: () => 18 }),
    at('claret', 4, 'Starforging\'s 3rd hit, Chain Attack and Ultimate DMG +20%', {
      kinds: () => ({ chain: 20, ult: 20 }),
      skills: () => ({ 'BasicAttackBloodbloomOathStarforging:2': 20 }),
    }),
    at('claret', 6, 'her Chain Attack and Ultimate each set off a Maim', {
      extraHits: () => each(CLARET_MAIM, 1, ['ChainAttackBloodbloomOathResonantBloodPact:0', 'UltimateBloodbloomOathTrialAfterTrial:0']),
    }),
  ],
  '1401': [
    at('alice', 1, 'the enemy\'s DEF -20% after her Assault', { toggle: sw('After an Assault'), defIgnore: () => 20 }),
    at('alice', 2, 'Assault and Physical Disorder DMG +15% (a multiplier of its own)', {
      anomalies: () => ({ assault: { buff: 15 }, disorder: { buff: 15 } }),
    }),
    at('alice', 6, 'follow-ups of 3,300% of Anomaly Proficiency, always a CRIT, up to 6 for each Victory State', {
      toggle: stacks('Follow-ups in the rotation', 30, 12),
      ownHits: ({ setting }) => ({
        key: 'own:alice-m6',
        label: 'Mindscape 6: Victory State follow-up',
        group: 'Mindscape',
        count: Number(setting),
        percent: { anomalyProficiency: 3300 },
        critRate: 100,
      }),
    }),
  ],
  '1331': [
    at('vivian', 2, 'Abloom x1.3 and ignores 15% RES', { anomalies: () => ({ abloom: { buff: 30, resIgnore: 15 } }) }),
    at('vivian', 4, 'Suspension, Plunge and Featherbloom always CRIT; ATK +12% after them', {
      kindCritRate: () => ({ BasicAttackFlutteringFrockSuspension: 100, EXSpecialAttackFlutteringFrockPlunge: 100, BasicAttackFeatherbloom: 100 }),
      stats: () => [{ stat: ZzzStats.ATK_P, value: 12 }],
    }),
    at('vivian', 6, 'Ether DMG +40%', { stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 40 }] }),
    // Suspension spends Guard Feathers that Featherblooms would have, so only the ones this Mindscape adds are more damage
    at('vivian', 6, 'one more Guard Feather for each Violet Requiem, each worth an Abloom', {
      toggle: stacks('More Guard Feathers', 20, 2),
      extraHits: ({ setting }) => some('anomaly:abloom:Ether', setting, ['BasicAttackFlutteringFrockSuspension:0']),
    }, 'feathers'),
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
    at('jane', 4, 'attribute anomaly DMG +18% after Assault or Disorder (a multiplier of its own)', {
      toggle: sw('After Assault or Disorder'),
      anomalies: () => ({ anomaly: { buff: 18 } }),
    }),
    at('jane', 6, 'CRIT Rate +20% and CRIT DMG +40% in Passion', {
      toggle: sw('Passion'),
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 20 }, { stat: ZzzStats.CRIT_DMG, value: 40 }],
    }),
    // The Assault's own CRIT Rate isn't counted in: it is about 100% at 375 Anomaly Proficiency
    at('jane', 6, 'a CRIT Assault sets off an attack of 1,600% of Anomaly Proficiency', {
      toggle: sw('Her Assaults CRIT'),
      ownHits: () => ({
        key: 'own:jane-m6',
        label: 'Mindscape 6: attack after a CRIT Assault',
        group: 'Mindscape',
        count: ['anomaly:assault'],
        percent: { anomalyProficiency: 1600 },
      }),
    }, 'assault'),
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
    at('orphie', 6, 'Heat Charge\'s and the Ultimate\'s laser deals 250% of ATK more every 0.5s, as EX Special and Aftershock DMG', {
      toggle: stacks('Extra laser hits', 30, 6),
      extraHits: ({ setting }) => some('EXSpecialAttackLaserExtraHit:0', setting, ['EXSpecialAttackHeatCharge:0', 'UltimateDanceWithFire:0']),
    }),
  ],
  '1171': [
    at('burnice', 2, 'PEN Ratio +4% per Thermal Penetration (up to 5)', {
      toggle: stacks('Thermal Penetration', 5),
      stats: ({ setting }) => [{ stat: ZzzStats.PEN_RATIO, value: 4 * Number(setting) }],
    }),
    at('burnice', 6, 'Double Shot, special Afterburn and Burn ignore 25% Fire RES', {
      kindResIgnore: () => ({ EXSpecialAttackIntenseHeatStirringMethodDoubleShot: 25, SpecialAfterburn: 25 }),
      // Her Abloom comes from her own Burn
      anomalies: () => ({ 'burn': { resIgnore: 25 }, 'anomaly:abloom:toss': { resIgnore: 25 } }),
    }),
    at('burnice', 6, 'Double Shot sets off a special Afterburn, 60% of ATK, every 0.5s', {
      toggle: stacks('Special Afterburns', 40, 6),
      extraHits: ({ setting }) => some('SpecialAfterburn:0', setting, ['EXSpecialAttackIntenseHeatStirringMethodDoubleShot:0']),
    }, 'afterburn'),
    at('burnice', 6, 'Double Shot\'s blast on a Burned enemy: Burn again at 1,800% of a tick, once per 20s', {
      toggle: sw('Enemy is Burned'),
      extraHits: () => some('anomaly:burn:blast', 1, ['EXSpecialAttackIntenseHeatStirringMethodDoubleShot:1']),
    }, 'blast'),
  ],
  '1561': [
    at('velina', 1, 'Vortex and Windswept ignore 20% RES', { anomalies: () => ({ vortex: { resIgnore: 20 }, wind: { resIgnore: 20 } }) }),
    at('velina', 2, 'Windswept and Vortex DMG +15% more', {
      byAbility: true,
      toggle: sw('Squad qualifies'),
      anomalies: () => ({ wind: { dmg: 15 }, vortex: { dmg: 15 } }),
    }),
    at('velina', 4, 'ATK +15% after an EX Special', { toggle: sw('After an EX Special'), stats: () => [{ stat: ZzzStats.ATK_P, value: 15 }] }),
    at('velina', 6, 'Windswept on an enemy that still has one: DMG +2.5% per second it had left (up to 40%)', {
      toggle: stacks('Seconds left', 16, 5),
      anomalies: ({ setting }) => ({ wind: { dmg: 2.5 * Number(setting) } }),
    }),
  ],
  '1061': [
    at('corin', 2, 'the enemy\'s Physical RES -0.5% per hit (up to 20)', { toggle: stacks('Hits', 20), resIgnore: ({ setting }) => 0.5 * Number(setting) }),
    at(
      'corin',
      6,
      'the chainsaw detonation of her Special, EX Special, Dodge Counter, Quick Assist and Assist Follow-Up deals 3% of ATK more per Charge (up to 40)',
      {
        toggle: stacks('Charge', 40, 20),
        hitAdd: ({ setting }) =>
          Object.fromEntries(
            ['SpecialAttackCleanSweep:2', 'EXSpecialAttackSkirtAlert:2', 'DodgeCounterNope:0', 'QuickAssistEmergencyMeasures:0', 'AssistFollowUpQuickSweep:0']
              .map((key) => [key, 3 * Number(setting)]),
          ),
      },
    ),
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
    at('ye', 6, 'a third of the time, Cleaving Heavens replaces Return to Dust (3 Lantern Wish, one for each Enlightened Mind)', {
      toggle: sw('Lantern Wish'),
      extraHits: () => [
        { key: 'UltimateCleavingHeavens:0', count: 1 / 3, needs: ['EXSpecialAttackEnlightenedMindReturnToDust:0'], each: true },
        { key: 'EXSpecialAttackEnlightenedMindReturnToDust:0', count: -1 / 3, needs: ['EXSpecialAttackEnlightenedMindReturnToDust:0'], each: true },
      ],
    }, 'lantern'),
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
    at('zhao', 1, 'ignores 15% RES for 50s after she switches out', { toggle: sw('After switching out'), resIgnore: () => 15 }),
    at('zhao', 2, 'ATK +20% after she recovers HP', { toggle: sw('After recovering HP'), stats: () => [{ stat: ZzzStats.ATK_P, value: 20 }] }),
    at('zhao', 4, 'Ultimate, Chain Attack and Final Verdict CRIT DMG +40%', { kindCritDmg: () => ({ ult: 40, chain: 40, BasicAttackFinalVerdict: 40 }) }),
  ],
  '1351': [
    at('pulchra', 1, 'CRIT Rate +10% against an enemy in her Binding Trap', {
      byAbility: true,
      toggle: sw('Binding Trap'),
      stats: () => [{ stat: ZzzStats.CRIT_RATE, value: 10 }],
    }),
    at('pulchra', 2, 'ATK +10% in Hunter\'s Gait', { toggle: sw('Hunter\'s Gait'), stats: () => [{ stat: ZzzStats.ATK_P, value: 10 }] }),
    at('pulchra', 6, 'Nightmare Shadow DMG +15%, and it repeats 2 more times', {
      skills: () => ({ SpecialAttackRendingClawNightmareShadow: 15 }),
      // For each one in the rotation: each ends in one Finishing Move
      extraHits: () => ({
        key: 'SpecialAttackRendingClawNightmareShadow:0',
        count: 2,
        needs: ['SpecialAttackRendingClawNightmareShadow:1'],
        each: true,
      }),
    }, 'shadow'),
    // The Binding Trap's 30% reaches all her damage, so it moves from the Aftershocks to every hit
    at('pulchra', 6, 'the Binding Trap\'s 30% counts for every hit', {
      byAbility: true,
      toggle: sw('Binding Trap'),
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: 30 }],
      kinds: () => ({ aftershock: -30 }),
    }),
  ],
  '1641': [
    at('phoenix', 6, 'her Abloom ignores 40% DEF', { anomalies: () => ({ abloom: { defIgnore: 40 } }) }, 'abloom'),
    at('phoenix', 4, 'one more Abloom, 600%, with Purifying Flame and Soul-Searching Blaze', {
      extraHits: () => each('anomaly:abloom:phoenix-m4', 1, ['BasicAttackPurifyingFlame:0', 'SoulSearchingBlaze:0']),
    }),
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
    at('norma', 2, 'Tech Divide gives 3% more per stack', {
      byAbility: true,
      toggle: stacks('Tech Divide stacks', 10),
      stunBonus: ({ setting }) => 3 * Number(setting),
    }),
    at('norma', 6, 'missiles of 200% of ATK as Ultimate DMG, 8 after a squadmate or she stuns an enemy, once per 30s', {
      toggle: stacks('Missiles in the rotation', 8, 4),
      extraHits: ({ setting }) => some('MissileBombardment:0', setting, anyOf('1571')),
    }),
    at('norma', 6, 'High-Explosive Warhead DMG +30%', {
      skills: () => ({ 'EXSpecialAttackEnNahBarrage:2': 30, 'EXSpecialAttackEnNahBarrage:5': 30, 'EXSpecialAttackExplosiveExperiment:1': 30 }),
    }, 'warhead'),
  ],
  '1511': [
    at('nangong', 1, 'the enemy\'s RES -18% after her Basic Attack or EX Special', { toggle: sw('After her Basic or EX Special'), resIgnore: () => 18 }),
    at('nangong', 2, 'Vibrato Abloom ratio +10% more per stack', {
      toggle: stacks('Vibrato stacks', 4),
      // Only Vibrato's Ablooms, not Vibrato: Modified's (Mindscape 6)
      anomalies: ({ setting }) =>
        Object.fromEntries(['Physical', 'Fire', 'Ice', 'Electric', 'Ether', 'Wind'].map((attribute) => [
          `anomaly:abloom:vibrato:${attribute}`,
          { buff: 10 * Number(setting) },
        ])),
    }),
    at('nangong', 2, 'Misstep gives 30% more', { byAbility: true, toggle: sw('Misstep'), stunBonus: () => 30 }, 'misstep'),
    at('nangong', 4, 'Anomaly Proficiency +40', { stats: () => [{ stat: ZzzStats.ANOMALY_PROFICIENCY, value: 40 }] }),
    at('nangong', 6, 'Vibrato: Modified, an Abloom of 500% when the enemy gets stunned with an attribute anomaly', {
      toggle: stacks('Stuns in the rotation', 3, 1),
      extraHits: ({ setting }) => some('anomaly:abloom:modified', setting, anyOf('1511')),
    }),
  ],
  '1361': [
    at('trigger', 1, 'the enemy\'s stun multiplier +20% more after her Aftershocks hit, stunned or not', {
      toggle: sw('Aftershock hit'),
      stunAlways: () => 20,
    }),
    at('trigger', 4, 'Disconnect, 200% of ATK once for each Coordinated Support', {
      toggle: stacks('Disconnects in the rotation', 9, 2),
      extraHits: ({ setting }) => ({
        key: 'Disconnect:0',
        count: Number(setting),
        needs: ['BasicAttackHarmonizingShot:0', 'BasicAttackHarmonizingShotTartarus:0'],
      }),
    }),
    at('trigger', 6, 'Armor Break Rounds, 1,200% of ATK with DMG +50%, one for every 25 Purge spent (and 5 on entering combat)', {
      toggle: stacks('Rounds in the rotation', 10, 1),
      extraHits: ({ setting }) => some('ArmorBreakRound:0', setting, ['BasicAttackSilencedShot:0', 'BasicAttackSilencedShot:1', 'BasicAttackSilencedShot:2']),
      skills: () => ({ ArmorBreakRound: 50 }),
    }),
  ],
  '1031': [
    at('nicole', 1, 'EX Special DMG +16%', { kinds: () => ({ exSpecial: 16 }) }),
    at('nicole', 6, 'CRIT Rate +1.5% per field hit (up to 10)', {
      toggle: stacks('Field hits', 10),
      stats: ({ setting }) => [{ stat: ZzzStats.CRIT_RATE, value: 1.5 * Number(setting) }],
    }),
  ],
  '1101': [
    at('koleda', 6, 'EX Special, Chain Attack and Ultimate explosions deal 360% of ATK more', {
      extraHits: () =>
        each('ExtraExplosion:0', 1, [
          'EXSpecialAttackBoilingFurnace:1',
          'EXSpecialAttackBoilingFurnace:2',
          'ChainAttackNaturalDisaster:0',
          'UltimateHammerquake:0',
          'UltimateHammerquake:1',
        ]),
    }),
  ],
  '1121': [
    at('ben', 2, 'a Block Counter deals 300% of DEF more', {
      toggle: stacks('Block Counters in the rotation', 9, 1),
      ownHits: ({ setting }) => ({
        key: 'own:ben-m2',
        label: 'Mindscape 2: Block Counter additional DMG',
        group: 'Mindscape',
        count: Number(setting),
        percent: { def: 300 },
      }),
    }),
  ],
  '1151': [
    at('lucy', 6, 'a squadmate\'s EX Special with Cheer On! drops a guard boar: 300% of its ATK, then a Spinning Swing', {
      toggle: stacks('Squadmates\' EX Specials', 9, 3),
      extraHits: ({ setting }) => [
        some('GuardBoarsExplosion:0', setting, anyOf('1151')),
        { key: 'GuardBoarsSpinningSwing:0', count: Number(setting), needs: anyOf('1151') },
      ],
    }),
  ],
  '1271': [
    at('seth', 6, 'Electrified\'s Finishing Move deals 500% of ATK more, always a CRIT, with CRIT DMG +60%', {
      extraHits: () => each('ElectrifiedExtraHit:0', 1, ['BasicAttackLightningStrikeElectrified:1']),
      kindCritRate: () => ({ ElectrifiedExtraHit: 100 }),
      kindCritDmg: () => ({ ElectrifiedExtraHit: 60 }),
    }),
  ],
  '1311': [
    at('astra', 1, 'the enemy\'s RES -6% per hit (up to 3)', { toggle: stacks('Hits', 3), resIgnore: ({ setting }) => 6 * Number(setting) }),
    at('astra', 2, 'a squadmate switching in sets off 1 Tremolo and 3 Tone Clusters more', {
      toggle: stacks('Squadmates switching in', 8, 3),
      extraHits: ({ setting }) => [
        { key: 'Chord:0', count: Number(setting), needs: anyOf('1311') },
        { key: 'Chord:1', count: 3 * Number(setting), needs: anyOf('1311') },
      ],
    }),
  ],
  '1411': [
    at('yuzuha', 1, 'the enemy\'s RES -10% in Sweet Scare', { toggle: sw('Sweet Scare'), resIgnore: () => 10 }),
    at('yuzuha', 4, 'Assist Follow-Up DMG +30%', { kinds: () => ({ assistFollowUp: 30 }) }),
    at('yuzuha', 6, 'Stuffed Hard Candy Shot fires powerful shells of 300% of ATK, and sets off Sugarburst Sparkles - Max', {
      toggle: stacks('Shells for each shot', 2),
      extraHits: ({ setting }) => [
        each('PowerfulShell:0', Number(setting), ['AssistFollowUpStuffedHardCandyShot:0']),
        { key: 'BasicAttackSugarburstSparklesMax:0', count: setting ? 1 : 0, needs: ['AssistFollowUpStuffedHardCandyShot:0'], each: true },
      ],
    }),
    at('yuzuha', 6, 'Disorder multiplier +105% per shell that hit (up to 3)', {
      toggle: stacks('Shells that hit', 3, 2),
      anomalies: ({ setting }) => ({ disorder: { add: 105 * Number(setting) } }),
    }, 'disorder'),
  ],
  '1161': [
    // The stat calculator doesn't count his Morale's Impact (it only matters for Daze, dazeEffects.ts), so the 170 is that much lower: up
    // to 20% of his base 137 at level 60
    at('lighter', 6, 'Blazing Impact, 250% of ATK (+5% per point of Impact above 170, up to 500% more) once per 8s and after the Morale finisher', {
      toggle: stacks('Blazing Impacts in the rotation', 9, 4),
      ownHits: ({ setting, core }) => ({
        key: 'own:lighter-m6',
        label: 'Mindscape 6: Blazing Impact',
        group: 'Mindscape',
        count: Number(setting),
        percent: { byImpact: { percent: 250, per: 5, above: 170 - 1.37 * [10, 11.7, 13.3, 15, 16.7, 18.3, 20][core], max: 500 } },
      }),
    }),
  ],
  '1241': [
    at('zhuyuan', 6, 'after 12 Enhanced Shotshells, an EX Special fires 4 more bullets of 220% of ATK', {
      toggle: stacks('EX Specials with Ether Afterglow', 9, 1),
      extraHits: ({ setting }) => some('EtherBuckshot:0', 4 * Number(setting), ['EXSpecialAttackFullBarrage:0']),
    }),
  ],
  '1321': [
    at('evelyn', 6, 'Lunalux Garrote follow-ups, 375% of ATK as Chain Attack DMG, up to 16 after a Chain Attack or Ultimate', {
      toggle: stacks('Follow-ups in the rotation', 64, 16),
      extraHits: ({ setting }) =>
        some('LunaluxGarroteFollowUp:0', setting, ['ChainAttackLunaluxSnare:0', 'UltimateLunaluxGarroteTimbre:0', 'UltimateLunaluxGarroteShadow:0']),
    }),
  ],
  '1381': [
    at('anby0', 1, 'her EX Special sets off White Thunder\'s extra hit 3 times', {
      extraHits: () => each('SpecialAttackAzureFlash:0', 3, ['EXSpecialAttackSunderingBolt:0']),
    }),
    at('anby0', 6, 'an electromagnetic vortex, 1,000% of ATK as Aftershock DMG, for every 6 White Thunder extra hits', {
      toggle: stacks('Vortexes in the rotation', 9, 1),
      extraHits: ({ setting }) => some('ElectromagneticVortex:0', setting, anyOf('1381')),
    }),
  ],
  '1651': [
    at('kafka', 4, 'a Lightning Surge at 60% of the Disorder, once for each time the enemy is stunned', {
      toggle: stacks('Stuns in the rotation', 3, 1),
      extraHits: ({ setting }) => some('anomaly:surge:chain', setting, ['ChainAttackMoonlightConcerto:0']),
    }),
  ],
  '1541': [
    at('promeia', 6, 'one more Abloom, 200%, when she uses up a Trial by Cold, once per 15s', {
      toggle: stacks('Extra Ablooms in the rotation', 3, 1),
      extraHits: ({ setting }) => some('anomaly:abloom:special', setting, ['anomaly:abloom:trial']),
    }),
  ],
  '1201': [
    at('harumasa', 6, 'an explosion of 1,500% of ATK for every 12 Ha-Oto no Ya that hit (6 with a Falling Feather)', {
      toggle: stacks('Explosions in the rotation', 9, 1),
      extraHits: ({ setting }) => some('ElectromagneticExplosion:0', setting, ['BasicAttackFallingFeather:0']),
    }),
  ],
  '1461': [
    at('seed', 2, 'Falling Petals - Slaughter DMG +5% per 5 Energy the EX Special before it used (60, up to 120)', {
      toggle: stacks('5 Energy used', 24, 12),
      skills: ({ setting }) => ({ BasicAttackFallingPetalsSlaughter: 5 * Number(setting) }),
    }),
    at('seed', 6, 'Falling Petals - Slaughter fires 3 laser beams of 165% of ATK', {
      extraHits: () => each('SlaughterLaser:0', 3, ['BasicAttackFallingPetalsSlaughter:0']),
    }),
  ],
  '1391': [
    at('jufufu', 6, '3 popcorns of 160% of ATK, as Chain Attack DMG, for each Momentum used', {
      extraHits: () => each('Popcorn:0', 3, ['DashAttackTigerSevenFormsMountainKingsGameMomentum:0']),
    }),
  ],
  '1621': [
    at('roxy', 6, 'Afterecho, 2 more Giant Windstorms after one', {
      toggle: stacks('More Giant Windstorms', 2),
      extraHits: ({ setting }) => ({ key: 'EyeOfTheStorm:2', count: Number(setting), needs: ['EyeOfTheStorm:2'], each: true }),
    }),
  ],
}

// Mindscape effects that change damage and are still left out, by agent and Mindscape, with why. 'none' = nothing that changes damage
// here (Energy, Daze, Anomaly Buildup, Decibels, shields, healing)
export const NOT_MODELLED: Record<string, Partial<Record<'m1' | 'm2' | 'm4' | 'm6' | 'potential' | 'kit', string>>> = {
  '1021': { m2: 'none' },
  '1031': { m2: 'none', m4: 'none' },
  '1041': { m1: 'none', m4: 'none' },
  '1061': { m4: 'none' },
  '1071': { m2: 'none', m4: 'none' },
  '1081': { m1: 'none' },
  '1101': { m1: 'none', m2: 'none' },
  '1111': { m1: 'none', m2: 'none' },
  '1121': { m1: 'none', m6: 'none' },
  '1011': { m1: 'none', m4: 'none' },
  '1131': { m1: 'none', m2: 'none' },
  '1151': { m1: 'none', m2: 'none' },
  '1251': { m4: 'none' },
  '1271': { m1: 'none', m2: 'none', m4: 'none' },
  '1281': { m4: 'none', m6: 'none' },
  '1311': { m4: '300% of her ATK on an Attack squadmate\'s next Quick Assist' },
  '1421': { m2: 'none', m4: 'none' },
  '1451': { m4: 'none' },
  '1541': { m4: 'none' },
  '1551': { m2: 'none', m4: 'none', m6: 'its text is still hidden in the game data' },
  '1141': { m1: 'none', m2: 'none', m4: 'none' },
  '1161': { m4: 'none' },
  '1181': { m1: 'none', m4: 'none' },
  '1191': { m4: 'none' },
  '1201': { m1: 'none', m4: 'none' },
  '1211': { m1: 'none', m4: 'none' },
  '1241': { m1: 'none' },
  '1351': { m4: 'none' },
  '1501': { m4: 'none' },
  '1571': { m4: 'none' },
  '1581': {
    m1: 'the 3 special Voidflares on entering combat',
    m4: 'none',
    m6: 'the special Voidflares from her 4th Basic Attack hit',
  },
  '1601': { m4: 'the 65% more Embermark on one skill, once in 180s' },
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
