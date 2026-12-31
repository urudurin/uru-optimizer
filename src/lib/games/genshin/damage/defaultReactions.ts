import type {
  Reaction,
  TransformativeReaction,
} from 'lib/games/genshin/damage/damage'
import type { Element } from 'lib/games/genshin/types'

// The reactions of a default rotation, by team. Only with a team: without one nothing says who brings the other element.
// Every number is our own estimate (unverified, reviewed Dec 30 2026), leaning on what KQM's guides say about which
// attacks have no internal cooldown and how many react in a combo (listed in DATA-SOURCES.md). Edit them on the Rotation card.

// Percent of a character's elemental hits that Vaporize, Melt, Aggravate or Spread, weighing the big hits more
const REACTING_SHARE: Record<string, number> = {
  // Pyro. Charged Attacks without a cooldown: Hu Tao, Yanfei; Pyronado and Gaming's plunges too
  HuTao: 80,
  Yanfei: 60,
  Xiangling: 80,
  Gaming: 85,
  // His Skill has no cooldown, his infused strings and the Burst's ticks do
  Diluc: 50,
  // Hits 1, 4 and 7 of the 7 in her string
  Yoimiya: 45,
  Dehya: 40,
  Arlecchino: 35,
  // About half of her cyclic Charged Attacks in the Burst
  Mavuika: 50,
  // Melts every Skill and Burst cast of his dark form, and some of the dragon's 15 hits
  Durin: 40,
  Klee: 35,
  Bennett: 50,
  Lyney: 40,
  // Hydro. Sharky's Bite has no cooldown; the other four keep Hydro on the enemy for their Pyro teammates instead
  Mualani: 90,
  Tartaglia: 20,
  KamisatoAyato: 15,
  Yelan: 15,
  Xingqiu: 15,
  // At most 6 Cryo applications every 5s
  Lohen: 30,
  // Frostflake Arrows and their Bloom have cooldowns of their own
  Ganyu: 60,
  Wriothesley: 35,
  Rosaria: 40,
  // Electro. Four of the Burst's hits, and about one in three of the infused attacks
  Keqing: 40,
  // One hit of each round of three totems, every hit of the Burst
  YaeMiko: 45,
  Cyno: 35,
  Sethos: 40,
  Fischl: 35,
  RaidenShogun: 30,
  Clorinde: 35,
  // Dendro. Scalespiker Cannons have no cooldown to speak of
  Kinich: 60,
  // 18 Spreads in two rotations of about 44 hits
  Tighnari: 40,
  // Two of a 3-Mirror Projection Attack's hits every other time
  Alhaitham: 40,
  // Every Tri-Karma Purification, one in three Normal Attacks
  Nahida: 50,
}

export function defaultReaction(characterId: string, element: Element | undefined, teamElements: Element[]): { reaction: Reaction, reactionShare: number } {
  const share = REACTING_SHARE[characterId]
  const has = (other: Element) => teamElements.includes(other)
  const reaction: Reaction = share === undefined
    ? 'none'
    : element === 'Pyro' && has('Cryo') && (characterId === 'Mavuika' || !has('Hydro'))
    ? 'melt'
    : (element === 'Pyro' && has('Hydro')) || (element === 'Hydro' && has('Pyro'))
    ? 'vaporize'
    : element === 'Cryo' && has('Pyro')
    ? 'melt'
    : element === 'Electro' && has('Dendro')
    ? 'aggravate'
    : element === 'Dendro' && has('Electro')
    ? 'spread'
    : 'none'
  return { reaction, reactionShare: reaction === 'none' ? 100 : share }
}

type TeamReactions = (teamElements: Element[]) => Partial<Record<TransformativeReaction, number>>

const when = (met: boolean, reactions: Partial<Record<TransformativeReaction, number>>) => (met ? reactions : {})

// Reactions with damage of their own, triggers per rotation. The Lunar ones are the whole team's hits: what the character
// adds to them depends on their rank (damage.ts CONTRIBUTION_WEIGHTS)
const TEAM_REACTIONS: Record<string, TeamReactions> = {
  // Two rushes, four plunges and the kicks
  Varesa: (team) => when(team.includes('Pyro'), { overloaded: 6 }),
  // About one per 2.5s or 3 hits of Night Vigil and the Burst
  Clorinde: (team) => when(team.includes('Pyro'), { overloaded: 7 }),
  // 14 discharges with a cooldown, shared between the elements that are there
  Beidou: (team) => {
    const both = team.includes('Pyro') && team.includes('Hydro')
    return {
      ...when(team.includes('Pyro'), { overloaded: both ? 3 : 5 }),
      ...when(team.includes('Hydro'), { electrocharged: both ? 3 : 5 }),
    }
  },
  // The thundercloud strikes about every 2.2s
  Flins: (team) => when(team.includes('Hydro'), { lunarcharged: 8 }),
  Ineffa: (team) => when(team.includes('Hydro'), { lunarcharged: 8 }),
  // Whichever Lunar reaction her Hydro makes: the Skill's Gravity Interference goes by the same order
  Columbina: (team) => (team.includes('Electro') ? { lunarcharged: 8 } : when(!team.includes('Dendro') && team.includes('Geo'), { lunarcrystallize: 9 })),
  // Three triggers, then each of the three Moondrifts hits: one hit per trigger, about one every 2.2s
  Zibai: (team) => when(team.includes('Hydro'), { lunarcrystallize: 9 }),
  Linnea: (team) => when(team.includes('Hydro'), { lunarcrystallize: 9 }),
  // Dendro Cores of their own that burst; an Electro teammate turns most of them into Hyperblooms
  Nahida: (team) => when(team.includes('Hydro'), { bloom: team.includes('Electro') ? 2 : 6 }),
  Alhaitham: (team) => when(team.includes('Hydro'), { bloom: team.includes('Electro') ? 2 : 6 }),
  // His Electro hits the cores: Hyperbloom, not Bloom
  Cyno: (team) => when(team.includes('Hydro') && team.includes('Dendro'), { hyperbloom: 5 }),
  // Four ticks a second for about 15s, about two thirds of them his
  Kinich: (team) => when(team.includes('Pyro'), { burning: 40 }),
}

export const defaultTeamReactions = (characterId: string, teamElements: Element[]) => TEAM_REACTIONS[characterId]?.(teamElements) ?? {}

// Superconducts per rotation of the characters played for Physical DMG, whose teams keep it up. Its own hit is small
export const DEFAULT_SUPERCONDUCTS: Record<string, number> = { Eula: 5, Razor: 5, Freminet: 4 }

// Swirls of Anemo characters who are played for their own damage, only with a team that has something to swirl
export const TEAM_SWIRLS: Record<string, number> = {
  Varka: 5,
  Vesna: 6,
  Wanderer: 4,
  Chasca: 3,
}

export const REACTING_CHARACTERS = [...new Set([...Object.keys(REACTING_SHARE), ...Object.keys(TEAM_REACTIONS), ...Object.keys(TEAM_SWIRLS)])]
