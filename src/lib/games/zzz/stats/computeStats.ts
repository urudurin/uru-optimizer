import {
  roundDown,
  roundUp,
} from 'lib/games/shared/format'
import { abilityMet } from 'lib/games/zzz/data/additionalAbilities'
import type {
  ActiveConditions,
  AgentData,
  Condition,
  StatEffect,
  WEngineData,
} from 'lib/games/zzz/data/dataTypes'
import { SETS } from 'lib/games/zzz/data/sets'
import {
  ANOMALY_CRITS,
  VEIL_OPENERS,
} from 'lib/games/zzz/data/triggers'
import {
  getSubstatValue,
  mainStatCounts,
} from 'lib/games/zzz/discStats'
import {
  type Disc,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'

// Computes the numbers shown on the in-game agent stat screen, nothing about damage.
// Disc stat kinds: HP/ATK/DEF/PEN/Anomaly Proficiency are flat, HP%/ATK%/DEF%/Impact/Anomaly Mastery/Energy Regen
// are percent bonuses on the base value, CRIT Rate/CRIT DMG/PEN Ratio/Element DMG are added as points.

export type FinalStats = {
  hp: number,
  atk: number,
  def: number,
  impact: number,
  anomalyMastery: number,
  anomalyProficiency: number,
  critRate: number,
  critDmg: number,
  penRatio: number,
  pen: number,
  energyRegen: number,
  // DMG bonus for the agent's own element from stats and set effects
  elementDmg: number,
  // Rupture agents only, 0 for everyone else
  sheerForce: number,
}

export type Contribution = {
  source: string,
  stat: ZzzStatsValues,
  value: number,
  condition?: Condition,
}

export type ComputeInput = {
  agent: AgentData,
  // Optional: an agent can be looked at before a W-Engine is picked
  wEngine?: WEngineData,
  wEngineRefinement: number,
  coreSkillLevel: number,
  discs: Disc[],
  conditions: ActiveConditions,
  // Stat points to add on top, e.g. one more substat roll for the build analysis
  extraStats?: Partial<Record<ZzzStatsValues, number>>,
  // What teammates give this agent (team/teamBuffs.ts), counted whatever the conditions
  teamEffects?: StatEffect[],
}

export type ComputeResult = {
  stats: FinalStats,
  contributions: Contribution[],
  // Anything that stopped the result from being complete, never silently ignored
  warnings: string[],
}

export function defaultConditions(): ActiveConditions {
  return { ...statScreenConditions(), onField: true, squadAbility: true }
}

// The first agent's Additional Ability with the rest as their squad; squadmates whose data isn't loaded don't say either way
export function squadAbilityMet(squad: { id: string, element?: string, specialty?: string }[]): boolean {
  const known = squad.slice(1).flatMap(({ id, element, specialty }) => (element && specialty ? [{ id, element, specialty }] : []))
  return known.length === 0 || abilityMet(squad[0].id, known)
}

// What rotation damage counts until the user changes it: the agent on the field, the Ether Veil when someone in the squad
// raises one, and each attribute's Anomaly only with an agent of that attribute (Freeze or Shatter with an Ice agent, Assault
// with a Physical one). The first agent's Additional Ability only with a squad that meets it, or without one picked. aftershockOrDash goes by the agent's rotation (optimizer/damageSetup.ts). Quick Assist stays off (Astral Voice's wearer rarely enters by one)
export function fightingConditions(squad: { id: string, element?: string, specialty?: string }[]): ActiveConditions {
  const veil = squad.some((member) => VEIL_OPENERS.agents.includes(member.id))
  const has = (element: string) => squad.some((member) => member.element === element)
  return {
    ...defaultConditions(),
    inEtherVeil: veil,
    veilTriggered: veil,
    freezeOrShatter: has('Ice'),
    assault: has('Physical'),
    burning: has('Fire'),
    shocked: has('Electric'),
    corruption: has('Ether'),
    mateExSpecial: squad.length > 1,
    squadAbility: squadAbilityMet(squad),
    anomalyCrit: squad.some((member) => ANOMALY_CRITS.includes(member.id)),
  }
}

// What the in-game agent stat screen shows: out of combat, so nothing that needs the agent on the field or an Ether Veil applies
export function statScreenConditions(): ActiveConditions {
  return {
    onField: false,
    inEtherVeil: false,
    veilTriggered: false,
    freezeOrShatter: false,
    assault: false,
    burning: false,
    shocked: false,
    corruption: false,
    mateExSpecial: false,
    squadAbility: false,
    aftershockOrDash: false,
    quickAssist: false,
    anomalyCrit: false,
  }
}

// Rounds the way the stat screen shows values: HP up, the rest down. With base HP rounded down first (data/agentLevels.ts) that
// gives the HP of all 16 stat screens the user sent (Jan 1 2027)
export function toDisplayStats(stats: FinalStats): FinalStats {
  return {
    hp: roundUp(stats.hp),
    atk: roundDown(stats.atk),
    def: roundDown(stats.def),
    impact: roundDown(stats.impact),
    anomalyMastery: roundDown(stats.anomalyMastery),
    anomalyProficiency: roundDown(stats.anomalyProficiency),
    // To the nearest: everything that adds CRIT Rate has one decimal but Sunbringer's conversion, and the game shows her 131.06% as 131.1%
    critRate: Math.round(stats.critRate * 10) / 10,
    critDmg: roundDown(stats.critDmg, 1),
    penRatio: roundDown(stats.penRatio, 1),
    pen: roundDown(stats.pen),
    energyRegen: roundDown(stats.energyRegen, 2),
    elementDmg: roundDown(stats.elementDmg, 1),
    sheerForce: roundDown(stats.sheerForce),
  }
}

export function effectApplies(effect: StatEffect, agent: AgentData, conditions: ActiveConditions): boolean {
  if (effect.when && !conditions[effect.when]) return false
  if (effect.specialty && effect.specialty !== agent.specialty) return false
  if (effect.element && effect.element !== agent.element) return false
  if (effect.needs && !effect.needs.agents.includes(agent.id)) return false
  return true
}

// The conditions that change one of these effects for the agent, for the pages' switches
export function conditionsUsed(agent: AgentData, effects: StatEffect[]): Condition[] {
  const allMet = Object.fromEntries(Object.keys(statScreenConditions()).map((key) => [key, true])) as ActiveConditions
  const used = new Set(effects.flatMap((effect) => (effect.when && effectApplies(effect, agent, allMet) ? [effect.when] : [])))
  return (Object.keys(allMet) as Condition[]).filter((condition) => used.has(condition))
}

// What the agent's Core Skill, W-Engine and sets can give. sets: with how many pieces
export function gearEffects(
  { agent, wEngine, wEngineRefinement, coreSkillLevel }: Pick<ComputeInput, 'agent' | 'wEngine' | 'wEngineRefinement' | 'coreSkillLevel'>,
  sets: { id: string, count: number }[],
): StatEffect[] {
  return [
    ...(agent.coreEffects[coreSkillLevel] ?? []),
    ...(wEngine?.passive(wEngineRefinement) ?? []),
    ...sets.flatMap(({ id, count }) => [...(count >= 2 ? SETS[id]?.twoPiece ?? [] : []), ...(count >= 4 ? SETS[id]?.fourPiece ?? [] : [])]),
  ]
}

export function computeStats(input: ComputeInput): ComputeResult {
  const { agent, wEngine, discs } = input
  const contributions: Contribution[] = []
  const warnings: string[] = []

  // Effects that need a final stat to reach a value wait until the other stats are known
  const thresholdEffects: StatEffect[] = []
  const addEffects = (effects: StatEffect[]) => {
    for (const effect of effects) {
      if (!effectApplies(effect, agent, input.conditions)) continue
      if (isThreshold(effect)) {
        thresholdEffects.push(effect)
        continue
      }
      contributions.push({ source: effect.source, stat: effect.stat, value: effect.value, condition: effect.when })
    }
  }

  // Disc main stats and substats
  for (const disc of discs) {
    if (mainStatCounts(disc, agent)) contributions.push({ source: `Disc ${disc.slot} main stat`, stat: disc.main.stat, value: disc.main.value })
    for (const substat of disc.substats) {
      const value = getSubstatValue(disc.rarity, substat.stat, substat.rolls)
      if (value === undefined) {
        warnings.push(`Disc ${disc.slot}: no roll value known for ${disc.rarity}-rank ${substat.stat}, substat left out`)
        continue
      }
      contributions.push({ source: `Disc ${disc.slot} substat`, stat: substat.stat, value })
    }
  }

  for (const [stat, value] of Object.entries(input.extraStats ?? {}) as [ZzzStatsValues, number][]) {
    contributions.push({ source: 'Extra substat roll', stat, value })
  }

  addEffects(input.teamEffects ?? [])

  // Set bonuses: a 4-piece also has its 2-piece, and 2-pieces from different sets stack
  const pieceCount = new Map<string, { name: string, count: number }>()
  for (const disc of discs) {
    const entry = pieceCount.get(disc.setId)
    if (entry) entry.count++
    else pieceCount.set(disc.setId, { name: disc.setName, count: 1 })
  }
  for (const [setId, { name, count }] of pieceCount) {
    if (count < 2) continue
    const set = SETS[setId]
    if (!set) {
      warnings.push(`No set data for "${name}", its bonuses are left out`)
      continue
    }
    addEffects(set.twoPiece)
    if (count >= 4) {
      addEffects(set.fourPiece)
      if (!set.fourPieceModeled) warnings.push(`${set.name} 4-piece effects aren't modeled yet`)
    }
  }

  // W-Engine
  if (wEngine) {
    contributions.push({ source: `${wEngine.name} advanced stat`, stat: wEngine.subStat.stat, value: wEngine.subStat.value })
    addEffects(wEngine.passive(input.wEngineRefinement))
  }

  // Core Skill
  const coreEffects = agent.coreEffects[input.coreSkillLevel]
  if (coreEffects) addEffects(coreEffects)
  else warnings.push(`No Core Skill data for level ${input.coreSkillLevel}`)

  const totals = emptyTotals()
  for (const c of contributions) totals[STAT_INDEX.get(c.stat)!] += c.value
  const before = finalizeStats(agent, wEngine, totals)
  const reached = metThresholds(before, thresholdEffects)
  for (const effect of reached) {
    contributions.push({ source: effect.source, stat: effect.stat, value: effect.value, condition: effect.when })
    totals[STAT_INDEX.get(effect.stat)!] += effect.value
  }

  return { stats: reached.length > 0 ? finalizeStats(agent, wEngine, totals) : before, contributions, warnings }
}

// The threshold effects (minStat) whose stat reaches its value, and fromStat effects with their value worked out. Checked against the stats without any of them, so the
// order they're listed in never matters
export function metThresholds(stats: FinalStats, effects: StatEffect[]): StatEffect[] {
  return effects.flatMap((effect) => {
    if (effect.minStat && stats[effect.minStat.stat] < effect.minStat.atLeast) return []
    const from = effect.fromStat
    if (!from) return effect.minStat ? [effect] : []
    return [{ ...effect, value: Math.min(from.max, effect.value + from.per * Math.max(0, stats[from.stat] - from.above)) }]
  })
}

// Effects that wait for the other stats: a minimum (minStat) or a value from a final stat (fromStat)
export function isThreshold(effect: StatEffect): boolean {
  return effect.minStat !== undefined || effect.fromStat !== undefined
}

// Summed bonus points per stat before they are applied to the base stats, indexed by STAT_INDEX.
// A typed array rather than an object because the disc optimizer fills one for every combination it tries
export type StatTotals = Float64Array

export const ALL_STATS: ZzzStatsValues[] = Object.values(ZzzStats)
export const STAT_INDEX = new Map(ALL_STATS.map((stat, i) => [stat, i]))

const I = Object.fromEntries(Object.keys(ZzzStats).map((key, i) => [key, i])) as Record<keyof typeof ZzzStats, number>

export function emptyTotals(): StatTotals {
  return new Float64Array(ALL_STATS.length)
}

// The one place that turns bonus totals into final stats, shared by the calculator and the disc optimizer
export function finalizeStats(agent: AgentData, wEngine: WEngineData | undefined, totals: StatTotals): FinalStats {
  const base = agent.base
  const hp = base.hp * (1 + totals[I.HP_P] / 100) + totals[I.HP]
  const atk = (base.atk + (wEngine?.baseAtk ?? 0)) * (1 + totals[I.ATK_P] / 100) + totals[I.ATK]
  // Each part is rounded down, without that a Yixuan screenshot comes out one point high
  const sheerForce = agent.sheerForce
    ? Math.floor(atk * agent.sheerForce.fromAtk) + Math.floor(hp * agent.sheerForce.fromHp) + totals[I.SHEER_FORCE_FLAT]
    : 0

  const critDmg = base.critDmg + totals[I.CRIT_DMG]
  return {
    hp,
    atk,
    // A W-Engine's base DEF counts like base ATK (genshin-optimizer wengine/util.ts)
    def: (base.def + (wEngine?.baseDef ?? 0)) * (1 + totals[I.DEF_P] / 100) + totals[I.DEF],
    impact: base.impact * (1 + totals[I.IMPACT] / 100) + totals[I.IMPACT_FLAT],
    anomalyMastery: base.anomalyMastery * (1 + totals[I.ANOMALY_MASTERY] / 100) + totals[I.ANOMALY_MASTERY_FLAT],
    anomalyProficiency: base.anomalyProficiency + totals[I.ANOMALY_PROFICIENCY],
    critRate: base.critRate + totals[I.CRIT_RATE] + (agent.critRateFromCritDmg ?? 0) * critDmg,
    critDmg,
    penRatio: base.penRatio + totals[I.PEN_RATIO],
    pen: totals[I.PEN],
    energyRegen: base.energyRegen * (1 + totals[I.ENERGY_REGEN] / 100),
    elementDmg: totals[I.ELEMENT_DMG],
    sheerForce,
  }
}
