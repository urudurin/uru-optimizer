import { inferAscension } from 'lib/games/genshin/stats/ascension'
import type { BuffContext } from 'lib/games/genshin/team/buffs'
import type {
  Element,
  GenshinCharacter,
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
const NIGHTSOUL = new Set([
  ...['Chasca', 'Citlali', 'Iansan', 'Ifa', 'Kachina', 'Kinich', 'Mavuika', 'Mualani', 'Ororon', 'TravelerPyro', 'Varesa', 'Xilonen'],
])
export const cinderCityBonus = (wearerId: string) => (NIGHTSOUL.has(wearerId) ? 40 : 12)
