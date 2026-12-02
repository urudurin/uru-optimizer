// Adds base stats for Resonators and weapons the datamine has but src/lib/games/wuwa/data/generated/datamine.json doesn't
// yet (new releases), read straight from the community datamine Arikatsu/WutheringWaves_Data. The older entries came
// from the user's WuwaEchoScorer pipeline; this script reproduces them exactly (it checks every existing entry first and
// stops if any differs), so it only ever adds. Run by hand when the datamine updates, before extractCharacters.mjs:
//
//   node src/scripts/wuwa/extractBases.mjs <datamine folder> <branch>
//
// The datamine folder must hold these files, downloaded from
// https://raw.githubusercontent.com/Arikatsu/WutheringWaves_Data/<branch>/<path>:
//   BinData/role/roleinfo.json, BinData/property/baseproperty.json, BinData/property/rolepropertygrowth.json,
//   BinData/weapon/weaponconf.json, BinData/property/weaponpropertygrowth.json, BinData/property/propertyindex.json,
//   Textmaps/en/multi_text/MultiText.json
// Only data files are read, nothing is fetched or run. Personal, non-commercial use, see src/lib/games/DATA-SOURCES.md.
//
// Resonator base at level L = baseproperty (LifeMax, Atk, Def) x rolepropertygrowth ratio / 10000 at L, highest ascension
// (BreachLevel) listed for L. Weapon at level L = FirstPropId value (base ATK) x curve FirstCurve, and SecondPropId
// (ratio x 100, or flat / 100 as a percent) x curve SecondCurve, both from weaponpropertygrowth at L, highest ascension.

import {
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

const [datamineDir, branch] = process.argv.slice(2)
if (!datamineDir || !branch) {
  console.error('Usage: node src/scripts/wuwa/extractBases.mjs <datamine folder> <branch>')
  process.exit(1)
}
const read = (path) => JSON.parse(readFileSync(join(datamineDir, path), 'utf8'))
const OUT = 'src/lib/games/wuwa/data/generated/datamine.json'
const data = JSON.parse(readFileSync(OUT, 'utf8'))

const text = new Map(read('Textmaps/en/multi_text/MultiText.json').map((row) => [row.Id, row.Content]))
const propertyKey = new Map(read('BinData/property/propertyindex.json').map((p) => [p.Id, p.Key]))
const baseProperty = new Map(read('BinData/property/baseproperty.json').map((p) => [p.Id, p]))
const roleGrowth = read('BinData/property/rolepropertygrowth.json')
const weaponGrowth = read('BinData/property/weaponpropertygrowth.json')

// The highest-ascension row for each level (a level that ends one ascension and starts the next has both)
function byLevel(rows) {
  const map = new Map()
  for (const row of rows) {
    const known = map.get(row.Level)
    if (!known || row.BreachLevel >= known.BreachLevel) map.set(row.Level, row)
  }
  return map
}
const roleRows = byLevel(roleGrowth)
const curves = new Map()
for (const row of weaponGrowth) curves.set(row.CurveId, [...(curves.get(row.CurveId) ?? []), row])
const curveRows = new Map([...curves].map(([id, rows]) => [id, byLevel(rows)]))

const SECONDARY_KEYS = {
  GreenAtk: 'atkPct',
  GreenLifeMax: 'hpPct',
  GreenDef: 'defPct',
  Crit: 'critRate',
  CritDamage: 'critDmg',
  EnergyEfficiency: 'energyRegen',
}
const round = (value) => Math.round(value * 1e6) / 1e6
const slug = (name) => name.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const normalise = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '')

function roleBase(role) {
  const base = baseProperty.get(role.PropertyId)
  if (!base) return undefined
  const baseByLevel = {}
  for (let level = 1; level <= 90; level++) {
    const row = roleRows.get(level)
    if (!row) return undefined
    baseByLevel[level] = {
      atk: round((base.Atk * row.AtkRatio) / 10000),
      def: round((base.Def * row.DefRatio) / 10000),
      hp: round((base.LifeMax * row.LifeMaxRatio) / 10000),
    }
  }
  return baseByLevel
}

function weaponStats(weapon) {
  const first = curveRows.get(weapon.FirstCurve)
  const second = curveRows.get(weapon.SecondCurve)
  const stat = SECONDARY_KEYS[propertyKey.get(weapon.SecondPropId?.Id)]
  if (!first || !second || !stat) return undefined
  const secondValue = weapon.SecondPropId.IsRatio ? weapon.SecondPropId.Value * 100 : weapon.SecondPropId.Value / 100
  const baseAtkByLevel = {}
  const secondaryByLevel = {}
  for (let level = 1; level <= 90; level++) {
    const a = first.get(level)
    const b = second.get(level)
    if (!a || !b) return undefined
    baseAtkByLevel[level] = round((weapon.FirstPropId.Value * a.CurveValue) / 10000)
    secondaryByLevel[level] = round((secondValue * b.CurveValue) / 10000)
  }
  return { baseAtkByLevel, secondary: { byLevel: secondaryByLevel, stat } }
}

const close = (a, b) => Math.abs(a - b) <= 1e-3 * Math.max(1, Math.abs(b))

// Check: every Resonator and weapon already in the file must come out the same
const roles = read('BinData/role/roleinfo.json').filter((role) => !role.IsTrial && role.RoleType === 1)
// Ids by name, by character name (a renamed Resonator keeps its id: the-shorekeeper is 'Shorekeeper' in later branches)
// and with a leading 'the' dropped
const idByName = new Map([
  ...Object.keys(data.bases).map((id) => [normalise(id), id]),
  ...Object.keys(data.bases).map((id) => [normalise(id.replace(/^the-/, '')), id]),
  ...Object.values(data.characters ?? {}).map((character) => [normalise(character.name), character.id]),
])
const mismatches = []
const newRoles = []
for (const role of roles) {
  const name = text.get(role.Name)
  if (!name) continue
  const id = idByName.get(normalise(name))
  const computed = roleBase(role)
  if (!id) {
    // Rovers and other shared names are already in the file under an element suffix
    if (normalise(name).startsWith('rover')) continue
    if (computed) newRoles.push({ id: slug(name), name, baseByLevel: computed })
    continue
  }
  if (!computed) continue
  for (const [level, stats] of Object.entries(data.bases[id].baseByLevel)) {
    for (const key of ['atk', 'def', 'hp']) {
      if (!close(computed[level][key], stats[key])) mismatches.push(`${id} ${level} ${key}: ${computed[level][key]} vs ${stats[key]}`)
    }
  }
}

const weaponByName = new Map(Object.values(data.weapons).map((weapon) => [weapon.name, weapon]))
const newWeapons = []
for (const weapon of read('BinData/weapon/weaponconf.json')) {
  const name = text.get(weapon.WeaponName)
  if (!name) continue
  const computed = weaponStats(weapon)
  const known = weaponByName.get(name)
  if (!known) {
    if (computed) newWeapons.push({ name, weapon, computed })
    continue
  }
  if (!computed) continue
  if (computed.secondary.stat !== known.secondary.stat) mismatches.push(`${known.id} secondary ${computed.secondary.stat} vs ${known.secondary.stat}`)
  for (const [level, value] of Object.entries(known.baseAtkByLevel)) {
    if (!close(computed.baseAtkByLevel[level], value)) mismatches.push(`${known.id} ${level} atk: ${computed.baseAtkByLevel[level]} vs ${value}`)
  }
  for (const [level, value] of Object.entries(known.secondary.byLevel)) {
    if (!close(computed.secondary.byLevel[level], value)) mismatches.push(`${known.id} ${level} secondary: ${computed.secondary.byLevel[level]} vs ${value}`)
  }
}

if (mismatches.length > 0) {
  console.error(`${mismatches.length} existing values differ, nothing written. First ones:`)
  for (const line of mismatches.slice(0, 15)) console.error(`  ${line}`)
  process.exit(1)
}

for (const role of newRoles) data.bases[role.id] = { id: role.id, baseByLevel: role.baseByLevel }
for (const { name, weapon, computed } of newWeapons) {
  const id = slug(name)
  data.weapons[id] = { baseAtkByLevel: computed.baseAtkByLevel, id, name, secondary: computed.secondary, weaponType: weapon.WeaponType }
}
data.provenance.bases =
  `Resonators and weapons added after ${data.provenance.branch}: base stats from BinData/property/baseproperty.json + rolepropertygrowth.json and weaponconf.json + weaponpropertygrowth.json (highest ascension per level), branch ${branch}, by src/scripts/wuwa/extractBases.mjs on ${
    new Date().toISOString().slice(0, 10)
  }; the same rule reproduces every older entry`
writeFileSync(OUT, JSON.stringify(data, null, 2) + '\n')
console.log(
  `Checked ${roles.length} Resonators and every known weapon; added ${newRoles.map((r) => r.name).join(', ') || 'no Resonators'} and ${
    newWeapons.map((w) => w.name).join(', ') || 'no weapons'
  }`,
)
