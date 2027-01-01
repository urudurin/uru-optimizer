import type { GenshinStatKey } from 'lib/games/genshin/types'
import type { SupportAmount } from 'lib/games/shared/supportScore'

// Each support's main heal or shield at talent level 9, for the support score (shared/supportScore.ts), from
// genshin-optimizer's generated stats and talent labels (MIT, Copyright (c) 2020 frzyc; read Dec 29 2026). A kit's heals
// scale alike, so one stands for all. Not here, since they're built for something else than their heal or shield:
// Kuki Shinobu and Sayu (Elemental Mastery) and Yun Jin (DEF). Personal, non-commercial use.

type Amounts = SupportAmount<GenshinStatKey>[]
const heal = (stat: GenshinStatKey, percent: number, flat: number): Amounts => [{ kind: 'heal', stat, percent, flat }]
const shield = (stat: GenshinStatKey, percent: number, flat: number): Amounts => [{ kind: 'shield', stat, percent, flat }]

export const SUPPORT_AMOUNTS: Record<string, Amounts> = {
  SangonomiyaKokomi: heal('hp', 7.48, 862),
  Baizhu: heal('hp', 13.6, 1567),
  Dori: heal('hp', 11.34, 1305),
  Barbara: heal('hp', 29.92, 3445),
  Yaoyao: heal('hp', 2.91, 336),
  Chevreuse: heal('hp', 4.53, 522),
  Bennett: heal('hp', 10.2, 1174),
  Mika: heal('hp', 4.13, 476),
  Xilonen: heal('def', 176.8, 1018),
  Xianyun: heal('atk', 73.11, 548),
  Qiqi: heal('atk', 153, 1174),
  Jahoda: heal('atk', 135.8, 1018),
  Charlotte: heal('atk', 436.2, 3271),
  Ifa: heal('elementalMastery', 34.27, 98),
  Diona: [...shield('hp', 12.24, 1409), ...heal('hp', 9.07, 1044)],
  Candace: shield('hp', 20.4, 2350),
  Layla: shield('hp', 18.36, 2115),
  Kirara: shield('hp', 17, 1957),
  Thoma: shield('hp', 12.24, 1410),
  Dahlia: shield('hp', 5.71, 658),
  LanYan: shield('atk', 470, 2350),
  Nicole: shield('atk', 376, 2820),
  Valeriy: shield('atk', 355.1, 2663),
  // Supports off the field only (recommendations.ts offField.support); read Dec 31 2026
  Zhongli: shield('hp', 21.76, 2506),
  Jean: heal('atk', 427, 3132),
  Sigewinne: heal('hp', 4.76, 548),
  Citlali: shield('elementalMastery', 979.2, 2820),
}
