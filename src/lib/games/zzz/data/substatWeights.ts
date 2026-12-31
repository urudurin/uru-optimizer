import type {
  AgentData,
  Specialty,
} from 'lib/games/zzz/data/dataTypes'
import {
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'

// How much each disc substat is worth to each agent, against the best one at 1: one fixed list per agent, like the
// weights behind Fribbels' HSR relic scores. A W-Engine, Mindscape, squad or disc set never changes them, only the user's
// own weights do (shared/scoreWeights.ts). Our own numbers, rounded, checked Dec 31 2026 against a published weight table
// and our own damage calculation (DATA-SOURCES.md). The order presets advise (data/presets.ts substatPriority) is
// separate: it also says what a squadmate's standard discs roll (team/standardSquad.ts)

type Weights = Partial<Record<ZzzStatsValues, number>>

const { CRIT_RATE, CRIT_DMG, ATK_P, HP_P, DEF_P, PEN, ANOMALY_PROFICIENCY } = ZzzStats

const CRIT_ATK: Weights = { [CRIT_RATE]: 1, [CRIT_DMG]: 1, [ATK_P]: 0.75, [PEN]: 0.3 }
const ATK_SUPPORT: Weights = { [ATK_P]: 1 }
const HP_SUPPORT: Weights = { [HP_P]: 1 }

const BY_SPECIALTY: Record<Specialty, Weights> = {
  Attack: CRIT_ATK,
  // CRIT Rate first: King of the Summit gives the squad twice as much from 50%
  Stun: { ...CRIT_ATK, [CRIT_DMG]: 0.5 },
  // No CRIT: only Miyabi among them wants it (the user)
  Anomaly: { [ANOMALY_PROFICIENCY]: 1, [ATK_P]: 0.75, [PEN]: 0.3 },
  Support: { [ATK_P]: 1, [ANOMALY_PROFICIENCY]: 0.6, [PEN]: 0.25 },
  Defense: { [DEF_P]: 1, [CRIT_RATE]: 0.6, [CRIT_DMG]: 0.4 },
  // Sheer DMG ignores DEF, so PEN does nothing; Sheer Force also grows with ATK
  Rupture: { [CRIT_RATE]: 1, [CRIT_DMG]: 1, [HP_P]: 0.5, [ATK_P]: 0.25 },
  Armorer: { [CRIT_RATE]: 1, [DEF_P]: 1, [CRIT_DMG]: 0.75, [PEN]: 0.3 },
}

const BY_AGENT: Record<string, Weights> = {
  // Miyabi
  '1091': { ...CRIT_ATK, [ANOMALY_PROFICIENCY]: 0.3 },
  // Caesar: her shield grows with Impact, which no substat gives, so what her own hits use
  '1071': { ...CRIT_ATK, [CRIT_DMG]: 0.5, [ATK_P]: 1 },
  // Ben: both CRIT stats are worth about the same to his hits
  '1121': { [DEF_P]: 1, [CRIT_RATE]: 0.6, [CRIT_DMG]: 0.6 },
  // Nicole: her squad buffs are fixed. Yuzuha: she triggers the most anomalies of the Supports
  '1031': { [ATK_P]: 1, [ANOMALY_PROFICIENCY]: 1, [PEN]: 0.25 },
  '1411': { [ATK_P]: 1, [ANOMALY_PROFICIENCY]: 1, [PEN]: 0.25 },
  // Trigger, Dialyn, Roxy: their W-Engines and kits bring CRIT Rate, so CRIT DMG is worth more to them
  '1361': { ...CRIT_ATK, [CRIT_DMG]: 0.75 },
  '1481': { ...CRIT_ATK, [CRIT_DMG]: 0.75 },
  '1621': { ...CRIT_ATK, [CRIT_DMG]: 0.75 },
  // Ju Fufu: she gives the squad CRIT DMG for her ATK from 2,800 to 3,400
  '1391': { [ATK_P]: 1, [CRIT_RATE]: 0.75, [CRIT_DMG]: 0.5, [PEN]: 0.3 },
  // Nangong Yu: most of her own damage is Vibrato Abloom and Polarity Disorder, without CRIT
  '1511': { [ANOMALY_PROFICIENCY]: 1, [ATK_P]: 1, [PEN]: 0.3, [CRIT_RATE]: 0.25, [CRIT_DMG]: 0.25 },
  // Remielle: Luminize takes nothing from her PEN
  '1581': { [ANOMALY_PROFICIENCY]: 1, [ATK_P]: 0.75 },
  // Sigrid: her kit gives CRIT Rate
  '1591': { ...CRIT_ATK, [CRIT_RATE]: 0.6 },
  // Seth, Pan Yinhu, Sunna: what they give the squad grows with ATK
  '1271': ATK_SUPPORT,
  '1421': ATK_SUPPORT,
  '1491': ATK_SUPPORT,
  // Zhao, Lucia, Robin: with HP
  '1341': HP_SUPPORT,
  '1451': HP_SUPPORT,
  '1661': HP_SUPPORT,
}

// A flat stat is worth 0.4 of its % version, as Fribbels has it
const FLAT_SHARE = 0.4
const FLAT: [ZzzStatsValues, ZzzStatsValues][] = [[ATK_P, ZzzStats.ATK], [HP_P, ZzzStats.HP], [DEF_P, ZzzStats.DEF]]

export function substatWeights(agent: Pick<AgentData, 'id' | 'specialty'>): Record<string, number> {
  // Specialties newer than this list start from the Attack one
  const weights: Weights = { ...(BY_AGENT[agent.id] ?? BY_SPECIALTY[agent.specialty] ?? CRIT_ATK) }
  for (const [percent, flat] of FLAT) {
    const weight = weights[percent]
    if (weight) weights[flat] = Math.round(weight * FLAT_SHARE * 100) / 100
  }
  return weights as Record<string, number>
}
