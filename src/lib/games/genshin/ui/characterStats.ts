import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import { genshinArtifactWeights } from 'lib/games/genshin/stats/artifactScore'
import {
  type Element,
  ELEMENT_DMG_STAT,
  formatStatValue,
  type GenshinCharacter,
  type GenshinStatKey,
  statLabel,
} from 'lib/games/genshin/types'
import type { StatListRow } from 'lib/games/shared/ui/Showcase'
import {
  statIcon,
  type StatIconKind,
} from 'lib/games/shared/ui/statIcons'
import { wantedStats } from 'lib/games/shared/wantedStats'

// A character's stat screen as a showcase stat list (shared/ui/Showcase.tsx), for the Characters page and the
// optimizer's build preview

const MAIN_STATS: GenshinStatKey[] = ['hp', 'atk', 'def', 'elementalMastery', 'critRate', 'critDmg', 'energyRecharge']
// HP, ATK and DEF are wanted when their % version is
const PERCENT: Partial<Record<GenshinStatKey, GenshinStatKey>> = { hp: 'hpPct', atk: 'atkPct', def: 'defPct' }

const STAT_ICON_KINDS: Partial<Record<GenshinStatKey, StatIconKind>> = {
  hp: 'hp',
  atk: 'atk',
  def: 'def',
  elementalMastery: 'mastery',
  critRate: 'critRate',
  critDmg: 'critDmg',
  energyRecharge: 'energy',
  healingBonus: 'heal',
  physicalDmg: 'dmgBonus',
  allDmg: 'dmgBonus',
}

// Element accents for the showcase card, CSS colors
export const ELEMENT_ACCENTS: Record<Element, string> = {
  Pyro: '#e2604a',
  Hydro: '#3e8fe0',
  Anemo: '#4ec2a4',
  Electro: '#a46be0',
  Dendro: '#7cbf3a',
  Cryo: '#7fd0e6',
  Geo: '#d9a93a',
}

// The character screen's main stats, then the DMG bonuses the character actually has. Coloured: the stats this character wants
// (shared/wantedStats.ts)
export function genshinStatRows(character: GenshinCharacter, stats: GenshinCharacter['stats']): StatListRow[] {
  if (Object.keys(stats).length === 0) return []
  const weights = genshinArtifactWeights(character)
  const { parts } = genshinMetadata(character.id)
  const wanted = wantedStats(weights, parts)
  const elementStat = character.element ? ELEMENT_DMG_STAT[character.element] : undefined
  // Their element's goblet counts even as the second choice (Furina: HP% first); without recommended main stats, a crit damage
  // dealer has one
  if (elementStat && (parts.goblet?.includes(elementStat) ?? weights.critRate > 0)) wanted.add(elementStat)
  const bonuses = (Object.keys(stats) as GenshinStatKey[])
    .filter((stat) => !MAIN_STATS.includes(stat) && (stat === elementStat || (stats[stat] ?? 0) > 0))
  return [...MAIN_STATS, ...bonuses].map((stat) => ({
    key: stat,
    icon: statIcon(STAT_ICON_KINDS[stat] ?? 'elementDmg'),
    label: statLabel(stat),
    value: formatStatValue(stat, stats[stat] ?? 0),
    highlight: wanted.has(PERCENT[stat] ?? stat),
  }))
}
