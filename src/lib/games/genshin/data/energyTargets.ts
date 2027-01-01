// How much Energy Recharge theorycrafters ask for, where a guide says so: these win over our own estimate
// (damage/energy.ts). Read Dec 30 2026 from KQM's quick guides
// (keqingmains.com/q/<name>-quickguide/, the KQM library for a few), one page at a time, for the team our Default uses or the
// closest one listed. Guides differ by patch and count a Favonius proc or two, so take them as within 10 to 15.
// Constellations count: the guide's own number for one (atConstellation), else what its text gives back
// (damage/energy.ts). Of the weapons only Favonius ones do: type a target on the Rotation card for others, like a Sacrificial one.

export type EnergyTarget = {
  // 0: the guide advises against building Energy Recharge, or against a Burst every rotation
  need: number,
  // What the guide gives for this kind of team
  range?: [number, number],
  note: string,
  // The part of the damage that needs the Burst, for Bursts without a damage line of their own (our estimate)
  share?: number,
  // Only as an off-field support; our estimate on the field
  offFieldOnly?: boolean,
  // The need by how many of the team share their element, themselves included. Fewer or more than listed: the nearest
  bySameElement?: BySameElement,
  // The same from a constellation on
  bySameElementAt?: Record<number, BySameElement>,
  // The same at C0 with this teammate
  withTeammate?: Record<string, BySameElement>,
  // What the guide asks for from a constellation on, for the same team. 100: nothing
  atConstellation?: Record<number, number>,
  // Already for someone holding a Favonius weapon
  withFavonius?: boolean,
  // The same off the field, where it differs
  offFieldBySameElement?: BySameElement,
  // What weapons take off it, by the same count: their own one, and each Favonius weapon in the party
  ownWeapon?: { id: string, less: BySameElement },
  favonius?: BySameElement,
}

type BySameElement = Record<number, number>

const target = (low: number, high: number, need: number, note: string, atConstellation?: Record<number, number>, share?: number): EnergyTarget => ({
  need,
  range: [low, high],
  note,
  ...(atConstellation ? { atConstellation } : {}),
  ...(share ? { share } : {}),
})
const none = (note: string): EnergyTarget => ({ need: 0, note })

export const ENERGY_TARGETS: Record<string, EnergyTarget> = {
  // The rest of KQM's quick guides, read Dec 31 2026. C0 unless it says otherwise, and for a weapon without energy where the
  // guide splits them
  Yelan: target(185, 230, 200, '2 Hydro, 1 Skill', { 1: 150 }),
  Xingqiu: { ...target(150, 220, 190, 'before C6, from Sacrificial to Favonius Sword', { 6: 160 }), withFavonius: true },
  Charlotte: target(160, 230, 200, '2 Cryo', { 4: 175 }),
  Dahlia: target(170, 230, 200, '2 Hydro, 1 Skill', { 1: 155 }),
  Gorou: { ...target(220, 250, 220, 'with Favonius Warbow; up to 250 without'), withFavonius: true },
  YunJin: target(180, 225, 200, 'with another Geo'),
  KujouSara: target(140, 200, 180, 'with Raiden Shogun'),
  Sayu: target(150, 200, 170, 'Burst every other rotation off the field, or every one on it'),
  Jahoda: target(165, 255, 200, '2 Anemo or 2 Electro', { 4: 155 }),
  LanYan: target(160, 220, 180, 'solo Anemo, 2 Skills'),
  Layla: target(120, 140, 130, '2 Cryo', { 2: 100 }),
  Ifa: target(135, 195, 150, 'solo Anemo; above 150 the guide has him Burst every other rotation', { 1: 120 }),
  Aino: target(155, 250, 190, '1 Skill', { 4: 150 }),
  Kachina: target(165, 265, 215, '2 Geo', { 1: 180 }),
  Ororon: target(160, 195, 180, 'solo Electro, 1 Skill', { 4: 145 }),
  Lynette: target(140, 240, 180, 'solo Anemo'),
  TravelerDendro: target(190, 230, 210, '2 Electro, 2 Skills'),
  Kaveh: target(145, 245, 190, '2 Dendro'),
  KamisatoAyaka: target(130, 150, 140, '2 Cryo'),
  Neuvillette: target(100, 130, 115, 'with Furina, without his own weapon'),
  Flins: target(120, 135, 125, 'with Ineffa', { 1: 135 }),
  Varesa: target(120, 145, 130, '2 Electro, 2 short Bursts', { 2: 100 }),
  Sandrone: target(120, 165, 130, 'above 140 it costs more than it gives'),
  Kirara: target(100, 160, 120, '2 Dendro'),
  Yaoyao: target(100, 150, 150, 'Burst every other rotation, never more than 150'),
  Diona: target(145, 220, 180, '2 Cryo'),
  Dori: target(140, 180, 170, '2 Electro'),
  Candace: target(180, 250, 190, '2 Hydro, 2 Skills'),
  Illuga: target(155, 185, 165, '3 Geo with Zibai', { 1: 130 }),
  Zibai: target(105, 145, 115, '3 Geo with Linnea'),
  Chiori: target(120, 150, 135, 'with Itto, Gorou and Zhongli'),
  Venti: target(115, 165, 145, '2 Anemo or 2 Skills'),
  Durin: target(100, 150, 125, '1 Pyro teammate, off the field', { 5: 100 }),
  Jean: target(140, 200, 150, '2 Anemo or with Raiden Shogun'),
  Mika: target(175, 250, 200, 'before C4', { 4: 150 }),
  Eula: target(110, 160, 140, '2 Cryo'),
  Gaming: target(125, 145, 135, 'Vaporize with Bennett, before C4', { 4: 105 }),
  Lyney: target(100, 150, 125, 'Burst every rotation; 100 for every other one'),
  Alhaitham: target(105, 140, 125, 'with Nahida'),
  Qiqi: target(220, 285, 220, 'with Sandrone and another Cryo; from C1 with a ranged teammate on the field', { 1: 180 }),
  Tartaglia: target(100, 130, 120, 'Ranged Burst'),
  Freminet: target(110, 150, 130, '1 Cryo teammate'),
  Albedo: target(120, 140, 130, '2 Geo'),
  Noelle: target(120, 155, 130, '2 Geo teammates'),
  Beidou: target(185, 250, 215, 'solo Electro'),
  // A table the user sent (Dec 31 2026), the middle of each range. It gives nothing for the only Cryo on the field: as with two
  Anastasya: {
    ...target(100, 140, 130, '2 Cryo, on the field'),
    bySameElement: { 2: 130, 3: 105 },
    offFieldBySameElement: { 1: 180, 2: 140, 3: 125 },
    ownWeapon: { id: 'Silverdawn', less: { 1: 40, 2: 30, 3: 25 } },
    favonius: { 1: 12, 2: 10, 3: 10 },
  },
  // A table the user sent (Dec 31 2026), the middle of each range. Off the field he needs none (the user, Jan 1 2027): no Burst
  // with Sandrone, only when it's ready with the Cryo Traveler, and next to nothing with Cyno
  Mitya: {
    ...target(120, 165, 160, 'on the field: 160 with 2 Electro, 125 with 3; 100 from C1. None off it'),
    bySameElement: { 2: 160, 3: 125 },
    bySameElementAt: { 1: { 2: 100 } },
    offFieldBySameElement: { 2: 100 },
  },
  // A table the user sent (Jan 1 2027). It asks for 20 to 25 more (15 to 20 from C1) when he funnels Particles to an ally,
  // which isn't counted: type that target on the Rotation card
  Valeriy: {
    ...target(150, 190, 190, '190 with 2 Electro, 150 with 3; 145 and 115 from C1'),
    bySameElement: { 2: 190, 3: 150 },
    bySameElementAt: { 1: { 2: 145, 3: 115 } },
  },

  // Supports and off-field damage
  Bennett: target(175, 220, 200, '2 Pyro'),
  Kaeya: target(150, 190, 170, '2 Cryo, off the field, 2 Skills'),
  Rosaria: target(145, 160, 150, '2 Cryo, no C4, 2 Skills'),
  Mona: target(180, 300, 215, '1 Hydro teammate'),
  Furina: target(150, 210, 180, '2 Hydro', { 4: 130 }),
  Citlali: target(170, 185, 175, '2 Cryo'),
  Prune: target(185, 205, 195, '2 Anemo, C0', { 1: 160, 6: 150 }),
  Nicole: target(155, 210, 180, '2 Pyro'),
  Chevreuse: target(175, 205, 190, 'Burst every rotation'),
  Vodyanitsa: target(210, 220, 210, '2 Hydro'),
  Columbina: target(165, 195, 180, '2 Hydro, off the field', { 4: 105 }),
  Baizhu: target(175, 225, 190, '2 Dendro, 2 Skills'),
  Thoma: target(210, 220, 215, '2 Pyro, C0 to C3'),
  SangonomiyaKokomi: target(185, 220, 200, 'on the field, 2 Hydro'),
  Emilie: target(135, 195, 165, 'solo Dendro, her own weapon'),
  Xianyun: target(190, 260, 200, 'her own weapon, 5 plunges'),
  KaedeharaKazuha: target(160, 200, 175, 'solo Anemo, 2 Skills'),
  Escoffier: target(130, 165, 150, '2 Cryo', { 4: 115 }),
  Faruzan: target(220, 240, 230, '2 Anemo, before C6', { 4: 215, 6: 185 }),
  Fischl: target(120, 140, 130, 'any', { 6: 120 }),
  Alyosha: target(145, 180, 160, '1 Electro teammate, C0', { 1: 130 }),
  Xilonen: target(170, 190, 180, 'solo Geo, 1 Skill'),
  Lisa: target(100, 160, 145, '2 Electro'),
  Lauma: target(140, 175, 160, '2 Dendro, without Nefer', { 4: 120 }),
  Nahida: target(100, 120, 110, 'Hyperbloom, on the field'),
  // A table the user sent (Jan 1 2027), the middle of each range, and one trigger per Favonius weapon in the party. Not counted:
  // 125 to 130 when Mitya funnels Particles to her
  Danica: {
    ...target(105, 230, 225, 'as a support: 225 as the only Electro, 150 with 2, 110 with 3; 155 and none from C1'),
    offFieldOnly: true,
    bySameElement: { 1: 225, 2: 150, 3: 110 },
    bySameElementAt: { 1: { 1: 155, 2: 100 } },
    withTeammate: { Alyosha: { 2: 140 } },
    favonius: { 1: 20, 2: 10, 3: 10 },
  },
  // As a support their Burst gives the team nothing we count: his shield, her healing and buff are from their Skills (our own
  // reading, Dec 31 2026)
  Zhongli: { ...none('his shield comes from his Skill'), offFieldOnly: true },
  Sigewinne: { ...none('her healing and buff come from her Skill'), offFieldOnly: true },
  // Our estimate fits what their guides ask for with a Burst every rotation
  Shenhe: { need: 195, note: 'our estimate, checked against KQM\'s guide' },
  Iansan: { need: 160, note: 'our estimate, checked against KQM\'s guide', atConstellation: { 1: 125 } },
  Sucrose: { need: 180, note: 'our estimate, checked against KQM\'s guide' },

  // Damage dealers who want their Burst every rotation
  Xiangling: target(220, 280, 220, 'with Bennett, before Favonius'),
  Cyno: target(180, 200, 180, 'solo Electro'),
  RaidenShogun: target(130, 190, 160, '2 Electro'),
  Clorinde: target(120, 140, 130, '2 Electro'),
  KamisatoAyato: target(130, 160, 145, 'solo Hydro, 2 Skills'),
  YaeMiko: target(100, 110, 105, 'on the field with Fischl'),
  // Their Bursts have no damage line, but the plunges and the claw attacks need them
  Xiao: target(120, 170, 130, 'with C0 Faruzan and Xianyun', undefined, 0.7),
  AratakiItto: target(115, 125, 120, 'mono Geo', undefined, 0.7),
  YumemizukiMizuki: target(100, 130, 115, 'Burst every other rotation'),
  TravelerPyro: target(150, 175, 160, 'on the field'),

  // The guide says not to build it
  Wanderer: { ...none('Energy Recharge only from C2 on; 180 to 220 then'), atConstellation: { 2: 200 } },
  Nilou: none('a Burst every other rotation'),
  KukiShinobu: none('Hyperbloom comes from her Skill, and Elemental Mastery matters more'),
  Ineffa: none('a Burst every other rotation does as much with Flins'),
  Yanfei: none('a Burst every 2 rotations'),
  Linnea: none('Burst when it happens to be ready'),
  Sethos: none('100% is enough with Fischl'),
  Barbara: none('her Burst is a last resort'),
  TravelerHydro: none('the Burst isn\'t worth giving up damage for'),
  // The user's own words (Dec 31 2026): above 130% she forgoes it for offensive substats
  Vesna: none('244% as the only Anemo isn\'t worth it: a Burst every other rotation'),
  // On the field it's "immensely high" without a number: our estimate
  Dehya: { ...none('as a support she doesn\'t use her Burst'), offFieldOnly: true },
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
export const ENERGY_NOT_KNOWN: Record<string, string> = {}
