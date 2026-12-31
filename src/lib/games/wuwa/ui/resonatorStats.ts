import { formatNumber } from 'lib/games/shared/format'
import type { StatListRow } from 'lib/games/shared/ui/Showcase'
import { statIcon } from 'lib/games/shared/ui/statIcons'
import { wantedStats } from 'lib/games/shared/wantedStats'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import type { toDisplayStats } from 'lib/games/wuwa/stats/computeStats'
import { wuwaEchoWeights } from 'lib/games/wuwa/stats/echoScore'
import {
  type CharacterState,
  type ElementDmgKey,
  statLabel,
} from 'lib/games/wuwa/types'

// A Resonator's overview screen as a showcase stat list (shared/ui/Showcase.tsx), for the Resonators page and the
// optimizer's build preview. shown: the stats as the screen rounds them (computeStats toDisplayStats).
// Coloured: the stats this Resonator wants (shared/wantedStats.ts)
export function wuwaStatRows(shown: ReturnType<typeof toDisplayStats>, character: CharacterState, element: ElementDmgKey | undefined): StatListRow[] {
  const weights = wuwaEchoWeights(character)
  const { parts } = wuwaMetadata(character.charId)
  const wanted = wantedStats(weights, parts)
  // Without recommended main stats, a crit damage dealer's 3-cost echoes are their element's
  if (element && Object.keys(parts).length === 0 && weights.critRate > 0) wanted.add(element)
  const rows: (StatListRow & { stat: string })[] = [
    { key: 'hp', stat: 'hpPct', icon: statIcon('hp'), label: 'HP', value: formatNumber(shown.hp) },
    { key: 'atk', stat: 'atkPct', icon: statIcon('atk'), label: 'ATK', value: formatNumber(shown.atk) },
    { key: 'def', stat: 'defPct', icon: statIcon('def'), label: 'DEF', value: formatNumber(shown.def) },
    { key: 'er', stat: 'energyRegen', icon: statIcon('energy'), label: 'Energy Regen', value: `${shown.energyRegen}%` },
    { key: 'cr', stat: 'critRate', icon: statIcon('critRate'), label: 'Crit Rate', value: `${shown.critRate}%` },
    { key: 'cd', stat: 'critDmg', icon: statIcon('critDmg'), label: 'Crit DMG', value: `${shown.critDmg}%` },
    ...(element ? [{ key: 'element', stat: element, icon: statIcon('elementDmg'), label: statLabel(element), value: `${shown.elementDmg}%` }] : []),
    { key: 'skill', stat: 'skillDmg', icon: statIcon('dmgBonus'), label: 'Resonance Skill DMG', value: `${shown.skillDmg}%` },
    { key: 'lib', stat: 'libDmg', icon: statIcon('dmgBonus'), label: 'Liberation DMG', value: `${shown.libDmg}%` },
    { key: 'basic', stat: 'basicDmg', icon: statIcon('dmgBonus'), label: 'Basic Attack DMG', value: `${shown.basicDmg}%` },
    ...(shown.healingBonus > 0 ? [{ key: 'heal', stat: 'healingBonus', icon: statIcon('heal'), label: 'Healing Bonus', value: `${shown.healingBonus}%` }] : []),
  ]
  return rows.map(({ stat, ...row }) => ({ ...row, highlight: wanted.has(stat) }))
}
