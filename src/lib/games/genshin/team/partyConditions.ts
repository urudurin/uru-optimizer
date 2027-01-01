import type { CombatParty } from 'lib/games/genshin/damage/combatEffects'
import {
  NIGHTSOUL,
  reactsWith,
} from 'lib/games/genshin/team/buffHelpers'
import type {
  Element,
  GenshinCharacter,
} from 'lib/games/genshin/types'

// What a party can do, for the conditions of kits, weapons and team buffs: whether a toggle starts on, or how many stacks it
// starts with. The toggle still sets it by hand. Rotations are against one enemy, so effects that count enemies start at one

export type PartyCondition = (party: CombatParty, character: GenshinCharacter) => boolean

// The elements Swirl and Crystallize work on
export const ABSORBED: Element[] = ['Pyro', 'Hydro', 'Electro', 'Cryo']

export const has = (...elements: Element[]) => ({ elements: members }: CombatParty) => members.some((element) => elements.includes(element))
export const hasAbsorbed = has(...ABSORBED)
// What this character can trigger with this party
export const reacts: PartyCondition = ({ elements }, { element }) => reactsWith(element, elements)
export const crystallizes = (party: CombatParty) => party.reactions.includes('lunarcrystallize') || (party.elements.includes('Geo') && hasAbsorbed(party))

// A Stellar kind takes someone who unlocks it and its elements: Cryo with Electro, or a Swirl
export const dealsStellarConduct = ({ elements, reactions }: CombatParty) =>
  reactions.includes('stellarconduct') && elements.includes('Cryo') && elements.includes('Electro')
export const dealsStellarSwirl = (party: CombatParty) => party.reactions.includes('stellarswirl') && party.elements.includes('Anemo') && hasAbsorbed(party)
export const dealsStellar = (party: CombatParty) => dealsStellarConduct(party) || dealsStellarSwirl(party)

export const onTheField = ({ onField }: CombatParty) => onField !== false
export const offTheField = ({ onField }: CombatParty) => onField === false
export const hasTeammates = ({ elements }: CombatParty) => elements.length > 1

// Nilou's Golden Chalice's Bounty: Dendro and Hydro only, with one of each
export const chaliceParty = ({ elements }: CombatParty) =>
  elements.every((element) => element === 'Dendro' || element === 'Hydro') && elements.includes('Dendro') && elements.includes('Hydro')

// Who makes Geo Constructs
const CONSTRUCT_MAKERS = new Set(['Albedo', 'AratakiItto', 'Kachina', 'Ningguang', 'TravelerGeo', 'Zhongli'])
export const makesConstruct = ({ members = [] }: CombatParty) => members.some(({ id }) => CONSTRUCT_MAKERS.has(id))

// Nightsoul Bursts a party has in this many seconds: one every 18, 12 or 9 seconds with 1, 2 or 3 Natlan characters
export const nightsoulMembers = ({ members = [] }: CombatParty) => members.filter(({ id }) => NIGHTSOUL.has(id)).length
export const nightsoulBursts = (party: CombatParty, seconds: number) => {
  const interval = [0, 18, 12, 9][Math.min(3, nightsoulMembers(party))]
  return interval ? seconds / interval : 0
}

// Neuvillette's Past Draconic Glories: one for each kind of Hydro reaction, which takes one other element (Lunar-Charged
// stands in for Electro-Charged, and so on), and one for taking the field at C1
export const draconicGlories = ({ elements }: CombatParty, { constellation }: GenshinCharacter) =>
  Math.min(3, new Set(elements.filter((element) => element !== 'Hydro')).size + (constellation >= 1 ? 1 : 0))

// Ororon's Hypersense: Electro-Charged, Lunar-Charged or a teammate's Nightsoul DMG. Without them only his Burst gives C6's ATK, once
export const hypersenseStacks = (party: CombatParty) => (party.elements.includes('Hydro') || nightsoulMembers(party) > 1 ? 3 : 1)

// Fischl's Hexerei effect: 1 is ATK after Overloaded, 2 Elemental Mastery after Electro-Charged, which we count first when a party has both
export const witchingReaction = ({ elements }: CombatParty) => (elements.includes('Hydro') ? 2 : elements.includes('Pyro') ? 1 : 0)

// Ifa's Rescue Essentials: the whole party's Nightsoul points, at most 80 for each Natlan character (his own limit)
export const rescueEssentials = (party: CombatParty, most: number) => Math.min(most, 80 * nightsoulMembers(party))

// Charlotte's A4
const FONTAINE = new Set([
  'Charlotte',
  'Chevreuse',
  'Clorinde',
  'Emilie',
  'Escoffier',
  'Freminet',
  'Furina',
  'Lynette',
  'Lyney',
  'Navia',
  'Neuvillette',
  'Sigewinne',
  'Wriothesley',
])
export const notFromFontaine = ({ members = [] }: CombatParty) => members.filter(({ id }) => !FONTAINE.has(id)).length

// Durin's rotation is in his light form without someone to Vaporize or Melt with (damage/defaultRotations.ts)
export const durinLight = ({ elements }: CombatParty) => !elements.includes('Hydro') && !elements.includes('Cryo')
// The reactions his light form needs: Burning, Overloaded, and Pyro swirled or crystallized
export const durinLightReacts = has('Dendro', 'Electro', 'Anemo', 'Geo')
