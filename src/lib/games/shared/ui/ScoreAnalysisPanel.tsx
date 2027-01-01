import {
  Button,
  Table,
  Text,
} from '@mantine/core'
import tableStyles from 'lib/characterPreview/summary/DpsScoreMainStatUpgradesTable.module.css'
import { formatNumber } from 'lib/games/shared/format'
import {
  type BuildColumn,
  critCappedText,
  type ScoreAnalysis,
  type ScoreKind,
  type Upgrade,
} from 'lib/games/shared/scoreAnalysis'
import {
  KIND_NAMES,
  type SupportScore,
} from 'lib/games/shared/supportScore'
import type { TeammateUpgrades } from 'lib/games/shared/teammateUpgrades'
import { benchmarkTitle } from 'lib/games/shared/ui/BuildRating'
import { GradeRuler } from 'lib/games/shared/ui/GradeRuler'
import classes from 'lib/games/shared/ui/ScoreAnalysisPanel.module.css'
import {
  arrowColor,
  arrowDirection,
} from 'lib/utils/displayUtils'
import {
  Fragment,
  type ReactNode,
  useState,
} from 'react'

// The DPS Benchmark tab under a character's card, after HSR's (lib/characterPreview/buildAnalysis/
// CharacterScoringSummary.tsx, scoreAnalysis.ts for the numbers): the grade ruler, what one more roll, another main
// stat, the benchmark's sets and other teammate sets would change, and the four builds side by side. The notes on top
// are ours. HSR's farming days and Trailblaze Power aren't here: they need each game's drop rates, which we have no
// source for.

// Swaps that make the build worse are cut after this many rows
const MAX_ROWS = 10

const points = (n: number) => `${n.toFixed(2)}%`

function Delta({ value, children }: { value: number, children: ReactNode }) {
  if (value === 0) return <span style={{ opacity: 0.6 }}>{children}</span>
  return (
    <span>
      <span className={tableStyles.arrowText} style={{ color: arrowColor(value > 0) }}>{arrowDirection(value > 0)}</span> {children}
    </span>
  )
}

// stats: no score of its own, the card's gear score is their rating
function UpgradeTable({ title, first, rows: all, kind, lead }: {
  title: string,
  // What the first column is
  first: string,
  rows: Upgrade[],
  kind: ScoreKind,
  // Replaces a row's label (the set row's icons)
  lead?: Record<string, ReactNode>,
}) {
  const changes = (row: Upgrade) => row.gain !== 0 || row.scoreChange !== 0
  const rows = all.filter(changes)
  const same = all.filter((row) => !changes(row))
  if (all.length === 0) return null
  const support = kind === 'support'
  const scored = kind !== 'stats'
  const [amount, score] = { dps: ['Damage', 'DPS score'], support: ['Given', 'support score'], stats: ['Wanted stats', ''] }[kind]
  return (
    <div className={classes.section}>
      <div className={classes.sectionTitle}>{title}</div>
      <Table className={tableStyles.table} verticalSpacing={5}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th className={tableStyles.headerCell} style={{ width: 320 }}>{first}</Table.Th>
            <Table.Th className={tableStyles.centeredCell}>{`${amount} Δ %`}</Table.Th>
            {scored && <Table.Th className={tableStyles.centeredCell}>{`${support ? 'Support' : 'DPS'} score Δ`}</Table.Th>}
            {kind === 'dps' && <Table.Th className={tableStyles.centeredCell}>Damage Δ</Table.Th>}
            {scored && <Table.Th className={tableStyles.centeredCell}>{`Upgraded ${score}`}</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((row) => (
            <Table.Tr key={row.key}>
              <Table.Td className={tableStyles.centeredCell}>{lead?.[row.key] ?? row.label}</Table.Td>
              <Table.Td className={tableStyles.centeredCell}>
                <Delta value={row.percent}>{points(row.percent)}</Delta>
              </Table.Td>
              {scored && (
                <Table.Td className={tableStyles.centeredCell}>
                  <Delta value={row.scoreChange}>{points(row.scoreChange)}</Delta>
                </Table.Td>
              )}
              {kind === 'dps' && <Table.Td className={tableStyles.centeredCell}>{formatNumber(Math.round(row.gain))}</Table.Td>}
              {scored && <Table.Td className={tableStyles.centeredCell}>{`${row.score.toFixed(1)}%`}</Table.Td>}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {same.length > 0 && <Text size='xs' c='dimmed'>{`No change from ${same.map((row) => row.label).join(', ')}`}</Text>}
    </div>
  )
}

function TeammateTable({ upgrades, setLine }: { upgrades: TeammateUpgrades, setLine: (id: string) => ReactNode }) {
  const [all, setAll] = useState(false)
  const rows = all ? upgrades.swaps : upgrades.bySet
  const withOwn = upgrades.swaps.some((row) => row.own !== undefined)
  return (
    <div className={classes.section}>
      <div className={classes.sectionTitle}>Teammate set upgrades</div>
      <Table className={tableStyles.table} verticalSpacing={5}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th className={tableStyles.headerCell} style={{ width: 320 }}>Set</Table.Th>
            <Table.Th className={tableStyles.centeredCell}>Worn by</Table.Th>
            <Table.Th className={tableStyles.centeredCell}>Damage Δ %</Table.Th>
            <Table.Th className={tableStyles.centeredCell}>Damage Δ</Table.Th>
            {withOwn && <Table.Th className={tableStyles.centeredCell}>Teammate's own Δ</Table.Th>}
            {withOwn && <Table.Th className={tableStyles.centeredCell}>Together</Table.Th>}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((row) => (
            <Table.Tr key={`${row.teammateId}:${row.to}`}>
              <Table.Td className={tableStyles.centeredCell}>{setLine(row.to)}</Table.Td>
              <Table.Td className={tableStyles.centeredCell}>{row.teammateName}</Table.Td>
              <Table.Td className={tableStyles.centeredCell}>
                <Delta value={row.percent}>{points(row.percent)}</Delta>
              </Table.Td>
              <Table.Td className={tableStyles.centeredCell}>{formatNumber(Math.round(row.delta))}</Table.Td>
              {withOwn && <Table.Td className={tableStyles.centeredCell}>{row.own === undefined ? 'Not known' : formatNumber(Math.round(row.own))}</Table.Td>}
              {withOwn && <Table.Td className={tableStyles.centeredCell}>{formatNumber(Math.round(row.total))}</Table.Td>}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {upgrades.swaps.length > upgrades.bySet.length && (
        <Button size='compact-xs' variant='subtle' onClick={() => setAll(!all)}>
          {all ? 'Best swap per set' : `All ${upgrades.swaps.length} swaps`}
        </Button>
      )}
    </div>
  )
}

const COLUMN_TITLES: Record<BuildColumn['key'], string> = {
  baseline: 'Baseline · 0%',
  character: 'Character',
  benchmark: 'Benchmark · 100%',
  perfect: 'Perfect · 200%',
}

type BuildRow = { key: string, label: ReactNode, cells: ReactNode[] }

// One row per stat over the four builds, whichever of them have it
function statRows(builds: BuildColumn[], of: 'basic' | 'combat'): BuildRow[] {
  const known = new Map(builds.flatMap((build) => build[of] ?? []).map((row) => [row.key, row]))
  return [...known.values()].map((row) => ({
    key: `${of}:${row.key}`,
    label: <span className={classes.statName}>{row.icon}{row.label}</span>,
    cells: builds.map((build) => build[of]?.find((r) => r.key === row.key)?.value ?? '-'),
  }))
}

function BuildsTable({ analysis, statLabel, slotLabel, setLine }: {
  analysis: ScoreAnalysis,
  statLabel: (stat: string) => string,
  slotLabel: (slot: string) => string,
  setLine: (id: string, count?: number) => ReactNode,
}) {
  const { builds, score, kind } = analysis
  const support = kind === 'support'
  const layouts = builds.map((build) => build.mains.map((main) => main.slot).join())
  const sameSlots = layouts.every((layout) => layout === layouts[0])
  const longest = builds.reduce((a, b) => (b.mains.length > a.mains.length ? b : a))
  const groups: { title: string, rows: BuildRow[] }[] = [
    {
      title: 'Result',
      rows: [
        support
          ? { key: 'damage', label: 'Given, of the benchmark\'s', cells: builds.map((b) => `${(b.damage / score.builds.benchmark.damage * 100).toFixed(1)}%`) }
          : { key: 'damage', label: 'Rotation damage', cells: builds.map((b) => formatNumber(Math.round(b.damage))) },
        { key: 'score', label: support ? 'Support score' : 'DPS score', cells: ['0%', `${score.percent.toFixed(1)}% · ${score.rating}`, '100%', '200%'] },
        { key: 'sets', label: 'Sets', cells: builds.map((b) => b.sets.map(({ id, count }) => <Fragment key={id}>{setLine(id, count)}</Fragment>)) },
      ],
    },
    {
      title: 'Main stats',
      rows: longest.mains.map((main, index) => ({
        key: `main:${index}`,
        label: sameSlots ? slotLabel(main.slot) : `Piece ${index + 1}`,
        cells: builds.map((b) => {
          const own = b.mains[index]
          return own ? `${sameSlots ? '' : `${slotLabel(own.slot)} · `}${statLabel(own.stat)}` : '-'
        }),
      })),
    },
    { title: support ? 'Stats' : 'Basic stats (stat screen)', rows: statRows(builds, 'basic') },
    { title: 'Combat stats (with team, kit and set buffs)', rows: statRows(builds, 'combat') },
    {
      title: 'Substats, in average rolls (perfect: highest rolls)',
      rows: Object.keys(builds[2].rolls)
        .filter((stat) => builds.some((b) => (b.rolls[stat] ?? 0) > 0))
        .sort((a, b) => (builds[2].rolls[b] ?? 0) - (builds[2].rolls[a] ?? 0))
        .map((stat) => ({
          key: `roll:${stat}`,
          label: statLabel(stat),
          cells: builds.map((b) => formatNumber(Math.round((b.rolls[stat] ?? 0) * 10) / 10)),
        })),
    },
    {
      title: 'Damage by type',
      rows: (builds[1].damageBy ?? []).map(({ group }) => ({
        key: `group:${group}`,
        label: group,
        cells: builds.map((b) => formatNumber(Math.round(b.damageBy?.find((part) => part.group === group)?.damage ?? 0))),
      })),
    },
  ]
  return (
    <div className={classes.section}>
      <div className={classes.sectionTitle}>Simulated benchmark builds</div>
      <Table className={`${tableStyles.table} ${classes.builds}`} verticalSpacing={4} aria-label='Simulated benchmark builds'>
        <Table.Thead>
          <Table.Tr>
            <Table.Th />
            {builds.map((build) => <Table.Th key={build.key} data-own={build.key === 'character' || undefined}>{COLUMN_TITLES[build.key]}</Table.Th>)}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {groups.filter((group) => group.rows.length > 0).map((group) => (
            <Fragment key={group.title}>
              <Table.Tr className={classes.group}>
                <Table.Td colSpan={5}>{group.title}</Table.Td>
              </Table.Tr>
              {group.rows.map((row) => (
                <Table.Tr key={row.key}>
                  <Table.Td>{row.label}</Table.Td>
                  {row.cells.map((cell, index) => <Table.Td key={builds[index].key} data-own={builds[index].key === 'character' || undefined}>{cell}
                  </Table.Td>)}
                </Table.Tr>
              ))}
            </Fragment>
          ))}
        </Table.Tbody>
      </Table>
    </div>
  )
}

// What costs the score the most, in words
export function scoreNotes(analysis: ScoreAnalysis, statLabel: (stat: string) => string, setNames: (sets: BuildColumn['sets']) => string): string[] {
  const { score, set, mains, idle, critOver, kind } = analysis
  const name = kind === 'support' ? 'support score' : 'DPS score'
  const notes: string[] = []
  const { parts } = score as Partial<SupportScore>
  if (parts && parts.length > 1) {
    const named = parts.map(({ kind, ofBenchmark }) => `${KIND_NAMES[kind]} ${ofBenchmark.toFixed(1)}%`)
    notes.push(`Of what the benchmark gives: ${named.join(', ')}. Each counts the same, and set effects are not in the score.`)
  }
  if (kind !== 'stats' && analysis.value < score.builds.baseline.score) {
    notes.push(
      `The score is 0% because this gear, substats included, does less than the benchmark's sets and main stats do with no substats at all.`,
    )
  }
  if (score.energy && score.energy.have < score.energy.need) {
    notes.push(`${score.energy.label} is ${score.energy.have.toFixed(0)}%, and the rotation needs about ${score.energy.need}%.`)
  }
  if (critOver >= 0.1) {
    notes.push(`Crit Rate reaches ${(100 + critOver).toFixed(1)}% in combat. The ${critOver.toFixed(1)}% above 100% does nothing.`)
  }
  if (analysis.critCapped) notes.push(`${critCappedText('CRIT Rate', analysis.critCapped)}.`)
  if (mains[0]?.scoreChange > 0.1) {
    notes.push(`Best main stat change: ${mains[0].label}${kind === 'stats' ? '' : `, for a ${name} of ${mains[0].score.toFixed(1)}%`}.`)
  }
  if (set) notes.push(`The benchmark wears ${setNames(set.sets)}. In those sets this gear would have a ${name} of ${set.score.toFixed(1)}%.`)
  notes.push(...analysis.notes ?? [])
  if (idle.length > 0) {
    notes.push(
      `More of these substats would add nothing: ${idle.map(({ stat, rolls }) => `${statLabel(stat)} (${rolls.toFixed(1)} average rolls here)`).join(', ')}.`,
    )
  }
  return notes
}

export function ScoreAnalysisPanel({ analysis, waiting, noWeapon, statLabel, slotLabel, setName, setIcon, children }: {
  // Undefined: no score for this build
  analysis?: ScoreAnalysis,
  // Being worked out (shared/scoreQueue.ts): the last analysis stays until then
  waiting?: boolean,
  // 'weapon' or 'W-Engine' while none is saved: the score would be far too low
  noWeapon?: string,
  statLabel: (stat: string) => string,
  slotLabel: (slot: string) => string,
  setName: (id: string) => string,
  setIcon: (id: string) => string | undefined,
  // The pieces, after HSR's relic rarity section
  children?: ReactNode,
}) {
  if (noWeapon) {
    return (
      <div className={classes.panel}>
        <Text size='sm' c='dimmed'>{`No ${noWeapon} saved. Add one to see how this build compares.`}</Text>
        {children}
      </div>
    )
  }
  if (!analysis) {
    return (
      <div className={classes.panel}>
        <Text size='sm' c='dimmed'>
          {waiting ? 'Working out the score…' : 'There is no DPS score for this build yet. It needs a full set of gear and damage data.'}
        </Text>
        {children}
      </div>
    )
  }
  const { kind } = analysis
  const setLine = (id: string, count?: number) => (
    <span className={classes.setLine}>
      {setIcon(id) && <img src={setIcon(id)} alt='' />}
      {`${count ? `${count}pc ` : ''}${setName(id)}`}
    </span>
  )
  const setNames = (sets: BuildColumn['sets']) => sets.map(({ id, count }) => `${count}pc ${setName(id)}`).join(' + ')
  const notes = scoreNotes(analysis, statLabel, setNames)
  const mains = [...(analysis.set ? [analysis.set] : []), ...analysis.mains].slice(0, MAX_ROWS)
  return (
    <div className={classes.panel}>
      {kind !== 'stats' && (
        <div className={classes.section}>
          <div className={classes.sectionTitle}>{`${benchmarkTitle(analysis.score.measures)} Calculations`}</div>
          <GradeRuler score={analysis.score} value={analysis.value} support={kind === 'support'} />
        </div>
      )}
      {notes.length > 0 && (
        <ul className={classes.notes} aria-label='What holds the score back'>
          {notes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      )}
      <UpgradeTable title='Substat upgrades' first='One more average roll' rows={analysis.substats} kind={kind} />
      <UpgradeTable
        title='Main stat and set upgrades'
        first='One change'
        rows={mains}
        kind={kind}
        lead={analysis.set && { set: analysis.set.sets.map(({ id, count }) => <Fragment key={id}>{setLine(id, count)}</Fragment>) }}
      />
      {analysis.teammates && <TeammateTable upgrades={analysis.teammates} setLine={setLine} />}
      {children}
      {kind !== 'stats' && <BuildsTable analysis={analysis} statLabel={statLabel} slotLabel={slotLabel} setLine={setLine} />}
    </div>
  )
}
