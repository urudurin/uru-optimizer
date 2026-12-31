// Extracts every ZZZ agent's Daze multipliers from the same genshin-optimizer data as extractSkills.mjs, and writes
// src/lib/games/zzz/data/generated/daze.json for the stun buildup on the Rotation card (zzz/damage/daze.ts).
//
// Source: https://github.com/frzyc/genshin-optimizer, libs/zzz/stats/src/allStat_gen.json (MIT license,
// Copyright (c) 2020 frzyc). Download it yourself, then run:
//   node src/scripts/zzz/extractDaze.mjs <path to allStat_gen.json> [<path to one agent's JSON> ...]
// One agent's JSON (libs/zzz/dm's Character files) is for agents who aren't in allStat_gen.json yet.
//
// Each skill keeps its hits in order, like skills.json, as [multiplier at level 1, growth per level], in percent of
// Impact. Personal, non-commercial use, see src/lib/games/DATA-SOURCES.md.

import {
  readFileSync,
  writeFileSync,
} from 'node:fs'

const inputs = process.argv.slice(2)
if (inputs.length === 0) {
  console.error('Usage: node src/scripts/zzz/extractDaze.mjs <path to allStat_gen.json> [<agent JSON> ...]')
  process.exit(1)
}
const round = (value) => Math.round(value * 100000) / 1000

const agents = {}
for (const input of inputs) {
  const data = JSON.parse(readFileSync(input, 'utf8'))
  for (const character of data.char ? Object.values(data.char) : [data]) {
    const skills = {}
    for (const entries of Object.values(character.skillParams ?? {})) {
      for (const [name, hits] of Object.entries(entries)) {
        if (!hits.some((hit) => hit.DamagePercentage && hit.StunRatio)) continue
        // "Darkness's" lost its apostrophe there
        skills[name.replace('sss', 'ss')] = hits.map((hit) => [round(hit.StunRatio ?? 0), round(hit.StunRatioGrowth ?? 0)])
      }
    }
    agents[String(character.id)] = skills
  }
}

const output = {
  provenance: {
    source: 'https://github.com/frzyc/genshin-optimizer/blob/master/libs/zzz/stats/src/allStat_gen.json, and pull request 3366 for 1601, 1651 and 1661',
    license: 'MIT, Copyright (c) 2020 frzyc',
    extractedBy: 'src/scripts/zzz/extractDaze.mjs',
    extractedOn: new Date().toISOString().slice(0, 10),
    note: 'Skill hits as [percent of Impact at level 1, growth per level]. Personal, non-commercial use.',
  },
  agents,
}
writeFileSync('src/lib/games/zzz/data/generated/daze.json', `${JSON.stringify(output)}\n`)
console.log(`Wrote ${Object.keys(agents).length} agents`)
