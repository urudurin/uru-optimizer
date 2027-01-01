// How much Energy Regen guides ask for, where one says so: these win over our own estimate (damage/energy.ts), which only
// knows the energy each line gives and misses what skills restore on their own. Read Dec 30 2026 from WuWa Wiki's character
// pages (wuwawiki.com, 4.0) and Kuro's guide site (already quoted in statPriorities.ts); 'search' ones were only seen in a
// search result, so they are unverified. A fan site's recommendations, not measurements.
// Numbers that are about a buff growing with Energy Regen (Suisui 260, Lily 260, Mornye 250 to 260) belong to the support
// score, and Brant's 250 to 280 to his ATK, which grows with it.

export type EnergyTarget = {
  need: number,
  confidence: 'sourced' | 'unverified',
  note: string,
  // The need with one of these on the team, where a teammate's energy changes it. 100: nothing to build
  withMate?: Record<string, number>,
  // The need wearing this full set, whoever is on the team. 100: nothing to build
  withSet?: Record<string, number>,
}

const wiki = (need: number, note = 'WuWa Wiki'): EnergyTarget => ({ need, confidence: 'sourced', note })
const search = (need: number): EnergyTarget => ({ need, confidence: 'unverified', note: 'search result' })

export const ENERGY_TARGETS: Record<string, EnergyTarget> = {
  'rover-aero': wiki(150, 'WuWa Wiki: his Liberation is the main heal'),
  'verina': wiki(230),
  'buling': wiki(165),
  'the-shorekeeper': wiki(230, 'WuWa Wiki; Kuro\'s guide says until 250'),
  'youhu': wiki(160, 'Kuro\'s guide'),
  'hsin': wiki(120, 'Kuro\'s guide: 118'),
  'suoming': wiki(120, 'Kuro\'s guide: 118'),
  'cartethyia': wiki(120),
  'camellya': wiki(115),
  'calcharo': wiki(120, 'WuWa Wiki: Mercy and Death Messenger give energy back'),
  // The stat goals on WuWa Wiki's pages, read Dec 31 2026, rounded to whole percents
  'aemeath': wiki(120),
  'anna': wiki(125),
  'augusta': wiki(120),
  'baizhi': wiki(220),
  'cantarella': wiki(138),
  'carlotta': wiki(110),
  'changli': wiki(120),
  'chisa': wiki(120),
  'chixia': wiki(125),
  'ciaccona': wiki(120),
  'danjin': wiki(118),
  'denia': wiki(120),
  'encore': wiki(120),
  'galbrena': wiki(120),
  'hiyuki': wiki(120),
  'iuno': wiki(125),
  'jianxin': wiki(132),
  'jingran': wiki(120),
  'jiyan': wiki(120),
  'lingyang': wiki(123),
  'lucy': wiki(120),
  'lumi': wiki(120),
  'lupa': wiki(120),
  'luuk-herssen': wiki(120),
  'lynae': wiki(125),
  'mortefi': wiki(130),
  'phoebe': wiki(125),
  'qingxiao': wiki(120),
  'qiuyuan': wiki(130),
  'rebecca': wiki(120),
  'roccia': wiki(125),
  'rover-electro': wiki(125),
  'rover-havoc': wiki(120),
  'rover-spectro': wiki(130),
  'sanhua': wiki(150),
  'sigrika': wiki(133),
  'taoqi': wiki(175),
  'xiangli-yao': wiki(120),
  'yangyang': wiki(128),
  'yangyang-xuanling': wiki(118),
  'yinlin': wiki(130),
  'yuanwu': wiki(120),
  'zani': wiki(120),
  // The user's own numbers (Dec 31 2026): 160 or more with Jiyan, 145 with Iuno, both with the Shorekeeper, and none as a damage
  // dealer, which his own-damage set stands for
  'aalto': { ...wiki(160, 'with Jiyan and the Shorekeeper'), withMate: { iuno: 145 }, withSet: { 'sierra-gale': 100 } },
  // The user's own numbers (Dec 31 2026), with Carlotta and the Shorekeeper: 116 on Moonlit Clouds, 128 or more on Empyrean Anthem
  'zhezhi': { ...wiki(128, 'with Carlotta and the Shorekeeper, on Empyrean Anthem'), withSet: { 'moonlit-clouds': 116 } },
  // The user's own numbers (Dec 31 2026): 100 to 125 or more, the low end with Zhezhi and the high end with Yinlin, both with
  // the Shorekeeper
  'jinhsi': { ...wiki(125, 'with Yinlin and the Shorekeeper'), withMate: { zhezhi: 100 } },
}

// A Liberation that costs energy, but no line of it in the default rotation and no guide read
export const ENERGY_NOT_KNOWN: Record<string, string> = {
  suisui: 'guides only give the Energy Regen her buff wants (260), which the support score counts',
}
