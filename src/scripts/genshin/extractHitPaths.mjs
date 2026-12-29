// Works out which of our talent hits each genshin-optimizer hit path means ("skill.coorDmg" -> "skill:Coordinated ATK
// DMG") and writes src/lib/games/genshin/data/generated/hitPaths.json, for importing rotations from optimizers built on
// genshin-optimizer (genshin/importer/stellarRotation.ts).
//
// Source: https://github.com/frzyc/genshin-optimizer (MIT license, Copyright (c) 2020 frzyc):
//   libs/gi/sheets/src/Characters/<key>/index.tsx (which skill parameter each path reads)
//   libs/gi/stats/src/allStat_gen.json (char.skillParam: the multipliers)
// Read over the network as text, one file per character, and never executed or saved:
//   node src/scripts/genshin/extractHitPaths.mjs
//
// A path matches the hits of the same talent with the same multipliers at levels 1 and 9, once or as many times as the
// hit lands ("4-Hit DMG ×3"). Paths that match nothing (healing, passives, constellations) are left out. DEBUG=1 lists
// the damage paths and hits left without a match.

import {
  readFileSync,
  writeFileSync,
} from 'node:fs'

const RAW = 'https://raw.githubusercontent.com/frzyc/genshin-optimizer/master/libs/gi/'
const TALENTS = 'src/lib/games/genshin/data/generated/talents.json'
const OUTPUT = 'src/lib/games/genshin/data/generated/hitPaths.json'

// The talent a section's hits belong to. Other sections (constellations, passives) reuse a talent's multiplier at a
// fraction, so they aren't that hit
const SECTION_TALENT = { normal: 'auto', charged: 'auto', plunging: 'auto', skill: 'skill', burst: 'burst' }
// Paths that read a hit's multiplier but don't deal it: shields and healing, and the Anemo Traveler's 25% extra
// elemental damage
const NOT_THE_HIT = /shield|heal|regen|_ele_(dmg|max)$/i

// Paths the sheets build in loops, which reading them as text can't follow, hits of passives that are lines of ours, and
// other names exported rotations use for a hit: path -> our hit key, or keys
const range = (n, entries) => Object.fromEntries(Array.from({ length: n }, (_, i) => entries(i, i + 1)).flat())
const spear = (n) => `skill:${n}-Hit Cryo DMG${['', '', ' ×2', '', ' ×3', ' ×3'][n]}`
const LOOPED = {
  Anastasya: {
    ...range(5, (i, n) => [
      [`skill.spear${i}`, spear(n)],
      ...(spear(n).includes('×') ? [[`skill.spearRadiance${i}`, spear(n)]] : []),
      [`skill.spearSc${i}`, `skill:${n}-Hit Stellar-Conduct DMG`],
      [`skill.spearSs${i}`, `skill:${n}-Hit Stellar Swirl DMG`],
    ]),
    ...range(3, (i, n) => [
      [`burst.doomSc${i}`, `burst:Doom ${n}-Hit Stellar-Conduct DMG`],
      [`burst.doomSs${i}`, `burst:Doom ${n}-Hit Stellar Swirl DMG`],
    ]),
  },
  Danica: {
    ...range(4, (i, n) => [[`skill.anchor${i}`, `skill:Storm Anchor Normal Attack ${n}-Hit Electro DMG${n === 3 ? ' ×2' : ''}`]]),
    'skill.entryDmg': 'skill:Skill DMG',
    'burst.hit1ScDmg': 'burst:1-Hit Stellar-Conduct DMG',
    'burst.hit5ScDmg': 'burst:5-Hit Stellar-Conduct DMG',
  },
  // His Skill's Normal Attacks (the bonus is one of his own effects) and Rebuke, the stronger Charged Attack
  Wriothesley: {
    'skill.enhanced_0': 'auto:1-Hit DMG',
    'skill.enhanced_1': 'auto:2-Hit DMG',
    'skill.enhanced_2': 'auto:3-Hit DMG',
    'skill.enhanced_3': ['auto:4-Hit DMG (1)', 'auto:4-Hit DMG (2)'],
    'skill.enhanced_4': 'auto:5-Hit DMG',
    'charged.rebukeDmg': 'auto:Charged Attack DMG',
  },
  Chiori: {
    'skill.turretDmg': 'skill:Tamoto DMG',
    'skill.sweepDmg': 'skill:Upward Sweep Attack DMG',
    'passive1.dollDmg': 'skill:A1: Tapestry follow-up DMG',
  },
  // Dusk Bolts are his Normal Attacks during the Burst
  Sethos: {
    'burst.dusk_0': 'auto:1-Hit DMG',
    'burst.dusk_1': 'auto:2-Hit DMG (1)',
    'burst.dusk_2': 'auto:2-Hit DMG (2)',
    'burst.dusk_3': 'auto:3-Hit DMG',
  },
  Valeriy: { 'skill.dmg': 'skill:Skill DMG', 'burst.dmg': 'burst:Skill DMG' },
  Nefer: { 'skill.nefer2Dmg': 'skill:Phantasm Performance 2-Hit DMG (Nefer)' },
  Prune: Object.fromEntries(['cryo', 'pyro', 'hydro', 'electro'].map((e) => [`passive1.${e}Dmg`, 'burst:A1: Banehunter Oathhammer DMG'])),
  Sucrose: Object.fromEntries(['cryo', 'pyro', 'hydro', 'electro'].map((e) => [`burst.${e}`, 'burst:Additional Elemental DMG'])),
  Cyno: { 'passive1.boltDmg': 'skill:A1: Duststalker Bolt DMG' },
  Eula: { 'passive1.shatteredLightfallSword': 'burst:A1: Shattered Lightfall Sword DMG' },
  Lauma: { 'skill.hold2Dmg': 'skill:Hold 2-Hit Lunar-Bloom DMG (per Verdant Dew)' },
  TravelerPyro: { 'skill.blazingDmg': 'skill:Blazing Threshold DMG', 'skill.scorchingDmg': 'skill:Scorching Threshold DMG' },
  TravelerGeo: { 'burst.dmg': 'burst:Shockwave DMG ×4' },
  Razor: range(4, (_, n) => [[`burst.companionDmg${n}`, `burst:Soul Companion ${n}-Hit DMG`]]),
  Freminet: range(3, (_, n) => [
    [`skill.level${n}CryoDmg`, `skill:Level ${n} Shattering Pressure Cryo DMG`],
    [`skill.level${n}PhysDmg`, `skill:Level ${n} Shattering Pressure Physical DMG`],
  ]),
}

const characters = JSON.parse(readFileSync(TALENTS, 'utf8')).characters
const percent = (value) => Math.round(value * 1000000) / 10000

async function text(path) {
  const response = await fetch(RAW + path)
  // Type assertions ("as number[]") would read as arrays
  return response.ok ? (await response.text()).replaceAll(' as number[]', '') : ''
}

async function sheetSource(id) {
  if (!id.startsWith('Traveler')) return text(`sheets/src/Characters/${id}/index.tsx`)
  const element = id.slice('Traveler'.length).toLowerCase()
  return text(`sheets/src/Characters/${id}F/${element}.tsx`)
}

// "const dm = {...}" -> { 'skill.dmg': { talent: 'skill', index: 2 } }, array entries as 'normal.hitArr.0'
function parameters(source) {
  const block = /\n( *)(?:export )?const (?:dm|datamine) = \{\n([\s\S]*?)\n\1\}/.exec(source)
  if (!block) return undefined
  const counters = {}
  for (const [, name, value] of source.slice(0, block.index).matchAll(/\b(\w+) = (-?\d+)/g)) counters[name] = Number(value)
  const read = (expression) => {
    if (/^\d+$/.test(expression)) return Number(expression)
    const [, before, name, after] = /^(\+\+)?(\w+)(\+\+)?$/.exec(expression) ?? []
    if (name) {
      if (before) return ++counters[name]
      return after ? counters[name]++ : counters[name]
    }
    const [, added, amount] = /^\((\w+) \+= (\d+)\)$/.exec(expression) ?? []
    return added ? (counters[added] += Number(amount)) : undefined
  }
  const result = {}
  const stack = []
  const pattern = /\/\/[^\n]*|(\w+):|([{[])|([}\]])|skillParam_gen\.(\w+)!?\[\s*(\([^)]*\)|[\w+]+)\s*\](\[\d+\])?|\b(\w+)\+\+|\+\+(\w+)|\((\w+) \+= (\d+)\)/g
  let name = ''
  for (const match of block[2].matchAll(pattern)) {
    const [, key, open, close, talent, index, , post, pre, added, amount] = match
    if (key) name = key
    else if (open) {
      const parent = stack[stack.length - 1]
      stack.push({ name: parent?.array ? String(parent.next++) : name, array: open === '[', next: 0 })
    } else if (close) stack.pop()
    else if (talent) {
      const parent = stack[stack.length - 1]
      const own = parent?.array ? String(parent.next++) : name
      result[[...stack.map((entry) => entry.name), own].join('.')] = { talent, index: read(index) }
    } else if (post || pre) counters[post ?? pre]++
    else if (added) counters[added] += Number(amount)
  }
  return result
}

// "dmgFormulas = {...}" -> { 'skill.coorDmg': 'skill.coorDmg' }: the path, and the parameter it reads
function formulas(source, params) {
  const block = /\n( *)(?:export )?const dmgFormulas = (?:\w+\()?\{\n([\s\S]*?)\n\1\}/.exec(source)
  if (!block) return {}
  const indent = block[1].length + 2
  const entries = (
    body,
    spaces,
  ) => [...`\n${body}`.matchAll(new RegExp(`\\n {${spaces}}(\\w+|\\.\\.\\.)(?::|(?=[\\w(]))([\\s\\S]*?)(?=\\n {${spaces}}[\\w.]|$)`, 'g'))]
  const paths = {}
  const add = (section, body) => {
    // Arrays: dm.normal.hitArr.map((arr, i) => [i, ...]) or [`fp${i}`, ...]
    for (const [, from, key] of body.matchAll(/dm\.([\w.]+)\.map\(\s*\([^)]*\) => \[\s*(i|`[^`]*`)/g)) {
      for (const param of Object.keys(params)) {
        const index = param.startsWith(`${from}.`) ? param.slice(from.length + 1) : ''
        if (/^\d+$/.test(index)) paths[`${section}.${key === 'i' ? index : key.slice(1, -1).replace('${i}', index)}`] ??= param
      }
    }
    for (const [, from] of body.matchAll(/plungingDmgNodes\(\s*'\w+',\s*dm\.([\w.]+)/g)) {
      const prefix = /`(\w+)\$\{k\}`/.exec(body.slice(body.indexOf(`dm.${from}`)))?.[1]
      for (const key of ['dmg', 'low', 'high']) paths[`${section}.${prefix && from !== 'plunging' ? prefix : ''}${key}`] ??= `${from}.${key}`
    }
  }
  for (const [, from, prefix] of block[2].matchAll(/Object\.entries\(dm\.([\w.]+)\)\.map\(\s*\(\[key, value\]\) => \[\s*`(\w+)\$\{key\}`/g)) {
    for (const param of Object.keys(params)) {
      if (param.startsWith(`${from}.`)) paths[`${from.split('.')[0]}.${prefix}${param.slice(from.length + 1)}`] ??= param
    }
  }
  // The Traveler's plunges: Object.entries(dm.plunging).map(([key, value]) => [key, ...])
  for (const [, from] of block[2].matchAll(/Object\.entries\(dm\.(\w+)\)\.map\(\s*\(\[key, value\]\) => \[\s*key,/g)) {
    for (const param of Object.keys(params)) if (param.startsWith(`${from}.`)) paths[param] ??= param
  }
  for (const [, section, body] of entries(block[2], indent)) {
    if (section === '...') continue
    add(section, body)
    for (const [, key, formula] of entries(body.replace(/^ *\{/, ''), indent + 2)) {
      if (key === '...') continue
      const param = /\bdm\.([\w.]+?)(?:\[(\d+)\])?(?![\w.])/.exec(formula)
      if (param) paths[`${section}.${key}`] ??= param[2] ? `${param[1]}.${param[2]}` : param[1]
    }
  }
  // Written in a shape not read above: a path is nearly always named like its parameter
  for (const param of Object.keys(params)) {
    const path = param.replace(/\.hitArr\.(\d+)$/, '.$1')
    if (path.split('.').length === 2) paths[path] ??= param
  }
  return paths
}

const all = JSON.parse(await text('stats/src/allStat_gen.json')).char.skillParam
const output = {}
const missing = []

async function extract(id) {
  // The Traveler's normal attacks are the same for every element, in a sheet of their own
  const shared = id.startsWith('Traveler') ? (await text('sheets/src/Characters/Traveler/index.tsx')).replaceAll('datamine', 'dm') : ''
  const source = (await sheetSource(id)).replaceAll('datamine', 'dm')
  const params = parameters(source)
  if (!params) {
    missing.push(id)
    return
  }
  const sharedParams = parameters(shared) ?? {}
  const read = [
    ...Object.entries(formulas(shared, sharedParams)).map(([path, param]) => [path, sharedParams[param]]),
    ...Object.entries(formulas(source, params)).map(([path, param]) => [path, params[param]]),
  ]
  const values = all[id] ?? all[`${id}F`]
  const seen = new Map()
  const hits = characters[id].hits.map((hit) => {
    const base = `${hit.talent}:${hit.label}`
    seen.set(base, (seen.get(base) ?? 0) + 1)
    return { ...hit, key: seen.get(base) > 1 ? `${base} #${seen.get(base)}` : base, times: Number(/×(\d+)$/.exec(hit.label)?.[1] ?? 1) }
  })
  const paths = {}
  const unmatched = []
  for (const [path, at] of read) {
    if (!at || SECTION_TALENT[path.split('.')[0]] !== at.talent || NOT_THE_HIT.test(path)) continue
    const value = values?.[at.talent]?.[at.index]
    if (!Array.isArray(value)) continue
    const same = (own, times) => [0, 8].every((level) => Math.abs(own[level] - percent(value[level] * times)) < 0.01)
    const matches = hits.filter((hit) => hit.talent === at.talent && hit.terms.some(([, own]) => same(own, 1) || same(own, hit.times)))
    // Normal, charged and plunging attacks can share a multiplier: keep the path's own kind when there is one
    const kind = matches.filter((hit) => hit.category === path.split('.')[0])
    const found = (kind.length ? kind : matches).map((hit) => hit.key)
    if (found.length) paths[path] = found
    else if (/dmg|\.\d+$|low|high|aimed/i.test(path) && !/_$|Inc|Bonus|Interval|constellation|passive/.test(path)) unmatched.push(path)
  }
  // Hits with the same multiplier ("4-Hit DMG (1)" and "(2)"): the paths take them in order
  const groups = Map.groupBy(Object.entries(paths).filter(([, keys]) => keys.length > 1), ([, keys]) => keys.join('|'))
  for (const group of groups.values()) {
    if (group.length === group[0][1].length) group.forEach((entry, i) => (paths[entry[0]] = [entry[1][i]]))
  }
  output[id] = paths
  if (process.env.DEBUG) {
    const used = new Set(Object.values(paths).flat())
    const left = hits.filter((hit) => !used.has(hit.key)).map((hit) => hit.key)
    if (unmatched.length || left.length) console.log(id, '| paths without a hit:', unmatched.join(', '), '| hits without a path:', left.join(', '))
  }
}

const ids = Object.keys(characters)
for (let i = 0; i < ids.length; i += 12) await Promise.all(ids.slice(i, i + 12).map(extract))

const provenance = {
  source: 'https://github.com/frzyc/genshin-optimizer: libs/gi/sheets/src/Characters (parameter names) and libs/gi/stats/src/allStat_gen.json',
  license: 'MIT, Copyright (c) 2020 frzyc',
  extractedBy: 'src/scripts/genshin/extractHitPaths.mjs',
  extractedOn: new Date().toISOString().slice(0, 10),
  note: 'genshin-optimizer hit path -> our hit keys (genshin/damage/damage.ts characterHits)',
}
for (const [id, paths] of Object.entries(LOOPED)) {
  for (const [path, key] of Object.entries(paths)) output[id][path] = [key].flat()
}
writeFileSync(OUTPUT, `${JSON.stringify({ provenance, characters: Object.fromEntries(ids.filter((id) => output[id]).map((id) => [id, output[id]])) })}\n`)
console.log(`Wrote ${Object.keys(output).length} of ${ids.length} characters${missing.length ? `, no sheet for ${missing.join(', ')}` : ''}`)
