// How much Energy Regen guides ask for, where one says so: these win over our own estimate (damage/energy.ts), which only
// knows the energy each line gives and misses what skills restore on their own. Read Dec 30 2026 from WuWa Wiki's character
// pages (wuwawiki.com, 4.0) and Kuro's guide site (already quoted in statPriorities.ts); 'search' ones were only seen in a
// search result, so they are unverified. A fan site's recommendations, not measurements.
// Numbers that are about a buff growing with Energy Regen (Suisui 260, Lily 260, Mornye 250) belong to the support score.

export type EnergyTarget = { need: number, confidence: 'sourced' | 'unverified', note: string }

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
  'zani': search(120),
  'rebecca': search(120),
  'jingran': search(120),
  'iuno': search(125),
}

// A Liberation that costs energy, but no line of it in the default rotation and no guide read
export const ENERGY_NOT_KNOWN: Record<string, string> = {
  suisui: 'guides only give the Energy Regen her buff wants (260), which the support score counts',
}
