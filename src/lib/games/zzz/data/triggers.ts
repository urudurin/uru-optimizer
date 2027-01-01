import type { SquadAgent } from 'lib/games/zzz/data/additionalAbilities'

// Who can set off a W-Engine effect that not every agent of its specialty can, from the kits' in-game texts (genshin-optimizer's
// English locale files, MIT, Copyright (c) 2020 frzyc; read Jan 1 2027). An effect with `needs` counts only for these. A new
// agent goes on every list their kit fits

// label: how the page names them, after "Only for"
export type Trigger = { agents: string[], label: string }

// Agents whose kit has Aftershocks: the keys of damage/damage.ts AFTERSHOCK_HITS (tested)
export const AFTERSHOCKS: Trigger = {
  agents: ['1301', '1351', '1361', '1381', '1391', '1411', '1451', '1661'],
  label: 'agents with Aftershocks',
}

// Agents who raise an Ether Veil: Aria, Cissia, Lucia, Nangong Yu, Sunna, Ye Shunguang, Yidhari, Zhao
export const VEIL_OPENERS: Trigger = {
  agents: ['1501', '1521', '1451', '1511', '1491', '1431', '1051', '1341'],
  label: 'agents who raise an Ether Veil',
}

// Rupture agents who spend their own HP, each down to 50% or lower: Yidhari, Manato, Banyue, Starlight - Billy
export const SPENDS_HP: Trigger = { agents: ['1051', '1441', '1471', '1531'], label: 'agents who spend their own HP' }

// Defense agents whose kit shields: Caesar, Ben, Seth, Robin
export const SHIELDS: Trigger = { agents: ['1071', '1121', '1271', '1661'], label: 'agents who give a Shield' }

// Squadmates who bring attribute anomalies of their own for a Disorder: Anomaly agents and Nangong Yu
export const bringsAnomalies = (mate: SquadAgent) => mate.specialty === 'Anomaly' || mate.id === '1511'

export const REFRINGE: Trigger = { agents: ['1581'], label: 'Remielle, who triggers Refringe' }

// Agents whose kit lets anomalies CRIT at Mindscape 0: Jane and Phoenix. Aria's Mindscape 1 does too, which isn't counted here
export const ANOMALY_CRITS = ['1261', '1641']
