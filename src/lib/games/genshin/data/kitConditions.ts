import type { CombatParty } from 'lib/games/genshin/damage/combatEffects'
import type { GenshinCharacter } from 'lib/games/genshin/types'

// What sets and weapons need that not every character can do. Each starts its effect at what this one can, so it isn't counted
// for a condition that never comes up; the toggle still sets it by hand. Kit texts: genshin-optimizer's locale files (MIT,
// Copyright (c) 2020 frzyc; read Jan 1 2027). How often HP changes is our own estimate

// Times a character changes their own HP within a stack's time. Hu Tao's Skill takes it once; the rest keep losing or regaining it
const OWN_HP_CHANGES: Record<string, number> = {
  Furina: 4,
  Gaming: 4,
  HuTao: 1,
  KukiShinobu: 4,
  Lynette: 4,
  Lyney: 4,
  Neuvillette: 4,
  TravelerHydro: 4,
  Wriothesley: 4,
  Xiao: 4,
}
const hasFurina = (party: CombatParty) => party.members?.some(({ id }) => id === 'Furina')
// Furina's Skill takes everyone's HP
export const hpChanges = (most: number) => (character: GenshinCharacter, party?: CombatParty) =>
  party && Math.min(most, hasFurina(party) ? most : OWN_HP_CHANGES[character.id] ?? 0)
// The same for the other members' HP
export const othersHpChange = (most: number) => (character: GenshinCharacter, party?: CombatParty) => {
  if (!party) return undefined
  const mates = (party.members ?? []).filter(({ id }) => id !== character.id)
  if (mates.length === 0) return 0
  return hasFurina(party) ? most : Math.min(most, Math.max(...mates.map(({ id }) => OWN_HP_CHANGES[id] ?? 0)))
}

// Whose kit keeps gaining and clearing a Bond of Life, and weapons that give one
export const BOND_OF_LIFE = new Set(['Arlecchino', 'Clorinde'])
export const BOND_WEAPONS = new Set(['CrimsonMoonsSemblance', 'FinaleOfTheDeep', 'FlowingPurity'])
// No Energy to spend, and always at 0
export const NO_ENERGY = new Set(['Mavuika', 'Skirk'])

// Sword users whose Normal Attacks deal elemental DMG (Light of Foliar Incision), at C0. Nilou's count as Skill DMG, Kazuha only
// has his plunge. The Cryo Traveler's need a Stellar-Conduct team
export const ELEMENTAL_SWORDS = new Set([
  'Alhaitham',
  'Clorinde',
  'KamisatoAyaka',
  'KamisatoAyato',
  'Keqing',
  'Skirk',
  'TravelerCryo',
  'Vesna',
  'Xilonen',
  'Zibai',
])
