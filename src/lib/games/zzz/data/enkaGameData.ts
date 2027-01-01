import { enkaStoreLoader } from 'lib/games/shared/enka'
import {
  agentBaseStats,
  type AvatarEntry,
  corePercentEffects,
  MAX_AGENT_LEVEL,
  registerAvatar,
  unreadAvatarStats,
} from 'lib/games/zzz/data/agentLevels'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type {
  AgentData,
  Specialty,
  WEngineData,
} from 'lib/games/zzz/data/dataTypes'
import { W_ENGINE_PASSIVES } from 'lib/games/zzz/data/wEnginePassives'
import { W_ENGINES } from 'lib/games/zzz/data/wEngines'
import { elementOf } from 'lib/games/zzz/importer/enkaParser'
import {
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'
import {
  useEffect,
  useState,
} from 'react'

// Base stats for every agent and W-Engine, from Enka.Network's ZZZ store files (avatars.json, weapons.json), using the
// formulas in Enka's API docs ("Agent base stats", "W-Engine stats"). They're loaded when a page needs them and added to
// AGENTS and W_ENGINES, never copied into this repo. The hand-written entries in agents.ts and wEngines.ts were checked
// against stat screens and always win.
//
// Checked against those: Miyabi's HP, ATK and DEF match exactly; Yixuan's and Soldier 0 - Anby's come out up to ~1.4
// high (the store's growth values are rounded), like Gachabase's. So Enka-only agents are 'sourced' and may be a point
// off on HP, ATK or DEF. Not in the store: W-Engine passives (data/wEnginePassives.ts has some; the
// stat screen never shows passives anyway), Core Skill effects that aren't base stats, and Rupture agents' Sheer Force
// from HP (0 here, which leaves their Sheer Force low).

type WeaponEntry = {
  ItemName?: string,
  Rarity?: number,
  ProfessionType?: string,
  MainStat?: { PropertyId: number, PropertyValue: number },
  SecondaryStat?: { PropertyId: number, PropertyValue: number },
}

// W-Engines at level 60, fully modified (break level 5), from the example in Enka's docs:
// 684 = 46 * (1 + 94090 / 10000 + 44610 / 10000) and 2400 = 960 * (1 + 15000 / 10000). Same for every rarity: it gives
// the 743 / 713 base ATK and 24% / 48% secondary stats of the hand-written S-rank W-Engines
const WEAPON_MAIN_SCALE = 1 + 94090 / 10000 + 44610 / 10000
const WEAPON_SECONDARY_SCALE = 1 + 15000 / 10000

const RARITIES: Record<number, WEngineData['rarity']> = { 4: 'S', 3: 'A', 2: 'B' }

// Enka property ids (store/zzz/property.json) for W-Engine secondary stats; percents are in hundredths of a percent
const SECONDARY_STATS: Record<number, { stat: ZzzStatsValues, scale: number }> = {
  11102: { stat: ZzzStats.HP_P, scale: 100 },
  12102: { stat: ZzzStats.ATK_P, scale: 100 },
  13102: { stat: ZzzStats.DEF_P, scale: 100 },
  12202: { stat: ZzzStats.IMPACT, scale: 100 },
  20103: { stat: ZzzStats.CRIT_RATE, scale: 100 },
  21103: { stat: ZzzStats.CRIT_DMG, scale: 100 },
  23103: { stat: ZzzStats.PEN_RATIO, scale: 100 },
  30502: { stat: ZzzStats.ENERGY_REGEN, scale: 100 },
  31203: { stat: ZzzStats.ANOMALY_PROFICIENCY, scale: 1 },
  31402: { stat: ZzzStats.ANOMALY_MASTERY, scale: 100 },
}

const BASE_ATK = 12101
const BASE_DEF = 13101

// Sunbringer's and Claret's Core Skill, not in the store. Their stat screens count it (the user's screenshots, Dec 31 2026)
const CRIT_RATE_FROM_CRIT_DMG: Record<string, number> = { '1601': 0.35, '1611': 0.35 }

const NORMA_ID = '1571'
const HP_SHEER_FORCE: Record<string, number> = { '1471': 0.1, '1441': 0.1, '1051': 0.1, '1531': 0.1 }

export function agentFromEnka(id: string, entry: AvatarEntry, name: string): AgentData {
  const specialty = (entry.ProfessionType ?? 'Attack') as Specialty
  const laceration = entry.BaseProps?.['21301']
  // Adrenaline (Rupture) or Sharpness (Armorer) per second. Manato has neither in the store
  const refill = entry.BaseProps?.['32001'] || entry.BaseProps?.['32401']
  return {
    id,
    name,
    element: elementOf(id, entry.ElementTypes),
    specialty,
    level: MAX_AGENT_LEVEL,
    base: agentBaseStats(entry),
    // Rupture agents' Sheer Force from HP is a Core Passive, not in the store: 0.1 per HP for Banyue, Manato and Yidhari
    // (genshin-optimizer's core_hpSheerForce), none known for the rest
    ...(specialty === 'Rupture' ? { sheerForce: { fromAtk: 0.3, fromHp: HP_SHEER_FORCE[id] ?? 0 } } : {}),
    // Norma has none of her own, but turns what the squad gives her into ATK
    ...(id === NORMA_ID ? { sheerForce: { fromAtk: 0, fromHp: 0 } } : {}),
    ...(laceration ? { lacerationDmg: laceration / 100 } : {}),
    ...(CRIT_RATE_FROM_CRIT_DMG[id] ? { critRateFromCritDmg: CRIT_RATE_FROM_CRIT_DMG[id] } : {}),
    ...(refill ? { autoRefill: refill / 100 } : {}),
    coreEffects: corePercentEffects(entry),
  }
}

export function wEngineFromEnka(id: string, entry: WeaponEntry, name: string): WEngineData | undefined {
  const main = entry.MainStat
  const secondary = entry.SecondaryStat ? SECONDARY_STATS[entry.SecondaryStat.PropertyId] : undefined
  if (!main || !secondary || !entry.SecondaryStat) return undefined
  const base = Math.floor(main.PropertyValue * WEAPON_MAIN_SCALE)
  return {
    id,
    name,
    rarity: RARITIES[entry.Rarity ?? 4] ?? 'S',
    specialty: (entry.ProfessionType ?? 'Attack') as Specialty,
    // Armorer W-Engines have base DEF instead
    baseAtk: main.PropertyId === BASE_ATK ? base : 0,
    ...(main.PropertyId === BASE_DEF ? { baseDef: base } : {}),
    subStat: { stat: secondary.stat, value: Math.floor((entry.SecondaryStat.PropertyValue * WEAPON_SECONDARY_SCALE) / secondary.scale * 10) / 10 },
    // Not in the store: passives come from data/wEnginePassives.ts where written, none otherwise
    passive: W_ENGINE_PASSIVES[id] ?? (() => []),
  }
}

// Enka property ids of a W-Engine's main and advanced stat that wEngineFromEnka can't read
export function unreadWeaponStats(entry: WeaponEntry): string[] {
  const { MainStat: main, SecondaryStat: secondary } = entry
  return [
    ...(main && main.PropertyId !== BASE_ATK && main.PropertyId !== BASE_DEF ? [String(main.PropertyId)] : []),
    ...(secondary && !SECONDARY_STATS[secondary.PropertyId] ? [String(secondary.PropertyId)] : []),
  ]
}

// unread: stats in Enka's data that nothing here reads, as "Name (property id)". The app shows them (ui/UnreadStatsNotice.tsx):
// a skipped stat never crashes, it only makes someone's numbers wrong. That is how Robin lost 18% HP and Armorers their
// W-Engine's base DEF
export type ZzzGameDataResult = { agents: number, wEngines: number, unread: string[] }

const loadStore = enkaStoreLoader(['zzz/avatars.json', 'zzz/weapons.json', 'zzz/locs.json'], (files) => files)

// Adds every agent and W-Engine Enka knows to AGENTS and W_ENGINES, keeping the hand-written ones. Safe to call often:
// the store files load once per page (or worker)
export async function loadZzzGameData(): Promise<ZzzGameDataResult | undefined> {
  const result = await loadStore()
  if (!result.ok) return undefined
  const [avatars, weapons, locs] = result.data as [Record<string, AvatarEntry>, Record<string, WeaponEntry>, Record<string, Record<string, string>>]
  const names = locs.en ?? {}
  let agents = 0
  let wEngines = 0
  const unread: string[] = []
  const report = (name: string, stats: string[]) => {
    if (stats.length > 0) unread.push(`${name} (${stats.join(', ')})`)
  }
  for (const [id, entry] of Object.entries(avatars)) {
    // Everyone's, hand-written agents too: base stats below level 60 or Core Skill F (data/agentLevels.ts)
    if (entry.BaseProps) registerAvatar(id, entry)
    const name = entry.Name ? names[entry.Name] : undefined
    report(name ?? id, unreadAvatarStats(entry))
    if (AGENTS[id] || !name || !entry.BaseProps) continue
    AGENTS[id] = agentFromEnka(id, entry, name)
    agents++
  }
  for (const [id, entry] of Object.entries(weapons)) {
    const name = entry.ItemName ? names[entry.ItemName] : undefined
    report(name ?? id, unreadWeaponStats(entry))
    if (W_ENGINES[id] || !name) continue
    const engine = wEngineFromEnka(id, entry, name)
    if (engine) {
      W_ENGINES[id] = engine
      wEngines++
    }
  }
  return { agents, wEngines, unread }
}

// Loads the game data once and re-renders when it arrives; pages that read AGENTS or W_ENGINES call this
export function useZzzGameData(): boolean {
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    let live = true
    void loadZzzGameData().then(() => {
      if (live) setLoaded(true)
    })
    return () => {
      live = false
    }
  }, [])
  return loaded
}
