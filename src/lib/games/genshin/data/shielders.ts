import type { GenshinCharacter } from 'lib/games/genshin/types'

// Who creates a shield, for the weapons that ask their wearer for one (Starcaller's Watch, Fractured Halo, Angelos'
// Heptades), from the kits' in-game texts and genshin-optimizer's sheets (MIT, Copyright (c) 2020 frzyc; read
// Dec 30 2026). The number is the constellation it starts at.
const SHIELDERS: Record<string, number> = {
  ...Object.fromEntries(
    [
      'Baizhu',
      'Candace',
      'Citlali',
      'Dahlia',
      'Danica',
      'Diona',
      'Ineffa',
      'Kirara',
      'LanYan',
      'Layla',
      'Nicole',
      'Noelle',
      'Thoma',
      'Valeriy',
      'Xinyan',
      'YunJin',
      'Zhongli',
    ].map((id) => [id, 0]),
  ),
  Beidou: 1,
  Columbina: 1,
  Kaeya: 4,
  Sigewinne: 2,
  Yanfei: 4,
}

export const makesShield = (character: GenshinCharacter): boolean => character.constellation >= (SHIELDERS[character.id] ?? Infinity)
