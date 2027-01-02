// Stat keys match the WuwaEchoScorer project's save format (user-data.json version 1), so it imports without mapping

export type SubstatKey =
  | 'critRate'
  | 'critDmg'
  | 'atkPct'
  | 'hpPct'
  | 'defPct'
  | 'energyRegen'
  | 'basicDmg'
  | 'heavyDmg'
  | 'skillDmg'
  | 'libDmg'
  | 'atkFlat'
  | 'defFlat'
  | 'hpFlat'

export type ElementDmgKey =
  | 'glacioDmg'
  | 'fusionDmg'
  | 'electroDmg'
  | 'aeroDmg'
  | 'spectroDmg'
  | 'havocDmg'

// What only full sets give, in combat, and no screen shows: Tune Break Boost points, and bonuses for one kind of hit
export type CombatStatKey = 'tuneBreakBoost' | 'echoDmg' | 'coordinatedDmg' | 'outroDmg' | 'heavyCrit' | 'echoCrit' | 'dmgAt250Er' | 'atkFromEr' | 'dmgFromEr'
export const COMBAT_STATS: readonly CombatStatKey[] = [
  'tuneBreakBoost',
  'echoDmg',
  'coordinatedDmg',
  'outroDmg',
  'heavyCrit',
  'echoCrit',
  'dmgAt250Er',
  'atkFromEr',
  'dmgFromEr',
]

export type StatKey = SubstatKey | ElementDmgKey | 'healingBonus' | CombatStatKey

export const ELEMENT_DMG_KEYS: readonly ElementDmgKey[] = ['glacioDmg', 'fusionDmg', 'electroDmg', 'aeroDmg', 'spectroDmg', 'havocDmg']

export const STAT_LABELS: Record<StatKey, string> = {
  critRate: 'Crit Rate',
  critDmg: 'Crit DMG',
  atkPct: 'ATK%',
  hpPct: 'HP%',
  defPct: 'DEF%',
  energyRegen: 'Energy Regen',
  basicDmg: 'Basic DMG%',
  heavyDmg: 'Heavy DMG%',
  skillDmg: 'Skill DMG%',
  libDmg: 'Liberation DMG%',
  atkFlat: 'ATK',
  defFlat: 'DEF',
  hpFlat: 'HP',
  healingBonus: 'Healing Bonus',
  // Points, not a percent, and only from kits and sets in combat
  tuneBreakBoost: 'Tune Break Boost',
  echoDmg: 'Echo Skill DMG%',
  coordinatedDmg: 'Coordinated Attack DMG%',
  outroDmg: 'Outro Skill DMG%',
  heavyCrit: 'Heavy Attack Crit Rate',
  echoCrit: 'Echo Skill Crit Rate',
  // Every Attribute's DMG Bonus, only while the build has 250% Energy Regen (Tidebreaking Courage)
  dmgAt250Er: 'DMG% at 250% Energy Regen',
  // A tenth of the build's Energy Regen, up to this much (Song of Feathered Trace, Vow for Tomorrow)
  atkFromEr: 'ATK% from Energy Regen (at most)',
  dmgFromEr: 'DMG% from Energy Regen (at most)',
  glacioDmg: 'Glacio DMG',
  fusionDmg: 'Fusion DMG',
  electroDmg: 'Electro DMG',
  aeroDmg: 'Aero DMG',
  spectroDmg: 'Spectro DMG',
  havocDmg: 'Havoc DMG',
}

// Display name for a stat key, falling back to the raw key for unknown (e.g. imported) values
export function statLabel(stat: string): string {
  return STAT_LABELS[stat as StatKey] ?? stat
}

export type Cost = 1 | 3 | 4

export const MAX_ECHO_LEVEL = 25
export const MAX_LOADOUT_COST = 12
export const MAX_LOADOUT_ECHOES = 5

// Five echoes, or fewer that use the whole cost
export function isFullLoadout(echoes: { cost: Cost }[]): boolean {
  return echoes.length >= MAX_LOADOUT_ECHOES || echoes.reduce((sum, echo) => sum + echo.cost, 0) >= MAX_LOADOUT_COST
}

export type Substat = {
  stat: SubstatKey,
  // The rolled value as shown in game, one of the tiers in echoStats.ts
  value: number,
}

// A character the user owns and how they're built, same shape as the WuwaEchoScorer save
export type CharacterState = {
  charId: string,
  level: number,
  // Resonance chain, 0-6
  sequence: number,
  weaponId?: string,
  weaponLevel: number,
  refinement: number,
  // Whether the minor forte nodes are unlocked
  minorFortes: boolean,
  // 5 slots, slot 0 is the main echo. null is an empty slot
  echoIds: (string | null)[],
}

export type SavedTeam = {
  id: string,
  name: string,
  members: [string, string, string],
}

export type Echo = {
  id: string,
  // Which echo (monster) it is, decides the cost and which sonata sets it can drop in
  defId: string,
  cost: Cost,
  setId: string,
  mainStat: StatKey,
  level: number,
  substats: Substat[],
}
