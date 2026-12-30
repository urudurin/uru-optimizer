import type {
  AgentData,
  StatEffect,
} from 'lib/games/zzz/data/dataTypes'
import { ZzzStats } from 'lib/games/zzz/types'

// What a damage dealer usually gets from a squad (Dec 30 2026, our own round numbers, unverified): the same buffs the set
// lists were measured with (data/presets.ts DAMAGE_SETS). A DPS score without a picked squad counts them, since bonuses a
// squad already gives make more of the same worth less. Anomalies don't CRIT, and Sharp damage uses neither ATK nor CRIT DMG
const DMG_BONUS = 40
const ATK = 1000
const CRIT_DMG = 30

const DAMAGE_SPECIALTIES = new Set(['Attack', 'Anomaly', 'Rupture', 'Armorer'])

export function typicalSquadEffects(agent: Pick<AgentData, 'specialty'>): StatEffect[] {
  if (!DAMAGE_SPECIALTIES.has(agent.specialty)) return []
  const effect = (stat: StatEffect['stat'], value: number): StatEffect => ({ stat, value, source: 'Typical squad buffs', confidence: 'unverified' })
  return [
    effect(ZzzStats.ELEMENT_DMG, DMG_BONUS),
    ...(agent.specialty === 'Armorer' ? [] : [effect(ZzzStats.ATK, ATK)]),
    ...(agent.specialty === 'Attack' || agent.specialty === 'Rupture' ? [effect(ZzzStats.CRIT_DMG, CRIT_DMG)] : []),
  ]
}

// "DMG +40%, ATK +1,000 and CRIT DMG +30%"; undefined for agents without them
export function typicalSquadText(agent: Pick<AgentData, 'specialty'>): string | undefined {
  const parts = typicalSquadEffects(agent).map(({ stat, value }) =>
    stat === ZzzStats.ELEMENT_DMG ? `DMG +${value}%` : stat === ZzzStats.ATK ? `ATK +${value.toLocaleString('en-US')}` : `CRIT DMG +${value}%`
  )
  if (parts.length < 2) return parts[0]
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}
