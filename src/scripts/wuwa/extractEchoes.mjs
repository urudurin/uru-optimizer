// Adds echoes and Sonata sets the datamine has but src/lib/games/wuwa/data/generated/datamine.json doesn't yet (new
// releases), read straight from the community datamine Arikatsu/WutheringWaves_Data. The older entries came from the
// user's WuwaEchoScorer pipeline; this script checks each of them first and stops if any differs, so it only ever adds.
// Run by hand when the datamine updates, before extractEchoSkills.mjs:
//
//   node src/scripts/wuwa/extractEchoes.mjs <datamine folder> <branch>
//
// The datamine folder must hold these files, downloaded from
// https://raw.githubusercontent.com/Arikatsu/WutheringWaves_Data/<branch>/<path>:
//   BinData/phantom/phantomitem.json, BinData/phantom/phantomfettergroup.json, BinData/phantom/phantomfetter.json,
//   BinData/property/propertyindex.json, Textmaps/en/multi_text/MultiText.json
// Only data files are read, nothing is fetched or run. Personal, non-commercial use, see src/lib/games/DATA-SOURCES.md.
//
// Left out: "Phantom: ..." echoes (other looks of an echo we have) and trial copies (ItemId 602...).

import {
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

const [datamineDir, branch] = process.argv.slice(2)
if (!datamineDir || !branch) {
  console.error('Usage: node src/scripts/wuwa/extractEchoes.mjs <datamine folder> <branch>')
  process.exit(1)
}
const read = (path) => JSON.parse(readFileSync(join(datamineDir, path), 'utf8'))
const OUT = 'src/lib/games/wuwa/data/generated/datamine.json'
const data = JSON.parse(readFileSync(OUT, 'utf8'))

// phantomitem.json Rarity (the echo's class) -> cost
const COSTS = { 0: 1, 1: 3, 2: 4, 3: 4 }
const STATS = {
  GreenAtk: 'atkPct',
  GreenLifeMax: 'hpPct',
  EnergyEfficiency: 'energyRegen',
  HealChange: 'healingBonus',
  DamageChangeNormalSkill: 'skillDmg',
  DamageChangeElement1: 'glacioDmg',
  DamageChangeElement2: 'fusionDmg',
  DamageChangeElement3: 'electroDmg',
  DamageChangeElement4: 'aeroDmg',
  DamageChangeElement5: 'spectroDmg',
  DamageChangeElement6: 'havocDmg',
}
// Percents are stored x100 (1000 = 10%), or as a fraction when IsRatio (0.1 = 10%)
const percent = (value, ratio) => Math.round((ratio ? value * 100 : value / 100) * 1000) / 1000
const slug = (name) => name.toLowerCase().replace(/[‘’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const text = new Map(read('Textmaps/en/multi_text/MultiText.json').map((row) => [row.Id, row.Content]))
const property = new Map(read('BinData/property/propertyindex.json').map((p) => [p.Id, p.Key]))
const effects = new Map(read('BinData/phantom/phantomfetter.json').map((effect) => [effect.Id, effect]))
const problems = []

const setIds = new Map(Object.values(data.sets).map((set) => [set.name, set.id]))
const setOfGroup = new Map()
const newSets = []
for (const group of read('BinData/phantom/phantomfettergroup.json')) {
  const name = text.get(group.FetterGroupName)
  const tiers = group.FetterMap.map(({ Key, Value }) => ({ pieces: Key, props: effects.get(Value)?.AddProp ?? [] }))
  const fullPieces = Math.max(...tiers.map((tier) => tier.pieces))
  const bonuses = tiers.filter((tier) => tier.props.length > 0).map(({ pieces, props }) => ({
    pieces,
    stats: Object.fromEntries(props.map(({ Id, Value, IsRatio }) => [STATS[property.get(Id)] ?? `unknown ${property.get(Id)}`, percent(Value, IsRatio)])),
  }))
  const id = setIds.get(name) ?? slug(name)
  setOfGroup.set(group.Id, id)
  const set = { bonuses, fullPieces, id, name }
  const known = data.sets[id]
  if (known) {
    if (known.fullPieces !== fullPieces || JSON.stringify(known.bonuses) !== JSON.stringify(bonuses)) {
      problems.push(`set ${name}: ${JSON.stringify(known)} -> ${JSON.stringify(set)}`)
    }
  } else {
    data.sets[id] = set
    newSets.push(name)
  }
}

// Trial copies of echoes, some with other sets, and echoes named after a Resonator
const isTrial = (item) => Math.floor(item.ItemId / 100000) === 602
const echoIds = new Map(Object.values(data.echoes).map((echo) => [echo.name, echo.id]))
const echoes = new Map()
for (const item of read('BinData/phantom/phantomitem.json')) {
  const name = text.get(item.MonsterName)
  if (!name || isTrial(item) || (name.startsWith('Phantom: ') && !echoIds.has(name))) continue
  const echo = echoes.get(name) ?? { cost: COSTS[item.Rarity], id: echoIds.get(name) ?? slug(name), name, setIds: [] }
  for (const group of item.FetterGroup) if (!echo.setIds.includes(setOfGroup.get(group))) echo.setIds.push(setOfGroup.get(group))
  echoes.set(name, echo)
}
const newEchoes = []
for (const echo of echoes.values()) {
  const known = data.echoes[echo.id]
  if (!known) {
    data.echoes[echo.id] = echo
    newEchoes.push(echo.name)
  } else if (known.cost !== echo.cost || [...known.setIds].sort().join() !== [...echo.setIds].sort().join()) {
    problems.push(`echo ${echo.name}: ${known.cost} ${known.setIds.join()} -> ${echo.cost} ${echo.setIds.join()}`)
  }
}

if (problems.length > 0) {
  console.error(`Existing entries differ, nothing written:\n${problems.join('\n')}`)
  process.exit(1)
}
const sorted = (entries) => Object.fromEntries(Object.entries(entries).sort(([a], [b]) => (a < b ? -1 : 1)))
data.sets = sorted(data.sets)
data.echoes = sorted(data.echoes)
data.provenance.echoes =
  `Echoes and Sonata sets added after 3.7: BinData/phantom/phantomitem.json, phantomfettergroup.json and phantomfetter.json, branch ${branch}, by src/scripts/wuwa/extractEchoes.mjs on ${
    new Date().toISOString().slice(0, 10)
  }; every older entry matches`
writeFileSync(OUT, `${JSON.stringify(data, null, 2)}\n`)
console.log(`Added sets: ${newSets.join(', ') || 'none'}\nAdded echoes: ${newEchoes.join(', ') || 'none'}`)
