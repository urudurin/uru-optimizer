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
const DPS_TITLE = 'Rotation damage as a share of the benchmark build\'s. Under it, HSR\'s DPS score, which stretches the gaps: 0% has no '
  + 'substats, 100% (SS) the benchmark number of average rolls placed where they add the most damage, 200% every roll '
  + 'a max roll. "?": below 40%'
const SUPPORT_TITLE = 'What this support gives the team, as a share of the benchmark build\'s: buffs that grow with their stats, healing and '
  + 'shields, each counting the same. Under it, the score on HSR\'s scale: 0% has no substats, 100% (SS) the benchmark number of '
  + 'average rolls placed where they add the most, 200% every roll a max roll. "?": below 40%'
const SUPPORT_ENERGY_TITLE = 'Too little to have the Burst or Liberation back every rotation, so the support score takes off half of what\'s '
  + 'missing. An estimate from the rotation and the team: change it on the Rotation card'
const ENERGY_TITLE = 'Too little to have the Burst or Liberation back every rotation, so the DPS score leaves '
  + 'out the part of its damage that comes late; the benchmark has to pay for its energy too. An estimate from the rotation and the team: change it on the Rotation card'

export function BuildRating({ score, label }: { score?: GearScore, label: string }) {
  if (!score) return null
  // DPS scores lead with the plain share of the benchmark's damage: the HSR scale starts at a build without
  // substats, which already does most of that damage, so its percent and grade look far lower than the build is
  if (score.ofBenchmark !== undefined) {
    const missing = score.energy && score.energy.have < score.energy.need ? score.energy : undefined
    return (
      <div className={gear.buildRating} title={score.measures ? SUPPORT_TITLE : DPS_TITLE}>
        <div className={gear.buildRatingValue}>{`${score.ofBenchmark.toFixed(1)}%`}</div>
        <div className={gear.buildRatingLabel}>{`of the benchmark's ${score.measures ?? 'damage'}`}</div>
        <div className={gear.buildRatingNote}>{`${label} ${score.percent.toFixed(1)}% · ${score.rating}`}</div>
        {missing && (
          <div className={gear.buildRatingNote} title={score.measures ? SUPPORT_ENERGY_TITLE : ENERGY_TITLE}>
            {`${missing.label} ${missing.have.toFixed(0)}%, needs about ${missing.need}%`}
          </div>
        )}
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
