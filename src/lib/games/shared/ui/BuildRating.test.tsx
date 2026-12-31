import type { GearScore } from 'lib/games/shared/gearScore'
import {
  BuildRating,
  DPS_SCORE_LABEL,
} from 'lib/games/shared/ui/BuildRating'
import {
  CharacterBuildRating,
  type CharacterKind,
} from 'lib/games/shared/ui/CharacterKind'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  describe,
  expect,
  it,
} from 'vitest'

const dps = { percent: 12.3, rating: '?', ofBenchmark: 45.6 } as GearScore
const gear = { percent: 88.8, rating: 'A+' } as GearScore
const noWeapon = { weapon: 'weapon', gear, gearLabel: 'Echo score' }

describe('BuildRating without a weapon', () => {
  it('says so instead of the score, with the gear score under it', () => {
    const html = renderToStaticMarkup(<BuildRating score={dps} label={DPS_SCORE_LABEL} noWeapon={noWeapon} />)
    expect(html).toContain('No weapon saved')
    expect(html).toContain('Echo score 88.8% · A+')
    expect(html).not.toContain('45.6')
    expect(html).not.toContain('12.3')
  })
  it('leaves gear scores and armed characters alone', () => {
    expect(renderToStaticMarkup(<BuildRating score={gear} label='Echo score' noWeapon={noWeapon} />)).not.toContain('No weapon')
    expect(renderToStaticMarkup(<BuildRating score={dps} label={DPS_SCORE_LABEL} />)).toContain('45.6%')
  })
})

describe('BuildRating', () => {
  it('leads with the score and grade, with the share of the benchmark under it', () => {
    const html = renderToStaticMarkup(<BuildRating score={{ percent: 130.1, rating: 'WTF', ofBenchmark: 108.4 }} label={DPS_SCORE_LABEL} />)
    expect(html).toContain('130.1% · WTF')
    expect(html.indexOf('130.1% · WTF')).toBeLessThan(html.indexOf('108.4% of the benchmark'))
  })
})

describe('CharacterBuildRating', () => {
  const show = (hasWeapon: boolean, support: GearScore | undefined) => {
    const kind = {
      game: 'wuwa',
      characterId: () => 'x',
      buildScore: () => gear,
      buildScoreLabel: 'Echo score',
      weaponNoun: 'weapon',
      hasWeapon: () => hasWeapon,
      isSupport: () => true,
      supportScore: () => support,
    } as unknown as CharacterKind<object, { id: string }>
    return renderToStaticMarkup(<CharacterBuildRating kind={kind} owner={{}} worn={[]} />)
  }
  it('flags a support without a weapon, unless only their gear is scored', () => {
    expect(show(false, dps)).toContain('No weapon saved')
    expect(show(true, dps)).toContain('45.6%')
    expect(show(false, undefined)).toContain('88.8%')
    expect(show(false, undefined)).not.toContain('No weapon')
  })
})
