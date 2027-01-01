import type { ZzzCombatEffect } from 'lib/games/zzz/damage/combatEffects'
import { ZzzStats } from 'lib/games/zzz/types'

// What Awakened Potential does for the agent themselves, joined to KIT_EFFECTS in combatEffects.ts; what teammates get is in
// team/buffs.ts (POTENTIAL_BUFFS). Lists go by the Potential level (0-6). Text and values from genshin-optimizer's locale files and
// stat data (MIT); Vivian's (new in 3.4) from ZztIsolation/zzz_calculator's data (MIT), which credits the official wiki.
// Ju Fufu's (3.4 too) from the Chinese game text in the same project's sources. Lycaon's only adds Impact, so it has no entry

type Effect = Omit<ZzzCombatEffect, 'id' | 'label' | 'minPotential' | 'confidence'>

const at = (id: string, label: string, effect: Effect, minPotential = 2): ZzzCombatEffect => ({
  id: `${id}-potential`,
  label: `Awakened Potential: ${label}`,
  minPotential,
  confidence: 'sourced',
  ...effect,
})
const sw = (label: string) => ({ kind: 'switch' as const, label })
const stacks = (label: string, max: number) => ({ kind: 'stacks' as const, label, max })

// Koleda's, for her and the squad (Armorers get Laceration DMG instead of CRIT DMG)
export const KOLEDA_CRIT_DMG = [0, 0, 11, 17, 23, 29, 35]
export const KOLEDA_LACERATION_DMG = [0, 0, 4, 6, 8, 10, 12]
export const KOLEDA_FURNACE_DMG = 35
// Rina's flat ATK and DEF per 1% of her PEN Ratio, with their caps
export const RINA_ATK = { perPen: [0, 0, 3, 4.2, 5.5, 6.7, 8], max: 576 }
export const RINA_DEF = { perPen: [0, 0, 2.5, 3.5, 4.5, 5.5, 6.5], max: 468 }
export const RINA_PEN_RATIO = 1.6
// Soldier 0 - Anby's Additional Ability, for her and the squad
export const ANBY0_AFTERSHOCK_DMG = [25, 25, 34, 38, 42, 46, 50]
// Ju Fufu's in Tiger's Roar, for her and the squad: stun multiplier, and Chain Attack and Ultimate final DMG
export const JUFUFU_STUN = 20
export const JUFUFU_CHAIN_DMG = [0, 0, 3, 4.7, 6.4, 8.1, 10]
export const JUFUFU_ULT_DMG = [0, 0, 8, 12, 16, 20, 25]
// Vivian's, for her and the squad: DMG per Featherbloom (up to 3), and Disorder DMG
export const VIVIAN_TEAM_DMG = 7
export const VIVIAN_DISORDER_DMG = 15

export const POTENTIAL_EFFECTS: Record<string, ZzzCombatEffect[]> = {
  '1021': [at('nekomata', 'CRIT DMG +20-60% in Pawpad Ambush', {
    toggle: sw('Pawpad Ambush'),
    stats: ({ potential }) => [{ stat: ZzzStats.CRIT_DMG, value: [0, 0, 20, 30, 40, 50, 60][potential] }],
  })],
  '1041': [at('soldier11', 'CRIT DMG +16-48% with her Additional Ability', {
    byAbility: true,
    toggle: sw('Squad qualifies'),
    stats: ({ potential }) => [{ stat: ZzzStats.CRIT_DMG, value: [0, 0, 16, 24, 32, 40, 48][potential] }],
  })],
  '1101': [
    at('koleda-furnace', `the squad's DMG +${KOLEDA_FURNACE_DMG}% after spending Furnace Fire`, {
      toggle: sw('Furnace Fire spent'),
      stats: () => [{ stat: ZzzStats.ELEMENT_DMG, value: KOLEDA_FURNACE_DMG }],
    }, 1),
    at('koleda-basic', 'her enhanced Basic Attack\'s 2nd hit DMG +10% per Furnace Fire (up to 2)', {
      toggle: stacks('Furnace Fire', 2),
      skills: ({ setting }) => ({ 'BasicAttackSmashNBash:5': 10 * Number(setting), 'BasicAttackSmashNBash:6': 10 * Number(setting) }),
    }, 1),
    at('koleda', 'her CRIT DMG +11-35%', { stats: ({ potential }) => [{ stat: ZzzStats.CRIT_DMG, value: KOLEDA_CRIT_DMG[potential] }] }),
  ],
  '1171': [at('burnice', 'DMG +1-2% per 0.1 Energy Regen above 1.8 (up to 20%); her Anomaly Mastery grows too (up to 25)', {
    stats: ({ potential }) => [
      { stat: ZzzStats.ELEMENT_DMG, value: 0, fromStat: { stat: 'energyRegen', above: 1.8, per: [0, 0, 10, 12.5, 15, 17.5, 20][potential], max: 20 } },
      {
        stat: ZzzStats.ANOMALY_MASTERY_FLAT,
        value: 0,
        fromStat: { stat: 'energyRegen', above: 1.8, per: [0, 0, 10, 13, 16, 20, 25][potential], max: 25 },
      },
    ],
  })],
  '1181': [at('grace', 'Electric DMG +10-30% with Enhanced Zap', {
    toggle: sw('Enhanced Zap'),
    stats: ({ potential }) => [{ stat: ZzzStats.ELEMENT_DMG, value: [0, 0, 10, 15, 20, 25, 30][potential] }],
  })],
  '1191': [at('ellen', 'CRIT DMG +1.6-4.8% per stack of her Additional Ability (up to 10), and 3.3-10% Ice RES ignored at 10', {
    byAbility: true,
    toggle: stacks('Ice attacks', 10),
    stats: ({ potential, setting }) => [{ stat: ZzzStats.CRIT_DMG, value: [0, 0, 1.6, 2.4, 3.2, 4, 4.8][potential] * Number(setting) }],
    resIgnore: ({ potential, setting }) => (Number(setting) >= 10 ? [0, 0, 3.3, 5, 6.7, 8.3, 10][potential] : 0),
  })],
  '1201': [at('harumasa', 'ATK +4-12%, and Hiten no Tsuru Slash and Chasing Thunder ignore 5-15% Electric RES', {
    toggle: sw('After an EX Special, Chain Attack or Ultimate'),
    stats: ({ potential }) => [{ stat: ZzzStats.ATK_P, value: [0, 0, 4, 6, 8, 10, 12][potential] }],
    kindResIgnore: ({ potential }) => {
      const ignored = [0, 0, 5, 7.5, 10, 12.5, 15][potential]
      return { DashAttackHitenNoTsuruSlash: ignored, ChasingThunder: ignored }
    },
  })],
  '1211': [
    at('rina-pen', `PEN Ratio +${RINA_PEN_RATIO}%`, { stats: () => [{ stat: ZzzStats.PEN_RATIO, value: RINA_PEN_RATIO }] }),
    at('rina', `ATK +3-8 per 1% of her PEN Ratio (up to ${RINA_ATK.max}) with her Core Skill's buff up`, {
      toggle: sw('Bangboo on the field'),
      stats: ({ potential }) => [{
        stat: ZzzStats.ATK,
        value: 0,
        fromStat: { stat: 'penRatio', above: 0, per: RINA_ATK.perPen[potential], max: RINA_ATK.max },
      }],
    }),
  ],
  '1261': [at('jane', 'her Assault\'s CRIT DMG +10-30%', {
    anomalies: ({ potential }) => ({ assault: { critDmg: [0, 0, 10, 15, 20, 25, 30][potential] } }),
  })],
  // 20 Energy each. One of each by default: two Violet Requiems and both of these are about a rotation's Energy (our estimate)
  '1331': [
    at('vivian-plunge', 'EX Special Attack: Fluttering Frock - Plunge after a Violet Requiem', {
      toggle: { ...stacks('Plunges', 99), start: 1 },
      extraHits: ({ setting }) => ({ key: 'EXSpecialAttackFlutteringFrockPlunge:0', count: Number(setting), needs: ['EXSpecialAttackVioletRequiem:0'] }),
    }, 1),
    at('vivian-twirl', 'EX Special Attack: Noblewoman - Twirl after a Plunge', {
      toggle: { ...stacks('Twirls', 99), start: 1 },
      extraHits: ({ setting }) => ({ key: 'EXSpecialAttackNoblewomanTwirl:0', count: Number(setting), needs: ['EXSpecialAttackVioletRequiem:0'] }),
    }, 1),
    at('vivian-dmg', `the squad's DMG +${VIVIAN_TEAM_DMG}% per Featherbloom (up to 3)`, {
      toggle: stacks('Featherblooms', 3),
      stats: ({ setting }) => [{ stat: ZzzStats.ELEMENT_DMG, value: VIVIAN_TEAM_DMG * Number(setting) }],
    }),
    at('vivian', `Abloom deals 20-65% more, the squad's Disorder DMG +${VIVIAN_DISORDER_DMG}% (multipliers of their own)`, {
      anomalies: ({ potential }) => ({ abloom: { buff: [0, 0, 20, 31, 42, 53, 65][potential] }, disorder: { buff: VIVIAN_DISORDER_DMG } }),
    }),
  ],
  '1391': [
    at('jufufu-stun', `the enemy's stun multiplier +${JUFUFU_STUN}% in Tiger's Roar, with another Attack or Rupture agent`, {
      byAbility: true,
      toggle: sw('Tiger\'s Roar, squad qualifies'),
      stunBonus: () => JUFUFU_STUN,
    }, 1),
    at('jufufu', 'Chain Attack final DMG +3-10% and Ultimate final DMG +8-25% in Tiger\'s Roar (multipliers of their own)', {
      toggle: sw('Tiger\'s Roar'),
      hitScale: ({ potential }) => ({ chain: 1 + JUFUFU_CHAIN_DMG[potential] / 100, ult: 1 + JUFUFU_ULT_DMG[potential] / 100 }),
    }),
  ],
  // Raises the Additional Ability's 25% to 34-50%
  '1381': [at('anby0', 'Aftershock DMG against marked enemies +34-50% instead of 25%', {
    byAbility: true,
    toggle: sw('Squad qualifies'),
    kinds: ({ potential }) => ({ aftershock: ANBY0_AFTERSHOCK_DMG[potential] - 25 }),
  })],
}
