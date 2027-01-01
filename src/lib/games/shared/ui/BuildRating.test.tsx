import type { GearScore } from 'lib/games/shared/gearScore'
import {
  benchmarkTitle,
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
    expect(renderToStaticMarkup(<BuildRating score={dps} label={DPS_SCORE_LABEL} />)).toContain('12.3%')
  })
})

describe('BuildRating', () => {
  it('shows the score, grade and name alone, as HSR does; the rest is on hover', () => {
    const html = renderToStaticMarkup(<BuildRating score={{ percent: 130.1, rating: 'WTF', ofBenchmark: 108.4 }} label={DPS_SCORE_LABEL} />)
    expect(html).toContain('130.1% · WTF')
    expect(html).toContain('DPS Benchmark')
    expect(html.match(/<div/g)).toHaveLength(3)
    expect(html).toMatch(/title="[^"]*108\.4% of the benchmark/)
    expect(['buffs', 'healing', 'shields', 'buffs and shields', undefined].map(benchmarkTitle))
      .toEqual(['Buffer Benchmark', 'Heal Benchmark', 'Shield Benchmark', 'Support Benchmark', 'DPS Benchmark'])
  })
})

describe('CharacterBuildRating with an empty slot', () => {
  const discs = (slots: number[]) => slots.map((slot) => ({ id: `d${slot}`, slot }))
  const show = (slots: number[], emptySlots: CharacterKind<object, { id: string, slot: number }>['emptySlots']) => {
    const kind = {
      game: 'zzz',
      gearNoun: 'discs',
      characterId: () => 'x',
      buildScore: () => gear,
      buildScoreLabel: 'Disc score',
      hasWeapon: () => true,
      isSupport: () => false,
      supportScore: () => undefined,
      emptySlots,
    } as unknown as CharacterKind<object, { id: string, slot: number }>
    return renderToStaticMarkup(<CharacterBuildRating kind={kind} owner={{}} worn={discs(slots)} />)
  }
  const empty = (_: object, worn: { slot: number }[]) => [1, 2, 3].filter((slot) => !worn.some((d) => d.slot === slot)).map((slot) => `slot ${slot}`)
  it('names the slot, next to the gear score', () => {
    const html = show([2, 3], empty)
    expect(html).toContain('Empty: slot 1')
    expect(html).toContain('Disc score')
  })
  it('says nothing with every slot filled, no gear, or a game that scores any gear', () => {
    for (const html of [show([1, 2, 3], empty), show([], empty), show([2, 3], undefined)]) expect(html).not.toContain('Empty:')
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
