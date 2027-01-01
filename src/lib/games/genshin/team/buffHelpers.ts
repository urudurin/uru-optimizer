import { healing } from 'lib/games/genshin/data/healers'
import { inferAscension } from 'lib/games/genshin/stats/ascension'
import type { BuffContext } from 'lib/games/genshin/team/buffs'
import type {
  Element,
  GenshinCharacter,
  GenshinStatKey,
} from 'lib/games/genshin/types'

// Small pieces the team buff files share (team/buffs.ts, team/moreBuffs.ts)

export function ascensionOf(character: GenshinCharacter): number {
  return character.ascension ?? inferAscension(character.level)
}

// The burst's level with the constellation that adds 3 levels to it
export function burstLevel(character: GenshinCharacter, boostedAt: 3 | 5): number {
  const level = character.talents?.burst ?? 9
  return Math.min(15, level + (character.constellation >= boostedAt ? 3 : 0))
}

export function skillLevel(character: GenshinCharacter, boostedAt: 3 | 5): number {
  return Math.min(15, (character.talents?.skill ?? 9) + (character.constellation >= boostedAt ? 3 : 0))
}

// The receiver's own element when it is one of these (shreds and bonuses that only reach some elements)
export const receiverElement = (context: BuffContext, elements: Element[]) =>
  context.receiver.element && elements.includes(context.receiver.element) ? context.receiver.element : undefined
export const onlyFor = (elements: Element[]) => (context: BuffContext) =>
  receiverElement(context, elements) ? undefined : `Only for ${elements.join(' and ')} members`

export const needsAscension = (level: number) => (context: BuffContext) =>
  ascensionOf(context.giver) < level ? `Needs ${context.giver.name} at ascension ${level}` : undefined
export const needsConstellation = (level: number) => (context: BuffContext) =>
  context.giver.constellation < level ? `Needs ${context.giver.name} at C${level}` : undefined

// Scroll of the Hero of Cinder City (genshin-optimizer): 12%, and 28% more while the wearer is in Nightsoul's Blessing,
// which only Natlan characters have
export const NIGHTSOUL = new Set([
  ...['Chasca', 'Citlali', 'Iansan', 'Ifa', 'Kachina', 'Kinich', 'Mavuika', 'Mualani', 'Ororon', 'TravelerPyro', 'Varesa', 'Xilonen'],
])
export const cinderCityBonus = (wearerId: string) => (NIGHTSOUL.has(wearerId) ? 40 : 12)

// Song of Days Past (genshin-optimizer, MIT): 8% of the healing recorded, at most 15,000 HP, as flat DMG on 5 hits. The
// wearer and a teammate share one effect (group), so only the larger counts
export const SONG_LABEL =
  'the active member\'s next 5 Normal, Charged, Plunging, Skill or Burst hits deal 8% of the healing recorded as extra DMG, up to 1,200 a hit. Starts at our estimate of the healing'
export const SONG_TOGGLE = 'Healing recorded in 6s (thousand HP)'
export const SONG_HITS: { triggers: number, categories: GenshinStatKey[], group: string } = {
  triggers: 5,
  categories: ['normalDmg', 'chargedDmg', 'plungingDmg', 'skillDmg', 'burstDmg'],
  group: 'song-of-days-past',
}
export const songFlat = (thousands: number) => 80 * Math.min(15, thousands)
// Thousand HP a wearer records at first, our estimate
export const songHealing = (wearer: GenshinCharacter) => ({ full: 15, minor: 3, none: 0 })[healing(wearer) ?? 'none']

// Whether a character of this element can trigger a reaction with this party. Anemo and Geo leave nothing on the enemy to react
// with, and don't react with Dendro; neither does Cryo
const REACTS: Record<Element, Element[]> = {
  Pyro: ['Hydro', 'Electro', 'Cryo', 'Dendro'],
  Hydro: ['Pyro', 'Electro', 'Cryo', 'Dendro'],
  Electro: ['Pyro', 'Hydro', 'Cryo', 'Dendro'],
  Cryo: ['Pyro', 'Hydro', 'Electro'],
  Dendro: ['Pyro', 'Hydro', 'Electro'],
  Anemo: ['Pyro', 'Hydro', 'Electro', 'Cryo'],
  Geo: ['Pyro', 'Hydro', 'Electro', 'Cryo'],
}
// Whether a reaction that character triggers can have one of these elements in it (a Hydro-related one)
export const reactsAbout = (about: Element[], element: Element | undefined, party: Element[]) =>
  element === undefined || REACTS[element].some((other) => party.includes(other) && (about.includes(element) || about.includes(other)))
export const reactsWith = (element: Element | undefined, party: Element[]) => element === undefined || REACTS[element].some((other) => party.includes(other))
