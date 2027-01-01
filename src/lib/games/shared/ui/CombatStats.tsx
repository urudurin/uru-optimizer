import { Text } from '@mantine/core'
import { UpArrow } from 'icons/UpArrow'
import type { EnergyNeed } from 'lib/games/shared/energyNeed'
import type { SupportScore } from 'lib/games/shared/supportScore'
import classes from 'lib/games/shared/ui/CombatStats.module.css'
import type { StatListRow } from 'lib/games/shared/ui/Showcase'

// The Combat Stats under the scoring team, after HSR's card (lib/characterPreview/scoring/CharacterCardCombatStats.tsx):
// the stats the character wants, with the team's, kit's and sets' buffs, an arrow on those the buffs raise, and the
// character's role in the title

// '' for a main DPS
export type CombatRole = '' | 'Sub DPS' | 'Buffer' | 'Heal' | 'Shield' | 'Support'

const ROLE_OF = { buff: 'Buffer', heal: 'Heal', shield: 'Shield' } as const

// Supports by what they give, when it's one thing
export function combatRole({ support, supportScore, subDps }: { support: boolean, supportScore?: SupportScore, subDps: boolean }): CombatRole {
  if (support || supportScore) return supportScore?.parts.length === 1 ? ROLE_OF[supportScore.parts[0].kind] : 'Support'
  return subDps ? 'Sub DPS' : ''
}

export type CombatStatsRows = { role: CombatRole, basic: StatListRow[], combat: StatListRow[] }

// energy: what the rating needs (shared/energyNeed.ts); too little is red, as HSR's stats under a breakpoint
export function CombatStats({ role, basic, combat, energy }: CombatStatsRows & { energy?: EnergyNeed }) {
  const short = energy && energy.have < energy.need ? energy : undefined
  // Those a stat list colours (shared/wantedStats.ts)
  const rows = combat.filter((row) => row.highlight || row.label === short?.label)
  if (rows.length === 0) return null
  return (
    <div className={classes.block} title='With the buffs of the team, kit and sets in the scoring setup. The arrow marks the stats they change'>
      <Text size='sm' ta='center' mb={2}>{role ? `Combat Stats (${role})` : 'Combat Stats'}</Text>
      {rows.map((row) => (
        <div
          key={row.key}
          className={classes.row}
          data-short={row.label === short?.label || undefined}
          title={row.label === short?.label ? `The rotation needs about ${short.need}%. The score is lower for it` : undefined}
        >
          {row.icon}
          <span>{row.label}</span>
          {basic.find(({ key }) => key === row.key)?.value !== row.value && <UpArrow />}
          <span className={classes.line} />
          <span>{row.value}</span>
        </div>
      ))}
    </div>
  )
}
