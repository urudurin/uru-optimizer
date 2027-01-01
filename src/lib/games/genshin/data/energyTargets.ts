// How much Energy Recharge theorycrafters ask for, where a guide says so: these win over our own estimate
// (damage/energy.ts). Read Dec 30 2026 from KQM's quick guides
// (keqingmains.com/q/<name>-quickguide/, the KQM library for a few), one page at a time, for the team our Default uses or the
// closest one listed. Guides differ by patch and count a Favonius proc or two, so take them as within 10 to 15.
// Constellations and energy weapons that lower a need aren't counted: type a target on the Rotation card for those.

export type EnergyTarget = {
  // 0: the guide advises against building Energy Recharge, or against a Burst every rotation
  need: number,
  // What the guide gives for this kind of team
  range?: [number, number],
  note: string,
  // The part of the damage that needs the Burst, for Bursts without a damage line of their own (our estimate)
  share?: number,
  // Only as an off-field support, and the same with any team; our estimate on the field
  offFieldOnly?: boolean,
}

const target = (low: number, high: number, need: number, note: string, share?: number): EnergyTarget => ({
  need,
  range: [low, high],
  note,
  ...(share ? { share } : {}),
})
const none = (note: string): EnergyTarget => ({ need: 0, note })

export const ENERGY_TARGETS: Record<string, EnergyTarget> = {
  // Supports and off-field damage
  Bennett: target(175, 220, 200, '2 Pyro'),
  Kaeya: target(150, 190, 170, '2 Cryo, off the field, 2 Skills'),
  Rosaria: target(145, 160, 150, '2 Cryo, no C4, 2 Skills'),
  Mona: target(180, 300, 215, '1 Hydro teammate'),
  Furina: target(150, 210, 180, '2 Hydro'),
  Citlali: target(170, 185, 175, '2 Cryo'),
  Prune: target(185, 205, 195, '2 Anemo, C0'),
  Nicole: target(155, 210, 180, '2 Pyro'),
  Chevreuse: target(175, 205, 190, 'Burst every rotation'),
  Vodyanitsa: target(210, 220, 210, '2 Hydro'),
  Columbina: target(165, 195, 180, '2 Hydro, off the field'),
  Baizhu: target(175, 225, 190, '2 Dendro, 2 Skills'),
  Thoma: target(210, 220, 215, '2 Pyro, C0 to C3'),
  SangonomiyaKokomi: target(185, 220, 200, 'on the field, 2 Hydro'),
  Emilie: target(135, 195, 165, 'solo Dendro, her own weapon'),
  Xianyun: target(190, 260, 200, 'her own weapon, 5 plunges'),
  KaedeharaKazuha: target(160, 200, 175, 'solo Anemo, 2 Skills'),
  Escoffier: target(130, 165, 150, '2 Cryo'),
  Faruzan: target(220, 240, 230, '2 Anemo, before C6'),
  Fischl: target(120, 140, 130, 'any'),
  Alyosha: target(145, 180, 160, '1 Electro teammate, C0'),
  Xilonen: target(170, 190, 180, 'solo Geo, 1 Skill'),
  Lisa: target(100, 160, 145, '2 Electro'),
  Lauma: target(140, 175, 160, '2 Dendro, without Nefer'),
  Nahida: target(100, 120, 110, 'Hyperbloom, on the field'),
  // The user's own number (Dec 31 2026)
  Danica: { ...target(220, 230, 220, 'as a support, off the field'), offFieldOnly: true },
  // As a support their Burst gives the team nothing we count: his shield, her healing and buff are from their Skills (our own
  // reading, Dec 31 2026)
  Zhongli: { ...none('his shield comes from his Skill'), offFieldOnly: true },
  Sigewinne: { ...none('her healing and buff come from her Skill'), offFieldOnly: true },
  // Our estimate fits what their guides ask for with a Burst every rotation
  Shenhe: { need: 195, note: 'our estimate, checked against KQM\'s guide' },
  Iansan: { need: 160, note: 'our estimate, checked against KQM\'s guide' },
  Sucrose: { need: 180, note: 'our estimate, checked against KQM\'s guide' },

  // Damage dealers who want their Burst every rotation
  Xiangling: target(220, 280, 220, 'with Bennett, before Favonius'),
  Wanderer: target(180, 220, 200, 'with Faruzan before C6'),
  Cyno: target(180, 200, 180, 'solo Electro'),
  RaidenShogun: target(130, 190, 160, '2 Electro'),
  Clorinde: target(120, 140, 130, '2 Electro'),
  KamisatoAyato: target(130, 160, 145, 'solo Hydro, 2 Skills'),
  YaeMiko: target(100, 110, 105, 'on the field with Fischl'),
  // Their Bursts have no damage line, but the plunges and the claw attacks need them
  Xiao: target(120, 170, 130, 'with C0 Faruzan and Xianyun', 0.7),
  AratakiItto: target(115, 125, 120, 'mono Geo', 0.7),
  YumemizukiMizuki: target(100, 130, 115, 'Burst every other rotation'),
  TravelerPyro: target(150, 175, 160, 'on the field'),

  // The guide says not to build it
  HuTao: none('a Burst every other rotation; Energy Recharge costs more than it gives'),
  Yoimiya: none('a Burst every 2 to 3 rotations'),
  Mualani: none('Burst when it happens to be ready'),
  Chasca: none('a Burst about every 2 rotations'),
  Arlecchino: none('her Burst is for healing, not every rotation'),
  Kinich: none('a Burst every other rotation'),
  Wriothesley: none('a Burst every other rotation'),
  Odette: none('a Burst every other rotation'),
  Lohen: none('a Burst every other rotation; Energy Recharge isn\'t worth it'),
  Nefer: none('a Burst every other rotation at 100%'),
  Varka: none('his Burst is mostly skipped'),
  Skirk: none('no energy: Serpent\'s Subtlety instead'),
  Mavuika: none('no energy: Fighting Spirit instead'),
}

// No guide read and no damage line to go by: the page says the need isn't known
export const ENERGY_NOT_KNOWN: Record<string, string> = {
  Barbara: 'her Burst only heals',
  Mika: 'no Burst line in his default rotation',
  Sethos: 'no Burst line in his default rotation',
  Linnea: 'no Burst line in her default rotation',
}
