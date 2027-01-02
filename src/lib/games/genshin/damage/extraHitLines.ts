import type {
  ExtraHit,
  ScalingStat,
  TalentHit,
} from 'lib/games/genshin/damage/damage'
import { KIT_SCALINGS as S } from 'lib/games/genshin/damage/kitScalings'
import talentData from 'lib/games/genshin/data/generated/talents.json'

// Extra hits from passives and constellations that aren't in the talent data, from genshin-optimizer's sheets (MIT,
// Copyright (c) 2020 frzyc; Dec 2026 review). They start at a count of 0, so default and saved rotations don't change:
// how often each lands depends on the rotation. A line's name says when it is Lunar or Stellar damage

const DATA = talentData.characters as unknown as Record<string, { hits: { label: string, talent: string, terms: [ScalingStat, number[]][] }[] } | undefined>

type Talent = ExtraHit['talent']
type Category = TalentHit['category']

// How many hits a line stands for, from its name ("DMG ×4"). Its multiplier is all of them together, as in the talent data; the
// percents written here are one hit's
const hitsIn = (label: string) => Number(/×(\d+)$/.exec(label)?.[1] ?? 1)

const line = (label: string, talent: Talent, category: Category, terms: Partial<Record<ScalingStat, number | number[]>>, minConstellation = 0): ExtraHit => ({
  label,
  talent,
  category,
  terms: (Object.entries(terms) as [ScalingStat, number | number[]][]).map(([stat, value]) => [
    stat,
    (typeof value === 'number' ? Array.from({ length: 15 }, () => value) : value).map((percent) => percent * hitsIn(label)),
  ]),
  defaultCount: 0,
  minConstellation,
})

// Another line again, at a share of its multiplier
function copy(id: string, source: [talent: Talent, label: string], share: number, label: string, category: Category, minConstellation = 0): ExtraHit {
  const terms = DATA[id]?.hits.find((hit) => hit.talent === source[0] && hit.label === source[1])?.terms ?? []
  return {
    ...line(label, source[0], category, {}, minConstellation),
    terms: terms.map(([stat, values]) => [stat, values.map((value) => value * share * hitsIn(label))]),
  }
}

// Venti's six shots (eight arrows) as Windsunder Arrows, as the average arrow; extra: C1's two more per shot at 20%
const windsunder = (share: number) => {
  const arrows = DATA.Venti?.hits.filter((hit) => hit.talent === 'auto' && /^\d-Hit/.test(hit.label)).map((hit) => hit.terms[0][1]) ?? []
  return S.ventiWindsunder.map((percent, level) => arrows.reduce((sum, values) => sum + values[level], 0) / arrows.length * percent / 100 * share)
}

// The Traveler's special Charged Attack (once every 15s), once resonated with every element: both hits add percent of ATK. The
// two hits' multipliers come with them, so the plain Charged Attack isn't counted too
const travelerCharged = (id: string, name: string, atk: number, kind = '') =>
  [1, 2].map((n) => {
    const source = DATA[id]?.hits.find((hit) => hit.talent === 'auto' && hit.label === `Charged Attack DMG (${n})`)?.terms[0][1] ?? []
    return line(`${name} ${kind}DMG (${n})`, 'auto', 'charged', { atk: source.map((value) => value + atk) })
  })

export const EXTRA_HIT_LINES: Record<string, ExtraHit[]> = {
  TravelerAnemo: [
    ...travelerCharged('TravelerAnemo', 'Whirlwind', 60),
    line('A1: Slitting Wind DMG', 'auto', 'other', { atk: 60 }),
    line('Upgraded Charged Attack extra DMG', 'auto', 'charged', { atk: 50 }),
  ],
  TravelerGeo: [
    ...travelerCharged('TravelerGeo', 'Rockfell', 120),
    line('Shockwave DMG ×4', 'burst', 'burst', { atk: S.travelerGeoShockwave }),
    line('A4: Frenzied Rockslide DMG', 'auto', 'other', { atk: 60 }),
    copy('TravelerGeo', ['skill', 'Skill DMG'], 1, 'C2: meteorite explosion DMG', 'skill', 2),
  ],
  TravelerElectro: [
    ...travelerCharged('TravelerElectro', 'Detonate', 100),
    copy('TravelerElectro', ['burst', 'Falling Thunder DMG'], 2, 'C6: third Falling Thunder DMG', 'burst', 6),
    line('Upgraded Charged Attack extra DMG', 'auto', 'charged', { atk: 200 }),
  ],
  TravelerDendro: [
    ...travelerCharged('TravelerDendro', 'Verdessence', 80),
    line('Upgraded Charged Attack extra DMG', 'auto', 'charged', { atk: 120 }),
  ],
  TravelerHydro: travelerCharged('TravelerHydro', 'Tidebound', 150),
  TravelerCryo: [
    ...travelerCharged('TravelerCryo', 'Freezing Ice', 140),
    ...travelerCharged('TravelerCryo', 'Freezing Ice', 140, 'Stellar-Conduct '),
    ...travelerCharged('TravelerCryo', 'Freezing Ice', 140, 'Stellar Swirl '),
  ],
  TravelerPyro: [
    ...travelerCharged('TravelerPyro', 'Inferno', 200),
    line('Blazing Threshold DMG', 'skill', 'skill', { atk: S.travelerPyroBlazing }),
    line('Scorching Threshold Instant DMG', 'skill', 'skill', { atk: S.travelerPyroScorchingInstant }),
    line('Scorching Threshold DMG', 'skill', 'skill', { atk: S.travelerPyroScorching }),
  ],
  // The Burst's Normal Attacks, which count as Charged Attack DMG
  Sethos: ['1-Hit DMG', '2-Hit DMG (1)', '2-Hit DMG (2)', '3-Hit DMG'].map((label) => copy('Sethos', ['auto', label], 1, `Dusk Bolt ${label}`, 'charged')),
  Tartaglia: [line('Riptide Slash DMG', 'skill', 'skill', { atk: S.tartagliaRiptideSlash })],
  Amber: [copy('Amber', ['auto', 'Fully-Charged Aimed Shot'], 0.2, 'C1: second arrow DMG', 'charged', 1)],
  Klee: [
    copy('Klee', ['auto', 'Charged Attack DMG'], 1, 'Boom-Boom Strike DMG', 'charged'),
    copy('Klee', ['burst', 'Sparks \'n\' Splash DMG'], 1.2, 'C1: Chained Reactions DMG', 'burst', 1),
    line('C4: Sparkly Explosion DMG', 'burst', 'other', { atk: 555 }, 4),
  ],
  Yanfei: [line('A4: Blazing Eye DMG', 'auto', 'charged', { atk: 80 })],
  Eula: [copy('Eula', ['burst', 'Lightfall Sword Base DMG'], 0.5, 'A1: Shattered Lightfall Sword DMG', 'burst')],
  KujouSara: [copy('KujouSara', ['skill', 'Tengu Juurai: Ambush DMG'], 0.3, 'C2: weaker Crowfeather DMG', 'skill', 2)],
  YaeMiko: [
    line('A1: The Shrine\'s Sacred Shade DMG', 'burst', 'other', { atk: 40 }),
    line('A1: The Shrine\'s Sacred Shade Stellar-Conduct DMG', 'burst', 'other', { atk: 50 }),
    line('Enhanced Sesshou Sakura Stellar-Conduct DMG', 'skill', 'skill', { atk: 200 }),
  ],
  Kirara: [line('C4: Small Cat Grass Cardamom DMG', 'burst', 'burst', { atk: 200 }, 4)],
  KukiShinobu: [line('C4: Thundergrass Mark DMG', 'skill', 'skill', { hp: 9.7 }, 4)],
  Collei: [line('A1: Sprout DMG', 'skill', 'skill', { atk: 40 }), line('C6: miniature Cuilein-Anbar DMG', 'skill', 'other', { atk: 200 }, 6)],
  Dori: [copy('Dori', ['skill', 'Troubleshooter Shot DMG'], 0.5, 'C2: Jinni Toop DMG', 'other', 2)],
  Candace: [line('C6: wave DMG', 'burst', 'burst', { hp: 15 }, 6)],
  Wanderer: [
    line('A4: Wind Arrow DMG ×4', 'skill', 'other', { atk: 35 }),
    line('C1: Wind Arrow DMG ×4', 'skill', 'other', { atk: 60 }, 1),
    ...['1-Hit DMG', '2-Hit DMG', '3-Hit DMG (1)', '3-Hit DMG (2)'].map((label) => copy('Wanderer', ['auto', label], 0.4, `C6: extra ${label}`, 'normal', 6)),
  ],
  Kaveh: [line('C6: Pairidaeza\'s Light DMG', 'burst', 'other', { atk: 61.8 }, 6)],
  Lyney: [copy('Lyney', ['auto', 'Pyrotechnic Strike DMG'], 0.8, 'C6: Pyrotechnic Strike: Reprised DMG', 'charged', 6)],
  Wriothesley: [
    copy('Wriothesley', ['auto', '3-Hit DMG'], 0.6, '3-Hit Stellar-Conduct DMG', 'normal'),
    copy('Wriothesley', ['auto', '5-Hit DMG'], 0.8, '5-Hit Stellar-Conduct DMG', 'normal'),
    copy('Wriothesley', ['auto', 'Charged Attack DMG'], 1, 'Charged Attack Stellar-Conduct DMG', 'charged'),
    copy('Wriothesley', ['auto', 'Charged Attack DMG'], 1, 'C6: extra icicle DMG', 'charged', 6),
  ],
  Charlotte: [line('C6: coordinated attack DMG', 'burst', 'burst', { atk: 180 }, 6)],
  Chiori: [
    copy('Chiori', ['skill', 'Upward Sweep Attack DMG'], 1, 'A1: Tapestry follow-up DMG', 'skill'),
    copy('Chiori', ['skill', 'Tamoto DMG'], 1.7, 'C2: Kinu DMG', 'skill', 2),
  ],
  Clorinde: [
    line('C1: Nightvigil Shade DMG ×2', 'skill', 'normal', { atk: 30 }, 1),
    line('C6: Glimbright Shade DMG', 'skill', 'normal', { atk: 200 }, 6),
  ],
  Kachina: [line('C6: Turbo Twirly shield DMG', 'skill', 'other', { def: 200 }, 6)],
  Chasca: [
    copy('Chasca', ['skill', 'Shadowhunt Shell DMG'], 1.5, 'A4: Burning Shadowhunt Shell DMG', 'charged'),
    // With a Pyro, Hydro, Cryo or Electro member
    copy('Chasca', ['skill', 'Shining Shadowhunt Shell DMG'], 1.5, 'A4: Burning Shining Shadowhunt Shell DMG', 'charged'),
    line('C2: Shining Shadowhunt Shell explosion DMG', 'skill', 'charged', { atk: 400 }, 2),
    line('C4: Radiant Soulseeker Shell explosion DMG', 'burst', 'charged', { atk: 400 }, 4),
  ],
  Ororon: [
    line('A1: Hypersense DMG', 'skill', 'other', { atk: 160 }),
    line('C6: extra Hypersense DMG', 'burst', 'other', { atk: 320 }, 6),
  ],
  LanYan: [copy('LanYan', ['skill', 'Feathermoon Ring DMG'], 0.5, 'A1: extra Feathermoon Ring DMG', 'skill')],
  Ineffa: [
    line('A1: Overclocking Circuit Lunar-Charged DMG', 'skill', 'other', { atk: 65 }),
    line('C2: Punishment Edict Lunar-Charged DMG', 'burst', 'other', { atk: 300 }, 2),
    line('C6: Lunar-Charged DMG', 'skill', 'other', { atk: 135 }, 6),
  ],
  KamisatoAyaka: [
    copy('KamisatoAyaka', ['burst', 'Cutting DMG'], 0.2, 'C2: small Frostflake Cutting DMG ×2', 'burst', 2),
    copy('KamisatoAyaka', ['burst', 'Bloom DMG'], 0.2, 'C2: small Frostflake Bloom DMG ×2', 'burst', 2),
  ],
  Razor: [
    line('C6: lightning strike DMG', 'auto', 'other', { atk: 100 }, 6),
    // Only when a Sigil comes in with 3 already held, during the Burst, which clears them when cast. His Skill comes back
    // about every 5s, so a 15s Burst barely fills them: 0 by default
    line('Hexerei: lightning strike DMG (Electro Sigil past 3, needs 2 Hexerei)', 'burst', 'other', { atk: 150 }),
    // The Wolf Within copies each Normal Attack at a share that grows with the Burst's level
    ...[1, 2, 3, 4].map((n): ExtraHit => ({
      ...line(`Soul Companion ${n}-Hit DMG`, 'burst', 'burst', { atk: S.razorCompanion }),
      share: { talent: 'auto', values: copy('Razor', ['auto', `${n}-Hit DMG`], 1, '', 'normal').terms[0][1] },
    })),
  ],
  // The levels below 4 deal Cryo and Physical DMG
  Freminet: ([1, 2, 3] as const).flatMap((n) => [
    line(`Level ${n} Shattering Pressure Cryo DMG`, 'skill', 'skill', { atk: S[`freminetCryo${n}`] }),
    line(`Level ${n} Shattering Pressure Physical DMG`, 'skill', 'skill', { atk: S[`freminetPhysical${n}`] }),
  ]),
  Fischl: [
    copy('Fischl', ['auto', 'Fully-Charged Aimed Shot'], 1.527, 'A1: Oz follow-up DMG', 'charged'),
    line('A4: Thundering Retribution DMG', 'skill', 'skill', { atk: 80 }),
    line('C1: Oz joint attack DMG', 'auto', 'normal', { atk: 22 }, 1),
    line('C4: Burst activation DMG', 'burst', 'burst', { atk: 222 }, 4),
    line('C6: Oz joint attack DMG', 'skill', 'skill', { atk: 30 }, 6),
  ],
  Bennett: [copy('Bennett', ['skill', 'Charge Level 1 DMG (2)'], 1.35, 'C4: follow-up DMG', 'skill', 4)],
  Noelle: [line('C4: shield explosion DMG', 'skill', 'skill', { atk: 400 }, 4)],
  Keqing: [line('C1: Stellar Restoration blink DMG ×2', 'skill', 'other', { atk: 50 }, 1)],
  Venti: [
    line('Hexerei: Windsunder Arrow DMG ×8', 'auto', 'normal', { atk: windsunder(1) }),
    line('C1: extra Windsunder Arrow DMG ×12', 'auto', 'normal', { atk: windsunder(0.2) }, 1),
    copy('Venti', ['auto', 'Aimed Shot'], 0.33, 'C1: split Aimed Shot DMG ×2', 'charged', 1),
    copy('Venti', ['auto', 'Fully-Charged Aimed Shot'], 0.33, 'C1: split Fully-Charged Aimed Shot DMG ×2', 'charged', 1),
    copy('Venti', ['skill', 'Press DMG'], 3, 'C2: Press extra DMG (Hexerei)', 'skill', 2),
  ],
  KaedeharaKazuha: [line('A1: Midare Ranzan absorbed DMG', 'auto', 'plunging', { atk: 200 })],
  Xiangling: [line('C2: Implode DMG', 'auto', 'other', { atk: 75 }, 2)],
  Beidou: [line('C4: Stunning Revenge DMG', 'auto', 'other', { atk: 20 }, 4)],
  Chongyun: [copy('Chongyun', ['skill', 'Skill DMG'], 1, 'A4: spirit blade DMG', 'skill'), line('C1: ice blade DMG ×3', 'auto', 'other', { atk: 50 }, 1)],
  Albedo: [line('C2: Silver Isotoma Burst DMG (Hexerei)', 'burst', 'burst', { def: 300 }, 2)],
  Mona: [copy('Mona', ['skill', 'Explosion DMG'], 0.5, 'A1: Phantom DMG', 'skill')],
  SangonomiyaKokomi: [line('C1: swimming fish DMG', 'auto', 'other', { hp: 30 }, 1)],
  Yelan: [
    line('C2: extra water arrow DMG', 'burst', 'burst', { hp: 14 }, 2),
    copy('Yelan', ['auto', 'Breakthrough Barb DMG'], 1.56, 'C6: special Breakthrough Barb DMG', 'charged', 6),
  ],
  KamisatoAyato: [line('C6: extra Shunsuiken strike DMG ×2', 'skill', 'normal', { atk: 450 }, 6)],
  Tighnari: [line('C6: extra Clusterbloom Arrow DMG', 'auto', 'charged', { atk: 150 }, 6)],
  Cyno: [
    line('A1: Duststalker Bolt DMG', 'skill', 'skill', { atk: 100 }),
    line('A1: Duststalker Bolt Stellar-Conduct DMG', 'skill', 'skill', { atk: 200 }),
  ],
  Nahida: [line('C6: Tri-Karma Purification: Karmic Oblivion DMG', 'skill', 'skill', { atk: 200, elementalMastery: 400 }, 6)],
  Yaoyao: [line('C6: Mega Radish DMG', 'burst', 'burst', { atk: 75 }, 6)],
  Baizhu: [line('C2: Gossamer Sprite: Splice DMG', 'skill', 'skill', { atk: 250 }, 2)],
  Neuvillette: [line('C6: extra current DMG', 'auto', 'charged', { hp: 10 }, 6)],
  Chevreuse: [line('C2: chain explosion DMG ×2', 'skill', 'skill', { atk: 120 }, 2)],
  Arlecchino: [line('C2: Balemoon Bloodfire DMG', 'skill', 'other', { atk: 900 }, 2)],
  Emilie: [line('A1: Cleardew Cologne DMG', 'skill', 'other', { atk: 600 })],
  Kinich: [line('C6: Scalespiker Cannon bounce DMG', 'skill', 'skill', { atk: 700 }, 6)],
  Mavuika: [
    line('C6: Flamestrider crash DMG', 'skill', 'skill', { atk: 200 }, 6),
    line('C6: Scorching Ring DMG', 'skill', 'skill', { atk: 500 }, 6),
  ],
  Citlali: [line('C4: Obsidian Spiritvessel Skull DMG', 'skill', 'other', { elementalMastery: 1800 }, 4)],
  Escoffier: [line('C6: Special-Grade Frozen Parfait DMG', 'skill', 'skill', { atk: 500 }, 6)],
  Ifa: [line('C6: extra Tonicshot DMG', 'skill', 'normal', { atk: 120 }, 6)],
  Skirk: [
    line('C1: Crystal Blade DMG', 'skill', 'charged', { atk: 500 }, 1),
    line('C6: Burst coordinated DMG', 'burst', 'burst', { atk: 750 }, 6),
    line('C6: Normal Attack coordinated DMG', 'skill', 'normal', { atk: 180 }, 6),
    line('C6: Charged Attack coordinated DMG', 'skill', 'charged', { atk: 180 }, 6),
  ],
  Lauma: [
    line('Hold 2-Hit Lunar-Bloom DMG (per Verdant Dew)', 'skill', 'skill', { elementalMastery: S.laumaHold }),
    line('C6: Frostgrove Sanctuary Lunar-Bloom DMG', 'skill', 'skill', { elementalMastery: 185 }, 6),
    line('C6: Normal Attack Lunar-Bloom DMG', 'auto', 'normal', { elementalMastery: 150 }, 6),
  ],
  Flins: [line('C2: extra Lunar-Charged DMG', 'skill', 'skill', { atk: 50 }, 2)],
  Aino: [line('C2: extra Water Ball DMG', 'burst', 'burst', { atk: 25, elementalMastery: 100 }, 2)],
  Illuga: [line('C2: Aedon summon DMG', 'burst', 'burst', { elementalMastery: 400, def: 200 }, 2)],
  Nefer: [
    line('C6: Phantasm Performance 2-Hit Lunar-Bloom DMG (Nefer)', 'skill', 'skill', { elementalMastery: 85 }, 6),
    line('C6: Phantasm Performance extra Lunar-Bloom DMG', 'skill', 'skill', { elementalMastery: 120 }, 6),
  ],
  Sandrone: [
    line('C4: extra Stellar-Conduct DMG', 'skill', 'skill', { atk: 125 }, 4),
    line('C4: extra Stellar Swirl DMG', 'skill', 'skill', { atk: 187.5 }, 4),
    line('C6: extra Cryo DMG', 'skill', 'other', { atk: 100 }, 6),
    line('C6: extra Stellar-Conduct DMG', 'skill', 'other', { atk: 80 }, 6),
    line('C6: extra Stellar Swirl DMG', 'skill', 'other', { atk: 120 }, 6),
  ],
  Vesna: [
    line('C6: extra Anemo DMG', 'skill', 'other', { atk: 150 }, 6),
    line('C6: extra Spirit Blade DMG', 'skill', 'skill', { atk: 200 }, 6),
    line('C6: extra Spirit Blade Stellar Swirl DMG', 'skill', 'skill', { atk: 200 }, 6),
  ],
  Odette: [
    line('C1: Stellar-Conduct DMG', 'skill', 'skill', { atk: 300 }, 1),
    line('C1: Stellar Swirl DMG', 'skill', 'skill', { atk: 450 }, 1),
    line('C4: Stellar-Conduct DMG', 'burst', 'burst', { atk: 66 }, 4),
    line('C4: Stellar Swirl DMG', 'burst', 'burst', { atk: 99 }, 4),
  ],
}
