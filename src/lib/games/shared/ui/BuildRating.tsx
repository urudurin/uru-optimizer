import { rememberDamageScore } from 'lib/games/shared/damageScore'
import type { GearScore } from 'lib/games/shared/gearScore'
import gear from 'lib/games/shared/ui/GearCard.module.css'
import { useEffect } from 'react'

// The build's rating under a character's stat block, after the "135.2% · WTF / DPS Benchmark" summary on HSR's
// showcase and on the same scale (100% is the benchmark, SS). Either HSR's DPS score from the rotation's damage
// (shared/damageScore.ts, label 'DPS score') or, without one, the stretched average gear score (shared/gearScore.ts
// scoreBuild). label names what it's from, e.g. 'Disc score'
export const DPS_SCORE_LABEL = 'DPS score'

const GEAR_TITLE =
  'The equipped pieces against a benchmark build, on the HSR scale: 100% is the benchmark (SS), 200% perfect. Empty slots count as 0. "?": unfinished, or below 40%'
const DPS_TITLE = 'HSR\'s DPS score, from rotation damage: 0% has no '
  + 'substats, 100% (SS) the benchmark number of average rolls placed where they add the most damage, 200% every roll '
  + 'a max roll. "?": below 40%. Main stats, sets and the team count too, which the scores of the pieces leave out'
const SUPPORT_TITLE = 'What this support gives the team, on HSR\'s scale: buffs that grow with their stats, healing and '
  + 'shields, each counting the same. 0% has no substats, 100% (SS) the benchmark number of '
  + 'average rolls placed where they add the most, 200% every roll a max roll. "?": below 40%. Set effects aren\'t in it'

// Its name on the card, as HSR's (DPS / Buffer / Heal / Shield Benchmark). measures: what a support score is made of
const SUPPORT_BENCHMARKS: Record<string, string> = { buffs: 'Buffer Benchmark', healing: 'Heal Benchmark', shields: 'Shield Benchmark' }
export const benchmarkTitle = (measures?: string) => (measures ? SUPPORT_BENCHMARKS[measures] ?? 'Support Benchmark' : 'DPS Benchmark')

// A character saved without a weapon: their DPS or support score would be far too low (a weapon's base ATK and stats are
// missing), so BuildRating says so instead and shows the gear score, which doesn't need one
export type NoWeapon = { weapon: string, gear?: GearScore, gearLabel: string }

// waiting: the score is still being worked out (shared/scoreQueue.ts); the last one stays, faded, while there is one
export function BuildRating({ score, label, noWeapon, waiting }: { score?: GearScore, label: string, noWeapon?: NoWeapon, waiting?: boolean }) {
  if (waiting && !(noWeapon && label !== noWeapon.gearLabel)) {
    return score
      ? (
        <div style={{ opacity: 0.5 }} aria-busy>
          <BuildRating score={score} label={label} noWeapon={noWeapon} />
        </div>
      )
      : (
        <div className={gear.buildRating} aria-busy>
          <div className={gear.buildRatingValue}>…</div>
          <div className={gear.buildRatingLabel}>Working out the score</div>
        </div>
      )
  }
  if (!score) return null
  if (noWeapon && label !== noWeapon.gearLabel) {
    // 'the support score', 'the DPS score'
    const missing = label === DPS_SCORE_LABEL ? label : label.toLowerCase()
    return (
      <div className={gear.buildRating} title={`The ${missing} needs their ${noWeapon.weapon}. Without it the score would be far too low`}>
        <div className={gear.buildRatingValue}>{`No ${noWeapon.weapon} saved`}</div>
        <div className={gear.buildRatingLabel}>{`Add one to see the ${missing}`}</div>
        {noWeapon.gear && (
          <div className={gear.buildRatingNote} title={GEAR_TITLE}>
            {`${noWeapon.gearLabel} ${noWeapon.gear.percent.toFixed(1)}% · ${noWeapon.gear.rating}`}
          </div>
        )}
      </div>
    )
  }
  // DPS and support scores: the score, its grade and its name, as HSR's card does. The rest is in the analysis under the card
  // (shared/ui/ScoreAnalysisPanel.tsx)
  if (score.ofBenchmark !== undefined) {
    return (
      <div
        className={gear.buildRating}
        title={`${score.measures ? SUPPORT_TITLE : DPS_TITLE}. This build: ${score.ofBenchmark.toFixed(1)}% of the benchmark's ${score.measures ?? 'damage'}`}
      >
        <div className={gear.buildRatingValue}>{`${score.percent.toFixed(1)}% · ${score.rating}`}</div>
        <div className={gear.buildRatingLabel}>{benchmarkTitle(score.measures)}</div>
      </div>
    )
  }
  return (
    <div className={gear.buildRating} title={label === DPS_SCORE_LABEL ? DPS_TITLE : GEAR_TITLE}>
      <div className={gear.buildRatingValue}>{`${score.percent.toFixed(1)}% · ${score.rating}`}</div>
      <div className={gear.buildRatingLabel}>{label}</div>
    </div>
  )
}

// Why a character wearing some gear has only a gear score: the DPS and support scores need every slot filled
export function EmptySlots({ slots, gearNoun }: { slots: string[], gearNoun: string }) {
  return (
    <div className={gear.buildRating} title={`The DPS or support score needs a full set of ${gearNoun}. A missing one may have moved to someone else`}>
      <div className={gear.buildRatingNote}>{`Empty: ${slots.join(', ')}`}</div>
      <div className={gear.buildRatingNote}>{`The full score needs all ${gearNoun}`}</div>
    </div>
  )
}

// Keeps the current build's DPS score for the characters page (shared/damageScore.ts rememberDamageScore); renders
// nothing, and leaves the kept score alone while there is none (not ranking by damage)
export function RememberDamageScore({ game, characterId, pieceIds, score }: {
  game: string,
  characterId: string,
  pieceIds: string[],
  score?: GearScore,
}) {
  const percent = score?.percent
  const rating = score?.rating
  const ofBenchmark = score?.ofBenchmark
  const gearKey = pieceIds.join(',')
  useEffect(() => {
    if (percent !== undefined) rememberDamageScore(game, characterId, gearKey ? gearKey.split(',') : [], { percent, rating: rating ?? '', ofBenchmark })
  }, [game, characterId, gearKey, percent, rating, ofBenchmark])
  return null
}
