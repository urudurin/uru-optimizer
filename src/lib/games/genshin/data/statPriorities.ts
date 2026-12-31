// Which stats each character's artifact substats are scored on (stats/artifactScore.ts), like the fixed per-character
// weights behind Fribbels' HSR relic scores. Each entry says what the character's damage, healing or shields scale on
// and whether crits matter, from the in-game talent descriptions. Our own table, edited by hand: never copied from guide
// sites. Characters not listed are scored as ATK crit damage dealers.
//
// confidence: 'sourced' = read from the talent descriptions; 'checked' = ours, then compared with guides; 'unverified' = not checked against the game yet, review it.
// Reviewed: 2026-10-26 (needs the user's review)

import type { GenshinStatKey } from 'lib/games/genshin/types'

export type ScalingStat = 'atk' | 'hp' | 'def' | 'em'

export type StatPriority = {
  scaling: ScalingStat,
  // Whether CRIT Rate and CRIT DMG count
  crit: boolean,
  // Energy Recharge's weight, against CRIT at 1 (default 0.25 for crit characters, 0.5 otherwise)
  er?: number,
  // Elemental Mastery's weight for characters who scale on something else but react a lot
  em?: number,
  confidence: 'sourced' | 'checked' | 'unverified',
}

export const STAT_REVIEWED = '2026-10-26'

export const DEFAULT_PRIORITY: StatPriority = { scaling: 'atk', crit: true, confidence: 'unverified' }

const atkCrit = (extra: Partial<StatPriority> = {}): StatPriority => ({ scaling: 'atk', crit: true, confidence: 'sourced', ...extra })
const hpCrit = (extra: Partial<StatPriority> = {}): StatPriority => ({ scaling: 'hp', crit: true, confidence: 'sourced', ...extra })
const defCrit = (extra: Partial<StatPriority> = {}): StatPriority => ({ scaling: 'def', crit: true, confidence: 'sourced', ...extra })
const checked = (extra: Partial<StatPriority> = {}): StatPriority => atkCrit({ confidence: 'checked', ...extra })
// Supports whose buffs, heals or shields don't crit
const support = (scaling: ScalingStat, extra: Partial<StatPriority> = {}): StatPriority => ({ scaling, crit: false, confidence: 'sourced', ...extra })

export const STAT_PRIORITIES: Record<string, StatPriority> = {
  // HP scalers
  HuTao: hpCrit({ em: 0.5 }),
  Yelan: hpCrit({ er: 0.5, em: 0.25 }),
  Neuvillette: hpCrit(),
  Furina: hpCrit({ er: 0.5 }),
  Zhongli: hpCrit(),
  Mualani: hpCrit({ em: 0.5 }),
  Sigewinne: hpCrit(),
  Nilou: support('hp'),
  SangonomiyaKokomi: support('hp'),
  Baizhu: support('hp'),
  Candace: support('hp'),
  Dori: support('hp'),
  Layla: support('hp'),
  Kirara: support('hp'),
  Barbara: support('hp'),
  Diona: support('hp', { er: 0.75 }),
  Yaoyao: support('hp'),
  Chevreuse: support('hp'),
  Bennett: support('hp', { er: 1 }),
  Columbina: { scaling: 'hp', crit: true, confidence: 'unverified' },

  // DEF scalers
  Noelle: defCrit(),
  AratakiItto: defCrit(),
  Albedo: defCrit(),
  Chiori: defCrit(),
  Gorou: support('def', { er: 0.75 }),
  YunJin: support('def', { er: 0.75 }),
  Xilonen: support('def', { er: 0.5 }),

  // Elemental Mastery
  Nahida: { scaling: 'em', crit: true, confidence: 'sourced' },
  KaedeharaKazuha: support('em', { er: 0.5 }),
  Sucrose: support('em', { er: 0.5 }),
  KukiShinobu: support('em'),
  Sayu: support('em', { er: 0.5 }),
  YumemizukiMizuki: { scaling: 'em', crit: true, confidence: 'sourced' },
  Citlali: support('em', { er: 0.5 }),
  Lauma: { scaling: 'em', crit: false, confidence: 'unverified' },
  Nefer: { scaling: 'em', crit: true, confidence: 'unverified' },

  // ATK supports: buffs, heals and shields from ATK that don't crit
  Shenhe: support('atk', { er: 0.75 }),
  Faruzan: support('atk', { er: 1 }),
  KujouSara: support('atk', { er: 0.75 }),
  Xianyun: support('atk', { er: 0.75 }),
  Qiqi: support('atk'),
  LanYan: support('atk', { er: 0.5 }),
  Iansan: support('atk', { er: 0.75 }),

  // ATK damage dealers who also want ER or EM
  RaidenShogun: atkCrit({ er: 0.75, em: 0.25 }),
  Xingqiu: atkCrit({ er: 0.5, em: 0.25 }),
  Xiangling: atkCrit({ er: 0.5, em: 0.5 }),
  Mona: atkCrit({ er: 0.5 }),
  Beidou: atkCrit({ er: 0.5 }),
  Fischl: atkCrit({ em: 0.25 }),
  Cyno: atkCrit({ em: 0.5 }),
  Tighnari: atkCrit({ em: 0.5 }),
  Gaming: atkCrit({ em: 0.5 }),
  ShikanoinHeizou: atkCrit({ em: 0.5 }),
  Jean: atkCrit({ er: 0.5 }),
  Rosaria: atkCrit({ er: 0.5, em: 0.25 }),
  Venti: atkCrit({ er: 0.5, em: 0.5 }),
  Lisa: atkCrit({ em: 0.5 }),
  Collei: atkCrit({ em: 0.5 }),
  Dehya: atkCrit({ em: 0.5 }),
  // They Vaporize or Melt in their usual team (damage/defaultReactions.ts), so EM counts
  Yoimiya: atkCrit({ em: 0.5 }),
  Yanfei: atkCrit({ em: 0.5 }),
  Diluc: atkCrit({ em: 0.5 }),
  Arlecchino: atkCrit({ em: 0.5 }),
  // Uses no energy
  Mavuika: atkCrit({ er: 0, em: 0.5 }),
  Tartaglia: atkCrit({ em: 0.25 }),
  KamisatoAyato: atkCrit({ em: 0.25 }),
  // Her Lunar-Charged hits grow with it (KQM: CRIT, then ATK%, then Elemental Mastery)
  Ineffa: atkCrit({ em: 0.5 }),
  Flins: atkCrit(),

  // Dec 29 2026, from their talent text (every hit scales on ATK; Danica's shield and team ATK too)
  Anastasya: atkCrit(),
  Danica: atkCrit({ er: 0.5 }),

  // Dec 29 2026, from their talent text: Mitya's Stellar-Conduct hits, passive and team buff scale on EM and crit; Nicole's,
  // Valeriy's and Prune's team buffs grow with their ATK and don't crit; Jahoda heals from ATK
  Mitya: { scaling: 'em', crit: true, er: 0.5, confidence: 'sourced' },
  Varka: atkCrit(),
  Lohen: atkCrit({ em: 0.5 }),
  Nicole: support('atk'),
  Valeriy: support('atk'),
  Prune: support('atk'),
  Jahoda: support('atk', { er: 0.75 }),

  // Dec 29 2026, from the talent multipliers (data/generated/talents.json) and what their heals, shields and buffs use
  Zibai: defCrit(),
  Linnea: defCrit(),
  Kachina: defCrit(),
  Illuga: { scaling: 'em', crit: true, er: 0.5, confidence: 'sourced' },
  Vodyanitsa: hpCrit({ er: 0.5 }),
  Aino: support('em', { er: 0.75 }),
  Ifa: support('em', { er: 0.5 }),
  Kaveh: support('em'),
  Mika: support('hp', { er: 0.75 }),
  Thoma: support('hp', { er: 0.75 }),
  Dahlia: support('hp', { er: 0.75 }),
  Charlotte: support('atk', { er: 0.75 }),
  Alhaitham: atkCrit({ em: 0.75 }),
  Sethos: atkCrit({ em: 0.75 }),
  Keqing: atkCrit({ em: 0.5 }),
  YaeMiko: atkCrit({ em: 0.5 }),
  Ororon: atkCrit({ er: 0.5 }),
  Escoffier: atkCrit({ er: 0.5 }),
  Durin: atkCrit({ em: 0.25 }),
  Sandrone: atkCrit(),
  Odette: atkCrit(),
  Alyosha: atkCrit(),
  Vesna: atkCrit({ em: 0.5 }),

  // From the talent multipliers (Dec 30 2026), then compared with what KQM's guides (keqingmains.com) rank first (Dec 31
  // 2026, from search summaries of them, so not every page was read in full). Energy Recharge: 0.5 where the guide wants a
  // target met before anything else, 0.75 where that target is about 170% or more
  KamisatoAyaka: checked({ er: 0.5 }),
  // Swirls are most of their damage: EM, then Energy Recharge, well before CRIT
  TravelerAnemo: support('em', { er: 0.75, confidence: 'checked' }),
  TravelerGeo: checked({ er: 0.5 }),
  // A battery: Energy Recharge far ahead of CRIT, then EM, then ATK%
  TravelerElectro: checked({ er: 1, em: 0.75 }),
  // EM ahead of ATK%, most of all in Bloom and Quicken teams
  TravelerDendro: checked({ er: 0.75, em: 0.75 }),
  // As a damage dealer: the guide advises against giving up damage for a Burst this clunky. EM only when Vaporizing
  TravelerHydro: checked({ em: 0.25 }),
  TravelerPyro: checked({ er: 0.5, em: 0.5 }),
  // No KQM guide found: general build sites, which put EM beside ATK% (Stellar-Conduct)
  TravelerCryo: checked({ er: 0.5, em: 0.5, confidence: 'unverified' }),
  Kaeya: checked({ er: 0.75 }),
  Razor: checked({ er: 0.5 }),
  // Her Melted Charged Shots want EM more than ATK%
  Amber: checked({ er: 0.5, em: 0.85 }),
  Xiao: checked({ er: 0.5 }),
  Ningguang: checked({ er: 0.5 }),
  Klee: checked({ er: 0.5, em: 0.5 }),
  Chongyun: checked({ er: 0.5, em: 0.25 }),
  // Between her two builds: EM comes first for Melt and does nothing in Freeze
  Ganyu: checked({ em: 0.5 }),
  // Shields and heals, but her Physical hits are why she's played
  Xinyan: checked({ er: 0.5 }),
  Eula: checked({ er: 0.5 }),
  Aloy: checked({ er: 0.5 }),
  // Energy Recharge only from C2 on
  Wanderer: checked(),
  Lynette: checked({ er: 0.5 }),
  // The guides say not to build EM on Lyney, Emilie or Kinich
  Lyney: checked(),
  Freminet: checked({ er: 0.5, em: 0.5 }),
  Wriothesley: checked({ em: 0.5 }),
  // Often better without Energy Recharge at C0
  Navia: checked(),
  Clorinde: checked({ er: 0.5, em: 0.25 }),
  Emilie: checked(),
  Kinich: checked(),
  // EM last, when her shots Melt or Vaporize
  Chasca: checked({ em: 0.25 }),
  Varesa: checked({ er: 0.5 }),
  // Uses no energy
  Skirk: checked({ er: 0 }),
}

export function statPriority(characterId: string): StatPriority {
  return STAT_PRIORITIES[characterId] ?? DEFAULT_PRIORITY
}

// Supports are rated by their gear, not their own damage, which isn't why they're played
export function isSupport(characterId: string): boolean {
  return !statPriority(characterId).crit
}

// The substat weights an entry gives (moved from stats/*Score.ts; data/metadata.ts uses them)
const SCALING_STATS: Record<'atk' | 'hp' | 'def', [GenshinStatKey, GenshinStatKey]> = {
  atk: ['atkPct', 'atk'],
  hp: ['hpPct', 'hp'],
  def: ['defPct', 'def'],
}

export function weightsFromPriority(priority: StatPriority): Record<string, number> {
  const weights: Record<string, number> = {}
  if (priority.crit) {
    weights.critRate = 1
    weights.critDmg = 1
  }
  const main = priority.crit ? 0.75 : 1
  if (priority.scaling === 'em') {
    weights.elementalMastery = main
  } else {
    const [percent, flat] = SCALING_STATS[priority.scaling]
    weights[percent] = main
    weights[flat] = Math.round((main / 3) * 100) / 100
  }
  weights.energyRecharge = priority.er ?? (priority.crit ? 0.25 : 0.5)
  if (priority.em) weights.elementalMastery = Math.max(weights.elementalMastery ?? 0, priority.em)
  return weights
}
