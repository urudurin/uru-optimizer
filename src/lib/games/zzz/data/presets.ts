import type {
  AgentData,
  Confidence,
  Specialty,
} from 'lib/games/zzz/data/dataTypes'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'
import {
  type MainStatSlot,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'

// Our own build recommendations, kept in this file and edited by hand. Nothing here is fetched or copied from a guide
// site: each preset starts from the user's own build and general game knowledge, and is re-checked against the game on
// the review schedule below. Once damage math exists, the optimizer itself should replace most of this.

export type SetChoice = {
  // Set ids as produced by slugifySetName in the importer
  fourPiece: string,
  // Missing means any 2-piece
  twoPiece?: string,
}

export type BuildPreset = {
  // First is the default, the rest are alternatives the user can switch to
  sets: SetChoice[],
  // An empty list means any main stat
  mainStats: Record<MainStatSlot, ZzzStatsValues[]>,
  // What to look for in substats, best first. Shown as advice, not used by the search
  substatPriority: ZzzStatsValues[],
  rankBy: keyof FinalStats,
  // The optimizer starts on rankBy even with skill data: a buffer, whose own damage isn't the point
  buffer?: boolean,
  // Breaks ties in rankBy, compared in order
  thenBy: (keyof FinalStats)[],
  notes: string,
  // Where the preset came from, in plain words
  source: string,
  confidence: Confidence,
  // Last time someone checked this preset against the game, YYYY-MM-DD
  reviewed: string,
}

// How often presets should be looked at again, in days
export const REVIEW_INTERVAL_DAYS = 21

const CRIT_SUBS = [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG]

// Every 4-piece, 2-piece and main stat compared by our own rotation damage at benchmark substats, with the agent's own S-rank
// W-Engine and no squad (Dec 29 2026), leaving out sets whose condition the agent can't meet alone (Fanged Metal without
// Assault, Astral Voice, Hormone Punk's half uptime, Shining Aria's stunned enemy)
const OWN_SWEEP = 'Our own, from comparing sets and main stats with the damage calculator and the skill text'

// 4-pieces for Support, Defense and Stun agents, worn for what they give the squad (Dec 30 2026, unverified). Ranked by the
// agent's and a fitting main damage dealer's rotation damage together, two damage dealers each: Moonlight Lullaby 18% for
// Supports, Bunny in Wonderland 18% for Defense agents, Swing Jazz and Proto Punk 15% for anyone, so the first is also the
// longest lasting (25s against 10-12s). Two agents with the same set don't add up, hence the others. The 2-piece raises what
// the agent's buff or shield grows with
const supportSets = (twoPiece: string): SetChoice[] => ['moonlight-lullaby', 'swing-jazz'].map((fourPiece) => ({ fourPiece, twoPiece }))
const defenseSets = (twoPiece: string): SetChoice[] => ['bunny-in-wonderland', 'proto-punk', 'swing-jazz'].map((fourPiece) => ({ fourPiece, twoPiece }))
// King of the Summit gives the squad CRIT DMG +15%, doubled from 50% CRIT Rate on the wearer (Woodpecker's 2-piece helps):
// clearly ahead at 50%, behind Swing Jazz and Proto Punk below it. Daze isn't modelled, so Shockstar Disco's 4-piece could
// not be compared
const KING: SetChoice = { fourPiece: 'king-of-the-summit', twoPiece: 'woodpecker-electro' }
const stunSets = (twoPiece: string): SetChoice[] => [KING, ...['swing-jazz', 'proto-punk'].map((fourPiece) => ({ fourPiece, twoPiece }))]

export const SQUAD_SETS: Record<string, SetChoice[]> = {
  // Nicole: her DEF shred is fixed, so Energy Regen for more EX Specials
  '1031': [{ fourPiece: 'moonlight-lullaby', twoPiece: 'swing-jazz' }, { fourPiece: 'swing-jazz', twoPiece: 'moonlight-lullaby' }],
  // Soukaku, Lucy, Yuzuha: ATK
  '1131': supportSets('astral-voice'),
  '1151': supportSets('astral-voice'),
  '1411': supportSets('astral-voice'),
  // Rina: PEN Ratio
  '1211': supportSets('puffer-electro'),
  // Astra Yao: she keeps setting off Quick Assists, so Astral Voice reaches its 24% for whoever enters by one
  '1311': [{ fourPiece: 'astral-voice', twoPiece: 'hormone-punk' }, ...supportSets('astral-voice')],
  // Lucia: HP
  '1451': supportSets('yunkui-tales'),
  // Caesar: her shield grows with Impact
  '1071': defenseSets('shockstar-disco'),
  // Ben: DEF
  '1121': defenseSets('soul-rock'),
  // Seth and Pan Yinhu: ATK
  '1271': defenseSets('hormone-punk'),
  '1421': defenseSets('hormone-punk'),
  // Zhao and Robin: HP
  '1341': defenseSets('yunkui-tales'),
  '1661': defenseSets('yunkui-tales'),
  // Anby, Koleda, Lycaon, Lighter, Qingyi, Pulchra: Impact, which Lighter's and Qingyi's own bonuses grow with too
  '1011': stunSets('shockstar-disco'),
  '1101': stunSets('shockstar-disco'),
  '1141': stunSets('shockstar-disco'),
  '1161': stunSets('shockstar-disco'),
  '1251': stunSets('shockstar-disco'),
  '1351': stunSets('shockstar-disco'),
  // Trigger, Dialyn, Norma: their kits grow with CRIT Rate
  '1361': stunSets('woodpecker-electro'),
  '1481': stunSets('woodpecker-electro'),
  '1571': stunSets('woodpecker-electro'),
  // Ju Fufu: ATK
  '1391': stunSets('hormone-punk'),
  // Nangong Yu: Anomaly Mastery. Her Anomaly teams deal most of their damage without CRIT
  '1511': [...stunSets('phaethons-melody').slice(1), KING],
  // Roxy: Energy Regen. Swing Jazz for Anomaly agents, Bloodwing Nocturne's Sharp DMG for Armorers (from 50% CRIT Rate)
  '1621': [KING, { fourPiece: 'swing-jazz', twoPiece: 'moonlight-lullaby' }, { fourPiece: 'bloodwing-nocturne', twoPiece: 'swing-jazz' }],
}

// Sets for damage dealers without a preset, by their own rotation damage (Dec 30 2026, unverified): every 4-piece with every
// 2-piece on the default rotations, with their own S-rank W-Engine, 24 useful substat rolls and typical squad buffs (DMG +40%,
// ATK +1,000 and CRIT DMG +30%; Anomaly agents no CRIT DMG, Armorers DMG only). Measured without a squad first, which
// overrated the attributes' 10% DMG 2-pieces: squads give a lot of DMG Bonus already. Other 2-pieces within about 1.5% are
// listed, another 4-piece within about 5%; within 1% the order without a squad stands. Left out where the agent can't be
// counted on for the condition: Fanged, Inferno and Thunder Metal's 4-pieces but for Anomaly agents of that attribute, Shadow
// Harmony without Aftershocks or Dash Attacks, squad sets. Hormone Punk counted at half uptime, Chaotic Metal without
// Corruption but for Ether Anomaly agents. Ranked again Dec 31 2026 on each agent's Default squad with the corrected squad buffs:
// the 2-piece PEN Ratio of Puffer Electro now leads for five agents by 1-2%, and three 4-pieces 5-8% behind were dropped.
// Freedom Blues' 4-piece and Phaethon's Melody's 2-piece on Anomaly agents come from public guides, for the anomaly buildup the
// numbers don't count (UNCOUNTED_FOUR and UNCOUNTED_TWO below). Ranked with a rough estimate of that and of Energy on Dec 31 2026
// (DATA-SOURCES.md)
export const DAMAGE_SETS: Record<string, SetChoice[]> = {
  // Nekomata
  '1021': [{ fourPiece: 'woodpecker-electro', twoPiece: 'branch-blade-song' }],
  // Soldier 11
  '1041': [{ fourPiece: 'woodpecker-electro', twoPiece: 'branch-blade-song' }, { fourPiece: 'woodpecker-electro', twoPiece: 'inferno-metal' }, {
    fourPiece: 'puffer-electro',
    twoPiece: 'branch-blade-song',
  }],
  // Yidhari
  '1051': [{ fourPiece: 'yunkui-tales', twoPiece: 'branch-blade-song' }, { fourPiece: 'yunkui-tales', twoPiece: 'polar-metal' }],
  // Corin
  '1061': [{ fourPiece: 'woodpecker-electro', twoPiece: 'puffer-electro' }, { fourPiece: 'woodpecker-electro', twoPiece: 'branch-blade-song' }, {
    fourPiece: 'puffer-electro',
    twoPiece: 'woodpecker-electro',
  }],
  // Billy
  '1081': [{ fourPiece: 'woodpecker-electro', twoPiece: 'branch-blade-song' }, { fourPiece: 'puffer-electro', twoPiece: 'woodpecker-electro' }],
  // Anton
  '1111': [{ fourPiece: 'woodpecker-electro', twoPiece: 'puffer-electro' }, { fourPiece: 'woodpecker-electro', twoPiece: 'branch-blade-song' }, {
    fourPiece: 'woodpecker-electro',
    twoPiece: 'thunder-metal',
  }],
  // Burnice
  '1171': [{ fourPiece: 'chaos-jazz', twoPiece: 'inferno-metal' }, { fourPiece: 'feathered-fate', twoPiece: 'inferno-metal' }, {
    fourPiece: 'freedom-blues',
    twoPiece: 'swing-jazz',
  }],
  // Grace
  '1181': [{ fourPiece: 'thunder-metal', twoPiece: 'puffer-electro' }, { fourPiece: 'thunder-metal', twoPiece: 'chaos-jazz' }, {
    fourPiece: 'feathered-fate',
    twoPiece: 'thunder-metal',
  }, {
    fourPiece: 'chaos-jazz',
    twoPiece: 'feathered-fate',
  }, { fourPiece: 'freedom-blues', twoPiece: 'thunder-metal' }],
  // Ellen
  '1191': [{ fourPiece: 'woodpecker-electro', twoPiece: 'polar-metal' }, { fourPiece: 'woodpecker-electro', twoPiece: 'branch-blade-song' }, {
    fourPiece: 'polar-metal',
    twoPiece: 'woodpecker-electro',
  }],
  // Harumasa
  '1201': [{ fourPiece: 'woodpecker-electro', twoPiece: 'puffer-electro' }, { fourPiece: 'woodpecker-electro', twoPiece: 'thunder-metal' }, {
    fourPiece: 'woodpecker-electro',
    twoPiece: 'branch-blade-song',
  }, {
    fourPiece: 'shadow-harmony',
    twoPiece: 'thunder-metal',
  }],
  // Yanagi
  '1221': [{ fourPiece: 'feathered-fate', twoPiece: 'thunder-metal' }, { fourPiece: 'chaos-jazz', twoPiece: 'feathered-fate' }, {
    fourPiece: 'thunder-metal',
    twoPiece: 'chaos-jazz',
  }, { fourPiece: 'freedom-blues', twoPiece: 'thunder-metal' }],
  // Zhu Yuan
  '1241': [{ fourPiece: 'the-sky-ablaze', twoPiece: 'chaotic-metal' }, { fourPiece: 'the-sky-ablaze', twoPiece: 'branch-blade-song' }, {
    fourPiece: 'woodpecker-electro',
    twoPiece: 'chaotic-metal',
  }],
  // Jane
  '1261': [{ fourPiece: 'fanged-metal', twoPiece: 'chaos-jazz' }, { fourPiece: 'fanged-metal', twoPiece: 'white-water-ballad' }],
  // Piper
  '1281': [{ fourPiece: 'fanged-metal', twoPiece: 'chaos-jazz' }, { fourPiece: 'fanged-metal', twoPiece: 'phaethons-melody' }, {
    fourPiece: 'freedom-blues',
    twoPiece: 'fanged-metal',
  }, { fourPiece: 'fanged-metal', twoPiece: 'white-water-ballad' }],
  // Hugo
  '1291': [{ fourPiece: 'woodpecker-electro', twoPiece: 'polar-metal' }, { fourPiece: 'puffer-electro', twoPiece: 'polar-metal' }],
  // Orphie & Magus
  '1301': [{ fourPiece: 'shadow-harmony', twoPiece: 'woodpecker-electro' }, { fourPiece: 'shadow-harmony', twoPiece: 'branch-blade-song' }, {
    fourPiece: 'woodpecker-electro',
    twoPiece: 'shadow-harmony',
  }],
  // Evelyn
  '1321': [{ fourPiece: 'woodpecker-electro', twoPiece: 'inferno-metal' }, { fourPiece: 'woodpecker-electro', twoPiece: 'branch-blade-song' }, {
    fourPiece: 'puffer-electro',
    twoPiece: 'inferno-metal',
  }],
  // Vivian
  '1331': [{ fourPiece: 'phaethons-melody', twoPiece: 'chaotic-metal' }, { fourPiece: 'phaethons-melody', twoPiece: 'chaos-jazz' }],
  // Alice. Phaethon's Melody is about 2% ahead with anomaly buildup counted, 2% behind without
  '1401': [{ fourPiece: 'fanged-metal', twoPiece: 'phaethons-melody' }, { fourPiece: 'fanged-metal', twoPiece: 'chaos-jazz' }, {
    fourPiece: 'fanged-metal',
    twoPiece: 'white-water-ballad',
  }],
  // Manato
  '1441': [{ fourPiece: 'yunkui-tales', twoPiece: 'branch-blade-song' }, { fourPiece: 'yunkui-tales', twoPiece: 'inferno-metal' }, {
    fourPiece: 'yunkui-tales',
    twoPiece: 'woodpecker-electro',
  }],
  // Seed
  '1461': [{ fourPiece: 'woodpecker-electro', twoPiece: 'branch-blade-song' }, { fourPiece: 'woodpecker-electro', twoPiece: 'thunder-metal' }, {
    fourPiece: 'puffer-electro',
    twoPiece: 'branch-blade-song',
  }],
  // Banyue
  '1471': [{ fourPiece: 'yunkui-tales', twoPiece: 'branch-blade-song' }, { fourPiece: 'yunkui-tales', twoPiece: 'inferno-metal' }],
  // Aria
  '1501': [{ fourPiece: 'phaethons-melody', twoPiece: 'puffer-electro' }, { fourPiece: 'phaethons-melody', twoPiece: 'chaotic-metal' }, {
    fourPiece: 'phaethons-melody',
    twoPiece: 'chaos-jazz',
  }],
  // Pyrois
  '1551': [{ fourPiece: 'the-sky-ablaze', twoPiece: 'woodpecker-electro' }, { fourPiece: 'the-sky-ablaze', twoPiece: 'chaotic-metal' }, {
    fourPiece: 'woodpecker-electro',
    twoPiece: 'branch-blade-song',
  }],
  // Velina. Swing Jazz's Energy Regen is 2-7% ahead with anomaly buildup and Energy counted, 3-4% behind without
  '1561': [{ fourPiece: 'wuthering-salon', twoPiece: 'swing-jazz' }, { fourPiece: 'wuthering-salon', twoPiece: 'chaos-jazz' }],
  // Sunbringer: the 2-pieces in the user's order. CRIT Rate still counts past 100% (Laceration), so Woodpecker's 8% holds its value in a squad
  '1601': [{ fourPiece: 'monument-of-the-star', twoPiece: 'woodpecker-electro' }, { fourPiece: 'monument-of-the-star', twoPiece: 'inferno-metal' }, {
    fourPiece: 'monument-of-the-star',
    twoPiece: 'thorned-rose',
  }],
  // Claret
  '1611': [{ fourPiece: 'thorned-rose', twoPiece: 'woodpecker-electro' }, { fourPiece: 'thorned-rose', twoPiece: 'thunder-metal' }],
  // Severian
  '1631': [{ fourPiece: 'woodpecker-electro', twoPiece: 'wuthering-salon' }, { fourPiece: 'woodpecker-electro', twoPiece: 'branch-blade-song' }, {
    fourPiece: 'dawns-bloom',
    twoPiece: 'branch-blade-song',
  }],
  // Phoenix. Freedom Blues is 1-6% ahead with anomaly buildup counted (guides agree), about 9% behind without. The others are within 1%
  '1641': [
    { fourPiece: 'freedom-blues', twoPiece: 'phaethons-melody' },
    { fourPiece: 'chaos-jazz', twoPiece: 'inferno-metal' },
    { fourPiece: 'feathered-fate', twoPiece: 'inferno-metal' },
  ],
}

export const PRESETS: Record<string, BuildPreset> = {
  // Miyabi
  '1091': {
    sets: [{ fourPiece: 'branch-blade-song', twoPiece: 'woodpecker-electro' }],
    mainStats: {
      4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.PEN_RATIO, ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P],
      6: [ZzzStats.ATK_P],
    },
    substatPriority: [...CRIT_SUBS, ZzzStats.ATK_P, ZzzStats.PEN, ZzzStats.ATK],
    rankBy: 'critDmg',
    thenBy: ['critRate', 'atk'],
    notes:
      'Branch & Blade Song\'s 4-piece (CRIT DMG +30 from 115 Anomaly Mastery, CRIT Rate +12 with Freeze or Shatter) only counts with the combat conditions on',
    source: 'Your own build, crit main stats from general knowledge',
    confidence: 'unverified',
    reviewed: '2026-10-25',
  },
  // Yixuan
  '1371': {
    sets: [{ fourPiece: 'yunkui-tales', twoPiece: 'woodpecker-electro' }],
    mainStats: {
      4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.HP_P],
      6: [ZzzStats.HP_P],
    },
    substatPriority: [...CRIT_SUBS, ZzzStats.HP_P, ZzzStats.PEN],
    rankBy: 'sheerForce',
    thenBy: ['critDmg', 'critRate'],
    notes: 'Rupture: Sheer Force replaces ATK, and her Sheer Force grows with max HP',
    source: 'Your own build',
    confidence: 'unverified',
    reviewed: '2026-10-25',
  },
  // Soldier 0 - Anby
  '1381': {
    sets: [{ fourPiece: 'shadow-harmony', twoPiece: 'woodpecker-electro' }],
    mainStats: {
      4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.PEN_RATIO, ZzzStats.ATK_P],
      6: [ZzzStats.ATK_P],
    },
    substatPriority: [...CRIT_SUBS, ZzzStats.ATK_P, ZzzStats.PEN, ZzzStats.ATK],
    rankBy: 'critDmg',
    thenBy: ['critRate', 'atk'],
    notes: 'Shadow Harmony stacks from Aftershocks and Dash Attacks, turn on the combat condition to count them',
    source: 'Your own build',
    confidence: 'unverified',
    reviewed: '2026-10-25',
  },
  // Ye Shunguang
  '1431': {
    sets: [{ fourPiece: 'white-water-ballad', twoPiece: 'branch-blade-song' }],
    mainStats: {
      4: [ZzzStats.ATK_P, ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.ATK_P, ZzzStats.ELEMENT_DMG, ZzzStats.PEN_RATIO],
      6: [ZzzStats.ATK_P],
    },
    substatPriority: [...CRIT_SUBS, ZzzStats.ATK_P, ZzzStats.ATK],
    rankBy: 'critDmg',
    thenBy: ['atk', 'critRate'],
    notes: 'Her Core Skill and White Water Ballad give a lot of CRIT Rate in combat, so ATK% in slot 4 can beat a crit main stat',
    source: 'Your own build',
    confidence: 'unverified',
    reviewed: '2026-10-25',
  },
  // Robin: a buffer, so what her Core Skill scales on rather than damage
  '1661': {
    sets: SQUAD_SETS['1661'],
    mainStats: {
      4: [ZzzStats.HP_P],
      5: [ZzzStats.HP_P],
      6: [ZzzStats.HP_P, ZzzStats.ENERGY_REGEN],
    },
    substatPriority: [ZzzStats.HP_P, ZzzStats.HP],
    rankBy: 'hp',
    buffer: true,
    thenBy: ['energyRegen'],
    notes:
      'Guardian Aria gives the squad DEF from her Max HP on the stat screen, up to 26,000. HP past that only adds to her own Seismic Chorus, so go for Energy Regen then',
    source: 'Our own, from her in-game skill text',
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Kafka
  // Remielle: ATK and Anomaly Proficiency, not CRIT (the user: only Miyabi among Anomaly agents wants CRIT)
  '1581': {
    sets: [
      { fourPiece: 'feathered-fate', twoPiece: 'chaos-jazz' },
      { fourPiece: 'feathered-fate', twoPiece: 'freedom-blues' },
      { fourPiece: 'swing-jazz', twoPiece: 'feathered-fate' },
    ],
    mainStats: {
      4: [ZzzStats.ANOMALY_PROFICIENCY],
      5: [ZzzStats.ATK_P],
      6: [ZzzStats.ATK_P],
    },
    substatPriority: [ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK_P, ZzzStats.ATK],
    rankBy: 'anomalyProficiency',
    thenBy: ['atk'],
    notes:
      'Luminize goes by her squadmates\' anomalies: her ATK counts through the 40% she shares with two more Anomaly agents, which stops growing at 4,000 initial ATK (1,600 shared), and her Anomaly Proficiency strengthens it twice. It can\'t CRIT. Swing Jazz\'s 4-piece costs about 11% of her own damage but gives the squad DMG, for a squad total from level to 6% lower',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-31',
  },
  '1651': {
    // The first two from public guides (read Dec 31 2026, DATA-SOURCES.md), for the anomaly buildup the numbers don't count. The user
    // wears the first
    sets: [
      { fourPiece: 'chaos-jazz', twoPiece: 'swing-jazz' },
      { fourPiece: 'freedom-blues', twoPiece: 'swing-jazz' },
      { fourPiece: 'feathered-fate', twoPiece: 'swing-jazz' },
      { fourPiece: 'feathered-fate', twoPiece: 'chaos-jazz' },
      { fourPiece: 'chaos-jazz', twoPiece: 'feathered-fate' },
    ],
    mainStats: {
      4: [ZzzStats.ANOMALY_PROFICIENCY],
      5: [ZzzStats.ELEMENT_DMG],
      6: [ZzzStats.ENERGY_REGEN, ZzzStats.ATK_P, ZzzStats.ANOMALY_MASTERY],
    },
    substatPriority: [ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK_P, ZzzStats.PEN],
    rankBy: 'anomalyProficiency',
    thenBy: ['atk'],
    notes:
      'Her Disorder grows with ATK and Anomaly Proficiency. Slot 6 Energy Regen pays for more EX Specials and raises her Anomaly Mastery: by our estimate 12-18% ahead of ATK%, though the DPS score, with its fixed rotation, has ATK% about 6% ahead. With Swing Jazz the first three 4-pieces are within about 3%, so wear your best discs',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-31',
  },
  // Sunna: a buffer, so the ATK her Core Skill shares rather than damage
  '1491': {
    sets: supportSets('astral-voice'),
    mainStats: {
      4: [ZzzStats.ATK_P],
      5: [ZzzStats.ATK_P],
      6: [ZzzStats.ATK_P, ZzzStats.ENERGY_REGEN],
    },
    substatPriority: [ZzzStats.ATK_P, ZzzStats.ATK],
    rankBy: 'atk',
    buffer: true,
    thenBy: ['energyRegen'],
    notes:
      'She gives the squad 30% of her stat screen ATK, up to 3,500 ATK. Past that go for Energy Regen. Don\'t wear the 4-piece another support in the squad already has. Moonlight Lullaby needs an EX Special or Ultimate, Swing Jazz a Chain Attack or Ultimate',
    source: 'Our own, from her skill text and the stat calculator',
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Sigrid
  '1591': {
    sets: [{ fourPiece: 'polar-metal', twoPiece: 'notes-from-the-chained' }, { fourPiece: 'woodpecker-electro', twoPiece: 'polar-metal' }],
    mainStats: {
      4: [ZzzStats.CRIT_DMG, ZzzStats.ATK_P, ZzzStats.CRIT_RATE],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.PEN_RATIO],
      6: [ZzzStats.ATK_P],
    },
    substatPriority: [ZzzStats.CRIT_DMG, ZzzStats.ATK_P, ZzzStats.CRIT_RATE],
    rankBy: 'critDmg',
    thenBy: ['atk', 'critRate'],
    notes:
      'Her Core Skill gives 66% CRIT Rate in Aerial Patrol Spear, about 85% before substats, so CRIT DMG or ATK% beats CRIT Rate in slot 4. Stop at 100% in combat',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Cissia
  '1521': {
    sets: [{ fourPiece: 'thunder-metal', twoPiece: 'dawns-bloom' }, { fourPiece: 'dawns-bloom', twoPiece: 'thunder-metal' }],
    mainStats: {
      4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P],
      6: [ZzzStats.ATK_P, ZzzStats.ENERGY_REGEN],
    },
    substatPriority: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG, ZzzStats.ATK_P],
    rankBy: 'critDmg',
    thenBy: ['critRate', 'atk'],
    notes:
      'Her two sets are within 1%: Thunder Metal needs a Shocked enemy, Dawn\'s Bloom an EX Special or Ultimate. Slot 6 Energy Regen costs her about 11% but raises the DEF her squad\'s Electric DMG ignores (most at 3.68)',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Promeia
  '1541': {
    sets: [{ fourPiece: 'notes-from-the-chained', twoPiece: 'phaethons-melody' }, { fourPiece: 'feathered-fate', twoPiece: 'phaethons-melody' }],
    mainStats: {
      4: [ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK_P],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P],
      6: [ZzzStats.ANOMALY_MASTERY],
    },
    substatPriority: [ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK_P, ZzzStats.PEN],
    rankBy: 'anomalyMastery',
    thenBy: ['anomalyProficiency', 'atk'],
    notes:
      'Anomaly Mastery above 150 raises her Anomaly Proficiency and the squad\'s Abloom DMG, so slot 6 is Anomaly Mastery. Notes From the Chained counts after a Freeze',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
  // Starlight Billy
  '1531': {
    sets: [{ fourPiece: 'yunkui-tales', twoPiece: 'fanged-metal' }],
    mainStats: {
      4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG],
      5: [ZzzStats.ELEMENT_DMG],
      6: [ZzzStats.HP_P],
    },
    substatPriority: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG, ZzzStats.HP_P],
    rankBy: 'sheerForce',
    thenBy: ['critDmg', 'critRate'],
    notes: 'His Sheer Force grows with max HP. Fanged Metal\'s 4-piece does about 4% more, but only while he or a squad member keeps causing Assault',
    source: OWN_SWEEP,
    confidence: 'unverified',
    reviewed: '2026-12-29',
  },
}

type SpecialtyDefault = Pick<BuildPreset, 'mainStats' | 'substatPriority' | 'rankBy' | 'thenBy'>

// A starting point for agents without their own preset, from what each specialty generally needs. No set advice
const SPECIALTY_DEFAULTS: Record<Specialty, SpecialtyDefault> = {
  Attack: {
    mainStats: { 4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG], 5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P], 6: [ZzzStats.ATK_P] },
    substatPriority: [...CRIT_SUBS, ZzzStats.ATK_P, ZzzStats.PEN],
    rankBy: 'critDmg',
    thenBy: ['critRate', 'atk'],
  },
  Anomaly: {
    mainStats: {
      4: [ZzzStats.ANOMALY_PROFICIENCY],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P, ZzzStats.PEN_RATIO],
      6: [ZzzStats.ANOMALY_MASTERY, ZzzStats.ATK_P],
    },
    substatPriority: [ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK_P, ZzzStats.PEN],
    rankBy: 'anomalyProficiency',
    thenBy: ['atk', 'anomalyMastery'],
  },
  Stun: {
    mainStats: { 4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG], 5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P], 6: [ZzzStats.IMPACT] },
    substatPriority: [...CRIT_SUBS, ZzzStats.ATK_P],
    rankBy: 'impact',
    thenBy: ['critRate', 'atk'],
  },
  Support: {
    mainStats: { 4: [ZzzStats.ATK_P, ZzzStats.HP_P, ZzzStats.DEF_P], 5: [ZzzStats.ATK_P, ZzzStats.PEN_RATIO], 6: [ZzzStats.ENERGY_REGEN] },
    substatPriority: [ZzzStats.ATK_P, ZzzStats.PEN, ZzzStats.ANOMALY_PROFICIENCY],
    rankBy: 'energyRegen',
    thenBy: ['atk'],
  },
  Defense: {
    mainStats: { 4: [ZzzStats.DEF_P], 5: [ZzzStats.DEF_P], 6: [ZzzStats.DEF_P, ZzzStats.IMPACT] },
    substatPriority: [ZzzStats.DEF_P, ZzzStats.DEF, ...CRIT_SUBS],
    rankBy: 'def',
    thenBy: ['impact'],
  },
  Rupture: {
    mainStats: { 4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG], 5: [ZzzStats.ELEMENT_DMG, ZzzStats.HP_P], 6: [ZzzStats.HP_P] },
    substatPriority: [...CRIT_SUBS, ZzzStats.HP_P],
    rankBy: 'sheerForce',
    thenBy: ['critDmg', 'critRate'],
  },
  // Sharp damage scales on DEF and CRIT Rate (Laceration replaces CRIT DMG, which only helps through Claret's conversion)
  Armorer: {
    mainStats: { 4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG], 5: [ZzzStats.ELEMENT_DMG, ZzzStats.DEF_P], 6: [ZzzStats.DEF_P] },
    substatPriority: [ZzzStats.CRIT_RATE, ZzzStats.DEF_P, ZzzStats.CRIT_DMG],
    rankBy: 'critRate',
    thenBy: ['def'],
  },
}

// Agents without their own preset whose rotation damage is highest with PEN Ratio in slot 5 against DEF 953, on their Default squad and
// first set (Dec 31 2026). It leads Element DMG by 0.1-5%, so both are listed and Element DMG stays first
export const PEN_SLOT5: ReadonlySet<string> = new Set([
  '1041',
  '1111',
  '1161',
  '1171',
  '1181',
  '1191',
  '1201',
  '1221',
  '1261',
  '1291',
  '1321',
  '1331',
  '1461',
  '1501',
  '1511',
  '1551',
  '1561',
  '1571',
  '1611',
  '1621',
  '1631',
  '1641',
])

// Support and Defense agents whose squad buff, heal or shield grows with another stat than their specialty's usual one
// (team/buffs.ts, data/supportAmounts.ts): Seth's shield and Pan Yinhu's Sheer Force with ATK, Zhao's DMG buff and heal and
// Lucia's Sheer Force and heal with HP
const KIT_DEFAULTS: Record<'HP' | 'ATK', SpecialtyDefault> = {
  HP: {
    mainStats: { 4: [ZzzStats.HP_P], 5: [ZzzStats.HP_P], 6: [ZzzStats.HP_P, ZzzStats.ENERGY_REGEN] },
    substatPriority: [ZzzStats.HP_P, ZzzStats.HP],
    rankBy: 'hp',
    thenBy: ['energyRegen'],
  },
  ATK: {
    mainStats: { 4: [ZzzStats.ATK_P], 5: [ZzzStats.ATK_P], 6: [ZzzStats.ATK_P, ZzzStats.ENERGY_REGEN] },
    substatPriority: [ZzzStats.ATK_P, ZzzStats.ATK],
    rankBy: 'atk',
    thenBy: ['energyRegen'],
  },
}
const KIT_STAT: Record<string, 'HP' | 'ATK'> = { '1271': 'ATK', '1341': 'HP', '1421': 'ATK', '1451': 'HP' }

// Agents whose kit wants other stats than their specialty's usual ones (Dec 31 2026, our own, unverified)
const OWN_KITS: Record<string, SpecialtyDefault> = {
  // Caesar: her shield grows with Impact, nothing with DEF
  '1071': {
    ...SPECIALTY_DEFAULTS.Defense,
    mainStats: { 4: [ZzzStats.CRIT_RATE, ZzzStats.CRIT_DMG], 5: [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P], 6: [ZzzStats.IMPACT] },
    substatPriority: [ZzzStats.ATK_P, ...CRIT_SUBS],
    rankBy: 'impact',
    thenBy: ['critRate', 'atk'],
  },
  // Ju Fufu: the squad's CRIT DMG grows with her ATK from 2,800 to 3,400
  '1391': {
    ...SPECIALTY_DEFAULTS.Stun,
    mainStats: { ...SPECIALTY_DEFAULTS.Stun.mainStats, 5: [ZzzStats.ATK_P, ZzzStats.ELEMENT_DMG] },
    substatPriority: [ZzzStats.ATK_P, ...CRIT_SUBS],
  },
  // Nangong Yu: her anomaly hits grow with Anomaly Proficiency, and she gets 1 Impact per point of Anomaly Mastery above 110: about
  // 54 from an Anomaly Mastery main stat, 22 from an Impact one
  '1511': {
    ...SPECIALTY_DEFAULTS.Stun,
    mainStats: {
      4: [ZzzStats.ANOMALY_PROFICIENCY],
      5: [ZzzStats.ELEMENT_DMG, ZzzStats.PEN_RATIO, ZzzStats.ATK_P],
      6: [ZzzStats.ANOMALY_MASTERY, ZzzStats.IMPACT],
    },
    substatPriority: [ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK_P, ZzzStats.PEN],
    thenBy: ['anomalyProficiency', 'atk'],
  },
}

// Agents with other defaults than their specialty's
const kitDefaults = (agentId: string): SpecialtyDefault | undefined => OWN_KITS[agentId] ?? (KIT_STAT[agentId] && KIT_DEFAULTS[KIT_STAT[agentId]])

// Her DMG and Anomaly Mastery grow with Energy Regen: 8-26% ahead of Anomaly Mastery in slot 6 with anomaly buildup and Energy
// estimated, and within about 1% of ATK% without
const VELINA_ID = '1561'

function genericPreset(agent: AgentData): SpecialtyDefault {
  const kit = kitDefaults(agent.id)
  if (kit) return kit

  // Specialties newer than this list (Armorer) start from the Attack one
  const usual = SPECIALTY_DEFAULTS[agent.specialty] ?? SPECIALTY_DEFAULTS.Attack
  const preset = agent.id === VELINA_ID
    ? { ...usual, mainStats: { ...usual.mainStats, 6: [ZzzStats.ENERGY_REGEN, ...usual.mainStats[6]] } }
    : usual
  if (!PEN_SLOT5.has(agent.id)) return preset
  const [first, ...others] = preset.mainStats[5].filter((stat) => stat !== ZzzStats.PEN_RATIO)
  return { ...preset, mainStats: { ...preset.mainStats, 5: [first, ZzzStats.PEN_RATIO, ...others] } }
}

// Slot 6 stats the damage numbers miss: Daze (Impact), how fast anomalies build up (Anomaly Mastery) and how often EX Specials
// come (Energy Regen). Kits that grow with one our lists don't have for them: Yuzuha's squad buff and Nangong Yu's anomalies with
// Anomaly Mastery, Orphie & Magus's ATK for the squad, Velina's DMG and Anomaly Mastery and Kafka's Anomaly Mastery with Energy Regen
const UNCOUNTED_SLOT6: ZzzStatsValues[] = [ZzzStats.IMPACT, ZzzStats.ANOMALY_MASTERY, ZzzStats.ENERGY_REGEN]
const KIT_SLOT6: Record<string, ZzzStatsValues> = {
  '1301': ZzzStats.ENERGY_REGEN,
  '1411': ZzzStats.ANOMALY_MASTERY,
  '1511': ZzzStats.ANOMALY_MASTERY,
  '1561': ZzzStats.ENERGY_REGEN,
  '1651': ZzzStats.ENERGY_REGEN,
}
// Agents played for what their EX Specials do for the squad
const ENERGY_SPECIALTIES: ReadonlySet<string> = new Set(['Support', 'Stun', 'Defense'])

// Whether an agent wearing this in slot 6 is compared with a build that wears it too (optimizer/analysis.ts): one of those
// stats, and it suits them. listed: the slot 6 stats of their preset
export function suitsSlot6(agentId: string, specialty: string | undefined, stat: ZzzStatsValues, listed: string[]): boolean {
  if (!UNCOUNTED_SLOT6.includes(stat)) return false
  return listed.includes(stat) || KIT_SLOT6[agentId] === stat
    || (stat === ZzzStats.ENERGY_REGEN && ENERGY_SPECIALTIES.has(specialty ?? ''))
}

// Set effects the damage numbers miss in the same way: anomaly buildup from Freedom Blues' 4-piece and Anomaly Mastery, and more EX
// Specials from Energy Regen, whose 2-pieces are the same
const UNCOUNTED_FOUR: ReadonlySet<string> = new Set(['freedom-blues'])
const ENERGY_TWO: ReadonlySet<string> = new Set(['swing-jazz', 'moonlight-lullaby', 'bloodwing-nocturne'])
const UNCOUNTED_TWO: ReadonlySet<string> = new Set([...ENERGY_TWO, 'phaethons-melody'])

// The listed set options to compare someone in this 4-piece and 2-piece with (optimizer/analysis.ts), when what those give isn't all
// in the damage: every option with that 4-piece, or the one with that 2-piece. undefined: all of them
export function uncountedSets(fourPiece: string | undefined, twoPiece: string | undefined, listed: string[][]): string[][] | undefined {
  const same = listed.filter(([four]) => four === fourPiece)
  const options = fourPiece && UNCOUNTED_FOUR.has(fourPiece)
    ? same
    : twoPiece && UNCOUNTED_TWO.has(twoPiece)
    ? same.filter(([, two]) => two === twoPiece || (ENERGY_TWO.has(two) && ENERGY_TWO.has(twoPiece)))
    : []
  return options.length > 0 ? options : undefined
}

// Slot 5 defaults from before they listed PEN Ratio (Anomaly agents' and Soldier 0 - Anby's already did): Element DMG and one more
const OLD_SLOT5: Record<string, ZzzStatsValues[]> = {
  ...Object.fromEntries(
    ['1041', '1111', '1161', '1191', '1201', '1291', '1321', '1431', '1461', '1511', '1551', '1571', '1621', '1631']
      .map((id) => [id, [ZzzStats.ELEMENT_DMG, ZzzStats.ATK_P]]),
  ),
  '1591': [ZzzStats.ELEMENT_DMG],
  '1611': [ZzzStats.ELEMENT_DMG, ZzzStats.DEF_P],
}

// Adds PEN Ratio to a saved optimizer's slot 5 filter that is still the old default; a changed one stays
export function withPenSlot5(agentId: string, saved: Record<string, unknown>): Record<string, unknown> {
  const before = OLD_SLOT5[agentId]
  const mainStats = saved.mainStats as Record<string, unknown> | null | undefined
  const now = mainStats && typeof mainStats === 'object' ? mainStats[5] : undefined
  if (!before || !Array.isArray(now) || now.length !== before.length || !before.every((stat) => now.includes(stat))) return saved
  return { ...saved, mainStats: { ...mainStats, 5: [...now, ZzzStats.PEN_RATIO] } }
}

// The specialty defaults these agents had until Dec 31 2026
const OLD_KIT_MAINS: Record<string, SpecialtyDefault['mainStats']> = {
  '1271': SPECIALTY_DEFAULTS.Defense.mainStats,
  '1341': SPECIALTY_DEFAULTS.Defense.mainStats,
  '1421': SPECIALTY_DEFAULTS.Defense.mainStats,
  '1451': SPECIALTY_DEFAULTS.Support.mainStats,
  '1071': SPECIALTY_DEFAULTS.Defense.mainStats,
  '1391': SPECIALTY_DEFAULTS.Stun.mainStats,
  // PEN Ratio: withPenSlot5 has added it by then
  '1511': { ...SPECIALTY_DEFAULTS.Stun.mainStats, 5: [ZzzStats.ELEMENT_DMG, ZzzStats.PEN_RATIO, ZzzStats.ATK_P] },
}

// Moves a saved optimizer's main stat filter off those defaults; a changed one stays
export function withKitMains(agentId: string, saved: Record<string, unknown>): Record<string, unknown> {
  const before = OLD_KIT_MAINS[agentId]
  const now = saved.mainStats as Record<string, unknown> | null | undefined
  if (!before || !now || typeof now !== 'object') return saved
  const untouched = Object.entries(before).every(([slot, stats]) => {
    const picked = now[slot]
    return Array.isArray(picked) && picked.length === stats.length && stats.every((stat) => picked.includes(stat))
  })
  return untouched ? { ...saved, mainStats: { ...now, ...kitDefaults(agentId)?.mainStats } } : saved
}

// The same for agents that got their own later (withKitMains had already run by then): Ju Fufu and Nangong Yu, then Caesar
const kitMainsFor = (ids: string[]) => (agentId: string, saved: Record<string, unknown>): Record<string, unknown> =>
  ids.includes(agentId) ? withKitMains(agentId, saved) : saved
export const withStunKitMains = kitMainsFor(['1391', '1511'])
export const withCaesarMains = kitMainsFor(['1071'])

const GENERIC_SOURCE = 'Generic default for the specialty'

// The agent's own preset, or a generic one for its specialty
export function getPreset(agent: AgentData): BuildPreset {
  const preset = PRESETS[agent.id]
  if (preset) return preset
  const squadSets = SQUAD_SETS[agent.id]
  const damageSets = DAMAGE_SETS[agent.id]
  return {
    ...genericPreset(agent),
    sets: squadSets ?? damageSets ?? [],
    notes: squadSets
      ? `Sets picked for what they give the squad, best first. Don't wear the 4-piece a squadmate already has. ${
        agent.specialty === 'Stun' && agent.id !== '1511' ? 'King of the Summit needs 50% CRIT Rate; below that the others give more. ' : ''
      }${
        KIT_STAT[agent.id]
          ? `The main stats follow the kit: what it gives the squad grows with ${KIT_STAT[agent.id]}`
          : OWN_KITS[agent.id]
          ? 'The main stats follow the kit'
          : `The main stats are a generic ${agent.specialty} starting point`
      }`
      : damageSets
      ? `Sets picked by ${agent.name}'s own damage with squad buffs${
        agent.specialty === 'Anomaly' ? ' and a rough estimate of anomaly buildup' : ''
      }, best first. The same 4-piece with other 2-pieces is close, so use your better discs. The main stats are a generic ${agent.specialty} starting point`
      : `No preset for ${agent.name} yet, this is a generic ${agent.specialty} starting point`,
    source: GENERIC_SOURCE,
    confidence: 'unverified',
    reviewed: squadSets || damageSets ? '2026-12-30' : '2026-10-25',
  }
}

// The metadata's main stats when they were picked for this agent (our preset or an imported one). A specialty's usual
// ones are only a starting point: they can't call a disc wrong or limit a benchmark
export function curatedMainStats(metadata: { source: string, parts: Record<string, string[]> }): Record<string, string[]> {
  return metadata.source === GENERIC_SOURCE ? {} : metadata.parts
}

// Whole days between the review date and today, or undefined when the date can't be read
export function daysSinceReview(preset: BuildPreset, today: Date): number | undefined {
  const reviewed = Date.parse(`${preset.reviewed}T00:00:00Z`)
  if (Number.isNaN(reviewed)) return undefined
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.floor((todayUtc - reviewed) / 86_400_000)
}

export function needsReview(preset: BuildPreset, today: Date): boolean {
  const days = daysSinceReview(preset, today)
  return days === undefined || days >= REVIEW_INTERVAL_DAYS
}
