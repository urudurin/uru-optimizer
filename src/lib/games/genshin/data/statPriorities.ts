// Which stats each character's artifact substats are scored on (stats/artifactScore.ts), like the fixed per-character
// weights behind Fribbels' HSR relic scores. Each entry says what the character's damage, healing or shields scale on
// and whether crits matter, from the in-game talent descriptions. Our own table, edited by hand: never copied from guide
// sites. Characters not listed are scored as ATK crit damage dealers.
//
// These weights are the whole rating: a team or artifact set never changes them. Two things do (stats/artifactScore.ts): a
// Favonius weapon wants CRIT Rate, and Energy Recharge counts less where a constellation or Favonius weapon lowers the goal. The user's own weights do (shared/scoreWeights.ts). Checked Dec 31 2026 against two published weight tables and our own damage calculation
// (DATA-SOURCES.md): where they agreed a weight was off, it moved to about the middle one, rounded to 0.05.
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
  // The stat they scale on (default 0.75 for crit characters, 1 otherwise)
  main?: number,
  // CRIT Rate's and CRIT DMG's own weight where it isn't 1 (a support who can crit) or 0
  critWeight?: number,
  // Other stats the kit uses: a second scaling stat
  also?: Partial<Record<GenshinStatKey, number>>,
  confidence: 'sourced' | 'checked' | 'unverified',
}

export const STAT_REVIEWED = '2026-10-26'

export const DEFAULT_PRIORITY: StatPriority = { scaling: 'atk', crit: true, confidence: 'unverified' }

const atkCrit = (extra: Partial<StatPriority> = {}): StatPriority => ({ scaling: 'atk', crit: true, confidence: 'sourced', ...extra })
const hpCrit = (extra: Partial<StatPriority> = {}): StatPriority => ({ scaling: 'hp', crit: true, confidence: 'sourced', ...extra })
const defCrit = (extra: Partial<StatPriority> = {}): StatPriority => ({ scaling: 'def', crit: true, confidence: 'sourced', ...extra })
const checked = (extra: Partial<StatPriority> = {}): StatPriority => atkCrit({ confidence: 'checked', ...extra })
// Supports whose buffs, heals or shields don't crit
export const support = (scaling: ScalingStat, extra: Partial<StatPriority> = {}): StatPriority => ({ scaling, crit: false, confidence: 'sourced', ...extra })

// Energy Recharge is at least 0.5 for a guide's target of 130% or more and 0.75 from 170% (data/energyTargets.ts, checked by
// shared/energyNeed.test.ts), so a piece that helps meet it isn't rated as if it did nothing
export const STAT_PRIORITIES: Record<string, StatPriority> = {
  // HP scalers
  HuTao: hpCrit({ er: 0, em: 0.75, main: 0.8, also: { atkPct: 0.35 } }),
  Yelan: hpCrit({ er: 1, em: 0.2, main: 0.8 }),
  Neuvillette: hpCrit({ er: 0.7, main: 0.9 }),
  Furina: hpCrit({ er: 0.9, main: 0.8 }),
  Zhongli: hpCrit({ er: 0.55, main: 1, critWeight: 0.5 }),
  Mualani: hpCrit({ er: 0.3, em: 1, main: 0.95 }),
  Sigewinne: hpCrit({ er: 0.5, main: 1, critWeight: 0.5 }),
  Nilou: support('hp', { er: 0.3, em: 0.8 }),
  SangonomiyaKokomi: support('hp', { er: 0.75, em: 0.3 }),
  Baizhu: support('hp', { er: 1 }),
  Candace: support('hp', { er: 0.85 }),
  Dori: support('hp', { er: 0.95 }),
  Layla: support('hp', { er: 0.7 }),
  Kirara: support('hp'),
  Barbara: support('hp', { er: 0.7 }),
  Diona: support('hp', { er: 0.75 }),
  Yaoyao: support('hp', { er: 0.95, em: 0.5 }),
  Chevreuse: support('hp', { er: 0.75 }),
  Bennett: support('hp', { er: 1 }),
  // Doesn't use her Burst as a support, so Energy Recharge does little (the user: a support, Jan 1 2027)
  Dehya: support('hp', { er: 0.25 }),
  Columbina: { scaling: 'hp', crit: true, confidence: 'unverified', er: 1, em: 0.5, main: 1 },

  // DEF scalers
  Noelle: defCrit({ er: 0.5, main: 1, critWeight: 0.9, also: { atkPct: 0.25 } }),
  AratakiItto: defCrit({ er: 0.4, main: 0.8, also: { atkPct: 0.3 } }),
  Albedo: defCrit({ er: 0.5 }),
  Chiori: defCrit({ er: 0.5, main: 0.8, also: { atkPct: 0.25 } }),
  Gorou: support('def', { er: 0.9 }),
  YunJin: support('def', { er: 0.75 }),
  Xilonen: support('def', { er: 1 }),

  // Elemental Mastery
  Nahida: { scaling: 'em', crit: true, confidence: 'sourced', er: 0.5, main: 1, also: { atkPct: 0.35 } },
  KaedeharaKazuha: support('em', { er: 0.8 }),
  Sucrose: support('em', { er: 0.85 }),
  KukiShinobu: support('em', { also: { hpPct: 0.7 } }),
  Sayu: support('em', { er: 0.75 }),
  YumemizukiMizuki: { scaling: 'em', crit: true, confidence: 'sourced', er: 0.55, main: 1, critWeight: 0.2 },
  Citlali: support('em', { er: 0.9 }),
  Lauma: { scaling: 'em', crit: false, confidence: 'unverified', er: 0.9 },
  Nefer: { scaling: 'em', crit: true, confidence: 'unverified' },

  // ATK supports: buffs, heals and shields from ATK that don't crit
  Shenhe: support('atk', { er: 0.75 }),
  Faruzan: support('atk', { er: 1, main: 0.75, critWeight: 0.6 }),
  KujouSara: support('atk', { er: 1, main: 0.75, critWeight: 0.5 }),
  Xianyun: support('atk', { er: 0.75 }),
  Qiqi: support('atk', { er: 0.75 }),
  LanYan: support('atk', { er: 0.8, em: 0.35, main: 0.75 }),
  Iansan: support('atk', { er: 1 }),

  // ATK damage dealers who also want ER or EM
  RaidenShogun: atkCrit({ er: 0.85, em: 0.25, main: 0.6 }),
  Xingqiu: atkCrit({ er: 1, em: 0.25 }),
  Xiangling: atkCrit({ er: 1, em: 0.75 }),
  Mona: atkCrit({ er: 0.85, em: 0.3, main: 0.6 }),
  Beidou: atkCrit({ er: 0.8, em: 0.2, main: 0.6 }),
  Fischl: atkCrit({ er: 0.5, em: 0.4 }),
  Cyno: atkCrit({ er: 0.75, em: 0.75, main: 0.6 }),
  Tighnari: atkCrit({ er: 0.3, em: 0.9, main: 0.5 }),
  Gaming: atkCrit({ er: 0.5, em: 0.75, main: 0.6 }),
  ShikanoinHeizou: atkCrit({ er: 0.3, em: 0.4 }),
  Jean: atkCrit({ er: 0.7, main: 0.8, critWeight: 0.6 }),
  Rosaria: atkCrit({ er: 0.75, em: 0.25 }),
  // On the field: Energy Recharge met, then CRIT, then ATK% (the user, Jan 1 2027); his support weights are in recommendations.ts
  // (offField.support)
  Venti: atkCrit({ er: 0.5, main: 0.85 }),
  Lisa: atkCrit({ er: 0.85, em: 0.5, main: 0.55, critWeight: 0.25 }),
  Collei: atkCrit({ er: 0.95, em: 0.3, main: 0.2, critWeight: 0.25 }),
  // They Vaporize or Melt in their usual team (damage/defaultReactions.ts), so EM counts
  Yoimiya: atkCrit({ em: 0.5 }),
  Yanfei: atkCrit({ em: 0.5 }),
  Diluc: atkCrit({ em: 0.5 }),
  Arlecchino: atkCrit({ er: 0.15, em: 0.75 }),
  // Uses no energy
  Mavuika: atkCrit({ er: 0, em: 0.8 }),
  Tartaglia: atkCrit({ em: 0.5 }),
  KamisatoAyato: atkCrit({ er: 0.5, em: 0.1, also: { hpPct: 0.35 } }),
  // Her Lunar-Charged hits grow with it (KQM: CRIT, then ATK%, then Elemental Mastery)
  Ineffa: atkCrit({ em: 0.5 }),
  Flins: atkCrit({ er: 0.5, em: 0.5 }),

  // Dec 29 2026, from their talent text (every hit scales on ATK; Danica's shield and team ATK too)
  Anastasya: atkCrit({ er: 0.5, em: 0.9, main: 0.8 }),
  // On the field; her support weights are in recommendations.ts (offField.support)
  Danica: atkCrit({ er: 1, em: 0.2, main: 0.9 }),

  // Dec 29 2026, from their talent text: Mitya's Stellar-Conduct hits, passive and team buff scale on EM and crit; Nicole's,
  // Valeriy's and Prune's team buffs grow with their ATK and don't crit; Jahoda heals from ATK
  Mitya: { scaling: 'em', crit: true, confidence: 'sourced', er: 0.5, main: 1 },
  Varka: atkCrit(),
  // Neither published table has EM; his default team Melts
  Lohen: atkCrit({ er: 0.4, em: 0.3 }),
  Nicole: support('atk', { er: 0.75 }),
  Valeriy: support('atk', { er: 1 }),
  Prune: support('atk', { er: 0.95 }),
  Jahoda: support('atk', { er: 0.95 }),

  // Dec 29 2026, from the talent multipliers (data/generated/talents.json) and what their heals, shields and buffs use
  Zibai: defCrit({ er: 0.4, em: 0.55 }),
  Linnea: defCrit({ er: 0.45, em: 0.45, main: 1 }),
  Kachina: defCrit({ er: 0.75, main: 0.8, critWeight: 0.75 }),
  Illuga: { scaling: 'em', crit: true, confidence: 'sourced', er: 0.85, main: 1, critWeight: 0, also: { defPct: 0.4 } },
  Vodyanitsa: hpCrit({ er: 0.5, main: 1, critWeight: 0 }),
  Aino: support('em', { er: 1 }),
  Ifa: support('em', { er: 0.55, also: { atkPct: 0.4 } }),
  Kaveh: support('em', { er: 0.75, main: 0.9, critWeight: 0.75, also: { atkPct: 0.4 } }),
  Mika: support('hp', { er: 1 }),
  Thoma: support('hp', { er: 1 }),
  Dahlia: support('hp', { er: 0.9 }),
  Charlotte: support('atk', { er: 1 }),
  Alhaitham: atkCrit({ er: 0.3, em: 0.95, main: 0.5 }),
  Sethos: atkCrit({ er: 0.5, em: 1, main: 0.35 }),
  Keqing: atkCrit({ er: 0.1, em: 0.3 }),
  YaeMiko: atkCrit({ er: 0.5, em: 0.7 }),
  Ororon: atkCrit({ er: 0.8, em: 0.5, main: 0.6 }),
  Escoffier: atkCrit({ er: 0.5 }),
  Durin: atkCrit({ er: 0.4, em: 0.45 }),
  Sandrone: atkCrit({ er: 0.5, em: 0.6, main: 0.85 }),
  Odette: atkCrit({ em: 0.75, main: 0.85 }),
  Alyosha: atkCrit({ er: 1, critWeight: 0.5 }),
  Vesna: atkCrit({ er: 0.25, em: 0.55 }),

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
  Kaeya: checked({ er: 0.75, critWeight: 0.8 }),
  Razor: checked({ er: 0.15 }),
  // Her Melted Charged Shots want EM more than ATK%
  Amber: checked({ er: 0.15, em: 0.75 }),
  Xiao: checked({ er: 0.5 }),
  Ningguang: checked({ er: 0.3 }),
  Klee: checked({ er: 0.25, em: 0.6 }),
  Chongyun: checked({ er: 0.5, em: 0.25 }),
  // Between her two builds: EM comes first for Melt and does nothing in Freeze
  Ganyu: checked({ em: 0.5 }),
  // Shields and heals, but her Physical hits are why she's played
  Xinyan: checked({ er: 0.15 }),
  Eula: checked({ er: 0.5 }),
  Aloy: checked({ er: 0.15 }),
  // Energy Recharge only from C2 on
  Wanderer: checked(),
  Lynette: checked({ er: 0.85, main: 0.7, critWeight: 0.4 }),
  // The guides say not to build EM on Lyney, Emilie or Kinich
  Lyney: checked(),
  Freminet: checked({ er: 0.5 }),
  Wriothesley: checked({ er: 0.4, em: 0.5 }),
  // Often better without Energy Recharge at C0
  Navia: checked({ er: 0.5 }),
  Clorinde: checked({ er: 0.5, em: 0.3 }),
  Emilie: checked({ er: 0.5 }),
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

// The flat version of a stat is 0.4 of the % one, like Fribbels'
// The substat weights an entry gives (moved from stats/*Score.ts; data/metadata.ts uses them)
const SCALING_STATS: Record<'atk' | 'hp' | 'def', [GenshinStatKey, GenshinStatKey]> = {
  atk: ['atkPct', 'atk'],
  hp: ['hpPct', 'hp'],
  def: ['defPct', 'def'],
}

export function weightsFromPriority(priority: StatPriority): Record<string, number> {
  const weights: Record<string, number> = {}
  const crit = priority.critWeight ?? (priority.crit ? 1 : 0)
  if (crit > 0) {
    weights.critRate = crit
    weights.critDmg = crit
  }
  const main = priority.main ?? (priority.crit ? 0.75 : 1)
  if (priority.scaling === 'em') {
    weights.elementalMastery = main
  } else {
    const [percent, flat] = SCALING_STATS[priority.scaling]
    weights[percent] = main
    weights[flat] = Math.round(main * 40) / 100
  }
  weights.energyRecharge = priority.er ?? (priority.crit ? 0.25 : 0.5)
  if (priority.em) weights.elementalMastery = Math.max(weights.elementalMastery ?? 0, priority.em)
  Object.assign(weights, priority.also)
  return weights
}
