import styles from 'lib/characterPreview/summary/DpsScoreGradeRuler.module.css'
import type { DamageScore } from 'lib/games/shared/damageScore'
import { formatNumber } from 'lib/games/shared/format'
import {
  calculateScorePercent,
  SimScoreGrades,
} from 'lib/scoring/scoreScales'
import type { CSSProperties } from 'react'

// HSR's grade ruler (lib/characterPreview/summary/DpsScoreGradeRuler.tsx, whose styles it uses; the component itself
// reads HSR's scoring context): the build between the baseline (0%), the benchmark (100%) and the perfect build (200%),
// placed by damage, with every grade's mark. value and the builds' scores place things (damage less what too little
// energy costs); the numbers shown are plain damage
const TOP = 45
const BAR = 20
const LEAST = 30
const MOST = 70

export const rulerPosition = (percent: number, benchmarkAt: number) =>
  Math.min(100, Math.max(0, percent <= 100 ? percent / 100 * benchmarkAt : benchmarkAt + (percent - 100) / 100 * (100 - benchmarkAt)))

export function GradeRuler({ score, value, support }: { score: DamageScore, value: number, support: boolean }) {
  const { baseline, benchmark, perfect } = score.builds
  const range = perfect.score - baseline.score
  if (range <= 0) return null
  // The benchmark's place, by damage; a support's perfect build is barely better than the benchmark, so each half keeps
  // room for its grades
  const middle = Math.min(MOST, Math.max(LEAST, (benchmark.score - baseline.score) / range * 100))
  const over = 100 - middle
  const stops = [0, middle / 2, middle * 0.75, middle, middle + over / 4, middle + over / 2, middle + over * 0.75, 100]
  const gradient = Object.fromEntries(stops.map((stop, index) => [`--grad-point-${index + 1}`, `${stop}%`])) as CSSProperties
  const marker = rulerPosition(calculateScorePercent(value, baseline.score, benchmark.score, perfect.score) * 100, middle)
  const show = (of: number) => (support ? `${(of / benchmark.damage * 100).toFixed(1)}%` : formatNumber(Math.round(of)))
  const ends = [
    { left: 0, label: 'Baseline', shown: baseline.damage, foot: '0%' },
    { left: middle, label: 'Benchmark', shown: benchmark.damage },
    { left: 100, label: 'Perfect', shown: perfect.damage, foot: '200%' },
  ]
  return (
    <div className={styles.ruler} style={{ ...gradient, width: '100%', height: 150 }} role='img' aria-label={`Score ${score.percent}%, ${score.rating}`}>
      <div className={styles.chartArea} style={{ left: 40, right: 40 }}>
        <div className={styles.gradientBg} style={{ top: TOP, height: BAR }} />
        <div className={styles.scoreFill} style={{ top: TOP, height: BAR, clipPath: `inset(0 ${100 - Math.max(marker, 0.5)}% 0 0)` }} />
        {Object.entries(SimScoreGrades).map(([grade, percent]) => {
          const lift = grade.endsWith('+') ? 36 : 0
          return (
            <div key={grade} className={styles.tick} style={{ left: `${rulerPosition(percent, middle)}%` }}>
              <div className={styles.tickLine} style={{ top: TOP, height: BAR }} />
              <span className={styles.bottomLabel} style={{ top: TOP + BAR + lift + 10 }}>{grade}</span>
              <span className={styles.bottomLabel} style={{ top: TOP + BAR + lift + 28, fontSize: 11 }}>{`${percent}%`}</span>
            </div>
          )
        })}
        {ends.map(({ left, label, shown, foot }) => (
          <div key={label} className={styles.tick} style={{ left: `${left}%` }}>
            <div className={styles.tickLine} style={{ top: TOP, height: BAR }} />
            <span className={styles.topLabel} style={{ top: TOP - 28 }}>{show(shown)}</span>
            <span className={styles.topLabel} style={{ top: TOP - 10 }}>{label}</span>
            {foot && <span className={styles.bottomLabel} style={{ top: TOP + BAR + 10 }}>{foot}</span>}
          </div>
        ))}
        <div className={styles.scoreMarker} style={{ left: `${marker}%`, top: TOP, height: BAR, width: 4 }} />
      </div>
    </div>
  )
}
