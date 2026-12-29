import type { GenshinCharacter } from 'lib/games/genshin/types'

// Who heals, for the 4-piece sets that turn healing into damage (Ocean-Hued Clam, Song of Days Past): the characters whose
// genshin-optimizer sheets (MIT, Copyright (c) 2020 frzyc; read Dec 29 2026) have healing. Ours: 'minor' for a little or
// only their own healing, which fills far less of what the sets record. constellation: the healing starts there

type Healer = { minor?: boolean, constellation?: number }

const MINOR: Healer = { minor: true }

const HEALERS: Record<string, Healer> = {
  ...Object.fromEntries([
    'Baizhu',
    'Barbara',
    'Bennett',
    'Charlotte',
    'Chevreuse',
    'Diona',
    'Dori',
    'Escoffier',
    'Furina',
    'Ifa',
    'Jahoda',
    'Jean',
    'KukiShinobu',
    'Linnea',
    'Mika',
    'Noelle',
    'Qiqi',
    'SangonomiyaKokomi',
    'Sayu',
    'Sigewinne',
    'Vodyanitsa',
    'Xianyun',
    'Xilonen',
    'Yaoyao',
    'YumemizukiMizuki',
  ].map((id) => [id, {}])),
  ...Object.fromEntries([
    'Alyosha',
    'Arlecchino',
    'Dehya',
    'Gaming',
    'HuTao',
    'Iansan',
    'Kaeya',
    'Kaveh',
    'Lynette',
    'Lyney',
    'Neuvillette',
    'Wriothesley',
    'Xingqiu',
  ].map((id) => [id, MINOR])),
  Fischl: { minor: true, constellation: 4 },
  Gorou: { minor: true, constellation: 4 },
  Lauma: { minor: true, constellation: 1 },
  Zhongli: { minor: true, constellation: 6 },
}

export function healing({ id, constellation }: Pick<GenshinCharacter, 'id' | 'constellation'>): 'full' | 'minor' | undefined {
  const healer = HEALERS[id]
  if (!healer || constellation < (healer.constellation ?? 0)) return undefined
  return healer.minor ? 'minor' : 'full'
}

export const HEALER_IDS = Object.keys(HEALERS)
