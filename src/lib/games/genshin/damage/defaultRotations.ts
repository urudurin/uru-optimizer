import type {
  SpecialKind,
  TransformativeReaction,
} from 'lib/games/genshin/damage/damage'
import type { Element } from 'lib/games/genshin/types'

// Default rotations: how often each line lands in about 20 seconds on one enemy, in the role the character usually has.
// Our own estimates (unverified, reviewed Dec 29 2026), worked out from each talent's duration, hit interval and cooldown
// (genshin-optimizer's game data, MIT) and written as such next to the count where it isn't plain. Edit them on the
// Rotation card. Characters whose counts need code (constellations, two forms) are in damage.ts DEFAULT_COUNTS.
//
// Lines that exclude each other (press or hold, two forms, Stellar-Conduct or Stellar Swirl) are never counted together.
// Constellation lines stay out, except where a constellation only adds hits to a line everyone has.

export type RotationContext = {
  // The teammates' elements; empty when there is no team to go by
  elements: Element[],
  // The Lunar and Stellar reactions the team can trigger
  kinds: SpecialKind[],
  constellation: number,
}

export type DefaultRotationSpec = {
  // Normal Attack strings, and how many attacks of the string are used: every 'N-Hit' line up to that one
  normals?: [strings: number, hits: number],
  // Counts by line label
  auto?: Record<string, number>,
  skill?: Record<string, number>,
  burst?: Record<string, number>,
  reactions?: Partial<Record<TransformativeReaction, number>>,
  // Normal, Charged and Plunging Attacks deal the character's element
  infusion?: boolean,
}

type Entry = DefaultRotationSpec | ((context: RotationContext) => DefaultRotationSpec)

// Without a team, reactions that need one are assumed to work: the character is played for them
const canReact = ({ elements }: RotationContext, ...wanted: Element[]) => elements.length === 0 || wanted.some((element) => elements.includes(element))

// Hyperbloom and Bloom need both elements for certain, so not without a team
const hasAll = ({ elements }: RotationContext, ...wanted: Element[]) => wanted.every((element) => elements.includes(element))

// Stellar Swirl with an Anemo and no Electro teammate, Stellar-Conduct otherwise
export const stellarKindOf = (elements: Element[]) => (elements.includes('Anemo') && !elements.includes('Electro') ? 'Stellar Swirl' : 'Stellar-Conduct')

const PHEC: Element[] = ['Pyro', 'Hydro', 'Electro', 'Cryo']

const PYRO: Record<string, Entry> = {
  // Scorching Threshold (hold): a coordinated attack every 3s for 12s
  TravelerPyro: { skill: { 'Hold DMG': 1, 'Scorching Threshold DMG': 4 }, burst: { 'Skill DMG': 1 } },
  Amber: { skill: { 'Explosion DMG': 1 }, burst: { 'Total Fiery Rain DMG': 1 } },
  // Two Searing Onslaughts of three, with infused strings during the Burst's 8s and after
  Diluc: {
    normals: [3, 4],
    skill: { '1-Hit DMG': 2, '2-Hit DMG': 2, '3-Hit DMG': 2 },
    burst: { 'Slashing DMG': 1, 'DoT': 4, 'Explosion DMG': 1 },
    infusion: true,
  },
  // Two Jumpty Dumpties (three bounces each, half of the 16 mines), five N2C, and Sparks 'n' Splash nearly twice a second for 10s
  Klee: {
    normals: [5, 2],
    auto: { 'Charged Attack DMG': 5 },
    skill: { 'Jumpy Dumpty DMG': 6, 'Mine DMG': 8 },
    burst: { 'Sparks \'n\' Splash DMG': 18 },
  },
  // Guoba breathes fire 4 times; Pyronado comes round about every 0.8s for 10s (14s at C4)
  Xiangling: ({ constellation }) => ({
    skill: { 'Flame DMG': 4 },
    burst: { '1-Hit Swing DMG': 1, '2-Hit Swing DMG': 1, '3-Hit Swing DMG': 1, 'Pyronado DMG': constellation >= 4 ? 17 : 12 },
  }),
  Bennett: { skill: { 'Press DMG': 2 }, burst: { 'Skill DMG': 1 } },
  // DoT every 2s for 12s; the Burst's Pyro ticks last 2s
  Xinyan: { skill: { 'Swing DMG': 1, 'DoT': 6 }, burst: { 'Skill DMG': 1, 'Pyro DoT': 6 } },
  // Eight N1C in Paramita Papilio's 9s, Blood Blossom every 4s of its 8s, and the Burst below half HP
  HuTao: {
    normals: [8, 1],
    auto: { 'Charged Attack': 8 },
    skill: { 'Blood Blossom DMG': 2 },
    burst: { 'Low HP Skill DMG': 1 },
    infusion: true,
  },
  // Five N3C with 3 Scarlet Seals; her A4 follows each Charged Attack that CRITs
  Yanfei: {
    normals: [5, 3],
    auto: { 'Charged Attack (4)': 5, 'A4: Blazing Eye DMG': 3 },
    skill: { 'Skill DMG': 2 },
    burst: { 'Skill DMG': 1 },
  },
  // Four full strings in Niwabi Fire-Dance's 10s; teammates set off Aurous Blaze every 2s
  Yoimiya: { normals: [4, 5], burst: { 'Skill DMG': 1, 'Aurous Blaze Explosion DMG': 5 }, infusion: true },
  // A Fiery Collapse a second for 15s, while the active character attacks
  Thoma: { skill: { 'Skill DMG': 1 }, burst: { 'Skill DMG': 1, 'Fiery Collapse DMG': 14 } },
  // Five hats: each Prop Arrow, then the hat's Pyrotechnic Strike
  Lyney: {
    auto: { 'Prop Arrow DMG': 5, 'Pyrotechnic Strike DMG': 5, 'Spiritbreath Thorn DMG': 2 },
    skill: { 'Skill DMG': 1 },
    burst: { 'Skill DMG': 1, 'Explosive Firework DMG': 1 },
  },
  // Overcharged Ball needs an Overloaded first
  Chevreuse: (context) => ({
    skill: { [canReact(context, 'Electro') ? 'Overcharged Ball DMG' : 'Hold DMG']: 1, 'Surging Blade DMG': 1 },
    burst: { 'Explosive Grenade DMG': 1, 'Secondary Explosive Shell DMG': 4 },
  }),
  // Man Chai brings the Skill back: a plunge about every 2s of the Burst's 12s
  Gaming: { skill: { 'Plunging Attack: Charmed Cloudstrider DMG': 6 }, burst: { 'Suanni Man Chai Smash DMG': 1 } },
  // One Blood-Debt Directive collected, then six N3 with the Bond of Life; it marks twice
  Arlecchino: {
    normals: [6, 3],
    auto: { 'Charged Attack DMG': 1 },
    skill: { 'Spike DMG': 1, 'Cleave DMG': 1, 'Blood-Debt Directive DMG': 2 },
    burst: { 'Skill DMG': 1 },
    infusion: true,
  },
  // The Burst's 7s without losing Nightsoul points: cyclic Charged Attacks, with a sprint and a hit to start them
  Mavuika: {
    skill: {
      'Skill DMG': 1,
      'Flamestrider Normal Attack 1-Hit DMG': 2,
      'Flamestrider Sprint DMG': 2,
      'Flamestrider Charged Attack Cyclic DMG': 8,
      'Flamestrider Charged Attack Final DMG': 1,
      'Ring of Searing Radiance DMG': 2,
    },
    burst: { 'Skill DMG': 1 },
  },
  // One form: Darkness with a Hydro or Cryo teammate (it raises his Vaporize and Melt), Purity otherwise. The dragon stays 20s
  Durin: ({ elements }) =>
    elements.includes('Hydro') || elements.includes('Cryo')
      ? {
        skill: Object.fromEntries([1, 2, 3].map((n) => [`Transmutation: Denial of Darkness DMG (${n})`, 1])),
        burst: {
          ...Object.fromEntries([1, 2, 3].map((n) => [`Principle of Darkness: As the Stars Smolder DMG (${n})`, 1])),
          'Dragon of Dark Decay DMG': 15,
        },
      }
      : {
        skill: { 'Transmutation: Confirmation of Purity DMG': 1 },
        burst: {
          ...Object.fromEntries([1, 2, 3].map((n) => [`Principle of Purity: As the Light Shifts DMG (${n})`, 1])),
          'Dragon of White Flame DMG': 15,
        },
      },
}

const HYDRO: Record<string, Entry> = {
  // Two holds with about 8 Dewdrops each; the Burst's bubble hits twice a second for 4s
  TravelerHydro: { skill: { 'Torrent Surge DMG': 2, 'Dewdrop DMG': 16, 'Spiritbreath Thorn DMG': 2 }, burst: { 'Skill DMG': 8 } },
  Barbara: { skill: { 'Droplet DMG': 2 } },
  // Sword Rain follows each Normal Attack a second for 15s (18s from C2): 2 and 3 swords in turn, 2-3-5 at C6
  Xingqiu: ({ constellation }) => ({
    skill: { 'Skill DMG (1)': 1, 'Skill DMG (2)': 1 },
    burst: { 'Sword Rain DMG': constellation >= 6 ? 55 : constellation >= 2 ? 45 : 38 },
  }),
  Mona: { skill: { 'DoT': 4, 'Explosion DMG': 1 }, burst: { 'Illusory Bubble Explosion DMG': 1 } },
  // Five N3C in Foul Legacy with a Riptide Slash each (one every 1.5s), then the Burst up close; Riptide Blast is that Burst's
  Tartaglia: {
    skill: {
      'Stance Change DMG': 1,
      '1-Hit DMG': 5,
      '2-Hit DMG': 5,
      '3-Hit DMG': 5,
      'Charged Attack DMG (1)': 5,
      'Charged Attack DMG (2)': 5,
      'Riptide Slash DMG': 5,
    },
    burst: { 'Skill DMG: Melee': 1, 'Riptide Blast DMG': 1 },
  },
  // 15 Shunsuiken in 6s; the Burst's blades fall on random spots for 18s, about one a second on the enemy
  KamisatoAyato: {
    skill: { 'Shunsuiken 1-Hit DMG': 5, 'Shunsuiken 2-Hit DMG': 5, 'Shunsuiken 3-Hit DMG': 5, 'Water Illusion DMG': 1 },
    burst: { 'Bloomwater Blade DMG': 18 },
  },
  // Exquisite Throw (three arrows) about once a second for 15s
  Yelan: { skill: { 'Skill DMG': 1 }, burst: { 'Skill DMG': 1, 'Exquisite Throw DMG ×3': 14 } },
  // Whirling Steps for the Tranquility Aura; she sets off some of the Blooms herself
  Nilou: (context) => ({
    skill: { 'Skill DMG': 1, 'Whirling Steps 1-Hit DMG': 1, 'Whirling Steps 2-Hit DMG': 1, 'Water Wheel DMG': 1 },
    burst: { 'Skill DMG': 1, 'Lingering Aeon DMG': 1 },
    ...(context.elements.includes('Dendro') ? { reactions: { bloom: 5 } } : {}),
  }),
  Candace: { skill: { 'Basic DMG': 1 }, burst: { 'Skill DMG': 1, 'Wave Impact DMG': 3 } },
  // Four Equitable Judgments of about 8 hits each
  Neuvillette: {
    auto: { 'Charged Attack: Equitable Judgment': 32 },
    skill: { 'Skill DMG': 2, 'Spiritbreath Thorn DMG': 2 },
    burst: { 'Skill DMG': 1, 'Waterfall DMG': 2 },
  },
  // The salon stays 30s: attacks about every 3.3s, 1.6s and 5.2s
  Furina: {
    skill: { 'Ousia Bubble DMG': 1, 'Gentilhomme Usher DMG': 6, 'Surintendante Chevalmarin DMG': 12, 'Mademoiselle Crabaletta DMG': 4 },
    burst: { 'Skill DMG': 1 },
  },
  // Each held Bubblebalm bounces 5 times; the Burst hits about twice a second for 2.5s
  Sigewinne: { skill: { 'Bolstering Bubblebalm DMG': 5, 'Surging Blade DMG': 1 }, burst: { 'Skill DMG': 6 } },
  Mualani: { skill: { 'Sharky\'s Bite Base DMG': 5 }, burst: { 'Skill DMG': 1 } },
  // Water balls for 14s, more often in Ascendant Gleam (a Lunar team)
  Aino: ({ kinds }) => ({ skill: { 'Stage 1 DMG': 1, 'Stage 2 DMG': 1 }, burst: { 'Water Ball DMG': kinds.length > 0 ? 14 : 9 } }),
  // Gravity Ripple every 2s, and Gravity Interference for the Lunar reaction the team triggers
  Columbina: ({ elements }) => ({
    skill: {
      'Skill DMG': 1,
      'Gravity Ripple: Continuous DMG': 10,
      ...(elements.includes('Electro') || elements.length === 0
        ? { 'Gravity Interference: Lunar-Charged DMG': 4 }
        : elements.includes('Dendro')
        ? { 'Gravity Interference: Lunar-Bloom DMG ×5': 4 }
        : elements.includes('Geo')
        ? { 'Gravity Interference: Lunar-Crystallize DMG': 4 }
        : {}),
    },
    burst: { 'Skill DMG': 1 },
  }),
  // The Horn attacks every 3s for 16s
  Vodyanitsa: { skill: { 'Skill DMG': 1, 'Horn of Spring\'s Call DMG': 5 }, burst: { 'Skill DMG': 1 } },
}

const ELECTRO: Record<string, Entry> = {
  // Three blades; Falling Thunder follows Normal and Charged Attacks for 12s
  TravelerElectro: { skill: { 'Skill DMG': 3 }, burst: { 'Skill DMG': 1, 'Falling Thunder DMG': 15 } },
  // One full hold; the lamp discharges about twice a second for 15s
  Lisa: { skill: { 'Stack 3 Conductive Hold DMG': 1 }, burst: { 'Discharge DMG': 28 } },
  // Five strings beside the Wolf Within, whose hits copy them, and the short Skill whenever it is back
  Razor: {
    normals: [5, 4],
    skill: { 'Press Skill DMG': 3 },
    burst: { 'Burst DMG': 1, ...Object.fromEntries([1, 2, 3, 4].map((n) => [`Soul Companion ${n}-Hit DMG`, 5])) },
  },
  // Lightning about once a second for 15s, while the active character attacks
  Beidou: { skill: { 'Base DMG': 2 }, burst: { 'Skill DMG': 1, 'Lightning DMG': 14 } },
  // Oz attacks about once a second, from the Skill and then the Burst; A4 with an element Electro reacts with
  Fischl: (context) => ({
    skill: {
      'Summoning DMG': 1,
      'Oz\'s ATK DMG': 16,
      ...(canReact(context, 'Pyro', 'Hydro', 'Cryo', 'Dendro') ? { 'A4: Thundering Retribution DMG': 8 } : {}),
    },
    burst: { 'Falling Thunder DMG': 1 },
  }),
  // Stiletto and its slash twice, infused N2C between them
  Keqing: {
    normals: [6, 2],
    auto: { 'Charged Attack DMG (1)': 6, 'Charged Attack DMG (2)': 6 },
    skill: { 'Lightning Stiletto DMG': 2, 'Slashing DMG': 2 },
    burst: { 'Skill DMG': 1, 'Consecutive Slash DMG ×8': 1, 'Last Attack DMG': 1 },
    infusion: true,
  },
  // The Eye before and after her Burst, and three N3C in Musou Isshin's 7s
  RaidenShogun: {
    skill: { 'Skill DMG': 1, 'Coordinated ATK DMG': 14 },
    burst: {
      'Musou no Hitotachi Base DMG': 1,
      '1-Hit DMG': 3,
      '2-Hit DMG': 3,
      '3-Hit DMG': 3,
      'Charged Attack DMG (1)': 3,
      'Charged Attack DMG (2)': 3,
    },
  },
  KujouSara: { skill: { 'Tengu Juurai: Ambush DMG': 1 }, burst: { 'Tengu Juurai: Titanbreaker DMG': 1, 'Tengu Juurai: Stormcluster DMG': 4 } },
  // Three totems, each about every 2.9s for 14s, and again after the Burst takes them (level 4 from C2)
  YaeMiko: ({ constellation }) => ({
    skill: { [`Sesshou Sakura DMG: Level ${constellation >= 2 ? 4 : 3}`]: 18 },
    burst: { 'Skill DMG': 1, 'Tenko Thunderbolt DMG': 3 },
  }),
  // The ring every 1.5s for 12s, which sets off the Dendro Cores of a Dendro and Hydro team
  KukiShinobu: (context) => ({
    skill: { 'Skill DMG': 1, 'Grass Ring of Sanctification DMG': 8 },
    burst: { 'Total DMG (1)': 1 },
    ...(hasAll(context, 'Dendro', 'Hydro') ? { reactions: { hyperbloom: 12 } } : {}),
  }),
  Dori: { skill: { 'Troubleshooter Shot DMG': 1, 'After-Sales Service Round DMG': 2 }, burst: { 'Connector DMG': 15 } },
  // Pactsworn Pathclearer for 18s: five strings, Mortuary Rite every 3s, and the bolts of each Endseer
  Cyno: {
    skill: { 'Skill DMG': 1, 'Mortuary Rite DMG': 5, 'A1: Duststalker Bolt DMG': 9 },
    burst: { '1-Hit DMG': 5, '2-Hit DMG': 5, '3-Hit DMG': 5, '4-Hit DMG (1)': 2, '4-Hit DMG (2)': 2, '5-Hit DMG': 2 },
  },
  // Dusk Bolts (his Normal Attacks) for the Burst's 8s, and Shadowpiercing Shots with the Skill's Energy
  Sethos: {
    auto: { 'Dusk Bolt 1-Hit DMG': 4, 'Dusk Bolt 2-Hit DMG (1)': 4, 'Dusk Bolt 2-Hit DMG (2)': 4, 'Dusk Bolt 3-Hit DMG': 4, 'Shadowpiercing Shot DMG': 3 },
    skill: { 'Skill DMG': 2 },
  },
  // Night Vigil: three Swift Hunts, then Impale the Night, five times over
  Clorinde: {
    skill: { 'Swift Hunt DMG (2)': 15, 'Impale the Night DMG (3) ×3': 5, 'Surging Blade DMG': 1 },
    burst: { 'Skill DMG ×5': 1 },
  },
  // Hypersense needs Electro-Charged or Nightsoul damage, up to every 1.8s
  Ororon: (context) => ({
    skill: { 'Spirit Orb DMG': 1, ...(canReact(context, 'Hydro') ? { 'A1: Hypersense DMG': 8 } : {}) },
    burst: { 'Ritual DMG': 1, 'Soundwave Collision DMG': 4 },
  }),
  Iansan: { skill: { 'Skill DMG': 1 }, burst: { 'Skill DMG': 1 } },
  // Rush, a Charged Attack and its plunge fill Fiery Passion, whose plunge brings Volcano Kablam; twice
  Varesa: {
    auto: { 'High Plunge DMG': 2, 'Fiery Passion Charged Attack DMG': 1, 'High Plunge DMG #2': 2 },
    skill: { 'Rush DMG': 2, 'Fiery Passion Rush DMG': 1 },
    burst: { 'Fiery Passion Flying Kick DMG': 1, 'Volcano Kablam DMG': 1 },
  },
  // Birgitta every 2s for 20s, with a Lunar-Charged hit each time there is a thundercloud
  Ineffa: (context) => ({
    skill: { 'Skill DMG': 1, 'Birgitta Discharge DMG': 10, ...(canReact(context, 'Hydro') ? { 'A1: Overclocking Circuit Lunar-Charged DMG': 10 } : {}) },
    burst: { 'Skill DMG': 1 },
  }),
  // Manifest Flame's 10s: two Spearstorms, each with its short Burst, and three strings between them
  Flins: {
    skill: { '1-Hit DMG': 3, '2-Hit DMG': 3, '3-Hit DMG': 3, '4-Hit DMG ×2': 3, '5-Hit DMG': 3, 'Northland Spearstorm DMG': 2 },
    burst: { 'Thunderous Symphony DMG': 2, 'Thunderous Symphony Additional DMG': 2 },
  },
  // The field and Tugarin both attack every 2s for 14s
  Alyosha: { skill: { 'Press DMG': 1 }, burst: { 'Fulgurite Hunting Field DMG': 7, 'Tugarin DMG': 7 } },
}

const CRYO: Record<string, Entry> = {
  // The star answers each of his attacks in a Stellar-Conduct team, which also makes them Cryo; otherwise it fires on its own
  TravelerCryo: (context) => {
    const kind = context.kinds.length > 0 || context.elements.length === 0 ? stellarKindOf(context.elements) : undefined
    const conduct = kind === 'Stellar-Conduct'
    return {
      ...(conduct ? { normals: [3, 5] as [number, number] } : {}),
      skill: { 'Skill DMG': 1, 'Ice Crystal DMG': conduct ? 15 : 6 },
      burst: { [kind ? `${kind} Ice Javelin Single Strike DMG` : 'Ice Javelin DMG']: 6 },
      infusion: conduct,
    }
  },
  // Soumetsu's cuts for 5s and its bloom, both Skill uses, and six infused N2C
  KamisatoAyaka: {
    normals: [6, 2],
    auto: { 'Charged Attack DMG ×3': 6 },
    skill: { 'Skill DMG': 2 },
    burst: { 'Cutting DMG': 19, 'Bloom DMG': 1 },
    infusion: true,
  },
  // Three icicles circling for 8s
  Kaeya: { skill: { 'Skill DMG': 2 }, burst: { 'Skill DMG': 13 } },
  // The Herald every 2.2s for 15s; its coordinated attacks and the Burst's Stellar-Conduct hit need that team
  Qiqi: ({ kinds }) => {
    const conduct = kinds.includes('stellarconduct')
    return {
      skill: { 'Skill DMG': 1, 'Herald of Frost DMG': 7, ...(conduct ? { 'Herald of Frost Coordinated Attack DMG': 6 } : {}) },
      burst: { 'Skill DMG': 1, ...(conduct ? { 'Stellar-Conduct DMG': 1 } : {}) },
    }
  },
  // The Burst drops three blades, four at C6
  // A4's blade falls when the 10s Skill field ends
  Chongyun: ({ constellation }) => ({ skill: { 'Skill DMG': 1, 'A4: spirit blade DMG': 1 }, burst: { 'Skill DMG': constellation >= 6 ? 4 : 3 } }),
  // Five paws held; the field every 2s for 12s
  Diona: { skill: { 'Icy Paw DMG': 5 }, burst: { 'Skill DMG': 1, 'Continuous Field DMG': 6 } },
  Rosaria: { skill: { 'Skill DMG (1)': 2, 'Skill DMG (2)': 2 }, burst: { 'Skill DMG (1)': 1, 'Skill DMG (2)': 1, 'Ice Lance DoT': 4 } },
  // Three Physical strings, held Skill with two Icewhirl Brands, and the Lightfall Swords
  Eula: {
    normals: [3, 5],
    skill: { 'Press DMG': 1, 'Hold DMG': 1, 'Icewhirl Brand DMG': 2 },
    burst: { 'Skill DMG': 1, 'Lightfall Sword Base DMG': 1, 'A1: Shattered Lightfall Sword DMG': 1 },
  },
  Aloy: { skill: { 'Freeze Bomb DMG': 1, 'Chillwater Bomblet DMG': 4 }, burst: { 'Skill DMG': 1 } },
  Shenhe: { skill: { 'Press Skill DMG': 1 }, burst: { 'Skill DMG': 1, 'DoT': 12 } },
  // 16 Night Stars fill the shield's volleys of 4 about three times; Slugs every 1.5s for 12s
  Layla: { skill: { 'Skill DMG': 1, 'Shooting Star DMG': 12 }, burst: { 'Starlight Slug DMG': 8 } },
  Mika: { skill: { 'Rimestar Flare DMG': 1, 'Rimestar Shard DMG': 3 } },
  // Stalking Mode for 10s: the Skill comes back faster, each time with frost on a short string and level 4 pressure
  Freminet: {
    normals: [4, 2],
    skill: { 'Upward Thrust DMG': 4, 'Frost DMG': 8, 'Level 4 Shattering Pressure DMG': 3, 'Spiritbreath Thorn DMG': 1 },
    burst: { 'Skill DMG': 1 },
  },
  // Four strings in Chilling Penalty's 10s (its bonus is an own effect) and three Charged Attacks
  Wriothesley: { normals: [4, 5], auto: { 'Charged Attack DMG': 3 }, burst: { 'Skill DMG ×5': 1, 'Surging Blade DMG': 1 } },
  // The mark every 1.5s for 6s, the Kamera about twice a second for 4s
  Charlotte: { skill: { 'Photo DMG (Press)': 1, '"Snappy Silhouette" Mark DMG': 4 }, burst: { 'Skill DMG': 1, 'Kamera DMG': 8 } },
  // Frostfall Storms while Itzpapa has 50 Nightsoul points
  Citlali: {
    skill: { 'Obsidian Tzitzimitl DMG': 1, 'Frostfall Storm DMG': 8 },
    burst: { 'Ice Storm DMG': 1, 'Spiritvessel Skull DMG': 1 },
  },
  // A Frosty Parfait a second for 20s
  Escoffier: { skill: { 'Skill DMG': 1, 'Frosty Parfait DMG': 20, 'Surging Blade DMG': 1 }, burst: { 'Skill DMG': 1 } },
  // Seven-Phase Flash's 12.5s: four strings and two Charged Attacks for the Void Rifts. Its Burst deals no damage itself
  Skirk: {
    skill: {
      '1-Hit DMG': 4,
      '2-Hit DMG': 4,
      '3-Hit DMG (1)': 4,
      '3-Hit DMG (2)': 4,
      '4-Hit DMG (1)': 4,
      '4-Hit DMG (2)': 4,
      '5-Hit DMG': 4,
      'Charged Attack DMG ×3': 2,
    },
  },
  Dahlia: { skill: { 'Skill DMG': 1 }, burst: { 'Skill DMG': 1 } },
  // Four hovers (4s cooldown), each a Cryo and a Stellar Prism Shot; between them Sweeping Fire and its beams
  Sandrone: ({ elements }) => {
    const kind = stellarKindOf(elements)
    return {
      auto: { 'Charged Attack Sweeping Fire DMG': 24, [`Charged Attack Condensed Beam ${kind} DMG`]: 6 },
      skill: { 'Prism Shot DMG': 4, [`Prism Shot ${kind} DMG`]: 4 },
      burst: { 'Bombardment DMG ×3': 1, [`Convective Inhibition Ray ${kind} DMG`]: 1 },
    }
  },
  // Her Double dances Plume and Wing in turn for 20s, five times each, and one duet
  Odette: ({ elements }) => {
    const conduct = stellarKindOf(elements) === 'Stellar-Conduct'
    return {
      skill: {
        'Skill DMG': 1,
        'Coda at Dawn\'s Tolling DoT': 3,
        [conduct ? 'Coda at Dawn\'s Tolling Stellar-Conduct Swirl DMG' : 'Stellar Swirl DMG']: 1,
        '"Plume" Dance Move DMG': 5,
        [conduct ? '"Plume" Dance Move Stellar-Conduct Swirl DMG' : 'Stellar Swirl DMG #2']: 5,
        '"Wing" Dance Move DMG': 5,
        [conduct ? '"Wing" Dance Move Stellar-Conduct Swirl DMG' : 'Stellar Swirl DMG #3']: 5,
      },
      burst: { 'Slash DMG ×3': 1, 'Final Slash DMG': 1 },
    }
  },
}

const DENDRO: Record<string, Entry> = {
  // The lamp every 1.5s for 12s. A Pyro teammate would burst it instead
  TravelerDendro: { skill: { 'Skill DMG': 2 }, burst: { 'Lea Lotus Lamp Attack DMG': 8 } },
  // The ring hits going out and coming back; Cuilein-Anbar leaps twice a second for 6s
  Collei: { skill: { 'Skill DMG': 2 }, burst: { 'Explosion DMG': 1, 'Leap DMG': 12 } },
  // Four Wreath Arrows, three of them quick after the Skill, with four Clusterblooms each
  Tighnari: {
    auto: { 'Wreath Arrow DMG': 4, 'Clusterbloom Arrow DMG': 16 },
    skill: { 'Skill DMG': 1 },
    burst: { 'Tanglevine Shaft DMG': 6, 'Secondary Tanglevine Shaft DMG': 6 },
  },
  // Yuegui throws about once a second for 10s; the Burst's own radishes for 5s
  Yaoyao: { skill: { 'White Jade Radish DMG': 10 }, burst: { 'Skill DMG': 1, 'Adeptal Legacy White Jade Radish DMG': 8 } },
  // Projection Attacks every 1.6s while the Mirrors run down from 3
  Alhaitham: {
    normals: [4, 3],
    auto: { 'Charged Attack DMG (1)': 2, 'Charged Attack DMG (2)': 2 },
    skill: {
      'Rush Attack DMG': 1,
      '1-Mirror Projection Attack DMG': 2,
      '2-Mirror Projection Attack DMG ×2': 3,
      '3-Mirror Projection Attack DMG ×3': 3,
    },
    burst: { 'Single-Instance DMG': 4 },
    infusion: true,
  },
  Kirara: { skill: { 'Tail-Flicking Flying Kick DMG': 1 }, burst: { 'Skill DMG': 1, 'Cat Grass Cardamom Explosion DMG': 4 } },
  // Infused strings during the Burst, with the Dendro Cores he bursts
  Kaveh: ({ elements }) => ({
    normals: [3, 4],
    skill: { 'Skill DMG': 2 },
    burst: { 'Skill DMG': 1 },
    infusion: true,
    ...(elements.includes('Hydro') ? { reactions: { bloom: 8 } } : {}),
  }),
  // Spiritvein every 2.5s for 14s
  Baizhu: { skill: { 'Skill DMG': 2 }, burst: { 'Spiritvein DMG': 5 } },
  // The case every 1.5s, level 2 once it has the Scents of a Burning enemy, level 3 for the Burst's 2.8s
  Emilie: (context) => ({
    skill: {
      'Skill DMG': 1,
      ...(canReact(context, 'Pyro')
        ? { 'Level 1 Lumidouce Case Attack DMG': 1, 'Level 2 Lumidouce Case Attack DMG ×2': 10, 'A1: Cleardew Cologne DMG': 5 }
        : { 'Level 1 Lumidouce Case Attack DMG': 11 }),
      'Spiritbreath Thorn DMG': 1,
    },
    burst: { 'Level 3 Lumidouce Case Attack DMG': 4 },
  }),
  // Nightsoul's Blessing for 10s: two Loop Shots for each cannon; Ajaw breathes about every 2.5s for 15s
  Kinich: { skill: { 'Loop Shot DMG ×2': 8, 'Scalespiker Cannon DMG': 4 }, burst: { 'Skill DMG': 1, 'Dragon Breath DMG': 6 } },
  // The Frostgrove Sanctuary about every 2s for 15s
  Lauma: { skill: { 'Press DMG': 1, 'Frostgrove Sanctuary Attack DMG': 8 } },
  // Two Shadow Dances with three Phantasm Performances each
  Nefer: {
    skill: {
      'Skill DMG': 2,
      ...Object.fromEntries([1, 2].map((n) => [`Phantasm Performance ${n}-Hit DMG (Nefer)`, 6])),
      ...Object.fromEntries([1, 2, 3].map((n) => [`Phantasm Performance ${n}-Hit DMG (Shades)`, 6])),
    },
    burst: { '1-Hit DMG': 1, '2-Hit DMG': 1 },
  },
}

const ANEMO: Record<string, Entry> = {
  // Two full holds; the tornado about every 0.7s for 6s, with the element it took in
  TravelerAnemo: {
    skill: { 'Initial Cutting DMG': 2, 'Max Cutting DMG': 6, 'Max Storm DMG': 2 },
    burst: { 'Tornado DMG': 9, 'Additional Elemental DMG': 9 },
  },
  Jean: { skill: { 'Skill DMG': 2 }, burst: { 'Burst DMG': 1, 'Field Entering/Exiting DMG': 2 } },
  // The Stormeye every 0.4s for 8s
  Venti: { skill: { 'Press DMG': 2 }, burst: { 'DoT': 20, 'Additional Elemental DMG': 15 } },
  // Eleven high plunges in the Burst's 15s, both Skill charges first
  Xiao: { auto: { 'High Plunge DMG': 11 }, skill: { 'Skill DMG': 2 }, infusion: true },
  Sucrose: { skill: { 'Skill DMG': 1 }, burst: { 'DoT': 3, 'Additional Elemental DMG': 3 } },
  // The Skill and its plunge, which is Anemo and carries the absorbed element; the Burst every 2s for 8s
  KaedeharaKazuha: {
    auto: { 'High Plunge DMG': 1, 'A1: Midare Ranzan absorbed DMG': 1 },
    skill: { 'Press Skill DMG': 1 },
    burst: { 'Slashing DMG': 1, 'DoT': 5, 'Additional Elemental DMG': 5 },
    infusion: true,
  },
  // Two short rolls; the Daruma every 2s for 12s
  Sayu: { skill: { 'Fuufuu Windwheel DMG': 2, 'Fuufuu Whirlwind Kick Press DMG': 2 }, burst: { 'Skill Activation DMG': 1, 'Muji-Muji Daruma DMG': 6 } },
  // Full Declension twice, four strings with a Charged Attack
  ShikanoinHeizou: {
    normals: [4, 5],
    auto: { 'Charged Attack': 4 },
    skill: { 'Skill DMG': 2 },
    burst: { 'Fudou Style Vacuum Slugger DMG': 1, 'Windmuster Iris DMG': 1 },
  },
  // Hanega for 10s: seven N3 and the Wind Arrows of a dash or two
  Wanderer: { normals: [7, 3], skill: { 'Skill DMG': 1, 'A4: Wind Arrow DMG ×4': 2 }, burst: { 'Skill DMG ×5': 1 } },
  Faruzan: { skill: { 'Skill DMG': 1, 'Pressurized Collapse Vortex DMG': 2 }, burst: { 'Skill DMG': 1 } },
  // The box about once a second for 12s, with a Vivid Shot each time once it takes in an element
  Lynette: {
    skill: { 'Enigma Thrust DMG': 1, 'Surging Blade DMG': 1 },
    burst: { 'Skill DMG': 1, 'Bogglecat Box DMG': 10, 'Vivid Shot DMG': 8 },
  },
  // One leap; Starwicker follows the team's plunges, 8 times
  Xianyun: { skill: { 'Skill DMG': 1, 'Driftcloud Wave DMG (1)': 1 }, burst: { 'Skill DMG': 1, 'Starwicker DMG': 8 } },
  // Five volleys of six shells: the 4th to 6th take a Pyro, Hydro, Electro or Cryo teammate's element, and the 3rd with
  // a chance of a third for each such element. The Burst converts two of its six shells per such teammate
  Chasca: ({ elements }) => {
    const converting = elements.length === 0 ? 3 : Math.min(3, elements.filter((element) => PHEC.includes(element)).length)
    const types = elements.length === 0 ? 3 : new Set(elements.filter((element) => PHEC.includes(element))).size
    const shining = converting + Math.min(1, types / 3)
    return {
      skill: {
        'Resonance DMG': 1,
        'Shadowhunt Shell DMG': Math.round(5 * (6 - shining)),
        ...(shining > 0 ? { 'Shining Shadowhunt Shell DMG': Math.round(5 * shining) } : {}),
      },
      burst: {
        'Galesplitting Soulseeker Shell DMG': 1,
        ...(converting < 3 ? { 'Soulseeker Shell DMG': 6 - 2 * converting } : {}),
        ...(converting > 0 ? { 'Radiant Soulseeker Shell DMG': 2 * converting } : {}),
      },
    }
  },
  // Two rings, each hitting on the way out and back, again with the element they take in
  LanYan: { skill: { 'Feathermoon Ring DMG': 4, 'A1: extra Feathermoon Ring DMG': 4 }, burst: { 'Skill DMG ×3': 1 } },
  // Dreamdrifter for 10s hits every 0.75s; the Burst's snacks go off about every 2s for 12s
  YumemizukiMizuki: { skill: { 'Skill DMG': 1, 'Continuous Attack DMG': 13 }, burst: { 'Skill DMG': 1, 'Munen Shockwave DMG': 6 } },
  Ifa: { skill: { 'Tonicshot DMG': 8 }, burst: { 'Skill DMG': 1, 'Sedation Mark DMG': 1 } },
  // Armed for Action: Windborne Sword at level 1, 2 and three times 3, three strings and two Charged Attacks between
  // them. Its Spirit Blades are Stellar Swirl with a Cryo teammate
  Vesna: (context) => {
    const kind = canReact(context, 'Cryo') ? ' Stellar Swirl' : ''
    return {
      normals: [3, 4],
      auto: { 'Charged Attack DMG': 2 },
      skill: {
        'Skill DMG': 1,
        'Windborne Sword Lv. 1 DMG': 1,
        'Windborne Sword Lv. 2 DMG': 1,
        [`Windborne Sword Lv. 2 Spirit Blade${kind} DMG`]: 1,
        [`Windborne Sword Lv. 3 Spirit Blade${kind} DMG ×4`]: 3,
        [`Windborne Sword Lv. 3 Spirit Blade Final Hit${kind} DMG`]: 3,
        'Wind Pinion DMG': 8,
      },
      burst: { [`Spirit Blade${kind} DMG`]: 1 },
      infusion: true,
    }
  },
}

const GEO: Record<string, Entry> = {
  TravelerGeo: { skill: { 'Skill DMG': 2 }, burst: { 'Shockwave DMG ×4': 1 } },
  // The pillar resonates every 2s
  Zhongli: { skill: { 'Stone Stele DMG': 1, 'Resonance DMG': 9, 'Hold DMG': 1 }, burst: { 'Skill DMG': 1 } },
  // Eight N1C with three Star Jades each, and the gems of the Burst and the screen
  Ningguang: {
    auto: { 'Normal Attack DMG': 8, 'Charged Attack DMG': 8, 'DMG per Star Jade': 24 },
    skill: { 'Skill DMG': 1 },
    burst: { 'DMG Per Gem': 10 },
  },
  // Sweeping Time for 15s: five strings
  Noelle: { normals: [5, 4], skill: { 'Skill DMG': 1 }, burst: { 'Burst DMG': 1, 'Skill DMG': 1 }, infusion: true },
  // The blossom every 2s; three Fatal Blossoms from the Burst
  Albedo: { skill: { 'Skill DMG': 1, 'Transient Blossom DMG': 10 }, burst: { 'Burst DMG': 1, 'Fatal Blossom DMG': 3 } },
  // The Royal Descent's 11s: two strings for the stacks, and two rows of Kesagiri slashes
  AratakiItto: {
    normals: [2, 4],
    auto: { 'Arataki Kesagiri Combo Slash DMG': 10, 'Arataki Kesagiri Final Slash DMG': 2 },
    skill: { 'Skill DMG': 1 },
    infusion: true,
  },
  // Crystal Collapse every 1.5s for 9s
  Gorou: { skill: { 'Skill DMG': 1 }, burst: { 'Skill DMG': 1, 'Crystal Collapse DMG': 6 } },
  YunJin: { skill: { 'Press DMG': 1 }, burst: { 'Skill DMG': 1 } },
  // Two full Rosula Shardshots, infused strings after them, and cannon fire about once a second for 12s
  Navia: {
    normals: [4, 4],
    skill: { 'Rosula Shardshot Base DMG': 2, 'Surging Blade DMG': 2 },
    burst: { 'Skill DMG': 1, 'Cannon Fire Support DMG': 12 },
    infusion: true,
  },
  // Tamoto every 3.6s for 17s, and a second one beside a Geo teammate's construct
  Chiori: (context) => ({
    skill: { 'Tamoto DMG': canReact(context, 'Geo') ? 10 : 5, 'Upward Sweep Attack DMG': 1, 'A1: Tapestry follow-up DMG': 2 },
    burst: { 'Skill DMG': 1 },
  }),
  Kachina: { skill: { 'Turbo Twirly Independent DMG': 5 }, burst: { 'Skill DMG': 1 } },
  // Lunar Phase Shift's 15s: three strings and four Spirit Steed's Strides
  Zibai: {
    skill: {
      ...Object.fromEntries(['1-Hit DMG', '2-Hit DMG', '3-Hit DMG (1)', '3-Hit DMG (2)', '4-Hit DMG'].map((hit) => [`Lunar Phase Shift ${hit}`, 3])),
      'Lunar Phase Shift 4-Hit Additional DMG': 3,
      'Spirit Steed\'s Stride 1-Hit DMG': 4,
      'Spirit Steed\'s Stride 2-Hit DMG': 4,
    },
    burst: { 'Skill 1-Hit DMG': 1, 'Skill 2-Hit DMG': 1 },
  },
  Illuga: { skill: { 'Press DMG': 1 }, burst: { 'Skill DMG': 1 } },
  // Lumi in Super Power Form for 20s: two pummels, then the hammer
  Linnea: { skill: { 'Lumi Pound-Pound Pummeler DMG ×2': 7, 'Lumi Heavy Overdrive Hammer DMG': 4 } },
}

export const DEFAULT_ROTATIONS: Record<string, Entry> = { ...PYRO, ...HYDRO, ...ELECTRO, ...CRYO, ...DENDRO, ...ANEMO, ...GEO }

// Swirls in a rotation, for Anemo characters who take the field to swirl or keep doing so off it. About one per 2.5s or
// 3 hits of each talent that applies Anemo; the ones played for their own Anemo damage are in
// defaultReactions.ts TEAM_SWIRLS
export const DEFAULT_SWIRLS: Record<string, number> = {
  TravelerAnemo: 5,
  Jean: 6,
  Venti: 8,
  Sucrose: 6,
  KaedeharaKazuha: 7,
  Sayu: 6,
  ShikanoinHeizou: 8,
  Lynette: 4,
  LanYan: 3,
  Ifa: 5,
  // One with each hit of the Witchlure Bell
  Prune: 6,
  // Dreamdrifter's hits (4 to 5) and her Burst's snacks (3 to 4)
  YumemizukiMizuki: 8,
}

// Elements by character, for teams made of ids alone (recommended teams); those written in damage.ts first
const ELEMENT_OF: Record<string, Element> = {
  Dehya: 'Pyro',
  Nicole: 'Pyro',
  SangonomiyaKokomi: 'Hydro',
  Mitya: 'Electro',
  Valeriy: 'Electro',
  Danica: 'Electro',
  Ganyu: 'Cryo',
  Lohen: 'Cryo',
  Anastasya: 'Cryo',
  Nahida: 'Dendro',
  Varka: 'Anemo',
  Prune: 'Anemo',
  Jahoda: 'Anemo',
  Xilonen: 'Geo',
  ...Object.fromEntries(
    ([['Pyro', PYRO], ['Hydro', HYDRO], ['Electro', ELECTRO], ['Cryo', CRYO], ['Dendro', DENDRO], ['Anemo', ANEMO], ['Geo', GEO]] as const)
      .flatMap(([element, entries]) => Object.keys(entries).map((id) => [id, element])),
  ),
}

export const elementOfCharacter = (characterId: string): Element | undefined => ELEMENT_OF[characterId]
