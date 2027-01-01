import { formatNumber } from 'lib/games/shared/format'
import type { StatListRow } from 'lib/games/shared/ui/Showcase'
import {
  statIcon,
  type StatIconKind,
} from 'lib/games/shared/ui/statIcons'
import { wantedStats } from 'lib/games/shared/wantedStats'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import {
  formatStat,
  statRowsFor,
} from 'lib/games/zzz/statLabels'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'
import { zzzDiscWeights } from 'lib/games/zzz/stats/discScore'
import {
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'

// An agent's stat screen as a showcase stat list (shared/ui/Showcase.tsx), for the Agents page and the optimizer's
// build preview

// The disc stat behind each row (Sheer Force has none: only Rupture agents show it, and they all want it)
const DISC_STATS: Partial<Record<keyof FinalStats, ZzzStatsValues>> = {
  hp: ZzzStats.HP_P,
  atk: ZzzStats.ATK_P,
  def: ZzzStats.DEF_P,
  impact: ZzzStats.IMPACT,
  anomalyMastery: ZzzStats.ANOMALY_MASTERY,
  anomalyProficiency: ZzzStats.ANOMALY_PROFICIENCY,
  critRate: ZzzStats.CRIT_RATE,
  critDmg: ZzzStats.CRIT_DMG,
  penRatio: ZzzStats.PEN_RATIO,
  pen: ZzzStats.PEN,
  energyRegen: ZzzStats.ENERGY_REGEN,
  elementDmg: ZzzStats.ELEMENT_DMG,
}

const STAT_ICON_KINDS: Record<keyof FinalStats, StatIconKind> = {
  hp: 'hp',
  atk: 'atk',
  def: 'def',
  impact: 'impact',
  anomalyMastery: 'mastery',
  anomalyProficiency: 'proficiency',
  critRate: 'critRate',
  critDmg: 'critDmg',
  penRatio: 'penRatio',
  pen: 'pen',
  energyRegen: 'energy',
  elementDmg: 'elementDmg',
  sheerForce: 'sheer',
}

// display: the stats as the screen shows them (computeStats toDisplayStats)
// Coloured: the stats this agent wants (shared/wantedStats.ts)
export function zzzStatRows(display: FinalStats, agent: AgentData): StatListRow[] {
  const wanted = wantedStats(zzzDiscWeights(agent), zzzMetadata(agent).parts)
  const rows: StatListRow[] = statRowsFor(agent.specialty)
    .map((row) => ({
      key: row.key,
      icon: statIcon(STAT_ICON_KINDS[row.key]),
      label: row.label,
      value: formatStat(row, display[row.key]),
      highlight: row.key === 'sheerForce' || wanted.has(DISC_STATS[row.key] ?? ''),
    }))
  // The same on every build, so not among the stats to rank or filter by
  const fixed: StatListRow[] = [
    ...(agent.lacerationDmg
      ? [{ key: 'lacerationDmg', icon: statIcon('critDmg'), label: 'Laceration DMG', value: formatNumber(agent.lacerationDmg, '%'), highlight: false }]
      : []),
    ...(agent.autoRefill
      ? [{
        key: 'autoRefill',
        icon: statIcon('energy'),
        label: agent.specialty === 'Rupture' ? 'Auto Adrenaline' : 'Auto Sharpness',
        value: formatNumber(agent.autoRefill),
        highlight: false,
      }]
      : []),
  ]
  return [...rows, ...fixed]
}
