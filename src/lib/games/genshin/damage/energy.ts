import {
  moonsignLevel,
  type Rotation,
} from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { BURST_ENERGY_COST } from 'lib/games/genshin/damage/kitScalings'
import {
  ENERGY_NOT_KNOWN,
  ENERGY_TARGETS,
} from 'lib/games/genshin/data/energyTargets'
import { GENSHIN_RECOMMENDATIONS } from 'lib/games/genshin/data/recommendations'
import { isSupport } from 'lib/games/genshin/data/statPriorities'
import { ABSORBED } from 'lib/games/genshin/team/partyConditions'
import type {
  Element,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import {
  energyNeedOf,
  estimatedNeed,
} from 'lib/games/shared/energyNeed'

// The Energy Recharge a character needs to have their Burst back every rotation of about 20 seconds: its cost against
// the particles the team makes. Costs are genshin-optimizer's (kitScalings.ts). The game's rules: a particle gives 3
// energy to its own element, 1 to others and 2 when it has none, and a party of four gets 60% of that off the field.

// Elemental Particles a character's Skill makes in about 20 seconds, as our default rotation uses it, rounded. Per cast
// they follow the KQM community's tests (Elemental Skill Particles Database, updated for 3.4, and its character guides,
// read 2026-12-30); 3.5 to 5.8 characters mostly aren't in either and are our own estimates.
// Every character is here or in PARTICLES_WITHOUT_SOURCE below (shared/completeness.test.ts)
export const PARTICLES: Record<string, number> = {
  KamisatoAyaka: 9,
  Jean: 5,
  Eula: 4,
  YunJin: 2,
  Lisa: 5,
  TravelerAnemo: 7,
  TravelerGeo: 7,
  TravelerElectro: 1,
  TravelerDendro: 5,
  TravelerHydro: 7,
  Barbara: 0,
  Kaeya: 5,
  Diluc: 8,
  Razor: 9,
  Amber: 4,
  Venti: 6,
  Xiangling: 4,
  Beidou: 4,
  Xingqiu: 5,
  Xiao: 6,
  Ningguang: 3.5,
  Klee: 8,
  Zhongli: 5,
  Fischl: 6.7,
  Bennett: 4.5,
  Tartaglia: 5,
  Noelle: 0,
  Qiqi: 0,
  Chongyun: 4,
  Ganyu: 8,
  Albedo: 7,
  Diona: 4,
  Mona: 3.5,
  Keqing: 5,
  Sucrose: 4,
  Xinyan: 4,
  Rosaria: 6,
  HuTao: 5,
  KaedeharaKazuha: 3,
  Yanfei: 6,
  Yoimiya: 4,
  Thoma: 3.5,
  RaidenShogun: 7,
  Sayu: 4,
  SangonomiyaKokomi: 4,
  Gorou: 2,
  KujouSara: 3,
  AratakiItto: 3.5,
  YaeMiko: 7,
  ShikanoinHeizou: 6,
  Yelan: 4,
  Kirara: 3,
  Aloy: 5,
  Shenhe: 3,
  KukiShinobu: 4,
  KamisatoAyato: 5,
  Collei: 6,
  Dori: 2,
  Tighnari: 3.5,
  Nilou: 4.5,
  Cyno: 7,
  Candace: 2,
  Nahida: 8,
  Layla: 4,
  Wanderer: 6,
  Faruzan: 2,
  Yaoyao: 4,
  Alhaitham: 7,
  Dehya: 3,
  Mika: 4,
  Kaveh: 4,
  Baizhu: 7,
  Lynette: 4,
  Lyney: 5,
  Freminet: 2,
  Wriothesley: 5,
  Neuvillette: 8,
  Charlotte: 3,
  Furina: 5,
  Chevreuse: 4,
  Navia: 7,
  Gaming: 4,
  Xianyun: 5,
  Chiori: 6,
  Sigewinne: 4,
  Arlecchino: 5,
  Sethos: 4,
  Clorinde: 5,
  Emilie: 4,
  Kachina: 3,
  Kinich: 5,
  Mualani: 4,
  Xilonen: 4,
  Chasca: 5,
  Ororon: 3,
  Citlali: 5,
  LanYan: 3,
  YumemizukiMizuki: 4,
  Iansan: 4,
  Escoffier: 4,
  // Newer characters: from KQM's guides
  Flins: 5,
  Dahlia: 3,
  Durin: 4,
  Zibai: 4,
  Illuga: 4.5,
  Lohen: 5,
  Linnea: 6,
  Prune: 5,
  Sandrone: 4,
  Alyosha: 5,
  // Not stated there: our own estimates, set so the need fits the Energy Recharge those guides ask for
  Varesa: 5,
  Ifa: 4,
  Ineffa: 6.5,
  Lauma: 5.5,
  Aino: 3,
  Jahoda: 4,
  Columbina: 4.5,
  Nicole: 5,
  Vodyanitsa: 4,
  Odette: 5,
  // The KQM library's particles per cast (read 2026-12-30); how often in 20 seconds is our estimate
  Mitya: 5,
  Valeriy: 3,
  Danica: 5,
  Anastasya: 5,
  TravelerCryo: 3,
  Vesna: 5,
}

// Counted as an average teammate
export const PARTICLES_WITHOUT_SOURCE: Record<string, string> = {
  Nefer: 'no count found; KQM asks for no Energy Recharge',
  Varka: 'no count found; KQM advises against Energy Recharge on him',
  TravelerPyro: 'no count found; KQM gives the need itself',
  Skirk: 'her Burst uses no energy',
  Mavuika: 'her Burst uses no energy',
}

// Energy a kit gives back as is: Venti's Burst to himself, Raiden Shogun's to the whole team, Durin's
// Skill to himself (talent level 9)
const OWN_REFUND: Record<string, number> = { Venti: 15, RaidenShogun: 24, Durin: 30 }
// What constellations give back to their owner in about 20 seconds, whatever the Energy Recharge: the amounts and limits are
// genshin-optimizer's in-game text, how often they happen against one enemy is our estimate. The highest one reached counts.
// Characters with a guide's own number (atConstellation) use that instead. Not counted: an extra Skill charge (Sucrose, Lynette,
// Xianyun) and the Cryo Traveler's C1, whose limit isn't clear. Energy for teammates: MATE_ENERGY below
const CONSTELLATION_ENERGY: Record<string, Record<number, { energy: number, onField?: boolean }>> = {
  Albedo: { 1: { energy: 12 } },
  AratakiItto: { 2: { energy: 18, onField: true } },
  Danica: { 1: { energy: 20 } },
  Dehya: { 4: { energy: 12, onField: true } },
  Diona: { 1: { energy: 15 } },
  Freminet: { 2: { energy: 9, onField: true } },
  Ganyu: { 1: { energy: 10, onField: true } },
  KaedeharaKazuha: { 4: { energy: 6 } },
  Kaeya: { 6: { energy: 15 } },
  Mitya: { 1: { energy: 10 } },
  Navia: { 1: { energy: 9, onField: true } },
  Rosaria: { 4: { energy: 5 } },
  SangonomiyaKokomi: { 4: { energy: 12, onField: true } },
  Sayu: { 4: { energy: 6, onField: true } },
  ShikanoinHeizou: { 4: { energy: 10, onField: true } },
  Thoma: { 4: { energy: 15 } },
  TravelerDendro: { 1: { energy: 7 } },
  TravelerGeo: { 4: { energy: 5 } },
  YaeMiko: { 1: { energy: 24 }, 4: { energy: 48 } },
  Yaoyao: { 2: { energy: 12 } },
  YumemizukiMizuki: { 4: { energy: 20 } },
}
const TEAM_REFUND: Record<string, number> = { RaidenShogun: 24 }

type MateEnergy = {
  // The constellation it takes
  from?: number,
  energy: number,
  field?: 'on' | 'off',
  element?: Element,
  // own: this character's element
  party?: (elements: Set<Element>, ids: string[], own?: Element) => boolean,
}

// The same from passives (reached by level 80) and Bursts at talent level 9, already in a guide's number for its own team
const MATE_PASSIVES: Record<string, MateEnergy> = {
  // 2.4 every 2s of the 12s Burst to the connected character
  Dori: { energy: 14, field: 'on' },
  // 1 per Falling Thunder (15, as in the default rotation) and 4 for each of 2 Abundance Amulets
  TravelerElectro: { energy: 23, field: 'on' },
  // 3, three times a Skill
  Ororon: { energy: 9, field: 'on' },
  // 1.2 for each 100% Energy Recharge of hers, one Ambush
  KujouSara: { energy: 2 },
  // To the members of the element Wind's Grand Ode absorbs: only sure with one such element in the party
  Venti: { energy: 15, party: (elements, _, own) => own !== undefined && ABSORBED.includes(own) && ABSORBED.filter((e) => elements.has(e)).length === 1 },
  // 2 per Charged Attack CRIT Hit, 5 Charged Attacks
  Klee: { energy: 6, field: 'off' },
}

// What a teammate's constellation gives this character in about 20 seconds, whatever the Energy Recharge: genshin-optimizer's
// in-game text, how often is our estimate. field: where this character has to be. Klee and Cyno stand on the field for theirs
const only = (elements: Set<Element>, ...allowed: Element[]) => [...elements].every((element) => allowed.includes(element))
const MATE_ENERGY: Record<string, MateEnergy> = {
  // 3 every 3s of the 10s Burst
  Klee: { from: 6, energy: 9, field: 'off' },
  // 3 per Electro reaction of theirs, 5 times a Burst
  Cyno: {
    from: 4,
    energy: 15,
    field: 'off',
    party: (elements) => (['Pyro', 'Hydro', 'Cryo', 'Dendro'] as const).some((element) => elements.has(element)),
  },
  // Electro members, each time the Source Samples start: once a rotation
  Xilonen: { from: 2, energy: 25, element: 'Electro' },
  // 3 every 3.5s of Stellar-Conduct DMG behind the shield. The text says other party members: only counted off the field
  Danica: { from: 4, energy: 12, field: 'off', party: (elements) => elements.has('Cryo') },
  // 6 every 10s to the active character who triggers Overloaded, in a party of only Pyro and Electro
  Chevreuse: { from: 1, energy: 12, field: 'on', party: (elements) => elements.has('Electro') && only(elements, 'Pyro', 'Electro') },
  // 6 to the active character per Gravity Interference, when it's mostly Lunar-Charged
  Columbina: {
    from: 1,
    energy: 12,
    field: 'on',
    party: (elements, ids) => elements.has('Electro') && !elements.has('Dendro') && !elements.has('Geo') && moonsignLevel(ids) >= 2,
  },
}

// Cheaper special Bursts: the line that stands for one cast, and what a cast costs (genshin-optimizer skillParam).
// Rotations with the full Burst instead cost that
const SPECIAL_BURSTS: Record<string, { line: string, cost: number }> = {
  Flins: { line: 'burst:Thunderous Symphony DMG', cost: 30 },
  Varesa: { line: 'burst:Volcano Kablam DMG', cost: 30 },
}

function burstCost(characterId: string, bursts: string[], counts: Record<string, number>): number | undefined {
  const special = SPECIAL_BURSTS[characterId]
  const specialOnly = special && bursts.every((key) => key.startsWith(special.line.replace(/ DMG$/, '')))
  return specialOnly ? special.cost * (counts[special.line] ?? 1) : BURST_ENERGY_COST[characterId]
}

const SAME_ELEMENT = 3
const OTHER_ELEMENT = 1
const NO_ELEMENT = 2
const OFF_FIELD = 0.6
// Someone off the field catches about half of their own particles before swapping out
const OWN_OFF_FIELD = (1 + OFF_FIELD) / 2
const AVERAGE_PARTICLES = 4
// What enemies drop on the way, without an element
const ENEMY_PARTICLES = 6
const TEAMMATES = 3

type Mate = { particles: number, same: boolean, refund: number }

// The entry of the highest constellation reached
const reached = <T>(table: Record<number, T> | undefined, constellation = 0): T | undefined => {
  const from = Object.keys(table ?? {}).map(Number).filter((c) => c <= constellation)
  return from.length > 0 ? table![Math.max(...from)] : undefined
}

function constellationEnergy(characterId: string, constellation: number | undefined, onField: boolean): number {
  const given = reached(CONSTELLATION_ENERGY[characterId], constellation)
  return given && (onField || !given.onField) ? given.energy : 0
}

function energyFromMates(table: Record<string, MateEnergy>, characterId: string, mates: PartyMember[], onField: boolean): number {
  const ids = [characterId, ...mates.flatMap(({ id }) => id ?? [])]
  const own = elementOfCharacter(characterId)
  const elements = new Set(ids.flatMap((id) => elementOfCharacter(id) ?? []))
  return mates.reduce((sum, { id, constellation = 0 }) => {
    const given = id ? table[id] : undefined
    if (!given || constellation < (given.from ?? 0)) return sum
    if (given.field && (given.field === 'on') !== onField) return sum
    if (given.element && given.element !== own) return sum
    return given.party && !given.party(elements, ids, own) ? sum : sum + given.energy
  }, 0)
}

export function estimatedEnergyRecharge(
  characterId: string,
  rotation: Rotation,
  teammates: string[],
  onField: boolean,
  constellation = 0,
  // From teammates' constellations
  given = 0,
): number | undefined {
  const bursts = Object.keys(rotation.counts).filter((key) => key.startsWith('burst:') && rotation.counts[key] > 0)
  const cost = burstCost(characterId, bursts, rotation.counts)
  const own = PARTICLES[characterId]
  if (cost === undefined || own === undefined || bursts.length === 0) return undefined
  const element = elementOfCharacter(characterId)
  // Empty slots: a teammate of the same element, then others
  const mates = Array.from({ length: TEAMMATES }, (_, i): Mate => {
    const id = teammates[i]
    if (!id) return { particles: AVERAGE_PARTICLES, same: teammates.length === 0 && i === 0, refund: 0 }
    return { particles: PARTICLES[id] ?? AVERAGE_PARTICLES, same: elementOfCharacter(id) === element, refund: TEAM_REFUND[id] ?? 0 }
  })
  const field = onField ? 1 : OFF_FIELD
  const scaled = own * SAME_ELEMENT * (onField ? 1 : OWN_OFF_FIELD)
    + mates.reduce((sum, mate) => sum + mate.particles * (mate.same ? SAME_ELEMENT : OTHER_ELEMENT) * field, 0)
    + ENEMY_PARTICLES * NO_ELEMENT * field
  return estimatedNeed({
    cost,
    scaled,
    flat: given + energyFromMates(MATE_PASSIVES, characterId, teammates.map((id) => ({ id })), onField) + (OWN_REFUND[characterId] ?? 0)
      + constellationEnergy(characterId, constellation, onField) + mates.reduce((sum, mate) => sum + mate.refund, 0),
  })
}

// A teammate as far as energy goes
export type PartyMember = { id?: string, weapon?: string, constellation?: number }
// The weapons held, the character's own and the whole party's with it, the character's constellation, and the teammates
export type PartyWeapons = { own?: string, party: (string | undefined)[], constellation?: number, mates?: PartyMember[] }

export const partyWeapons = (character: GenshinCharacter, mates: PartyMember[] = []): PartyWeapons => ({
  mates,
  own: character.weapon?.id,
  constellation: character.constellation,
  party: [character.weapon?.id, ...mates.map((mate) => mate.weapon)],
})

export function energyRechargeNeed(
  characterId: string,
  rotation: Rotation,
  teammates: string[],
  onField: boolean,
  weapons?: PartyWeapons,
): number | undefined {
  return energyNeedOf(rotation.energyTarget, defaultEnergyRecharge(characterId, rotation, teammates, onField, weapons))
}

const MOST = 260
// What a Favonius weapon takes off the need: one's own 10 to 18%, a teammate's 10 to 15% (KQM's guides). Their tables already count
// about one on a teammate
const OWN_FAVONIUS = 0.85
const MATE_FAVONIUS = 0.88
const USUAL_MATE_FAVONIUS = 1

const isFavonius = (weapon: string | undefined): boolean => weapon?.startsWith('Favonius') ?? false

// A need with the Favonius weapons of the party; undefined when the 100% everyone has is enough
function withFavonius(need: number | undefined, { own, party }: PartyWeapons, counted = false): number | undefined {
  if (!need) return undefined
  const mates = party.filter(isFavonius).length - (isFavonius(own) ? 1 : 0)
  const less = (isFavonius(own) && !counted ? OWN_FAVONIUS : 1) * MATE_FAVONIUS ** Math.max(0, mates - USUAL_MATE_FAVONIUS)
  const left = less === 1 ? need : Math.round(need * less / 5) * 5
  return left > 100 ? left : undefined
}

// The need without a typed target: what a guide asks for (data/energyTargets.ts), moved by as much as our estimate moves between
// the Default team and this one; our estimate for everyone else. Supports never stay on the field, wherever the page's
// switch is
export function defaultEnergyRecharge(
  characterId: string,
  rotation: Rotation,
  teammates: string[],
  onField: boolean,
  weapons: PartyWeapons = { party: [] },
): number | undefined {
  const field = onField && !isSupport(characterId)
  const fromMates = energyFromMates(MATE_ENERGY, characterId, weapons.mates ?? [], field)
  const cost = BURST_ENERGY_COST[characterId]
  // The part of a need that stays when Energy comes off the Burst's cost
  const less = (need: number, energy: number) => (cost && energy > 0 ? Math.round(need * Math.max(0, 1 - energy / cost) / 5) * 5 : need)
  const sourced = ENERGY_TARGETS[characterId]
  if (!sourced || (sourced.offFieldOnly && field)) {
    return withFavonius(estimatedEnergyRecharge(characterId, rotation, teammates, field, weapons.constellation, fromMates), weapons)
  }
  const atConstellation = reached(sourced.atConstellation, weapons.constellation)
  const asked = atConstellation ?? sourced.need
  if (asked === 0) return undefined
  const usual = (GENSHIN_RECOMMENDATIONS[characterId]?.teammates ?? []).map((mate) => mate.id)
  if (sourced.bySameElement) {
    const team = teammates.length > 0 ? teammates : usual
    const same = 1 + team.filter((id) => elementOfCharacter(id) === elementOfCharacter(characterId)).length
    const at = (numbers: Record<number, number> = { 1: 0 }) => {
      const known = Object.keys(numbers).map(Number)
      return numbers[Math.min(Math.max(same, Math.min(...known)), Math.max(...known))]
    }
    const favonius = weapons.party.filter((id) => id?.startsWith('Favonius')).length
    const mate = team.find((id) => sourced.withTeammate?.[id]?.[same])
    const numbers = (!field && sourced.offFieldBySameElement)
      || reached(sourced.bySameElementAt, weapons.constellation)
      || (mate && sourced.withTeammate?.[mate])
      || sourced.bySameElement
    const need = less(at(numbers), fromMates)
      - (sourced.ownWeapon && weapons.own === sourced.ownWeapon.id ? at(sourced.ownWeapon.less) : 0)
      - favonius * at(sourced.favonius)
    return need > 100 ? need : undefined
  }
  // The Energy a constellation gives back comes off the Burst's cost, unless the guide's number already has it
  const own = atConstellation === undefined ? constellationEnergy(characterId, weapons.constellation, field) : 0
  const need = less(asked, own + fromMates)
  const final = (value: number) => withFavonius(value, weapons, sourced.withFavonius)
  if (teammates.length === 0 || usual.length === 0 || [...teammates].sort().join() === [...usual].sort().join()) return final(need)
  // How much the team changes it, by the C0 estimate: constellations are in the need already
  const [here, there] = [teammates, usual].map((team) => estimatedEnergyRecharge(characterId, rotation, team, field))
  if (!there) return final(need)
  // No estimate with this team: 100 is enough
  return final(Math.min(MOST, Math.max(100, Math.round(need * (here ?? 100) / there / 5) * 5)))
}

// The part of the damage a Burst without a damage line of its own stands for
export const burstShare = (characterId: string): number | undefined => ENERGY_TARGETS[characterId]?.share

// Whether the lack of a need means it isn't known, not that 100% is enough
export const energyNotKnown = (characterId: string): string | undefined => ENERGY_NOT_KNOWN[characterId]
