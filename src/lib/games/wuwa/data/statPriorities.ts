// Which stats each Resonator's echo substats are scored on (stats/echoScore.ts), like the fixed per-character weights
// behind Fribbels' HSR relic scores and genshin/data/statPriorities.ts. Each entry says what the Resonator's damage,
// healing or buffs scale on, whether crits count, how much Energy Regen matters and which skill-type DMG bonuses they
// use. Our own table, edited by hand: from the in-game skill descriptions, or from the substat priority on Kuro's own
// guide site (wuwaguide.kurogames.com, read one page at a time; each entry cites its guide by role_id). Never copied from
// third-party guide sites. Resonators not listed are scored as ATK crit damage dealers with no skill-type DMG.
//
// From a guide's priority line: stats before ATK% outrank it; Energy Regen right after ATK% is 0.5, after the DMG
// bonuses 0.25; a guide that puts Energy Regen first (up to a threshold) gets more than the scaling stat.
//
// confidence: 'guide' = from Kuro's guide site; 'sourced' = read from the skill descriptions; 'checked' = from our
// own rotation numbers, then compared with several public guides; 'unverified' = not checked yet, review it.
// Reviewed: 2026-12-29 (the 4.0 entries; the rest 2026-10-26)

import { ROLE_SETS } from 'lib/games/wuwa/data/recommendations'
import type { SubstatKey } from 'lib/games/wuwa/types'

export type ScalingStat = 'atk' | 'hp' | 'def'
export type DmgType = 'basicDmg' | 'heavyDmg' | 'skillDmg' | 'libDmg'

export type StatPriority = {
  scaling: ScalingStat,
  // Whether Crit Rate and Crit DMG count
  crit: boolean,
  // Energy Regen's weight, against Crit at 1 (default 0.25 for crit Resonators, 0.5 otherwise)
  er?: number,
  // Skill types most of their damage comes from, weighted 0.4 each
  dmgTypes?: DmgType[],
  confidence: 'guide' | 'sourced' | 'checked' | 'unverified',
  // When it was last checked, if later than STAT_REVIEWED
  reviewed?: string,
}

export const STAT_REVIEWED = '2026-10-26'
const REVIEWED_4_0 = '2026-12-29'
const REVIEWED_ROLLS = '2026-12-30'
const REVIEWED_GUIDES = '2026-12-31'

export const DEFAULT_PRIORITY: StatPriority = { scaling: 'atk', crit: true, confidence: 'unverified' }

const dps = (dmgTypes: DmgType[], extra: Partial<StatPriority> = {}): StatPriority => ({
  scaling: 'atk',
  crit: true,
  dmgTypes,
  confidence: 'sourced',
  ...extra,
})
const rolls = (dmgTypes: DmgType[], extra: Partial<StatPriority> = {}): StatPriority =>
  dps(dmgTypes, { confidence: 'checked', reviewed: REVIEWED_GUIDES, ...extra })
// Supports whose heals, shields and buffs don't crit
const support = (scaling: ScalingStat, extra: Partial<StatPriority> = {}): StatPriority => ({ scaling, crit: false, confidence: 'sourced', ...extra })
const guide = (dmgTypes: DmgType[], extra: Partial<StatPriority> = {}): StatPriority => ({ ...dps(dmgTypes, extra), confidence: 'guide' })

export const STAT_PRIORITIES: Record<string, StatPriority> = {
  // From the in-game skill descriptions
  'jiyan': dps(['heavyDmg'], { er: 0.5 }),
  'calcharo': dps(['libDmg']),
  'encore': dps(['basicDmg']),
  'yinlin': dps(['skillDmg'], { er: 0.5 }),
  'changli': dps(['skillDmg']),
  'jinhsi': dps(['skillDmg']),
  'camellya': dps(['basicDmg']),
  // Inklit Spirits, Stroke of Genius and Creation's Zenith count as Basic Attack DMG
  'zhezhi': dps(['basicDmg'], { er: 0.5, reviewed: REVIEWED_ROLLS }),
  'xiangli-yao': dps(['libDmg']),
  'carlotta': dps(['skillDmg']),
  'zani': dps(['heavyDmg']),
  'lingyang': dps(['basicDmg']),
  'sanhua': dps(['skillDmg'], { er: 0.75 }),
  'mortefi': dps(['libDmg'], { er: 0.75 }),
  'danjin': dps(['skillDmg'], { reviewed: REVIEWED_ROLLS }),
  'cartethyia': { scaling: 'hp', crit: true, dmgTypes: ['basicDmg'], confidence: 'sourced' },
  'verina': support('atk', { er: 1 }),
  'baizhi': support('hp', { er: 1 }),
  // The user's own words (Dec 30 2026): a healer, not a main DPS. Heals grow with ATK. (Kuro's guide, role_id=1408, builds Crit)
  'rover-aero': support('atk', { er: 1, reviewed: '2026-12-30' }),
  'taoqi': support('def', { er: 0.75 }),
  // Skill descriptions of the 4.0 datamine (Dec 29 2026)
  // WuWa Wiki ranks Energy Regen with Crit until 125%
  'anna': dps(['basicDmg'], { er: 0.75, reviewed: REVIEWED_4_0 }),
  'hiyuki': dps(['libDmg'], { reviewed: REVIEWED_4_0 }),
  'yangyang-xuanling': dps(['heavyDmg'], { reviewed: REVIEWED_4_0 }),
  // His ATK, Fusion DMG and Heavy Attack multipliers grow with Max HP up to 50,000
  'jingran': dps(['heavyDmg'], { scaling: 'hp', er: 0.5, reviewed: REVIEWED_4_0 }),
  // Healers whose team buffs and own Crit grow with Energy Regen, full at 260% (Mornye 250% on her screen)
  'lucielle': support('hp', { er: 1.25, reviewed: REVIEWED_4_0 }),
  'lily': support('hp', { er: 1.25, reviewed: REVIEWED_4_0 }),
  'suisui': support('hp', { er: 1.25, reviewed: REVIEWED_4_0 }),
  'mornye': support('def', { er: 1.25, reviewed: REVIEWED_4_0 }),

  // Skill types by what one roll adds to our default rotation with the Default team, against Crit at 1: listed from about 0.3 up
  // (Dec 30 2026). Before that these had no entry and were scored without any skill-type DMG. Compared Dec 31 2026 with
  // the substat orders of several public guides per Resonator (search summaries, DATA-SOURCES.md), which agree on the skill
  // types. Energy Regen, where they differ: 0.75 when most want a target met before ATK%, 0.5 when they're split
  'aemeath': rolls(['libDmg'], { er: 0.5 }),
  'augusta': rolls(['heavyDmg'], { er: 0.5 }),
  // ATK from Energy Regen above 150%
  'brant': rolls(['basicDmg'], { er: 0.85 }),
  'cantarella': rolls(['basicDmg'], { er: 0.5 }),
  'chisa': rolls(['libDmg'], { er: 0.75 }),
  'ciaccona': rolls(['libDmg'], { er: 0.5 }),
  'denia': rolls(['libDmg'], { er: 0.75 }),
  'galbrena': rolls(['heavyDmg'], { er: 0.5 }),
  'iuno': rolls(['libDmg'], { er: 0.75 }),
  // Her Liberation costs no energy
  'lucilla': rolls(['basicDmg'], { er: 0 }),
  'lucy': rolls(['heavyDmg'], { er: 0.5 }),
  'lumi': rolls(['basicDmg', 'libDmg'], { er: 0.75 }),
  'lupa': rolls(['libDmg'], { er: 0.5 }),
  'luuk-herssen': rolls(['basicDmg'], { er: 0.5 }),
  'lynae': rolls(['basicDmg'], { er: 0.5 }),
  // Her energy is fixed at 0, so Energy Regen does nothing
  'phrolova': rolls(['skillDmg'], { er: 0 }),
  // One guide has Heavy Attack DMG instead (Heaven's Reckoning), but most of our rotation is Basic Attack
  'qingxiao': rolls(['basicDmg'], { er: 0.5 }),
  'qiuyuan': rolls(['heavyDmg'], { er: 0.75 }),
  'rebecca': rolls(['basicDmg'], { er: 0.5 }),
  'rover-electro': rolls(['skillDmg'], { er: 0.5 }),
  // Mostly Echo Skill DMG, which no substat gives; Energy Regen adds to it up to 150%, which guides
  // want before ATK%
  'sigrika': rolls([], { er: 0.85 }),
  // Heals and buffs the team; her heals grow with ATK
  'buling': support('atk', { er: 1, confidence: 'checked', reviewed: REVIEWED_GUIDES }),

  // From Kuro's guide site, quoting each guide's substat priority
  // role_id=1312 Suoming (Void Enigma): "Energy Regen >= 118% > Crit DMG / Crit Rate > ATK > Basic Attack DMG Bonus"
  'suoming': guide(['basicDmg'], { er: 0.75 }),
  // role_id=1311 Hsin: Moonlit Mechanism (Void Enigma): "Energy Regen >= 118% > Crit DMG / Crit Rate > ATK > Resonance
  // Skill DMG Bonus"
  'hsin': guide(['skillDmg'], { er: 0.75 }),
  // role_id=1505 The Shorekeeper (Krow): "Energy Regen (Until 250) > HP% > FLAT HP (Crit. DMG only for Damage focused
  // builds)"
  'the-shorekeeper': { scaling: 'hp', crit: false, er: 1.25, confidence: 'guide' },
  // role_id=1506 Phoebe (WW Echoes): "Crit. Rate/Crit. DMG > ATK% > Heavy Attack DMG Bonus > Energy Regen"
  'phoebe': guide(['heavyDmg']),
  // role_id=1303 Yuanwu (WW Echoes): "Crit. Rate/Crit. DMG > DEF% > Energy Regen > Resonance Skill DMG Bonus/Resonance
  // Liberation DMG Bonus"
  'yuanwu': guide(['skillDmg', 'libDmg'], { scaling: 'def', er: 0.5 }),
  // role_id=1202 Chixia (WW Echoes): "Crit. Rate/Crit. DMG > ATK% > Resonance Skill DMG Bonus/Resonance Liberation DMG
  // Bonus > Energy Regen"
  'chixia': guide(['skillDmg', 'libDmg']),
  // role_id=1403 Aalto (WW Echoes): "Crit. Rate/Crit. DMG > ATK% > Resonance Skill DMG Bonus/Resonance Liberation DMG
  // Bonus/Basic Attack DMG Bonus"
  // As a support, which needs 145% Energy Regen or more
  'aalto': guide(['skillDmg', 'libDmg', 'basicDmg'], { er: 0.75, reviewed: REVIEWED_GUIDES }),
  // role_id=1405 Jianxin (WW Echoes): "Crit. Rate/Crit. DMG > ATK% > Energy Regen > Resonance Liberation DMG"
  'jianxin': guide(['libDmg'], { er: 0.5 }),
  // role_id=1606 Roccia (WW Echoes): "Crit. Rate > Crit. DMG > Heavy Attack DMG Bonus > ATK% > Energy Regen"
  'roccia': guide(['heavyDmg']),
  // role_id=1402 Yangyang (WW Echoes): "Crit. Rate/Crit. DMG > ATK% > Energy Regen"
  'yangyang': guide([], { er: 0.5 }),
  // role_id=1106 Youhu (Krow): "Energy Regeneration(until 160)> ATK% > Flat ATK ( Crit. Rate / Crit. DMG for dmg)"
  'youhu': { scaling: 'atk', crit: false, er: 1.25, confidence: 'guide' },
  // role_id=1502 Spectro Rover (WW Echoes): "Crit. Rate/Crit. DMG > ATK% > Resonance Skill DMG Bonus > Resonance
  // Liberation DMG Bonus"
  'rover-spectro': guide(['skillDmg', 'libDmg'], { er: 0.5 }),
  // role_id=1604 Havoc Rover (WW Echoes): "Crit. Rate/Crit. DMG > ATK% > Resonance Liberation DMG Bonus > Basic
  // Attack/Heavy Attack DMG Bonus"
  'rover-havoc': guide(['libDmg', 'basicDmg', 'heavyDmg']),
}

export function statPriority(charId: string): StatPriority {
  return STAT_PRIORITIES[charId] ?? DEFAULT_PRIORITY
}

// Supports are rated by their gear, not their own damage, which isn't why they're played
export function isSupport(charId: string): boolean {
  return !statPriority(charId).crit
}

// Supports and sub DPS, who leave the field for the main DPS
export const playedForOthers = (charId: string): boolean => isSupport(charId) || (ROLE_SETS[charId]?.[0].team ?? false)

// The substat weights an entry gives (moved from stats/*Score.ts; data/metadata.ts uses them)
const SCALING_STATS: Record<StatPriority['scaling'], [SubstatKey, SubstatKey]> = {
  atk: ['atkPct', 'atkFlat'],
  hp: ['hpPct', 'hpFlat'],
  def: ['defPct', 'defFlat'],
}

export function weightsFromPriority(priority: StatPriority): Record<string, number> {
  const weights: Record<string, number> = {}
  if (priority.crit) {
    weights.critRate = 1
    weights.critDmg = 1
  }
  const main = priority.crit ? 0.5 : 1
  const [percent, flat] = SCALING_STATS[priority.scaling]
  weights[percent] = main
  // A flat ATK roll is worth half an ATK% one, flat HP and DEF about a third
  weights[flat] = Math.round(main * (priority.scaling === 'atk' ? 0.5 : 1 / 3) * 100) / 100
  weights.energyRegen = priority.er ?? (priority.crit ? 0.25 : 0.5)
  for (const type of priority.dmgTypes ?? []) weights[type] = 0.4
  return weights
}
