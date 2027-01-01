import type { ZzzCombatEffect } from 'lib/games/zzz/damage/combatEffects'
import { AFTERSHOCKS } from 'lib/games/zzz/data/triggers'

// What kits, W-Engines and disc sets add to Daze and Impact, for the stun buildup only (damage/daze.ts): none of it changes damage.
// resolveZzzCombat adds these after an agent's damage effects, so the Own effects card shows them with their toggles. What squadmates
// give is in team/buffs.ts (stats 'daze' and 'dazeImpact'). Agents' text and Core Skill values from genshin-optimizer's ZZZ locale
// files, stat data and sheets, W-Engines' R1-R5 values from its stats (MIT), checked against ZztIsolation/zzz_calculator (MIT).
// Not counted: parries (Seth's Mindscape 4, Sunbringer's Core Skill), Hugo's Daze after Totalize (a share of the enemy's limit)

type Effect = Omit<ZzzCombatEffect, 'id' | 'label' | 'confidence' | 'daze'> & Required<Pick<ZzzCombatEffect, 'daze'>>

const at = (id: string, label: string, effect: Effect): ZzzCombatEffect => ({ id: `daze-${id}`, label, confidence: 'sourced', ...effect })
const sw = (label: string) => ({ kind: 'switch' as const, label })
const stacks = (label: string, max: number, start = max) => ({ kind: 'stacks' as const, label, max, start })
// The same bonus on several kinds of hits, skills or hit keys
const on = (keys: string[], value: number) => ({ bonus: Object.fromEntries(keys.map((key) => [key, value])) })

const LYCAON_CHARGED = [1, 3, 5, 7, 9, 10].map((index) => `BasicAttackMoonHunter:${index}`)
const KOLEDA_ENHANCED = [4, 5, 6].map((index) => `BasicAttackSmashNBash:${index}`)
const CONVERGING_SPEAR = ['BasicAttackConvergingSpear1stStage', 'BasicAttackConvergingSpear2ndStage', 'BasicAttackConvergingSpear3rdStage']
const NORMA_ARMOR_PIERCING = ['EXSpecialAttackEnNahBarrage:1', 'EXSpecialAttackEnNahBarrage:4', 'EXSpecialAttackExplosiveExperiment:0']

export const DAZE_KIT_EFFECTS: Record<string, ZzzCombatEffect[]> = {
  '1011': [
    at('anby-core', 'Core Skill: Thunderbolt, Special and EX Special Attack Daze +64% after her 3rd Basic Attack hit', {
      toggle: sw('After the 3rd hit'),
      daze: ({ core }) => on(['BasicAttackThunderbolt', 'special', 'exSpecial'], [32, 37.3, 42.6, 48, 53.3, 58.6, 64][core]),
    }),
    at('anby-m2', 'Mindscape 2: EX Special Attack Daze +10% on an enemy that isn\'t stunned', { minMindscape: 2, daze: () => on(['exSpecial'], 10) }),
  ],
  '1121': [
    at('ben-m6', 'Mindscape 6: Basic Attack, Dash Attack and Dodge Counter Daze +20% after his EX Special Attack', {
      minMindscape: 6,
      toggle: sw('After an EX Special'),
      daze: () => on(['basic', 'dash', 'dodgeCounter'], 20),
    }),
  ],
  '1071': [
    at('caesar-stance', 'Stance Switch: Impact +8% + 1% per Special Attack level after a Perfect Block, Retaliation or Defensive Assist', {
      toggle: sw('Stance Switch'),
      daze: ({ levels }) => ({ impact: { all: 8 + levels.special } }),
    }),
    at('caesar-ult', 'Ultimate: Daze +40% + 5% per Chain Attack level against shielded enemies', {
      toggle: sw('Shielded enemy'),
      offByDefault: true,
      daze: ({ levels }) => on(['ult'], 40 + 5 * levels.chain),
    }),
  ],
  '1141': [
    at('lycaon-core', 'Core Skill: charged Basic Attack, Dash Attack and Dodge Counter Daze +80%', {
      daze: ({ core }) => on([...LYCAON_CHARGED, 'dash', 'dodgeCounter'], [40, 46.6, 53.3, 60, 66.6, 73.3, 80][core]),
    }),
    at('lycaon-waltz', 'Core Skill: Glacial Waltz Daze +6% per second Encircle Prey had left', {
      toggle: stacks('Seconds left', 30, 0),
      daze: ({ setting }) => on(['AssistFollowUpVengefulCounterattackGlacialWaltz'], 6 * Number(setting)),
    }),
    at('lycaon-m1', 'Mindscape 1: EX Special Attack Daze +12%, and 10% more when fully charged', {
      minMindscape: 1,
      daze: () => ({ bonus: { 'exSpecial': 12, 'EXSpecialAttackThrillOfTheHunt:2': 10 } }),
    }),
    at('lycaon-potential', 'Awakened Potential: Impact +5-15% for Basic Attack, Dash Attack and Dodge Counter while off field in Encircle Prey', {
      minPotential: 2,
      toggle: sw('Off field'),
      offByDefault: true,
      daze: ({ potential }) => {
        const value = [0, 0, 5, 7.5, 10, 12.5, 15][potential]
        return { impact: { basic: value, dash: value, dodgeCounter: value } }
      },
    }),
  ],
  '1101': [
    at('koleda-core', 'Core Skill: EX Special Attack and enhanced Basic Attack Daze +60%', {
      daze: ({ core }) => on([...KOLEDA_ENHANCED, 'exSpecial'], [30, 35, 40, 45, 50, 55, 60][core]),
    }),
    at('koleda-m1', 'Mindscape 1: Special and EX Special Attack Daze +15% right after her 2nd or 4th Basic Attack hit', {
      minMindscape: 1,
      toggle: sw('After the 2nd or 4th hit'),
      daze: () => on(['special', 'exSpecial'], 15),
    }),
    at('koleda-potential', 'Awakened Potential: her enhanced Basic Attack\'s 2nd hit Daze +20% per Furnace Fire (up to 2), quick EX Special explosions +10%', {
      minPotential: 1,
      toggle: stacks('Furnace Fire', 2),
      daze: ({ setting }) => {
        const enhanced = 20 * Number(setting)
        return {
          bonus: {
            'BasicAttackSmashNBash:5': enhanced,
            'BasicAttackSmashNBash:6': enhanced,
            'EXSpecialAttackBoilingFurnace:1': 10,
            'EXSpecialAttackBoilingFurnace:2': 10,
          },
        }
      },
    }),
  ],
  '1161': [
    at('lighter-core', 'Core Skill: Impact +2% per 10 Morale spent (up to 20%)', {
      toggle: stacks('10 Morale spent', 10),
      daze: ({ core, setting }) => ({ impact: { all: [1, 1.17, 1.33, 1.5, 1.67, 1.83, 2][core] * Number(setting) } }),
    }),
  ],
  '1251': [
    at('qingyi-voltage', 'Enchanted Moonlit Blossoms Daze +0.5% per Flash Connect Voltage spent (up to 25)', {
      follows: 'qingyi-flash-connect',
      daze: ({ setting }) => on(['BasicAttackEnchantedMoonlitBlossoms'], 0.5 * Number(setting)),
    }),
    at('qingyi-ability', 'Additional Ability: Basic Attack Daze +20%', { follows: 'qingyi-ability', daze: () => on(['basic'], 20) }),
    at('qingyi-m2', 'Mindscape 2: Daze +15% at full Subjugation', { minMindscape: 2, toggle: sw('20 Subjugation'), daze: () => on(['all'], 15) }),
  ],
  '1291': [
    at('hugo-core', 'Core Skill: Soul Hunter - Punishment Daze +20% on an enemy that isn\'t stunned', {
      daze: () => on(['EXSpecialAttackSoulHunterPunishment'], 20),
    }),
  ],
  '1351': [
    at('pulchra-core', 'Core Skill: Daze +30% in Hunter\'s Gait', {
      toggle: sw('Hunter\'s Gait'),
      daze: ({ core }) => on(['all'], [15, 17.5, 20, 22.5, 25, 27.5, 30][core]),
    }),
  ],
  '1361': [
    at('trigger-ability', 'Additional Ability: Aftershock Daze +1.5% per 1% CRIT Rate above 40% (up to 75%), with an Attack or Electric agent', {
      byAbility: true,
      toggle: sw('Squad qualifies'),
      daze: () => ({ fromStat: [{ hits: ['aftershock'], stat: 'critRate', above: 40, per: 1.5, max: 75 }] }),
    }),
  ],
  '1391': [
    at('jufufu-core', 'Core Skill: Impact +50 in Tiger\'s Roar', {
      toggle: sw('Tiger\'s Roar'),
      daze: ({ core }) => ({ impactFlat: [25, 29.2, 33.3, 37.5, 41.7, 45.8, 50][core] }),
    }),
    at('jufufu-potential-impact', 'Awakened Potential: Impact +3.4 per 100 initial ATK above 2,800 (up to 20)', {
      minPotential: 1,
      daze: () => ({ impactFromStat: { stat: 'atk', initial: true, above: 2800, per: 0.034, max: 20 } }),
    }),
    at('jufufu-potential-huwei', 'Awakened Potential: Hu Wei\'s Basic and Dash Attack Daze +16-50%', {
      minPotential: 2,
      daze: ({ potential }) => on(['BasicAttackHuWei', 'DashAttackTigerSevenFormsMountainKingsGameHuWei'], [0, 0, 16, 24, 32, 40, 50][potential]),
    }),
  ],
  '1481': [
    at('dialyn-core', 'Core Skill: Impact +2 per 1% initial CRIT Rate above 50% (up to 100)', {
      daze: ({ core }) => ({
        impactFromStat: { stat: 'critRate', initial: true, above: 50, per: [1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2][core], max: 100 },
      }),
    }),
  ],
  '1511': [
    at('nangong-impact', 'Core Skill: Impact +1 per point of initial Anomaly Mastery above 110 (up to 120)', {
      daze: ({ core }) => ({
        impactFromStat: { stat: 'anomalyMastery', initial: true, above: 110, per: 1, max: [60, 70, 80, 90, 100, 110, 120][core] },
      }),
    }),
    at('nangong-core', 'Core Skill: Daze +20% after Adorable Explosive Impact or her EX Special hits', {
      follows: 'nangong-core-squad-dmg',
      daze: ({ core }) => on(['all'], [11, 12.5, 14, 15.5, 17, 18.5, 20][core]),
    }),
    at('nangong-precise', 'Adorable Explosive Impact Daze +20% when charged precisely', {
      toggle: sw('Precise charging'),
      daze: () => on(['BasicAttackAdorableExplosiveImpact'], 20),
    }),
    at('nangong-m6', 'Mindscape 6: Daze +50%', { minMindscape: 6, daze: () => on(['all'], 50) }),
  ],
  '1521': [
    at('cissia-core', 'Core Skill: Corrode Bone Daze +40% / 60% with 1 / 2 Electric agents in the squad, herself included', {
      toggle: stacks('Electric agents', 2, 1),
      startWith: (squadmates) => (squadmates.some((mate) => mate.element === 'Electric') ? 2 : 1),
      daze: ({ setting }) => on(['CorrodeBone'], [0, 40, 60][Math.min(2, Number(setting))] ?? 0),
    }),
  ],
  '1551': [
    at('pyrois-m4', 'Mindscape 4: Daze +10% while shielded', { minMindscape: 4, toggle: sw('Shielded'), daze: () => on(['all'], 10) }),
  ],
  '1561': [
    at('velina-ability', 'Additional Ability: Sweeping Cyclone Daze +30%', {
      byAbility: true,
      toggle: sw('Squad qualifies'),
      daze: () => on(['SweepingCyclone'], 30),
    }),
    at('velina-m1', 'Mindscape 1: Sweeping Cyclone Daze +20%', {
      byAbility: true,
      minMindscape: 1,
      toggle: sw('Squad qualifies'),
      daze: () => on(['SweepingCyclone'], 20),
    }),
  ],
  '1571': [
    at('norma-core', 'Core Skill: Special, EX Special and Ultimate Daze +0.8% per 1% initial CRIT Rate above 50% (up to 40%)', {
      daze: ({ core }) => ({
        fromStat: [{
          hits: ['special', 'exSpecial', 'ult'],
          stat: 'critRate',
          initial: true,
          above: 50,
          per: [0.44, 0.5, 0.56, 0.62, 0.68, 0.74, 0.8][core],
          max: [22, 25, 28, 31, 34, 37, 40][core],
        }],
      }),
    }),
    at('norma-m6', 'Mindscape 6: Armor-Piercing Warhead Daze +30%', { minMindscape: 6, daze: () => on(NORMA_ARMOR_PIERCING, 30) }),
  ],
  // Phase Flow is her acting on her own, so it takes in the whole rotation here
  '1581': [
    at('remielle-ability', 'Additional Ability: Daze +6% / 12% / 35% in Phase Flow with 1 / 2 / 3 Anomaly agents in the squad', {
      follows: 'remielle-squad-atk',
      daze: ({ setting }) => on(['all'], [0, 6, 12, 35][Math.min(3, Number(setting))] ?? 0),
    }),
  ],
  '1591': [
    at('sigrid-block', 'Converging Spear Daze +100% after blocking an attack with it', {
      toggle: sw('After a block'),
      offByDefault: true,
      daze: () => on(CONVERGING_SPEAR, 100),
    }),
  ],
  '1621': [
    at('roxy-core', 'Core Skill: Impact +0.4 per 0.01 initial Energy Regen above 1.2 (up to 76.8)', {
      daze: ({ core }) => ({
        impactFromStat: { stat: 'energyRegen', initial: true, above: 1.2, per: 40, max: [40, 46, 52, 58, 64, 70, 76.8][core] },
      }),
    }),
    at('roxy-m2', 'Mindscape 2: Don\'t Catch a Chill Daze +5%', { minMindscape: 2, daze: () => on(['EXSpecialAttackDontCatchAChill'], 5) }),
    at('roxy-m4', 'Mindscape 4: Ultimate Daze +10%', { minMindscape: 4, daze: () => on(['ult'], 10) }),
    at('roxy-m6', 'Mindscape 6: Giant Windstorm Daze +20%', { minMindscape: 6, daze: () => on(['EyeOfTheStorm:2'], 20) }),
  ],
}

const byRefinement = (values: number[], refinement: number) => values[Math.min(5, Math.max(1, refinement)) - 1]

const engine = (id: string, name: string, values: number[], hits: string[], text: string, effect: Partial<ZzzCombatEffect> = {}) => (refinement: number) => {
  const value = byRefinement(values, refinement)
  const counted = effect.toggle?.kind === 'stacks' || effect.follows === 'the-restrained-basic'
  return [at(id, `${name}: ${text.replace('{}', `${value}%`)}`, {
    specialty: 'Stun',
    ...effect,
    daze: ({ setting }) => on(hits, counted ? value * Number(setting) : value),
  })]
}

// By W-Engine id. Impact from W-Engines is a stat: data/wEnginePassives.ts
export const DAZE_W_ENGINE_EFFECTS: Record<string, (refinement: number) => ZzzCombatEffect[]> = {
  '12007': engine('vortex-revolver', '[Vortex] Revolver', [10, 11.5, 13, 14.5, 16], ['exSpecial'], 'EX Special Attack Daze +{}'),
  '12008': engine('vortex-arrow', '[Vortex] Arrow', [8, 9, 10, 11, 12], ['all'], 'Daze +{} on the main target'),
  '13006': engine('precious-fossilized-core', 'Precious Fossilized Core', [10, 11.5, 13, 14.5, 16], ['all'], 'Daze +{} above 50% enemy HP, again above 75%', {
    toggle: stacks('1 = above 50% HP, 2 = above 75%', 2, 1),
  }),
  '13020': engine('simmering-pot', 'The Simmering Pot', [7.2, 8.2, 9.2, 10.2, 11.5], ['all'], 'Daze +{} after an Assist Follow-Up', {
    toggle: sw('After an Assist Follow-Up'),
  }),
  '13135': engine('box-cutter', 'Box Cutter', [10, 11.5, 13, 14.5, 16], ['all'], 'Daze +{} after an Aftershock', {
    needs: AFTERSHOCKS,
    toggle: sw('After an Aftershock'),
  }),
  '14003': engine('six-shooter', 'Six Shooter', [4, 4.6, 5.2, 5.8, 6.4], ['exSpecial'], 'EX Special Attack Daze +{} per charge (up to 6)', {
    toggle: stacks('Charges', 6),
  }),
  '14107': engine('tusks-of-fury', 'Tusks of Fury', [12, 15, 18, 21, 24], ['all'], 'the squad\'s Daze +{} after an Interrupt or Perfect Dodge', {
    specialty: 'Defense',
    toggle: sw('After Interrupt or Perfect Dodge'),
  }),
  '14114': engine('the-restrained', 'The Restrained', [6, 7.5, 9, 10.5, 12], ['basic'], 'Basic Attack Daze +{} per stack', { follows: 'the-restrained-basic' }),
  '14139': engine(
    'roaring-furnace',
    'Roaring Furnace',
    [28, 32.2, 36.4, 40.6, 44.8],
    ['exSpecial', 'chain', 'ult'],
    'EX Special, Chain Attack and Ultimate Daze +{}',
  ),
  '14148': engine('yesterday-calls', 'Yesterday Calls', [9, 10.3, 11.7, 13, 14.5], ['all'], 'Daze +{} per Physical EX Special (up to 3)', {
    element: 'Physical',
    toggle: stacks('Stacks', 3),
  }),
  '14162': engine('crimson-moon-casket', 'Crimson Moon Casket', [16, 18.4, 20.8, 23.2, 25.6], ['all'], 'Daze +{} after a Wind EX Special', {
    element: 'Wind',
    toggle: sw('After an EX Special'),
  }),
}

// Impact from sets is a stat: data/sets.ts
export const DAZE_SET_EFFECTS: Record<string, { pieces: 2 | 4, effects: ZzzCombatEffect[] }[]> = {
  'king-of-the-summit': [{ pieces: 2, effects: [at('king-of-the-summit-2', 'King of the Summit 2pc: Daze +6%', { daze: () => on(['all'], 6) })] }],
  'shockstar-disco': [{
    pieces: 4,
    effects: [at('shockstar-disco-4', 'Shockstar Disco 4pc: Basic Attack, Dash Attack and Dodge Counter Daze +20% on the main target', {
      daze: () => on(['basic', 'dash', 'dodgeCounter'], 20),
    })],
  }],
  'bloodwing-nocturne': [{ pieces: 4, effects: [at('bloodwing-nocturne-4', 'Bloodwing Nocturne 4pc: Daze +5%', { daze: () => on(['all'], 5) })] }],
}
