import type { Specialty } from 'lib/games/zzz/data/dataTypes'
import { FACTIONS } from 'lib/games/zzz/data/factions'

// The squad each agent's Additional Ability needs: "When another character in your squad is a ... character, or shares the same Attribute
// or Faction", from the in-game texts (genshin-optimizer's English locale files and pingwinekZ/zenless-optimizer-0delay, both MIT; the
// user's screenshots for Sunbringer; read Jan 1 2027). An agent's own effects that come from it (ZzzCombatEffect.byAbility) start on only
// with one of these squadmates, and the squad buffs that do (team/buffs.ts) need one. A new agent goes here

// Who a squad condition looks at
export type SquadAgent = { id: string, element: string, specialty: string }

// Any one of these is enough. element is the agent's own, faction means sharing theirs
type AbilityNeed = { specialties?: Specialty[], element?: string, faction?: true, defensiveAssist?: true }

// Agents with an Evasive Assist instead of a Defensive one: Billy, Grace, Rina, Zhu Yuan, Astra Yao, Pulchra
const EVASIVE_ASSIST = ['1081', '1181', '1211', '1241', '1311', '1351']

export const ADDITIONAL_ABILITIES: Record<string, AbilityNeed> = {
  '1011': { element: 'Electric', faction: true }, // Anby
  '1021': { specialties: ['Support'], element: 'Physical', faction: true }, // Nekomata
  '1031': { element: 'Ether', faction: true }, // Nicole
  '1041': { element: 'Fire', faction: true }, // Soldier 11
  '1051': { specialties: ['Stun', 'Support'] }, // Yidhari
  '1061': { element: 'Physical', faction: true }, // Corin
  '1071': { defensiveAssist: true, faction: true }, // Caesar
  '1081': { element: 'Physical', faction: true }, // Billy
  '1091': { specialties: ['Support', 'Anomaly'], faction: true }, // Miyabi
  '1101': { specialties: ['Rupture', 'Armorer'], element: 'Fire', faction: true }, // Koleda
  '1111': { element: 'Electric', faction: true }, // Anton
  '1121': { element: 'Fire', faction: true }, // Ben
  '1131': { element: 'Ice', faction: true }, // Soukaku
  '1141': { specialties: ['Anomaly'], element: 'Ice', faction: true }, // Lycaon
  '1151': { specialties: ['Rupture'], element: 'Fire', faction: true }, // Lucy
  '1161': { specialties: ['Attack'], faction: true }, // Lighter
  '1171': { specialties: ['Anomaly'], faction: true }, // Burnice
  '1181': { specialties: ['Anomaly'], element: 'Electric', faction: true }, // Grace
  '1191': { specialties: ['Stun'], element: 'Ice', faction: true }, // Ellen
  '1201': { specialties: ['Stun', 'Anomaly'] }, // Harumasa
  '1211': { element: 'Electric', faction: true }, // Rina
  '1221': { specialties: ['Anomaly'], element: 'Electric' }, // Yanagi
  '1241': { specialties: ['Support'], faction: true }, // Zhu Yuan
  '1251': { specialties: ['Attack'], faction: true }, // Qingyi
  '1261': { specialties: ['Anomaly'], faction: true }, // Jane
  '1271': { element: 'Electric', faction: true }, // Seth
  '1281': { specialties: ['Anomaly'], element: 'Physical', faction: true }, // Piper
  '1291': { specialties: ['Stun'], element: 'Ice' }, // Hugo
  '1301': { specialties: ['Stun', 'Support'] }, // Orphie & Magus
  '1311': { specialties: ['Attack', 'Anomaly', 'Rupture'] }, // Astra Yao
  '1321': { specialties: ['Stun', 'Support'] }, // Evelyn
  '1331': { specialties: ['Anomaly'], element: 'Ether' }, // Vivian
  '1341': { specialties: ['Attack', 'Anomaly', 'Support'] }, // Zhao
  '1351': { specialties: ['Attack', 'Rupture'], faction: true }, // Pulchra
  '1361': { specialties: ['Attack'], element: 'Electric' }, // Trigger
  '1371': { specialties: ['Stun', 'Support', 'Defense'] }, // Yixuan
  '1381': { specialties: ['Stun', 'Support'] }, // Soldier 0 - Anby
  '1391': { specialties: ['Attack', 'Rupture'] }, // Ju Fufu
  '1401': { specialties: ['Anomaly', 'Support'] }, // Alice
  '1411': { specialties: ['Anomaly'], faction: true }, // Yuzuha
  '1421': { specialties: ['Rupture'], faction: true }, // Pan Yinhu
  '1431': { specialties: ['Support', 'Defense'] }, // Ye Shunguang
  '1441': { specialties: ['Support', 'Stun'] }, // Manato
  '1451': { specialties: ['Rupture', 'Stun'] }, // Lucia
  '1461': { specialties: ['Attack'] }, // Seed
  '1471': { specialties: ['Support', 'Stun'] }, // Banyue
  '1481': { specialties: ['Attack', 'Rupture'] }, // Dialyn
  '1491': { specialties: ['Attack'], faction: true }, // Sunna
  '1501': { specialties: ['Stun', 'Support', 'Anomaly'], faction: true }, // Aria
  '1511': { specialties: ['Anomaly'], faction: true }, // Nangong Yu
  '1521': { specialties: ['Stun'], element: 'Electric' }, // Cissia
  '1531': { specialties: ['Stun', 'Defense', 'Support'] }, // Starlight - Billy
  '1541': { specialties: ['Anomaly', 'Support'] }, // Promeia
  '1551': { specialties: ['Stun', 'Support'] }, // Pyrois
  '1561': { specialties: ['Anomaly'], element: 'Wind' }, // Velina
  '1571': { specialties: ['Attack', 'Rupture'], faction: true }, // Norma
  '1581': { specialties: ['Anomaly'], faction: true }, // Remielle
  '1591': { specialties: ['Support', 'Stun'] }, // Sigrid
  '1601': { specialties: ['Stun', 'Defense', 'Armorer'] }, // Sunbringer
  '1611': { specialties: ['Stun', 'Armorer'], element: 'Electric' }, // Claret
  '1621': { specialties: ['Attack', 'Rupture', 'Armorer'] }, // Roxy
  '1631': { specialties: ['Support', 'Stun'], faction: true }, // Severian
  '1641': { specialties: ['Anomaly'], faction: true }, // Phoenix
  '1651': { specialties: ['Support', 'Anomaly'] }, // Kafka
  '1661': { specialties: ['Armorer', 'Stun'] }, // Robin
}

// Whether a squadmate meets the agent's Additional Ability
export function abilityMet(agentId: string, squadmates: SquadAgent[]): boolean {
  const need = ADDITIONAL_ABILITIES[agentId]
  if (!need) return true
  return squadmates.some((mate) =>
    mate.id !== agentId && (
      need.specialties?.some((specialty) => specialty === mate.specialty)
      || need.element === mate.element
      || (need.faction && FACTIONS[mate.id] !== undefined && FACTIONS[mate.id] === FACTIONS[agentId])
      || (need.defensiveAssist && !EVASIVE_ASSIST.includes(mate.id))
    )
  )
}
