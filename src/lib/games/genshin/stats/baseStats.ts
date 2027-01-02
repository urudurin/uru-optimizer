import stats from 'lib/games/genshin/data/generated/stats.json'
import { inferAscension } from 'lib/games/genshin/stats/ascension'
import type {
  GenshinCharacter,
  GenshinStatKey,
  GenshinWeapon,
} from 'lib/games/genshin/types'

// Base stats and curves from genshin-optimizer (data/generated/stats.json, see its provenance block), for
// stats/computeStats.ts and kit effects that read base ATK

type CurveStat = { base: number, curve: string }
type CharacterStats = {
  rarity: number,
  hp: CurveStat,
  atk: CurveStat,
  def: CurveStat,
  ascension: Partial<Record<GenshinStatKey, number[]>>,
  base: Partial<Record<GenshinStatKey, number>>,
}
type WeaponStats = {
  rarity: number,
  atk: CurveStat,
  sub?: CurveStat & { stat: GenshinStatKey },
  ascensionAtk: number[],
  refinement: Partial<Record<GenshinStatKey, number[]>>,
}
type StatsFile = { curves: Record<string, number[]>, characters: Record<string, CharacterStats>, weapons: Record<string, WeaponStats> }

const DATA = stats as unknown as StatsFile

export function atLevel(stat: CurveStat, level: number): number {
  const curve = DATA.curves[stat.curve]
  return stat.base * (curve?.[level] ?? 1)
}

// genshin-optimizer keys the Traveler once for all elements
export function characterData(id: string): CharacterStats | undefined {
  return DATA.characters[id.startsWith('Traveler') ? 'Traveler' : id]
}

export const weaponData = (id: string): WeaponStats | undefined => DATA.weapons[id]

export function weaponAtk(weapon: GenshinWeapon): number {
  const data = weaponData(weapon.id)
  return data ? atLevel(data.atk, weapon.level) + (data.ascensionAtk[weapon.ascension ?? inferAscension(weapon.level)] ?? 0) : 0
}

// Base ATK: the character's and the weapon's
export function baseAtkOf(character: GenshinCharacter): number {
  const data = characterData(character.id)
  if (!data) return 0
  const ascended = data.ascension.atk?.[character.ascension ?? inferAscension(character.level)] ?? 0
  return atLevel(data.atk, character.level) + ascended + (character.weapon ? weaponAtk(character.weapon) : 0)
}
