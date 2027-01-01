import { Text } from '@mantine/core'
import { RollCountDisplay } from 'lib/characterPreview/scoring/RollCountDisplay'
import setClasses from 'lib/characterPreview/scoring/ShowcaseSetBonuses.module.css'
import rollClasses from 'lib/characterPreview/scoring/ShowcaseSubstatRolls.module.css'
import classes from 'lib/games/shared/ui/ScoreArea.module.css'
import { useCardScoreView } from 'lib/games/shared/ui/scoreView'
import type { ShowcaseBreakdown } from 'lib/games/shared/ui/Showcase'
import { substatIcon } from 'lib/games/shared/ui/statIcons'
import type { ReactNode } from 'react'

// The part of a card under its stats: the score (children), or on Substat Rolls and None the worn sets and the build's
// substat rolls, after HSR's ShowcaseSetBonuses.tsx and ShowcaseSubstatRolls.tsx, whose styles these use
export function ScoreArea({ children }: { children: ReactNode }) {
  const card = useCardScoreView()
  if (!card?.breakdown || card.view === 'benchmark') return children
  return (
    <>
      <SetBonuses sets={card.breakdown.sets} />
      <SubstatRolls breakdown={card.breakdown} />
    </>
  )
}

function SetBonuses({ sets }: { sets: ShowcaseBreakdown['sets'] }) {
  if (sets.length === 0) return null
  return (
    <div className={setClasses.separatorCol}>
      {sets.map(({ id, name, icon, count }) => (
        <div key={id} className={setClasses.cardPlain} title={name}>
          {icon && <img src={icon} alt='' className={setClasses.setIconMd} />}
          <div className={setClasses.cardText}>
            <span className={setClasses.cardPiece}>{`${count}pc`}</span>
            <span className={setClasses.cardName}>{name}</span>
          </div>
        </div>
      ))}
    </div>
  )
}

// HSR's: six stats, the wanted ones first even without a roll
const SHOWN = 6
// The bar's full length: what a strong build has of one stat. WuWa's substats roll once per echo
const FULL_BAR = { 'rolls': 18, 'max rolls': 5 }

export function shownRolls(rolls: ShowcaseBreakdown['rolls']): ShowcaseBreakdown['rolls'] {
  const most = (a: ShowcaseBreakdown['rolls'][number], b: ShowcaseBreakdown['rolls'][number]) => b.rolls - a.rolls || b.weight - a.weight
  const wanted = rolls.filter((roll) => roll.weight > 0)
  const others = rolls.filter((roll) => roll.weight <= 0 && roll.rolls > 0).sort(most)
  return [...wanted, ...others.slice(0, Math.max(0, SHOWN - wanted.length))].sort(most).slice(0, SHOWN)
}

function SubstatRolls({ breakdown: { rolls, rollUnit } }: { breakdown: ShowcaseBreakdown }) {
  const shown = shownRolls(rolls)
  if (shown.length === 0) return null
  const full = Math.max(FULL_BAR[rollUnit], ...shown.map((roll) => roll.total))
  return (
    <div>
      <Text size='sm' ta='center' mb={4}>Substat Rolls</Text>
      {shown.map((roll) => (
        <div
          key={roll.stat}
          className={`${rollClasses.statGroup} ${classes.roll}`}
          data-unwanted={roll.weight <= 0 || undefined}
          title={`${roll.total} rolls, worth ${roll.rolls.toFixed(1)} of the highest ones`}
        >
          <div className={rollClasses.statLine}>
            <span className={`${rollClasses.statLabel} ${classes.label}`}>{substatIcon(roll.label)}{roll.label}</span>
            <span className={rollClasses.rollCount}>
              <RollCountDisplay effective={roll.rolls} total={roll.total} />
            </span>
          </div>
          <div className={classes.track}>
            <div className={classes.fill} style={{ width: `${roll.rolls / full * 100}%` }}>
              {Array.from({ length: roll.total }, (_, index) => <div key={index} />)}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
