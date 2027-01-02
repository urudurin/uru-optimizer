import {
  type StatPriority,
  support,
} from 'lib/games/genshin/data/statPriorities'
import type { MainStatSlot } from 'lib/games/genshin/optimizer/artifactOptimizer'
import type {
  Element,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import type { SimulationTeammate } from 'lib/games/shared/characterMetadata'

// Our own build recommendations per character (data/metadata.ts reads them): ideal main stats, the artifact sets the
// DPS score's benchmark may use (each option a list of set ids worn together: one id = 4-piece, two = 2 + 2), and for
// some a Default scoring team. Hand-written from general game knowledge, never copied from a guide site (CLAUDE.md);
// guide builds belong in the user's imported presets file, which wins over these. Every entry is unverified until the
// user reviews it. Characters not listed (Somnia, no talent data yet) keep "any main stat" and their own sets.
//
// Teams list teammates whose buffs we model (team/buffs.ts) where we can; a teammate's fourPiece is the set they wear
// in the score (a teammate override). Default gives them a standard build (team/standardTeammates.ts):
// a new teammate needs a weapon there.

export type GenshinRecommendation = {
  parts: Partial<Record<MainStatSlot, GenshinStatKey[]>>,
  sets: string[][],
  // With offField: the on-field role's substats, most wanted first, when they aren't the character's weighted ones
  // (statPriorities.ts)
  substats?: GenshinStatKey[],
  // For characters played both ways: the entry itself is the on-field build, offField what changes off the field.
  // usual: they start there (their default rotation is off the field)
  offField?: {
    sets: string[][],
    parts?: Partial<Record<MainStatSlot, GenshinStatKey[]>>,
    substats?: GenshinStatKey[],
    label?: string,
    // Only in a team with all of these elements; off the field in any other they keep the on-field build
    needs?: Element[],
    usual?: boolean,
    // A support off the field: rated by what they give the team, with these substat weights, and ranked by sortOption in
    // the optimizer
    support?: { priority: StatPriority, sortOption: string },
  },
  // Sets left out of either list when a teammate already wears them (their effect counts once)
  unlessInTeam?: string[],
  teammates?: SimulationTeammate[],
  // When it was written, if later than RECOMMENDATIONS_REVIEWED
  reviewed?: string,
}

export const RECOMMENDATIONS_REVIEWED = '2026-11-07'

const CRIT: GenshinStatKey[] = ['critRate', 'critDmg']
const bennett: SimulationTeammate = { id: 'Bennett', fourPiece: 'NoblesseOblige' }
const sucrose: SimulationTeammate = { id: 'Sucrose', fourPiece: 'ViridescentVenerer' }
const kazuha: SimulationTeammate = { id: 'KaedeharaKazuha', fourPiece: 'ViridescentVenerer' }
const geoCore: SimulationTeammate[] = [{ id: 'Gorou' }, { id: 'Albedo' }, { id: 'Zhongli' }]

// The user's own words (Dec 30 2026): "An example of a strong team is Zibai, Linnea, Columbina, and Illuga (assuming he
// is at Constellation 6)". Don't replace it with something our model ranks higher. The sets are the user's too:
// Zibai on Night of the Sky's Unveiling, Linnea and Columbina on Aubade, Illuga on Silken Moon's Serenade
const zibaiTeam: SimulationTeammate[] = [
  { id: 'Linnea', fourPiece: 'AubadeOfMorningstarAndMoon' },
  { id: 'Columbina', fourPiece: 'AubadeOfMorningstarAndMoon' },
  { id: 'Illuga', rank: 6, fourPiece: 'SilkenMoonsSerenade' },
]

const FIRST: Record<string, GenshinRecommendation> = {
  // Pyro
  Xiangling: {
    parts: { sands: ['atkPct', 'energyRecharge', 'elementalMastery'], goblet: ['pyroDmg'], circlet: CRIT },
    sets: [['EmblemOfSeveredFate'], ['CrimsonWitchOfFlames'], ['GladiatorsFinale', 'CrimsonWitchOfFlames']],
    teammates: [bennett, { id: 'Xingqiu' }, sucrose],
  },
  Arlecchino: {
    parts: { sands: ['atkPct'], goblet: ['pyroDmg'], circlet: CRIT },
    sets: [['FragmentOfHarmonicWhimsy'], ['GladiatorsFinale']],
    teammates: [{ id: 'Yelan' }, bennett, kazuha],
  },
  Mavuika: {
    reviewed: '2026-12-29',
    parts: { sands: ['atkPct'], goblet: ['pyroDmg'], circlet: CRIT },
    sets: [['ObsidianCodex']],
    // Obsidian Codex only works on the field; her Rings are Skill DMG
    offField: { sets: [['ScrollOfTheHeroOfCinderCity'], ['GoldenTroupe']] },
    unlessInTeam: ['ScrollOfTheHeroOfCinderCity'],
    teammates: [bennett, { id: 'Xilonen' }, { id: 'Citlali' }],
  },
  Gaming: {
    parts: { sands: ['atkPct', 'elementalMastery'], goblet: ['pyroDmg'], circlet: CRIT },
    sets: [['MarechausseeHunter']],
    teammates: [bennett, { id: 'Furina' }, { id: 'Xianyun' }],
  },

  Nicole: {
    reviewed: '2026-12-29',
    parts: { sands: ['atkPct', 'energyRecharge'], goblet: ['atkPct'], circlet: ['atkPct', ...CRIT] },
    sets: [['CelestialGift'], ['NoblesseOblige'], ['TenacityOfTheMillelith']],
  },

  // Hydro
  Xingqiu: {
    parts: { sands: ['atkPct', 'energyRecharge'], goblet: ['hydroDmg'], circlet: CRIT },
    // Noblesse Oblige when nobody else wears it: KQM and others name it as the alternative (read Dec 31 2026)
    sets: [['EmblemOfSeveredFate'], ['NoblesseOblige']],
    teammates: [{ id: 'Xiangling' }, bennett, sucrose],
  },
  Yelan: {
    parts: { sands: ['hpPct', 'energyRecharge'], goblet: ['hydroDmg'], circlet: CRIT },
    sets: [['EmblemOfSeveredFate']],
    teammates: [{ id: 'Xiangling' }, bennett, { id: 'Xingqiu' }],
  },
  KamisatoAyato: {
    parts: { sands: ['atkPct'], goblet: ['hydroDmg'], circlet: CRIT },
    sets: [['EchoesOfAnOffering'], ['HeartOfDepth']],
    teammates: [{ id: 'Xiangling' }, bennett, kazuha],
  },
  SangonomiyaKokomi: {
    reviewed: '2026-12-29',
    parts: { sands: ['hpPct', 'energyRecharge'], goblet: ['hydroDmg', 'hpPct'], circlet: ['healingBonus'] },
    sets: [['OceanHuedClam'], ['HeartOfDepth']],
    offField: {
      label: 'Healer (off field)',
      sets: [['TenacityOfTheMillelith'], ['OceanHuedClam']],
      parts: { sands: ['hpPct', 'energyRecharge'], goblet: ['hpPct'], circlet: ['healingBonus'] },
    },
    unlessInTeam: ['TenacityOfTheMillelith'],
  },
  Nilou: {
    parts: { sands: ['hpPct'], goblet: ['hpPct'], circlet: ['hpPct'] },
    // HP raises everyone's Blooms. Flower of Paradise Lost is as good for her own alone (KQM's guide, and our damage in her team,
    // Jan 1 2027)
    sets: [['TenacityOfTheMillelith', 'VourukashasGlow'], ['FlowerOfParadiseLost']],
  },

  // Electro
  Beidou: {
    parts: { sands: ['atkPct', 'energyRecharge'], goblet: ['electroDmg'], circlet: CRIT },
    sets: [['EmblemOfSeveredFate']],
    teammates: [{ id: 'Xingqiu' }, { id: 'Xiangling' }, bennett],
  },
  Razor: {
    parts: { sands: ['atkPct'], goblet: ['physicalDmg'], circlet: CRIT },
    sets: [['PaleFlame'], ['BloodstainedChivalry']],
  },
  Varesa: {
    parts: { sands: ['atkPct'], goblet: ['electroDmg'], circlet: CRIT },
    // Both are good (the user, Dec 31 2026): EQUAL_SETS
    sets: [['ObsidianCodex'], ['LongNightsOath']],
  },

  // Geo
  AratakiItto: {
    parts: { sands: ['defPct'], goblet: ['geoDmg'], circlet: CRIT },
    sets: [['HuskOfOpulentDreams']],
    teammates: geoCore,
  },
  Noelle: {
    parts: { sands: ['defPct'], goblet: ['geoDmg'], circlet: CRIT },
    sets: [['HuskOfOpulentDreams']],
    teammates: geoCore,
  },
  Albedo: {
    parts: { sands: ['defPct'], goblet: ['geoDmg'], circlet: CRIT },
    sets: [['HuskOfOpulentDreams'], ['GoldenTroupe']],
    teammates: [{ id: 'AratakiItto' }, { id: 'Gorou' }, { id: 'Zhongli' }],
  },
  Navia: {
    parts: { sands: ['atkPct'], goblet: ['geoDmg'], circlet: CRIT },
    sets: [['NighttimeWhispersInTheEchoingWoods']],
    teammates: [{ id: 'Furina' }, bennett, { id: 'Xiangling' }],
  },

  // Cryo
  Chongyun: {
    parts: { sands: ['atkPct'], goblet: ['cryoDmg'], circlet: CRIT },
    sets: [['EmblemOfSeveredFate'], ['BlizzardStrayer']],
  },
  // Added Dec 29 2026: Epochal Advent is made for Cryo Stellar Glimmer DMG; Danica brings Electro for Stellar-Conduct
  // Her sets by role are the user's own ranking (Dec 29 2026)
  Anastasya: {
    reviewed: '2026-12-29',
    parts: { sands: ['atkPct'], goblet: ['atkPct', 'elementalMastery', 'cryoDmg'], circlet: CRIT },
    sets: [['EpochalAdvent'], ['DisenchantmentInDeepShadow']],
    offField: {
      sets: [['HeartOfTheFurnace'], ['EpochalAdvent'], ['TenacityOfTheMillelith'], ['NoblesseOblige']],
    },
    unlessInTeam: ['HeartOfTheFurnace'],
    // The core every 7.3 guide names for her (she is the Tsaritsa; read Dec 31 2026)
    teammates: [{ id: 'Danica', fourPiece: 'TenacityOfTheMillelith' }, { id: 'Odette', fourPiece: 'HeartOfTheFurnace' }, { id: 'Mitya' }],
  },
  // Lohen, Mitya, Valeriy, Nicole, Varka, Prune and Jahoda: added Dec 29 2026
  Lohen: {
    reviewed: '2026-12-29',
    parts: { sands: ['atkPct'], goblet: ['cryoDmg'], circlet: CRIT },
    sets: [['ADayCarvedFromRisingWinds'], ['EpochalAdvent'], ['BlizzardStrayer']],
  },
  Skirk: {
    parts: { sands: ['atkPct'], goblet: ['cryoDmg'], circlet: CRIT },
    sets: [['FinaleOfTheDeepGalleries']],
  },

  // Electro
  Danica: {
    reviewed: '2026-12-31',
    // Sets by role: the user's ranking (Dec 29 2026)
    parts: { sands: ['atkPct'], goblet: ['atkPct', 'elementalMastery'], circlet: CRIT },
    sets: [['DisenchantmentInDeepShadow']],
    // ATK% circlet, CRIT only for Favonius: the user's advice (Dec 31 2026). She wants 4,000 ATK, where what her Burst gives
    // the team stops growing
    offField: {
      label: 'Support (off field)',
      sets: [['TenacityOfTheMillelith'], ['HeartOfTheFurnace']],
      parts: { sands: ['atkPct', 'energyRecharge'], goblet: ['atkPct'], circlet: ['atkPct'] },
      usual: true,
      support: { priority: support('atk', { er: 1 }), sortOption: 'stat:atk' },
    },
    unlessInTeam: ['HeartOfTheFurnace'],
  },

  Mitya: {
    reviewed: '2026-12-29',
    parts: { sands: ['elementalMastery'], goblet: ['elementalMastery'], circlet: ['elementalMastery', ...CRIT] },
    // Overloaded on the field, Steady off it
    sets: [['DisenchantmentInDeepShadow'], ['HeartOfTheFurnace']],
    offField: { sets: [['GildedDreams'], ['DisenchantmentInDeepShadow'], ['HeartOfTheFurnace']], usual: true },
    unlessInTeam: ['HeartOfTheFurnace'],
  },
  Valeriy: {
    reviewed: '2026-12-29',
    parts: { sands: ['atkPct', 'energyRecharge'], goblet: ['atkPct', 'electroDmg'], circlet: ['atkPct', ...CRIT] },
    sets: [['HeartOfTheFurnace'], ['NoblesseOblige']],
  },

  // Dendro
  Kinich: {
    parts: { sands: ['atkPct'], goblet: ['dendroDmg'], circlet: CRIT },
    sets: [['ObsidianCodex']],
  },
  Emilie: {
    parts: { sands: ['atkPct'], goblet: ['dendroDmg'], circlet: CRIT },
    sets: [['UnfinishedReverie']],
  },

  // Anemo
  // His A1 wants a second Anemo and two of one other element
  Varka: {
    reviewed: '2026-12-29',
    parts: { sands: ['atkPct'], goblet: ['atkPct', 'anemoDmg'], circlet: CRIT },
    sets: [['ADayCarvedFromRisingWinds'], ['GladiatorsFinale']],
    teammates: [{ id: 'Prune', fourPiece: 'ViridescentVenerer' }, bennett, { id: 'Durin' }],
  },
  Prune: {
    reviewed: '2026-12-29',
    parts: { sands: ['atkPct', 'energyRecharge'], goblet: ['atkPct', 'anemoDmg'], circlet: ['atkPct', ...CRIT] },
    sets: [['ViridescentVenerer'], ['HeartOfTheFurnace'], ['ADayCarvedFromRisingWinds']],
  },
  Jahoda: {
    reviewed: '2026-12-29',
    parts: { sands: ['energyRecharge', 'atkPct'], goblet: ['atkPct'], circlet: ['healingBonus', 'atkPct'] },
    sets: [['ViridescentVenerer'], ['NoblesseOblige']],
  },
  YumemizukiMizuki: {
    parts: { sands: ['elementalMastery'], goblet: ['elementalMastery'], circlet: ['elementalMastery'] },
    sets: [['ViridescentVenerer'], ['ScarletProof']],
  },
}

// Everyone else, added Dec 29 2026: main stats from what their damage, heals or buffs scale on (data/statPriorities.ts
// and the talent data), sets by which 4-piece fits that, and a scoring team only for well-known teams
type Mains = GenshinStatKey[]
const HEAL: Mains = ['healingBonus']
const build = (sands: Mains, goblet: Mains, circlet: Mains, sets: string[][], ...teammates: SimulationTeammate[]): GenshinRecommendation => ({
  reviewed: '2026-12-29',
  parts: { sands, goblet, circlet },
  sets,
  ...(teammates.length > 0 ? { teammates } : {}),
})
const member = (id: string, fourPiece?: string): SimulationTeammate => (fourPiece ? { id, fourPiece } : { id })
const zhongli = member('Zhongli', 'TenacityOfTheMillelith')
const shenhe = member('Shenhe', 'NoblesseOblige')
const furina = member('Furina', 'GoldenTroupe')

const REST: Record<string, GenshinRecommendation> = {
  // Pyro
  TravelerPyro: build(['atkPct', 'energyRecharge'], ['pyroDmg'], CRIT, [['EmblemOfSeveredFate'], ['NoblesseOblige']]),
  Amber: build(['atkPct', 'energyRecharge'], ['pyroDmg'], CRIT, [['EmblemOfSeveredFate'], ['NoblesseOblige']]),
  // With Furina in the team, whose HP changes keep Marechaussee Hunter up (7% ahead); Crimson Witch without her
  Diluc: build(['atkPct', 'elementalMastery'], ['pyroDmg'], CRIT, [['MarechausseeHunter'], ['CrimsonWitchOfFlames']], bennett, furina, member('Xianyun')),
  Klee: build(['atkPct', 'elementalMastery'], ['pyroDmg'], CRIT, [['ADayCarvedFromRisingWinds'], ['CrimsonWitchOfFlames']], bennett, sucrose, member('Durin')),
  Xinyan: build(['atkPct'], ['physicalDmg', 'pyroDmg'], CRIT, [['PaleFlame'], ['BloodstainedChivalry', 'PaleFlame']]),
  HuTao: build(
    ['hpPct', 'elementalMastery'],
    ['pyroDmg'],
    CRIT,
    [['CrimsonWitchOfFlames'], ['ShimenawasReminiscence']],
    member('Yelan'),
    member('Xingqiu'),
    zhongli,
  ),
  Yanfei: build(['atkPct', 'elementalMastery'], ['pyroDmg'], CRIT, [['CrimsonWitchOfFlames'], ['WanderersTroupe']], bennett, member('Xingqiu'), zhongli),
  Yoimiya: build(
    ['atkPct', 'elementalMastery'],
    ['pyroDmg'],
    CRIT,
    [['ShimenawasReminiscence'], ['CrimsonWitchOfFlames']],
    member('YunJin'),
    member('Xingqiu'),
    bennett,
  ),
  Thoma: build(['hpPct', 'energyRecharge'], ['hpPct'], ['hpPct'], [['NoblesseOblige'], ['TenacityOfTheMillelith']]),
  Bennett: build(['energyRecharge', 'hpPct'], ['hpPct', 'pyroDmg'], ['healingBonus', 'hpPct', 'critRate'], [['NoblesseOblige'], [
    'ScrollOfTheHeroOfCinderCity',
  ]]),
  Dehya: {
    // An off-field support with a little damage of her own, not a DPS (the user, Jan 1 2027). The damage she takes for the
    // others goes by her HP
    ...build(['hpPct'], ['hpPct'], ['hpPct'], [['TenacityOfTheMillelith'], ['GoldenTroupe']]),
    unlessInTeam: ['TenacityOfTheMillelith'],
  },
  Lyney: build(['atkPct'], ['pyroDmg'], CRIT, [['MarechausseeHunter']], bennett, member('Xiangling'), kazuha),
  Chevreuse: build(['hpPct', 'energyRecharge'], ['hpPct'], ['healingBonus', 'hpPct'], [['NoblesseOblige'], ['SongOfDaysPast']]),
  Durin: build(['atkPct'], ['pyroDmg', 'atkPct'], CRIT, [['ADayCarvedFromRisingWinds'], ['EmblemOfSeveredFate'], ['NoblesseOblige']]),

  // Hydro
  TravelerHydro: build(['atkPct', 'hpPct'], ['hydroDmg'], CRIT, [['HeartOfDepth', 'NymphsDream'], ['GoldenTroupe']]),
  Barbara: build(['hpPct', 'energyRecharge'], ['hpPct'], HEAL, [['OceanHuedClam'], ['MaidenBeloved']]),
  Mona: build(['energyRecharge', 'atkPct'], ['hydroDmg'], CRIT, [['ADayCarvedFromRisingWinds'], ['EmblemOfSeveredFate'], ['NoblesseOblige']]),
  Tartaglia: build(['atkPct'], ['hydroDmg'], CRIT, [['NymphsDream'], ['HeartOfDepth']], member('Xiangling'), bennett, kazuha),
  Candace: build(['hpPct', 'energyRecharge'], ['hpPct', 'hydroDmg'], ['hpPct', ...CRIT], [['NoblesseOblige'], ['EmblemOfSeveredFate']]),
  Neuvillette: build(['hpPct'], ['hydroDmg', 'hpPct'], CRIT, [['MarechausseeHunter']], furina, kazuha, zhongli),
  Furina: build(['hpPct', 'energyRecharge'], ['hpPct', 'hydroDmg'], CRIT, [['GoldenTroupe']]),
  // She and Jean are usually there to heal; on the field they can be built for damage
  Sigewinne: {
    ...build(['hpPct'], ['hpPct', 'hydroDmg'], CRIT, [['OceanHuedClam'], ['SongOfDaysPast']]),
    offField: {
      label: 'Support (off field)',
      sets: [['OceanHuedClam'], ['SongOfDaysPast']],
      parts: { sands: ['hpPct', 'energyRecharge'], goblet: ['hpPct'], circlet: ['hpPct', 'healingBonus'] },
      usual: true,
      support: { priority: support('hp', { er: 0.5 }), sortOption: 'stat:hp' },
    },
  },
  Mualani: build(['hpPct', 'elementalMastery'], ['hydroDmg'], CRIT, [['ObsidianCodex']], member('Mavuika'), member('Xilonen'), member('Citlali')),
  Dahlia: build(['hpPct', 'energyRecharge'], ['hpPct'], ['hpPct'], [['NoblesseOblige'], ['TenacityOfTheMillelith']]),
  Aino: build(['energyRecharge', 'elementalMastery'], ['elementalMastery'], ['elementalMastery'], [['SilkenMoonsSerenade'], ['Instructor']]),
  Columbina: build(['hpPct', 'energyRecharge'], ['hpPct', 'hydroDmg'], CRIT, [['AubadeOfMorningstarAndMoon'], ['SilkenMoonsSerenade']]),
  Vodyanitsa: {
    ...build(['hpPct', 'energyRecharge'], ['hpPct', 'hydroDmg'], ['hpPct', ...CRIT], [['TenacityOfTheMillelith'], ['HeartOfTheFurnace'], [
      'EmblemOfSeveredFate',
    ]]),
    offField: {
      label: 'Support (off field)',
      sets: [['TenacityOfTheMillelith'], ['HeartOfTheFurnace']],
      parts: { sands: ['hpPct', 'energyRecharge'], goblet: ['hpPct'], circlet: ['hpPct'] },
      support: { priority: support('hp', { er: 1 }), sortOption: 'stat:hp' },
    },
  },

  // Electro
  TravelerElectro: build(['energyRecharge', 'atkPct'], ['electroDmg'], CRIT, [['EmblemOfSeveredFate'], ['NoblesseOblige']]),
  Lisa: build(['atkPct', 'elementalMastery'], ['electroDmg'], CRIT, [['GoldenTroupe'], ['ThunderingFury'], ['ADayCarvedFromRisingWinds']]),
  Fischl: build(['atkPct'], ['electroDmg'], CRIT, [['GoldenTroupe'], ['ThunderingFury', 'GladiatorsFinale']]),
  Keqing: build(
    ['atkPct', 'elementalMastery'],
    ['electroDmg'],
    CRIT,
    [['ThunderingFury'], ['ADayCarvedFromRisingWinds']],
    member('Fischl', 'GoldenTroupe'),
    member('Nahida', 'DeepwoodMemories'),
    kazuha,
  ),
  RaidenShogun: {
    ...build(
      ['energyRecharge', 'atkPct'],
      ['electroDmg', 'atkPct'],
      CRIT,
      [['EmblemOfSeveredFate']],
      member('KujouSara', 'NoblesseOblige'),
      kazuha,
      member('Bennett', 'TenacityOfTheMillelith'),
    ),
    offField: {
      label: 'Sub DPS (off field, Hyperbloom team)',
      // The user (Jan 1 2027): she can be a main DPS or a sub DPS
      needs: ['Dendro', 'Hydro'],
      sets: [['FlowerOfParadiseLost'], ['GildedDreams']],
      parts: { sands: ['elementalMastery'], goblet: ['elementalMastery'], circlet: ['elementalMastery'] },
      substats: ['elementalMastery', 'energyRecharge'],
    },
  },
  KujouSara: build(['energyRecharge', 'atkPct'], ['electroDmg'], ['atkPct', ...CRIT], [['NoblesseOblige'], ['EmblemOfSeveredFate']]),
  YaeMiko: build(
    ['atkPct', 'elementalMastery'],
    ['electroDmg'],
    CRIT,
    [['GoldenTroupe'], ['GildedDreams'], ['ADayCarvedFromRisingWinds']],
    member('Fischl', 'GoldenTroupe'),
    member('Nahida', 'DeepwoodMemories'),
    kazuha,
  ),
  KukiShinobu: build(['elementalMastery'], ['elementalMastery'], ['elementalMastery'], [['FlowerOfParadiseLost'], ['GildedDreams']]),
  Dori: build(['hpPct', 'energyRecharge'], ['hpPct'], HEAL, [['NoblesseOblige'], ['OceanHuedClam']]),
  Cyno: build(
    ['atkPct', 'elementalMastery', 'energyRecharge'],
    ['electroDmg'],
    CRIT,
    [['GildedDreams'], ['ThunderingFury'], ['ADayCarvedFromRisingWinds']],
    member('Nahida', 'DeepwoodMemories'),
    furina,
    member('Baizhu'),
  ),
  Sethos: build(['elementalMastery', 'atkPct'], ['electroDmg', 'elementalMastery'], CRIT, [['WanderersTroupe'], ['GildedDreams'], [
    'ADayCarvedFromRisingWinds',
  ]]),
  Clorinde: build(
    ['atkPct'],
    ['electroDmg'],
    CRIT,
    [['FragmentOfHarmonicWhimsy'], ['ThunderingFury']],
    member('Chevreuse'),
    member('Fischl', 'GoldenTroupe'),
    bennett,
  ),
  // Public guides name Scroll as his best support set, Noblesse Oblige after it (read Dec 31 2026)
  Ororon: build(['atkPct', 'energyRecharge'], ['electroDmg'], CRIT, [['ThunderingFury', 'GladiatorsFinale'], ['ScrollOfTheHeroOfCinderCity'], [
    'NoblesseOblige',
  ], [
    'ADayCarvedFromRisingWinds',
  ]]),
  // The same for her: Scroll first in guides, Noblesse Oblige when a teammate wears it
  Iansan: build(['atkPct', 'energyRecharge'], ['atkPct'], ['atkPct'], [['NoblesseOblige'], ['ScrollOfTheHeroOfCinderCity']]),
  Alyosha: build(['energyRecharge', 'atkPct'], ['electroDmg', 'atkPct'], CRIT, [['NoblesseOblige'], ['EmblemOfSeveredFate'], ['DisenchantmentInDeepShadow']]),
  Ineffa: build(['atkPct'], ['atkPct', 'electroDmg'], CRIT, [['AubadeOfMorningstarAndMoon'], ['SilkenMoonsSerenade'], ['GladiatorsFinale']]),
  Flins: build(
    ['atkPct'],
    ['atkPct', 'electroDmg'],
    CRIT,
    [['NightOfTheSkysUnveiling']],
    member('Ineffa', 'SilkenMoonsSerenade'),
    member('Columbina', 'AubadeOfMorningstarAndMoon'),
    sucrose,
  ),

  // Cryo
  TravelerCryo: build(['atkPct', 'energyRecharge'], ['cryoDmg', 'atkPct'], CRIT, [['EpochalAdvent'], ['NoblesseOblige']]),
  Kaeya: build(['atkPct', 'energyRecharge'], ['cryoDmg'], CRIT, [['EmblemOfSeveredFate'], ['BlizzardStrayer']]),
  KamisatoAyaka: build(['atkPct'], ['cryoDmg'], CRIT, [['BlizzardStrayer']], shenhe, member('SangonomiyaKokomi', 'TenacityOfTheMillelith'), kazuha),
  Ganyu: {
    ...build(
      ['atkPct', 'elementalMastery'],
      ['cryoDmg'],
      CRIT,
      [['BlizzardStrayer'], ['WanderersTroupe']],
      shenhe,
      member('SangonomiyaKokomi', 'TenacityOfTheMillelith'),
      kazuha,
    ),
    // Her Burst does the work while someone else is out
    offField: {
      sets: [['NoblesseOblige'], ['BlizzardStrayer']],
      parts: { sands: ['atkPct', 'energyRecharge'], goblet: ['cryoDmg'], circlet: CRIT },
    },
    unlessInTeam: ['NoblesseOblige'],
  },
  Qiqi: build(['atkPct', 'energyRecharge'], ['atkPct'], ['healingBonus', 'atkPct'], [['OceanHuedClam'], ['TenacityOfTheMillelith']]),
  Diona: build(['energyRecharge', 'hpPct'], ['hpPct'], ['healingBonus', 'hpPct'], [['NoblesseOblige'], ['TenacityOfTheMillelith']]),
  Rosaria: build(['atkPct', 'energyRecharge'], ['cryoDmg'], CRIT, [['EmblemOfSeveredFate'], ['BlizzardStrayer'], ['NoblesseOblige']]),
  Eula: build(
    ['atkPct'],
    ['physicalDmg'],
    CRIT,
    [['PaleFlame'], ['BloodstainedChivalry', 'PaleFlame']],
    member('RaidenShogun', 'EmblemOfSeveredFate'),
    member('Rosaria', 'NoblesseOblige'),
    zhongli,
  ),
  Aloy: build(['atkPct'], ['cryoDmg'], CRIT, [['BlizzardStrayer'], ['NoblesseOblige']]),
  Shenhe: build(['atkPct', 'energyRecharge'], ['atkPct'], ['atkPct'], [['NoblesseOblige'], ['GladiatorsFinale', 'ShimenawasReminiscence']]),
  Layla: build(['hpPct'], ['hpPct'], ['hpPct'], [['TenacityOfTheMillelith'], ['NoblesseOblige']]),
  Mika: build(['hpPct', 'energyRecharge'], ['hpPct'], ['healingBonus', 'hpPct'], [['NoblesseOblige'], ['TenacityOfTheMillelith']]),
  Freminet: build(['atkPct'], ['physicalDmg', 'cryoDmg'], CRIT, [['PaleFlame'], ['BlizzardStrayer']]),
  Wriothesley: build(['atkPct', 'elementalMastery'], ['cryoDmg'], CRIT, [['MarechausseeHunter'], ['BlizzardStrayer']], shenhe, furina, kazuha),
  Charlotte: build(['atkPct', 'energyRecharge'], ['atkPct'], ['healingBonus', 'atkPct'], [['NoblesseOblige'], ['OceanHuedClam']]),
  // Guides put Scroll of the Hero of Cinder City first; Instructor stays the default here, since a teammate usually wears Scroll
  Citlali: build(['elementalMastery', 'energyRecharge'], ['elementalMastery'], ['elementalMastery'], [['Instructor'], ['ScrollOfTheHeroOfCinderCity'], [
    'TenacityOfTheMillelith',
  ]]),
  Escoffier: build(['atkPct', 'energyRecharge'], ['atkPct', 'cryoDmg'], CRIT, [['GoldenTroupe'], ['NoblesseOblige']]),
  // Disenchantment is by far their best (the user, Dec 31 2026; public guides agree): our damage model has Epochal Advent 1% ahead, so it isn't listed
  Sandrone: build(['atkPct'], ['atkPct', 'cryoDmg'], CRIT, [['DisenchantmentInDeepShadow'], ['HeartOfTheFurnace']]),
  Odette: build(['atkPct'], ['atkPct', 'elementalMastery', 'cryoDmg'], CRIT, [['EpochalAdvent'], ['DisenchantmentInDeepShadow'], ['HeartOfTheFurnace']]),

  // Anemo
  TravelerAnemo: build(['elementalMastery', 'energyRecharge'], ['elementalMastery'], ['elementalMastery'], [['ViridescentVenerer'], [
    'ScrollOfTheHeroOfCinderCity',
  ]]),
  Jean: {
    ...build(['atkPct', 'energyRecharge'], ['anemoDmg', 'atkPct'], CRIT, [['ViridescentVenerer']]),
    offField: {
      label: 'Support (off field)',
      sets: [['ViridescentVenerer']],
      parts: { sands: ['atkPct', 'energyRecharge'], goblet: ['atkPct'], circlet: ['healingBonus', 'atkPct'] },
      usual: true,
      support: { priority: support('atk', { er: 0.7 }), sortOption: 'stat:atk' },
    },
  },
  // Main stats and substats by role: the user's chart (Jan 1 2027). A Day Carved From Rising Winds on the field: public guides
  // (DATA-SOURCES.md)
  Venti: {
    ...build(['atkPct'], ['anemoDmg', 'atkPct'], CRIT, [['ADayCarvedFromRisingWinds'], ['ViridescentVenerer']]),
    reviewed: '2027-01-01',
    offField: {
      label: 'Support (off field)',
      sets: [['ViridescentVenerer']],
      parts: { sands: ['energyRecharge', 'elementalMastery'], goblet: ['elementalMastery'], circlet: ['elementalMastery'] },
      support: { priority: support('em', { er: 0.85, critWeight: 0.5 }), sortOption: 'stat:elementalMastery' },
    },
  },
  Xiao: build(
    ['atkPct'],
    ['anemoDmg'],
    CRIT,
    [['VermillionHereafter'], ['MarechausseeHunter'], ['LongNightsOath']],
    member('Faruzan', 'TenacityOfTheMillelith'),
    furina,
    member('Xianyun', 'ViridescentVenerer'),
  ),
  Sucrose: build(['elementalMastery', 'energyRecharge'], ['elementalMastery'], ['elementalMastery'], [['ViridescentVenerer'], ['ScrollOfTheHeroOfCinderCity']]),
  KaedeharaKazuha: build(['elementalMastery', 'energyRecharge'], ['elementalMastery'], ['elementalMastery'], [['ViridescentVenerer'], [
    'ScrollOfTheHeroOfCinderCity',
  ]]),
  Sayu: build(['elementalMastery', 'energyRecharge'], ['elementalMastery'], ['elementalMastery', 'healingBonus'], [['ViridescentVenerer'], [
    'ScrollOfTheHeroOfCinderCity',
  ]]),
  ShikanoinHeizou: build(['atkPct', 'elementalMastery'], ['anemoDmg'], CRIT, [['ViridescentVenerer'], ['GoldenTroupe']]),
  Wanderer: build(
    ['atkPct'],
    ['anemoDmg'],
    CRIT,
    [['DesertPavilionChronicle'], ['ShimenawasReminiscence']],
    member('Faruzan', 'TenacityOfTheMillelith'),
    bennett,
    member('Zhongli'),
  ),
  Faruzan: build(['energyRecharge', 'atkPct'], ['anemoDmg', 'atkPct'], ['atkPct', 'critRate'], [['TenacityOfTheMillelith'], ['NoblesseOblige'], [
    'EmblemOfSeveredFate',
  ]]),
  Lynette: build(['atkPct', 'energyRecharge'], ['anemoDmg'], CRIT, [['ViridescentVenerer'], ['EmblemOfSeveredFate']]),
  Xianyun: build(['atkPct', 'energyRecharge'], ['atkPct'], ['atkPct', 'healingBonus'], [['ViridescentVenerer'], ['NoblesseOblige']]),
  Chasca: build(['atkPct'], ['anemoDmg', 'atkPct'], CRIT, [['ObsidianCodex']], bennett, furina, member('Ororon')),
  LanYan: build(['atkPct', 'energyRecharge'], ['atkPct'], ['atkPct'], [['ViridescentVenerer'], ['TenacityOfTheMillelith']]),
  Ifa: build(['elementalMastery', 'energyRecharge'], ['elementalMastery'], ['elementalMastery', 'healingBonus'], [['ViridescentVenerer'], [
    'ScrollOfTheHeroOfCinderCity',
  ]]),
  Vesna: build(['atkPct'], ['elementalMastery', 'atkPct', 'anemoDmg'], CRIT, [['ScarletProof'], ['ViridescentVenerer'], ['HeartOfTheFurnace']]),

  // Dendro
  TravelerDendro: build(['energyRecharge', 'atkPct'], ['dendroDmg'], CRIT, [['DeepwoodMemories'], ['EmblemOfSeveredFate']]),
  Collei: build(['atkPct', 'energyRecharge'], ['dendroDmg'], CRIT, [['DeepwoodMemories'], ['EmblemOfSeveredFate']]),
  Tighnari: build(
    ['elementalMastery', 'atkPct'],
    ['dendroDmg'],
    CRIT,
    [['WanderersTroupe'], ['DeepwoodMemories'], ['GildedDreams']],
    member('YaeMiko', 'GoldenTroupe'),
    member('Fischl', 'GoldenTroupe'),
    zhongli,
  ),
  Nahida: {
    ...build(['elementalMastery'], ['dendroDmg', 'elementalMastery'], [...CRIT, 'elementalMastery'], [['DeepwoodMemories'], ['GildedDreams']]),
    offField: { sets: [['DeepwoodMemories'], ['GoldenTroupe'], ['GildedDreams']] },
    unlessInTeam: ['DeepwoodMemories'],
  },
  Alhaitham: build(
    ['elementalMastery', 'atkPct'],
    ['dendroDmg'],
    CRIT,
    [['GildedDreams'], ['DeepwoodMemories']],
    member('Nahida', 'DeepwoodMemories'),
    member('KukiShinobu'),
    member('Xingqiu'),
  ),
  Yaoyao: build(['hpPct', 'energyRecharge'], ['hpPct'], HEAL, [['DeepwoodMemories'], ['TenacityOfTheMillelith']]),
  Kaveh: build(['elementalMastery', 'energyRecharge'], ['elementalMastery'], ['elementalMastery'], [['FlowerOfParadiseLost'], ['GildedDreams']]),
  Baizhu: build(['hpPct', 'energyRecharge'], ['hpPct'], ['healingBonus', 'hpPct'], [['DeepwoodMemories'], ['TenacityOfTheMillelith']]),
  Kirara: build(['hpPct'], ['hpPct'], ['hpPct'], [['DeepwoodMemories'], ['TenacityOfTheMillelith']]),
  Lauma: build(['elementalMastery'], ['elementalMastery'], ['elementalMastery'], [['SilkenMoonsSerenade'], ['DeepwoodMemories']]),
  Nefer: build(
    ['elementalMastery'],
    ['elementalMastery', 'dendroDmg'],
    CRIT,
    [['NightOfTheSkysUnveiling']],
    member('Lauma', 'SilkenMoonsSerenade'),
    member('Aino'),
    member('Nahida', 'DeepwoodMemories'),
  ),

  // Geo
  TravelerGeo: build(['atkPct'], ['geoDmg'], CRIT, [['GoldenTroupe'], ['EmblemOfSeveredFate'], ['ArchaicPetra']]),
  Ningguang: build(['atkPct'], ['geoDmg'], CRIT, [['NighttimeWhispersInTheEchoingWoods'], ['WanderersTroupe'], ['ArchaicPetra']]),
  Zhongli: {
    ...build(['hpPct'], ['hpPct', 'geoDmg'], ['hpPct', ...CRIT], [['TenacityOfTheMillelith'], ['ArchaicPetra']]),
    offField: {
      label: 'Support (off field)',
      sets: [['TenacityOfTheMillelith'], ['ArchaicPetra']],
      parts: { sands: ['hpPct'], goblet: ['hpPct'], circlet: ['hpPct'] },
      support: { priority: support('hp', { er: 0.5 }), sortOption: 'stat:hp' },
    },
  },
  Gorou: build(['energyRecharge', 'defPct'], ['defPct', 'geoDmg'], ['defPct', 'critRate'], [['NoblesseOblige'], ['HuskOfOpulentDreams']]),
  YunJin: build(['energyRecharge', 'defPct'], ['defPct'], ['defPct'], [['HuskOfOpulentDreams'], ['NoblesseOblige']]),
  Chiori: build(['defPct'], ['geoDmg'], CRIT, [['GoldenTroupe'], ['HuskOfOpulentDreams']], member('AratakiItto'), member('Gorou'), member('Zhongli')),
  Kachina: build(['defPct', 'energyRecharge'], ['geoDmg'], CRIT, [['HuskOfOpulentDreams'], ['GoldenTroupe']]),
  Xilonen: {
    // A support and healer, never an on-field DPS (the user, Jan 1 2027)
    ...build(['defPct', 'energyRecharge'], ['defPct'], ['healingBonus', 'defPct'], [['ScrollOfTheHeroOfCinderCity'], ['ArchaicPetra']]),
    unlessInTeam: ['ScrollOfTheHeroOfCinderCity', 'ArchaicPetra'],
  },
  Zibai: {
    ...build(['defPct'], ['defPct', 'geoDmg'], CRIT, [['NightOfTheSkysUnveiling'], ['HuskOfOpulentDreams']], ...zibaiTeam),
    reviewed: '2026-12-30',
  },
  Illuga: {
    ...build(['elementalMastery', 'energyRecharge'], ['elementalMastery'], ['elementalMastery', ...CRIT], [['SilkenMoonsSerenade'], ['Instructor']]),
    offField: {
      label: 'Support (off field)',
      sets: [['SilkenMoonsSerenade'], ['Instructor']],
      parts: { sands: ['elementalMastery', 'energyRecharge'], goblet: ['elementalMastery'], circlet: ['elementalMastery'] },
      support: { priority: support('em', { er: 0.85 }), sortOption: 'stat:elementalMastery' },
    },
  },
  Linnea: build(['defPct', 'energyRecharge'], ['defPct', 'geoDmg'], CRIT, [['AubadeOfMorningstarAndMoon'], ['SilkenMoonsSerenade'], ['HuskOfOpulentDreams']]),
}

// Characters whose damage lands while someone else fights and doesn't keep the buffs from when it was cast. They start off
// the field, so a team's buffs for whoever is on it don't count for them. Left out on purpose: those who cast under the
// buffs and keep them (Xiangling, Beidou, Lisa, Amber, Mona, the Electro and Anemo Travelers) or deal the damage on the spot
// (Chongyun, Xinyan, Aloy, Sigewinne, the Geo and Hydro Travelers). Which is which is our own reading, unverified (Dec 31 2026)
export const OFF_FIELD = new Set(
  ('Fischl YaeMiko Ororon Ineffa Alyosha Emilie Collei TravelerDendro TravelerPyro Durin Furina Columbina Vodyanitsa Escoffier Lynette Venti '
    + 'Albedo Chiori Zhongli Kachina Illuga Linnea Xilonen Dehya').split(' '),
)

// Sub DPS who start on the field all the same, because they cast under its buffs and keep them, or aren't in the list above
// for another reason. Only names their role on the card. Our own reading, unverified (Jan 1 2027)
export const SUB_DPS = new Set('Xiangling Xingqiu Beidou Yelan Rosaria Kaeya Lisa Mona Nahida TravelerElectro'.split(' '))

// Main or sub DPS by who they're paired with: a sub DPS next to another main DPS (metadata.ts isSubDps). Odette, the user's
// correction (Jan 1 2027)
export const SUB_DPS_BY_TEAM = new Set(['Odette'])

// Damage dealers who are there for their own damage: next to a better set of theirs, a team 4-piece from their list is no
// reason to judge them in it (optimizer/analysis.ts wornTeamSet). Everyone else who lists one may wear it for the team.
// Our own reading, unverified (Dec 31 2026)
export const FOR_OWN_DAMAGE = new Set('Alhaitham Aloy Flins Nefer Ningguang Sandrone Tighnari TravelerCryo Vesna Zibai'.split(' '))

// Teams for damage dealers who had none (Dec 30 and 31 2026), so Default doesn't score them alone
const venti = member('Venti', 'ViridescentVenerer')
const odette = member('Odette', 'HeartOfTheFurnace')
const qiqi = member('Qiqi', 'TenacityOfTheMillelith')
const withZibai = (id: string) => [member('Zibai', 'NightOfTheSkysUnveiling'), ...zibaiTeam.filter((mate) => mate.id !== id)]
const TEAMS: Record<string, SimulationTeammate[]> = {
  // Well-known teams, from general game knowledge
  Skirk: [member('Escoffier', 'GoldenTroupe'), shenhe, furina],
  Kinich: [member('Emilie'), bennett, zhongli],
  // The user's sets (Dec 31 2026): Iansan on Scroll, Mavuika and Varesa on Obsidian Codex
  Varesa: [member('Iansan', 'ScrollOfTheHeroOfCinderCity'), member('Chevreuse', 'NoblesseOblige'), member('Mavuika', 'ObsidianCodex')],
  Nahida: [member('KukiShinobu'), member('Xingqiu'), member('Yelan')],
  // Hydro and Dendro only, for Golden Chalice's Bounty: the team Game8 names first (DATA-SOURCES.md)
  Nilou: [member('Nahida', 'DeepwoodMemories'), member('SangonomiyaKokomi'), member('Collei')],
  // Hyperbloom, most of what she deals: a default without a team left it out
  KukiShinobu: [member('Nahida', 'DeepwoodMemories'), member('Xingqiu'), member('Yelan')],
  YumemizukiMizuki: [member('Xiangling'), bennett, furina],
  Razor: [member('Fischl', 'GoldenTroupe'), member('Rosaria', 'NoblesseOblige'), zhongli],
  Ningguang: [bennett, member('Xiangling'), zhongli],
  Sethos: [member('Nahida', 'DeepwoodMemories'), member('Fischl', 'GoldenTroupe'), zhongli],
  ShikanoinHeizou: [member('Xiangling'), bennett, member('Xingqiu')],
  // The user's team (Jan 1 2027): Pyro and Dendro, with Kinich as its main DPS
  Dehya: [member('Kinich'), member('Emilie'), bennett],
  Freminet: [member('Fischl', 'GoldenTroupe'), member('Rosaria', 'NoblesseOblige'), zhongli],
  // The newest characters: the team most public guides name (read Dec 30 2026, listed in DATA-SOURCES.md), not our model's
  // pick. Odette is mostly played off the field for Sandrone
  Sandrone: [odette, member('YaeMiko'), qiqi],
  Odette: [member('Sandrone'), member('YaeMiko'), qiqi],
  Lohen: [member('Durin'), member('Nicole'), member('Citlali')],
  Vesna: [odette, member('Vodyanitsa', 'TenacityOfTheMillelith'), member('TravelerCryo', 'NoblesseOblige')],
  TravelerCryo: [odette, member('YaeMiko'), member('Alyosha', 'NoblesseOblige')],

  // Dec 31 2026: the team public guides name for characters mostly played for someone else (listed in DATA-SOURCES.md)
  Danica: [member('Anastasya'), odette, member('Mitya')],
  Mitya: [member('Sandrone'), odette, member('Alyosha', 'NoblesseOblige')],
  Alyosha: [member('Sandrone'), member('YaeMiko'), odette],
  Vodyanitsa: [member('Vesna'), odette, member('TravelerCryo', 'NoblesseOblige')],
  Ineffa: [member('Flins'), member('Columbina'), sucrose],
  // Zibai's team is the user's own
  Columbina: withZibai('Columbina'),
  Linnea: withZibai('Linnea'),
  Illuga: withZibai('Illuga'),
  // Lohen is the driver guides name for his dark form's Melts
  Durin: [member('Lohen'), member('Nicole'), member('Citlali')],
  Mona: [member('Durin'), member('Citlali'), bennett],
  Furina: [member('Neuvillette'), kazuha, member('Baizhu')],
  Ororon: [member('Chasca'), furina, bennett],
  Fischl: [member('Clorinde'), member('Mavuika', 'ScrollOfTheHeroOfCinderCity'), member('Chevreuse', 'NoblesseOblige')],
  Venti: [member('YumemizukiMizuki'), furina, member('Ororon')],
  Zhongli: [member('Keqing'), member('Fischl', 'GoldenTroupe'), member('TravelerDendro', 'DeepwoodMemories')],
  Rosaria: [member('HuTao'), member('Xingqiu'), zhongli],
  Kaeya: [member('HuTao'), member('Xingqiu'), zhongli],
  Lisa: [member('RaidenShogun'), member('KujouSara'), bennett],
  Collei: [member('SangonomiyaKokomi', 'TenacityOfTheMillelith'), member('RaidenShogun'), member('TravelerDendro', 'DeepwoodMemories')],
  Chongyun: [member('KamisatoAyaka'), member('Xingqiu'), member('Jean', 'ViridescentVenerer')],
  Xinyan: [member('Eula'), member('Beidou'), bennett],
  Aloy: [member('Xiangling'), kazuha, member('Diona', 'NoblesseOblige')],
  Amber: [member('Xingqiu'), kazuha, bennett],
  Lynette: [member('Tartaglia'), member('Xiangling'), bennett],
  Sigewinne: [member('Yelan'), kazuha, furina],
  Kachina: [member('Mualani'), member('Xiangling'), zhongli],
  Jean: [member('Eula'), member('RaidenShogun'), member('Rosaria', 'NoblesseOblige')],
  // Well-known teams, where our reading differs from the one the two guide sites list: the carry each is best known with
  Escoffier: [member('Skirk'), shenhe, furina],
  Emilie: [member('Kinich'), bennett, member('Durin')],
  // No guide we read has these, so they are our own picks: the teams of characters played like them
  TravelerAnemo: [member('Xiangling'), bennett, member('Xingqiu')],
  TravelerGeo: [member('AratakiItto'), member('Gorou'), zhongli],
  TravelerElectro: [member('RaidenShogun'), member('KujouSara'), bennett],
  TravelerDendro: [member('Keqing'), member('Fischl', 'GoldenTroupe'), zhongli],
  TravelerHydro: [member('Xiangling'), bennett, kazuha],
  TravelerPyro: [member('Mualani'), member('Citlali'), member('Xilonen')],
}

const LISTED: Record<string, GenshinRecommendation> = { ...FIRST, ...REST }

export const GENSHIN_RECOMMENDATIONS: Record<string, GenshinRecommendation> = {
  ...LISTED,
  ...Object.fromEntries(Object.entries(TEAMS).map(([id, teammates]) => [id, { ...LISTED[id], teammates, reviewed: '2026-12-31' }])),
}

// Characters whose listed 4-pieces are equally good: whoever wears one is compared with builds in it, and isn't told to swap
export const EQUAL_SETS: ReadonlySet<string> = new Set(['Varesa'])

// Supports whose circlets each have a purpose the support score can't weigh against the others: whoever wears one is compared
// with builds in it. Xilonen (the user, Jan 1 2027): Healing Bonus for the most healing; DEF% helps healing and the cap of her
// signature's passive; CRIT Rate sets off a Favonius weapon's
export const EQUAL_CIRCLETS: Record<string, { any: string[], favonius: string[] }> = {
  Xilonen: { any: ['healingBonus', 'defPct'], favonius: ['critRate'] },
}
