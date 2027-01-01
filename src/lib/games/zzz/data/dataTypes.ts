import type { Trigger } from 'lib/games/zzz/data/triggers'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'
import type { ZzzStatsValues } from 'lib/games/zzz/types'

export type Specialty = 'Attack' | 'Stun' | 'Anomaly' | 'Support' | 'Defense' | 'Rupture' | 'Armorer'

// Situations a conditional effect can depend on
export type Condition =
  | 'onField'
  | 'inEtherVeil'
  | 'veilTriggered'
  | 'freezeOrShatter'
  | 'assault'
  | 'burning'
  | 'shocked'
  | 'corruption'
  | 'mateExSpecial'
  | 'squadAbility'
  | 'aftershockOrDash'
  | 'quickAssist'
  | 'anomalyCrit'
export type ActiveConditions = Record<Condition, boolean>

// confirmed = matched against the in-game stat screen, sourced = from community data, unverified = single or older source
export type Confidence = 'confirmed' | 'sourced' | 'unverified'

export type StatEffect = {
  stat: ZzzStatsValues,
  value: number,
  // Omitted means the effect always applies
  when?: Condition,
  // Only applies to agents of this specialty
  specialty?: Specialty,
  // Only applies to agents of this element, used for element-specific DMG bonuses
  element?: string,
  // Only applies to the agents who can set it off
  needs?: Trigger,
  // Only applies when this final stat (before any effects like this one) reaches the value, e.g. 115 Anomaly Mastery
  minStat?: { stat: keyof FinalStats, atLeast: number },
  // Grows with a final stat (before effects like this one): value + per x (stat - above), at most max. Orphie's ATK
  // from Energy Regen above 1.6
  fromStat?: { stat: keyof FinalStats, above: number, per: number, max: number },
  source: string,
  confidence: Confidence,
}

export type AgentBaseStats = {
  hp: number,
  atk: number,
  def: number,
  impact: number,
  critRate: number,
  critDmg: number,
  anomalyMastery: number,
  anomalyProficiency: number,
  penRatio: number,
  energyRegen: number,
}

export type AgentData = {
  id: string,
  name: string,
  element: string,
  specialty: Specialty,
  // Base stats are for this level, with Core Skill bonuses to base stats included
  level: number,
  base: AgentBaseStats,
  // Rupture agents only: Sheer Force per point of final ATK and max HP, each part rounded down (matched Yixuan's stat screen)
  sheerForce?: { fromAtk: number, fromHp: number },
  // Armorer agents only: Laceration DMG in percent, before any bonus
  lacerationDmg?: number,
  // Sunbringer and Claret: CRIT Rate per point of CRIT DMG (Core Skill), on the stat screen too
  critRateFromCritDmg?: number,
  // Rupture and Armorer agents have no Energy: the Adrenaline or Sharpness they gain per second
  autoRefill?: number,
  // Core Skill effects by Core Skill level (0 = not enhanced, 1 = A ... 6 = F)
  coreEffects: Record<number, StatEffect[]>,
}

export type WEngineData = {
  id: string,
  name: string,
  rarity: 'S' | 'A' | 'B',
  specialty: Specialty,
  baseAtk: number,
  // Armorer W-Engines: their main stat is base DEF, and baseAtk is 0
  baseDef?: number,
  subStat: { stat: ZzzStatsValues, value: number },
  passive: (refinement: number) => StatEffect[],
}

export type SetData = {
  id: string,
  name: string,
  twoPiece: StatEffect[],
  fourPiece: StatEffect[],
  // False when the 4-piece has effects that this model doesn't represent yet
  fourPieceModeled: boolean,
}
