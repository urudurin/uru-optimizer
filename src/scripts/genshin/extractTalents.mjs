// Extracts every Genshin character's talent damage multipliers from genshin-optimizer's generated stats file and its
// English talent labels, and writes src/lib/games/genshin/data/generated/talents.json for the rotation damage
// calculation (genshin/damage/).
//
// Source: https://github.com/frzyc/genshin-optimizer (MIT license, Copyright (c) 2020 frzyc):
//   libs/gi/stats/src/allStat_gen.json (char.skillParam: the multipliers, by talent level 1-15)
//   libs/gi/dm-localization/assets/locales/en/char_<key>_gen.json (skillParams: the labels, and skillParamsEncoding:
//   which numbers each label shows and what they scale with, e.g. "{{0, percent}}% Max HP")
// Download them yourself, then run:
//   node src/scripts/genshin/extractTalents.mjs <allStat_gen.json> <folder with the char_*_gen.json files>
//
// A hit keeps its label, talent, category and scaling terms ([stat, percent at levels 1-15]). Labels that aren't damage
// (CD, Duration, Stamina, DMG Bonus...) are dropped. In an encoding, "a%+b%" with the same scaling is two hits,
// "a% ATK+b% Elemental Mastery" one hit with two terms, "a%/b%" two alternatives ("Low/High Plunge DMG") and "a%*4" one
// hit landing 4 times. Personal, non-commercial use, see src/lib/games/DATA-SOURCES.md.

import {
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

const [input, labelDir] = process.argv.slice(2)
if (!input || !labelDir) {
  console.error('Usage: node src/scripts/genshin/extractTalents.mjs <allStat_gen.json> <folder with char_*_gen.json>')
  process.exit(1)
}
const all = JSON.parse(readFileSync(input, 'utf8'))

const round = (value) => Math.round(value * 1000000) / 10000

const SCALING = { 'Max HP': 'hp', 'ATK': 'atk', 'DEF': 'def', 'Elemental Mastery': 'elementalMastery' }
const NOT_DAMAGE = /Bonus|Increase|Interval|Reduction|Conversion|Ratio|Absorption|Stamina|Duration|CD|Cost|Limit|Maximum|Per |Threshold|Decrease/

// Labels that number the parameters differently from the stats file, which leaves some out: label index -> stats index.
// Checked against the parameters genshin-optimizer's own character sheets read (extractHitPaths.mjs, DEBUG=1)
const PARAM_INDEXES = {
  KamisatoAyaka: { auto: { 6: 4, 7: 5, 8: 6, 9: 7, 10: 8, 11: 9 } },
  Clorinde: { auto: { 9: 7, 10: 8, 11: 9, 12: 10, 13: 11, 14: 12 } },
  Diona: { auto: { 6: 5, 7: 6, 8: 7, 9: 8, 10: 9 } },
  Sigewinne: { skill: { 6: 5, 7: 6, 8: 7 } },
}

// Skill and Burst lines the game counts as another kind of attack (genshin-optimizer's sheets): Normal Attacks replaced by
// a Skill, and Anastasya's Doom, a Skill that levels with her Burst
const CATEGORIES = {
  Anastasya: [['skill', /^\d-Hit Cryo DMG/, 'normal'], ['burst', /^Doom \d-Hit Cryo DMG/, 'skill']],
  Danica: [['skill', /^Storm Anchor Normal Attack/, 'normal']],
  Varka: [['skill', /^Sturm und Drang \d-Hit/, 'normal'], ['skill', /^(Sturm und Drang Charged|Azure Devour)/, 'charged']],
  Lohen: [['skill', /^\d-Hit/, 'normal'], ['skill', /^Charged/, 'charged'], ['skill', /Plunge/, 'plunging']],
  Valeriy: [['auto', /^Direct-Fire Mortar/, 'charged']],
  Mitya: [['auto', /^Gradient Detonation DMG/, 'charged']],
  // Older characters
  Tartaglia: [['skill', /^\d-Hit/, 'normal'], ['skill', /^Charged/, 'charged']],
  Ganyu: [['auto', /^Frostflake/, 'charged']],
  AratakiItto: [['auto', /^(Arataki Kesagiri|Saichimonji)/, 'charged']],
  Yelan: [['auto', /^Breakthrough Barb/, 'charged']],
  KamisatoAyato: [['skill', /^Shunsuiken/, 'normal']],
  Tighnari: [['auto', /^(Wreath|Clusterbloom)/, 'charged']],
  Cyno: [['burst', /^\d-Hit/, 'normal'], ['burst', /^Charged/, 'charged'], ['burst', /Plunge/, 'plunging']],
  Ningguang: [['auto', /Star Jade/, 'charged']],
  Yoimiya: [['auto', /^Kindling/, 'charged']],
  Lyney: [['auto', /^(Prop Arrow|Pyrotechnic|Spiritbreath)/, 'charged']],
  Sigewinne: [['auto', /^Mini-Stration/, 'charged']],
  Sethos: [['auto', /^Shadowpiercing/, 'charged']],
  Clorinde: [['skill', /^(Swift Hunt|Impale)/, 'normal']],
  Gaming: [['skill', /Cloudstrider/, 'plunging']],
  Xianyun: [['skill', /^Driftcloud/, 'plunging']],
  Mualani: [['skill', /^Sharky/, 'normal']],
  Chasca: [['skill', /^Multitarget/, 'normal'], ['skill', /Shadowhunt/, 'charged']],
  Mavuika: [
    ['skill', /^Flamestrider Normal/, 'normal'],
    ['skill', /^Flamestrider Charged/, 'charged'],
    ['skill', /^Flamestrider Plunge/, 'plunging'],
    ['skill', /^Flamestrider Sprint/, 'other'],
  ],
  Iansan: [['auto', /^Swift/, 'charged']],
  Varesa: [['burst', /^Volcano/, 'plunging']],
  Ifa: [['skill', /^Tonicshot/, 'normal']],
  Skirk: [['skill', /^\d-Hit/, 'normal'], ['skill', /^Charged/, 'charged'], ['skill', /Plunge/, 'plunging']],
  Lauma: [['auto', /^Spiritcall/, 'charged']],
  Flins: [['skill', /^\d-Hit/, 'normal'], ['skill', /^Charged/, 'charged']],
  Nefer: [['skill', /\(Nefer\)$/, 'charged']],
  Zibai: [['skill', /^Lunar Phase Shift \d-Hit DMG/, 'normal'], ['skill', /^Lunar Phase Shift Charged/, 'charged']],
  Sandrone: [['auto', /Power Overdrive/, 'charged']],
}

// Characters whose "a/b" Stellar lines keep the whole name on both sides ("5-Hit Stellar Swirl DMG"). The ones from before
// keep their old names, since saved rotations use them
const FULL_NAMES = new Set(['Anastasya', 'Danica'])

// "{{0, percent(fixed: 1)}}% Max HP+{{1, percent}}%" -> [{ index, stat, separator }]
function parseEncoding(encoding) {
  // "(a% ATK+b% Elemental Mastery)×3": the whole hit lands 3 times
  const grouped = /^\((.*)\)\s*[*×](\d+)$/.exec(encoding)
  if (grouped) return parseEncoding(grouped[1])?.map((term) => ({ ...term, times: term.times * Number(grouped[2]) }))
  const terms = []
  const pattern = /\{\{(\d+), percent[^}]*\}\}%(?: (Max HP|ATK|DEF|Elemental Mastery))?(?: each| per \w+|\/Strike|\/Beacon)?(?: ?[*×](\d+))?([+/]|$)?/g
  let match
  let end = 0
  while ((match = pattern.exec(encoding))) {
    // Anything between two terms other than a separator ("1 Character ", "Per Stack") means it isn't a plain damage line
    if (encoding.slice(end, match.index).trim() !== '') return undefined
    terms.push({ index: Number(match[1]), named: match[2], times: match[3] ? Number(match[3]) : 1, separator: match[4] ?? '' })
    end = pattern.lastIndex
  }
  if (terms.length === 0 || encoding.slice(end).trim() !== '') return undefined
  // A stat written once at the end is every number's: "a%+b% DEF" is two hits of DEF (Zibai), "a%/b% Max HP" two lines of Max HP
  // (Kuki Shinobu, Nilou). A line that mixes stats names each of them
  const last = terms[terms.length - 1].named
  const shared = terms.slice(0, -1).every((term) => !term.named) ? last : undefined
  return terms.map(({ named, ...term }) => ({ ...term, stat: SCALING[named ?? shared ?? 'ATK'] }))
}

// The game's physical hits for weapons other than catalysts: plain normal, charged and plunging attacks
const PHYSICAL =
  /^(\d+-Hit DMG|Charged Attack|Charged Attack DMG|Charged Attack Cyclic DMG|Charged Attack Final DMG|Plunge DMG|Low Plunge DMG|High Plunge DMG|Low\/High Plunge DMG|Aimed Shot|Aimed Shot DMG)$/

function categoryOf(talent, label) {
  if (talent !== 'auto') return talent
  if (/Plunge/.test(label)) return 'plunging'
  if (/Charged|Aimed/.test(label)) return 'charged'
  return 'normal'
}

function talentHits(id, talent, params, labels, encodings, indexes = {}) {
  const hits = []
  for (const key of Object.keys(labels)) {
    const label = labels[key]
    const encoding = encodings[key]
    if (!label || !encoding || !/DMG|DoT|Shot|Charged Attack|Judgment/.test(label) || (NOT_DAMAGE.test(label) && !/DMG Per (Wave|Gem)$/.test(label))) continue
    const terms = parseEncoding(encoding)?.map((term) => ({ ...term, index: indexes[term.index] ?? term.index }))
    if (!terms || terms.some((term) => !params[term.index])) {
      if (process.env.DEBUG) console.log('dropped', talent, label, encoding)
      continue
    }

    // Split into hits: "/" always starts one, "+" starts one when the next term scales with the same stat
    const groups = [[terms[0]]]
    for (let i = 1; i < terms.length; i++) {
      const previous = terms[i - 1]
      const group = groups[groups.length - 1]
      if (previous.separator === '+' && !group.some((term) => term.stat === terms[i].stat)) group.push(terms[i])
      else groups.push([terms[i]])
    }
    const alternatives = terms.some((term) => term.separator === '/')
    const names = alternatives && label.split('/').length === groups.length
      ? (FULL_NAMES.has(id) && fullNames(label)) || altNames(label, groups.length)
      : groups.map((_, i) => (groups.length > 1 ? `${label} (${i + 1})` : label))
    groups.forEach((group, i) => {
      const times = group[0].times
      const hit = {
        label: times > 1 ? `${names[i]} ×${times}` : names[i],
        talent,
        category: CATEGORIES[id]?.find(([from, pattern]) => from === talent && pattern.test(names[i]))?.[2] ?? categoryOf(talent, names[i]),
        terms: group.map((term) => [term.stat, params[term.index].map((value) => round(value * term.times))]),
      }
      if (talent === 'auto' && (PHYSICAL.test(label) || PHYSICAL.test(names[i]))) hit.physical = true
      hits.push(hit)
    })
  }
  return hits
}

// "5-Hit Stellar-Conduct/Stellar Swirl DMG" -> "5-Hit Stellar-Conduct DMG", "5-Hit Stellar Swirl DMG"
function fullNames(label) {
  const match = /^(.*?)(Stellar-Conduct|Electro DMG)\/(Stellar Swirl|Stellar-Conduct) DMG$/.exec(label)
  return match ? [`${match[1]}${match[2].replace(/ DMG$/, '')} DMG`, `${match[1]}${match[3]} DMG`] : undefined
}

// "Low/High Plunge DMG" -> ["Low Plunge DMG", "High Plunge DMG"]
function altNames(label, count) {
  const parts = label.split('/')
  const [first, ...rest] = parts
  const tail = rest[rest.length - 1].split(' ').slice(1).join(' ')
  const names = [`${first} ${tail}`.trim(), ...rest.slice(0, -1).map((part) => `${part} ${tail}`.trim()), rest[rest.length - 1]]
  return names.length === count ? names : parts
}

const characters = {}
const skipped = []
for (const [key, params] of Object.entries(all.char.skillParam)) {
  // The Traveler's multipliers are the same for both; ours are keyed TravelerAnemo, TravelerGeo...
  if (/^Traveler.*M$/.test(key)) continue
  const id = key.replace(/^(Traveler\w+)F$/, '$1')
  const labelFile = join(labelDir, `char_${key}_gen.json`)
  if (!existsSync(labelFile)) {
    skipped.push(key)
    continue
  }
  const loc = JSON.parse(readFileSync(labelFile, 'utf8'))
  const hits = ['auto', 'skill', 'burst'].flatMap((talent) =>
    talentHits(id, talent, params[talent] ?? [], loc[talent]?.skillParams ?? {}, loc[talent]?.skillParamsEncoding ?? {}, PARAM_INDEXES[id]?.[talent])
  )
  // Which talents C3 and C5 raise by 3 levels: for some characters one of them is the Normal Attack
  const raised = (constellation) => {
    const text = Object.values(loc[constellation]?.description ?? {}).join(' ')
    return ['burst', 'skill', 'auto'].find((talent) => loc[talent]?.name && text.includes(loc[talent].name))
      ?? (/Normal Attack/.test(text) ? 'auto' : undefined)
  }
  const c3 = raised('constellation3') ?? 'skill'
  const c5 = raised('constellation5') ?? (c3 === 'skill' ? 'burst' : 'skill')
  const data = all.char.data[key]
  characters[id] = { c3, c5, catalyst: data?.weaponType === 'catalyst' || undefined, hits }
}

const output = {
  provenance: {
    source:
      'https://github.com/frzyc/genshin-optimizer: libs/gi/stats/src/allStat_gen.json (char.skillParam) and libs/gi/dm-localization/assets/locales/en/char_*_gen.json',
    license: 'MIT, Copyright (c) 2020 frzyc',
    extractedBy: 'src/scripts/genshin/extractTalents.mjs',
    extractedOn: new Date().toISOString().slice(0, 10),
    note: 'Talent hits with scaling terms [stat, percent at talent levels 1-15]. Personal, non-commercial use.',
  },
  characters,
}
writeFileSync('src/lib/games/genshin/data/generated/talents.json', `${JSON.stringify(output)}\n`)
console.log(`Wrote ${Object.keys(characters).length} characters${skipped.length ? `, no labels for ${skipped.join(', ')}` : ''}`)
