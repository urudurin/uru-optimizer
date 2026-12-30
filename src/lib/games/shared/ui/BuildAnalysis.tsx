import {
  Button,
  SimpleGrid,
  Table,
  Text,
} from '@mantine/core'
import type { SubstatUpgrade } from 'lib/games/shared/analysis'
import type { DamagePart } from 'lib/games/shared/damageBreakdown'
import { formatNumber } from 'lib/games/shared/format'
import { useGameSettings } from 'lib/games/shared/gameSettings'
import type { TeammateUpgrades } from 'lib/games/shared/teammateUpgrades'
import { Panel } from 'lib/games/shared/ui/GameLayout'
import {
  type BuffRow,
  BuffsAnalysis,
} from 'lib/games/shared/ui/optimizer/BuffsAnalysis'
import type { PinnedCell } from 'lib/games/shared/ui/optimizer/BuildCompare'
import {
  ComboBreakdown,
  ComboDistribution,
} from 'lib/games/shared/ui/optimizer/DamageCharts'
import tableClasses from 'lib/tabs/tabOptimizer/analysis/UpgradeTable.module.css'
import {
  type ReactNode,
  useState,
} from 'react'
import { useTranslation } from 'react-i18next'

// The analysis under an optimizer's picked build, after HSR's expanded data panel: its stats next to the current
// build's, HSR's substat upgrades table (what one more roll of each substat adds to its score, and as a percent), and
// when ranking by damage, HSR's Combo Breakdown and Combo Distribution charts (shared/ui/optimizer/DamageCharts.tsx).
// Shared by the ZZZ, Genshin and WuWa pages.

export type StatDiffRow = {
  key: string,
  label: string,
  build: number,
  // Undefined when there's no current build to compare with
  current?: number,
  format: (value: number) => string,
}

function Change({ row }: { row: StatDiffRow }) {
  if (row.current === undefined) return <Text size='xs' c='dimmed'>-</Text>
  const diff = row.build - row.current
  if (Math.abs(diff) < 1e-6 || row.format(Math.abs(diff)) === row.format(0)) return <Text size='xs' c='dimmed'>=</Text>
  return <Text size='xs' c={diff > 0 ? 'teal' : 'red'}>{`${diff > 0 ? '+' : '-'}${row.format(Math.abs(diff))}`}</Text>
}

// What a roll adds to the score: whole numbers for damage-sized scores, decimals for small ones (Crit Value, a stat)
function formatGain(gain: number): string {
  const size = Math.abs(gain)
  if (size >= 100) return formatNumber(Math.round(gain))
  return gain.toFixed(size >= 10 ? 1 : 2)
}

// The build preview and its analysis, in the order the game's Settings pick (shared/gameSettings.ts analysisPosition),
// like HSR's optimizer tab flipping its column. children: the preview first, then the analysis
export function PreviewWithAnalysis({ game, children }: { game: string, children: ReactNode }) {
  const { analysisPosition } = useGameSettings(game)
  return (
    <div style={{ display: 'flex', flexDirection: analysisPosition === 'above' ? 'column-reverse' : 'column', gap: 'var(--mantine-spacing-lg)' }}>
      {children}
    </div>
  )
}

// A snapshot of the rows for Pin build in the sidebar (shared/ui/optimizer/BuildCompare.tsx)
export function pinnedCells(rows: StatDiffRow[]): PinnedCell[] {
  return rows.map((row) => ({ key: row.key, label: row.label, value: row.build, text: row.format(row.build) }))
}

export function BuildAnalysis({ buildLabel, rows, upgrades, scoreLabel, formatRoll, breakdown, teammateUpgrades, buffs }: {
  // e.g. 'Build #2'
  buildLabel: string,
  rows: StatDiffRow[],
  upgrades: SubstatUpgrade[],
  // What the build is ranked by, e.g. 'Average ATK hit'
  scoreLabel: string,
  formatRoll: (upgrade: SubstatUpgrade) => string,
  // The rotation's lines and their damage on this build (shared/damageBreakdown.ts), when ranking by damage
  breakdown?: DamagePart[],
  // Other squad 4-piece sets on teammates (shared/teammateUpgrades.ts), when ranking by damage; setName names a set
  teammateUpgrades?: { ranked: TeammateUpgrades, setName: (id: string) => string },
  // Every buff on the build (BuffsAnalysis), after HSR's buffs analysis
  buffs?: BuffRow[],
}) {
  const [showSwaps, setShowSwaps] = useState(false)
  const helpful = upgrades.filter((u) => u.gain > 1e-9)
  const { t } = useTranslation('games', { keyPrefix: 'BuildAnalysis' })
  const hasCurrent = rows.some((row) => row.current !== undefined)

  return (
    <Panel
      title={t(($) => $.Title)}
      description={t(($) => $.Description, { build: buildLabel })}
    >
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing='lg'>
        <div>
          <Text size='sm' fw={600} mb={6}>{t(($) => $.Compared)}</Text>
          <Table verticalSpacing={4} horizontalSpacing='xs'>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>{t(($) => $.Stat)}</Table.Th>
                <Table.Th ta='right'>{t(($) => $.Now)}</Table.Th>
                <Table.Th ta='right'>{t(($) => $.Build)}</Table.Th>
                <Table.Th ta='right'>{t(($) => $.Change)}</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((row) => (
                <Table.Tr key={row.key}>
                  <Table.Td>
                    <Text size='xs'>{row.label}</Text>
                  </Table.Td>
                  <Table.Td ta='right'>
                    <Text size='xs' c='dimmed'>{row.current === undefined ? '-' : row.format(row.current)}</Text>
                  </Table.Td>
                  <Table.Td ta='right'>
                    <Text size='xs'>{row.format(row.build)}</Text>
                  </Table.Td>
                  <Table.Td ta='right'>
                    <Change row={row} />
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          {!hasCurrent && <Text size='xs' c='dimmed' mt={6}>{t(($) => $.NoCurrent)}</Text>}
        </div>

        <div>
          <Text size='sm' fw={600}>{t(($) => $.Upgrades)}</Text>
          <Text size='xs' c='dimmed' mb={8}>{t(($) => $.UpgradesHelp, { score: scoreLabel })}</Text>
          {helpful.length === 0
            ? <Text size='xs' c='dimmed'>{t(($) => $.NoUpgrade, { score: scoreLabel })}</Text>
            : (
              <Table className={tableClasses.upgradeTable} verticalSpacing={4}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th className={tableClasses.substatHeader}>{t(($) => $.Substat)}</Table.Th>
                    <Table.Th className={tableClasses.columnHeader}>Δ %</Table.Th>
                    <Table.Th className={tableClasses.columnHeader} title={scoreLabel}>Δ</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {helpful.map((upgrade) => (
                    <Table.Tr key={upgrade.stat}>
                      <Table.Td className={tableClasses.centeredCell}>
                        <Text size='xs' span>{upgrade.label}</Text>
                        <Text size='xs' span c='dimmed'>{` +${formatRoll(upgrade)}`}</Text>
                      </Table.Td>
                      <Table.Td className={tableClasses.centeredCell}>
                        <Text size='xs'>{`${upgrade.percent.toFixed(2)}%`}</Text>
                      </Table.Td>
                      <Table.Td className={tableClasses.centeredCell}>
                        <Text size='xs'>{formatGain(upgrade.gain)}</Text>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          {teammateUpgrades && teammateUpgrades.ranked.bySet.length > 0 && (
            <>
              <Text size='sm' fw={600} mt='md'>{t(($) => $.TeammateUpgrades)}</Text>
              <Text size='xs' c='dimmed' mb={8}>{t(($) => $.TeammateUpgradesHelp)}</Text>
              <Table className={tableClasses.upgradeTable} verticalSpacing={4}>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th className={tableClasses.substatHeader}>{t(($) => $.Set)}</Table.Th>
                    <Table.Th className={tableClasses.columnHeader}>Δ %</Table.Th>
                    <Table.Th className={tableClasses.columnHeader} title={scoreLabel}>Δ</Table.Th>
                    <Table.Th className={tableClasses.columnHeader}>{t(($) => $.TeammateOwn)}</Table.Th>
                    <Table.Th className={tableClasses.columnHeader}>{t(($) => $.Together)}</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {(showSwaps ? teammateUpgrades.ranked.swaps : teammateUpgrades.ranked.bySet).map((row) => (
                    <Table.Tr key={`${row.teammateId}:${row.to}`}>
                      <Table.Td className={tableClasses.centeredCell}>
                        <Text size='xs' span>
                          {showSwaps
                            ? t(($) => $.Swap, {
                              teammate: row.teammateName,
                              from: row.from ? teammateUpgrades.setName(row.from) : t(($) => $.NoSet),
                              to: teammateUpgrades.setName(row.to),
                            })
                            : teammateUpgrades.setName(row.to)}
                        </Text>
                        {!showSwaps && <Text size='xs' span c='dimmed'>{` ${row.teammateName}`}</Text>}
                      </Table.Td>
                      <Table.Td className={tableClasses.centeredCell}>
                        <Text size='xs' c={row.delta < 0 ? 'red' : undefined}>{`${row.percent.toFixed(2)}%`}</Text>
                      </Table.Td>
                      <Table.Td className={tableClasses.centeredCell}>
                        <Text size='xs' c={row.delta < 0 ? 'red' : undefined}>{formatGain(row.delta)}</Text>
                      </Table.Td>
                      <Table.Td className={tableClasses.centeredCell}>
                        <Text size='xs' c={(row.own ?? 0) < 0 ? 'red' : undefined}>{row.own === undefined ? t(($) => $.NotKnown) : formatGain(row.own)}</Text>
                      </Table.Td>
                      <Table.Td className={tableClasses.centeredCell}>
                        <Text size='xs' c={row.total < 0 ? 'red' : undefined}>{formatGain(row.total)}</Text>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
              {teammateUpgrades.ranked.swaps.length > teammateUpgrades.ranked.bySet.length && (
                <Button
                  size='compact-xs'
                  variant='subtle'
                  mt={4}
                  onClick={() => setShowSwaps(!showSwaps)}
                >
                  {showSwaps ? t(($) => $.TeammateUpgrades) : t(($) => $.AllSwaps, { count: teammateUpgrades.ranked.swaps.length })}
                </Button>
              )}
            </>
          )}
        </div>
      </SimpleGrid>
      {breakdown && breakdown.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 'var(--mantine-spacing-lg)', alignItems: 'flex-start' }}>
          <ComboBreakdown parts={breakdown} />
          <ComboDistribution parts={breakdown} />
        </div>
      )}
      {buffs && buffs.length > 0 && (
        <div style={{ marginTop: 'var(--mantine-spacing-lg)' }}>
          <BuffsAnalysis rows={buffs} />
        </div>
      )}
    </Panel>
  )
}
