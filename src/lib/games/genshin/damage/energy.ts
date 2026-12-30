import type { Rotation } from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { BURST_ENERGY_COST } from 'lib/games/genshin/damage/kitScalings'
import {
  energyNeedOf,
  estimatedNeed,
} from 'lib/games/shared/energyNeed'

// The Energy Recharge a character needs to have their Burst back every rotation of about 20 seconds: its cost against
// the particles the team makes. Costs are genshin-optimizer's (kitScalings.ts). The game's rules: a particle gives 3
// energy to its own element, 1 to others and 2 when it has none, and a party of four gets 60% of that off the field.

// Elemental Particles a character's Skill makes in about 20 seconds, as our default rotation uses it. Written down by
// hand from general game knowledge, rounded and unverified (reviewed 2026-12-29). Characters missing here have no
// target of their own until you type one on the Rotation card, and count as an average teammate
const PARTICLES: Record<string, number> = {
  KamisatoAyaka: 9,
  Jean: 5,
  Eula: 4,
  YunJin: 2,
  Lisa: 5,
  TravelerAnemo: 7,
  TravelerGeo: 7,
  TravelerElectro: 3,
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
  Zhongli: 4,
  Fischl: 10,
  Bennett: 4.5,
  Tartaglia: 5,
  Noelle: 0,
  Qiqi: 0,
  Chongyun: 4,
  Ganyu: 4,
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
  YaeMiko: 9,
  ShikanoinHeizou: 5,
  Yelan: 4,
  Kirara: 3,
  Aloy: 5,
  Shenhe: 3,
  KukiShinobu: 4,
  KamisatoAyato: 5,
  Collei: 5,
  Dori: 2,
  Tighnari: 3.5,
  Nilou: 4.5,
  Cyno: 9,
  Candace: 2,
  Nahida: 8,
  Layla: 3,
  Wanderer: 8,
  Faruzan: 2,
  Yaoyao: 4,
  Alhaitham: 5,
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
  Chiori: 4,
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
}

// Energy a kit gives back as is: Venti's Burst to himself, Raiden Shogun's to the whole team
const OWN_REFUND: Record<string, number> = { Venti: 15, RaidenShogun: 24 }
const TEAM_REFUND: Record<string, number> = { RaidenShogun: 24 }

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

export function estimatedEnergyRecharge(characterId: string, rotation: Rotation, teammates: string[], onField: boolean): number | undefined {
  const cost = BURST_ENERGY_COST[characterId]
  const own = PARTICLES[characterId]
  const bursts = Object.entries(rotation.counts).some(([key, count]) => key.startsWith('burst:') && count > 0)
  if (cost === undefined || own === undefined || !bursts) return undefined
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
  return estimatedNeed({ cost, scaled, flat: (OWN_REFUND[characterId] ?? 0) + mates.reduce((sum, mate) => sum + mate.refund, 0) })
}

export function energyRechargeNeed(characterId: string, rotation: Rotation, teammates: string[], onField: boolean): number | undefined {
  return energyNeedOf(rotation.energyTarget, estimatedEnergyRecharge(characterId, rotation, teammates, onField))
}
