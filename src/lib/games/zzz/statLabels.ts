import { formatNumber } from 'lib/games/shared/format'
import { CORE_SKILL_NAMES } from 'lib/games/zzz/data/agentLevels'
import type {
  Condition,
  Specialty,
} from 'lib/games/zzz/data/dataTypes'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'

// Labels shared by the stats panel and the disc optimizer

export const CONDITION_LABELS: Record<Condition, string> = {
  onField: 'Agent is on the field (combat)',
  inEtherVeil: 'Inside an Ether Veil',
  veilTriggered: 'Ether Veil just activated',
  freezeOrShatter: 'A squad member applied Freeze or triggered Shatter',
  assault: 'A squad member triggered Assault',
  burning: 'The enemy is Burning',
  shocked: 'The enemy is Shocked',
  corruption: 'A squad member\'s Corruption deals damage',
  mateExSpecial: 'Another squad member used an EX Special Attack',
  squadAbility: 'The squad meets the agent\'s Additional Ability',
  aftershockOrDash: 'Aftershock or Dash Attack hits of the agent\'s attribute',
  quickAssist: 'Entered the field by Quick Assist',
  anomalyCrit: 'A squad member\'s anomaly landed a CRIT',
}

export const CORE_SKILL_OPTIONS = CORE_SKILL_NAMES.map((label, i) => ({ value: String(i), label: `Core Skill ${label}` }))

export type StatRow = { key: keyof FinalStats, label: string, suffix?: string, only?: Specialty[], notFor?: Specialty[] }

export const STAT_ROWS: StatRow[] = [
  { key: 'hp', label: 'HP' },
  // Armorer agents' has Laceration DMG instead
  { key: 'atk', label: 'ATK', notFor: ['Armorer'] },
  { key: 'def', label: 'DEF' },
  { key: 'impact', label: 'Impact' },
  { key: 'critRate', label: 'CRIT Rate', suffix: '%' },
  { key: 'critDmg', label: 'CRIT DMG', suffix: '%' },
  { key: 'anomalyMastery', label: 'Anomaly Mastery' },
  { key: 'anomalyProficiency', label: 'Anomaly Proficiency' },
  { key: 'penRatio', label: 'PEN Ratio', suffix: '%', notFor: ['Rupture'] },
  { key: 'pen', label: 'PEN' },
  // Rupture agents use Adrenaline and Armorer agents Sharpness, which Energy Regen doesn't raise
  { key: 'energyRegen', label: 'Energy Regen', notFor: ['Rupture', 'Armorer'] },
  { key: 'elementDmg', label: 'Element DMG', suffix: '%' },
  { key: 'sheerForce', label: 'Sheer Force', only: ['Rupture'] },
]

// The rows an agent's stat screen has. In game, Sheer Force and Adrenaline take the place of PEN Ratio and Energy Regen for
// Rupture agents (the user's Yixuan, Oct 25 2026); Armorer agents have no ATK or Energy Regen (the user's Sunbringer and Claret, Dec 31 2026)
export function statRowsFor(specialty: Specialty): StatRow[] {
  return STAT_ROWS.filter((row) => (!row.only || row.only.includes(specialty)) && !row.notFor?.includes(specialty))
}

export function formatStat(row: StatRow, value: number): string {
  return formatNumber(value, row.suffix)
}
