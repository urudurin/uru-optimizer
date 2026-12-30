import { parseWutheringToolsScan } from 'lib/games/wuwa/importer/wutheringToolsScan'
import { EMPTY_WUWA_DATA } from 'lib/games/wuwa/state/wuwaState'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const echo = (scanId: string, over: object = {}) => ({
  scanId,
  echo: 'SkywatchLancer',
  echoSet: 'FlashofElectricReflection',
  cost: 3,
  rank: 5,
  level: 25,
  stat: 'Electro',
  substats: [{ type: 'ATK', value: 10.1 }, { type: 'CritDMG', value: 12.6 }, { type: 'DEF_FLAT', value: 50 }],
  equippedBy: 'Hsin',
  ...over,
})
const main = (scanId: string, over: object = {}) =>
  echo(scanId, { echo: 'ReminiscenceSuhsintheInevitable', echoSet: 'HeartofSwornVigil', cost: 4, stat: 'CritDMG', ...over })
const scan = (echoes: object[]) => ({ format: 'WutheringToolsScan', version: 1, meta: {}, echoes })
const saved = (character: Partial<CharacterState>): CharacterState => ({
  charId: 'hsin',
  level: 80,
  sequence: 2,
  weaponId: 'blooming-jadehaven',
  weaponLevel: 70,
  refinement: 3,
  minorFortes: false,
  echoIds: [null, null, null, null, null],
  ...character,
})

describe('WutheringTools echo scan', () => {
  it('reads echoes and puts the costliest first', () => {
    const { echoes, characters, warnings } = parseWutheringToolsScan(scan([echo('a'), main('b')]), EMPTY_WUWA_DATA, 'merge')
    expect(echoes[0]).toMatchObject({ defId: 'skywatch-lancer', setId: 'flash-of-electric-reflection', cost: 3, mainStat: 'electroDmg', level: 25 })
    expect(echoes[0].substats).toEqual([{ stat: 'atkPct', value: 10.1 }, { stat: 'critDmg', value: 12.6 }, { stat: 'defFlat', value: 50 }])
    expect(characters).toHaveLength(1)
    expect(characters[0].echoIds).toEqual([echoes[1].id, echoes[0].id, null, null, null])
    expect(warnings).toEqual([expect.stringContaining('no weapons')])
  })

  it('gives the same ids whatever the scan order, and copies their own', () => {
    const one = parseWutheringToolsScan(scan([echo('a'), main('b')]), EMPTY_WUWA_DATA, 'merge').echoes
    const two = parseWutheringToolsScan(scan([main('x'), echo('y'), echo('z', { equippedBy: null })]), EMPTY_WUWA_DATA, 'merge').echoes
    expect(two[0].id).toBe(one[1].id)
    expect(two[1].id).toBe(one[0].id)
    expect(new Set(two.map((e) => e.id)).size).toBe(3)
  })

  it('keeps a saved Resonator\'s weapon, level, Sequence and main echo, and saved echo ids', () => {
    const first = parseWutheringToolsScan(scan([echo('a'), main('b')]), EMPTY_WUWA_DATA, 'merge').echoes
    const old = { ...first[0], id: 'old' }
    const data = {
      ...EMPTY_WUWA_DATA,
      echoes: [old],
      characters: [saved({ echoIds: ['old', null, null, null, null] }), saved({ charId: 'jinhsi', echoIds: ['old', 'gone', null, null, null] })],
      priority: ['hsin'],
    }
    const merged = parseWutheringToolsScan(scan([echo('a'), main('b')]), data, 'merge')
    expect(merged.characters[0]).toMatchObject({ level: 80, sequence: 2, weaponId: 'blooming-jadehaven', refinement: 3, minorFortes: false })
    expect(merged.characters[0].echoIds.slice(0, 2)).toEqual(['old', first[1].id])
    // Jinhsi isn't in the scan: the echo Hsin wears comes off, others stay unless replacing
    expect(merged.characters[1].echoIds).toEqual([null, 'gone', null, null, null])
    const replaced = parseWutheringToolsScan(scan([echo('a')]), data, 'replace')
    expect(replaced.characters[1]).toMatchObject({ charId: 'jinhsi', weaponId: 'blooming-jadehaven', echoIds: [null, null, null, null, null] })
    expect(replaced.priority).toEqual(['hsin'])
  })

  it('works out which Rover it is', () => {
    const byMain = parseWutheringToolsScan(scan([echo('a', { equippedBy: 'Rover' })]), EMPTY_WUWA_DATA, 'merge')
    expect(byMain.characters[0].charId).toBe('rover-electro')
    const plain = scan([echo('a', { equippedBy: 'Rover', stat: 'ATK', substats: [] })])
    expect(parseWutheringToolsScan(plain, EMPTY_WUWA_DATA, 'merge').characters).toEqual([])
    const known = { ...EMPTY_WUWA_DATA, characters: [saved({ charId: 'rover-havoc' })] }
    expect(parseWutheringToolsScan(plain, known, 'merge').characters[0].charId).toBe('rover-havoc')
  })

  it('lists unsure readings, and skips impossible echoes', () => {
    const { echoes, warnings } = parseWutheringToolsScan(
      scan([echo('a', { lowConfidence: ['substats.1.value', 'equippedBy'] }), echo('b', { substats: [{ type: 'ATK', value: 99 }] })]),
      EMPTY_WUWA_DATA,
      'merge',
    )
    expect(echoes).toHaveLength(1)
    expect(warnings.join('\n')).toMatch(/sure about 1 echo,.*Skywatch Lancer.*Crit DMG 12\.6, worn by Hsin/)
    expect(warnings.join('\n')).toMatch(/Echo b .*99.*skipped/)
  })

  it('a Phantom echo drops in the ordinary one\'s sets', () => {
    const phantom = echo('a', { echo: 'PhantomIceglintDancer', echoSet: 'WishesofQuietSnowfall', cost: 1, stat: 'ATK', substats: [] })
    expect(parseWutheringToolsScan(scan([phantom]), EMPTY_WUWA_DATA, 'merge').echoes).toHaveLength(1)
    const unlisted = main('b', { echo: 'PhantomSentryConstruct', echoSet: 'FrostyResolve' })
    expect(parseWutheringToolsScan(scan([unlisted]), EMPTY_WUWA_DATA, 'merge').echoes[0].defId).toBe('sentry-construct')
  })

  it('knows Baby Roseshroom by the scanners\' key', () => {
    const baby = echo('a', { echo: 'YoungRoseshroom', echoSet: 'HavocEclipse', cost: 1, stat: 'ATK', substats: [] })
    expect(parseWutheringToolsScan(scan([baby]), EMPTY_WUWA_DATA, 'merge').echoes[0].defId).toBe('baby-roseshroom')
  })

  it('skips echoes below 5 stars and ones the scanner couldn\'t read, and says so', () => {
    const { echoes, warnings } = parseWutheringToolsScan(
      scan([echo('a'), echo('b', { rank: 4 }), echo('c', { echoSet: null }), echo('d', { level: null })]),
      EMPTY_WUWA_DATA,
      'merge',
    )
    expect(echoes).toHaveLength(1)
    expect(warnings.join('\n')).toMatch(/Skipped 1 echo below 5 stars/)
    expect(warnings.join('\n')).toMatch(/Skipped 2 echoes whose set, main stat or level/)
  })

  it('leaves the save alone when nothing can be read', () => {
    const data = { ...EMPTY_WUWA_DATA, characters: [saved({})] }
    for (const input of [null, scan([]), { ...scan([echo('a')]), version: 9 }]) {
      const parsed = parseWutheringToolsScan(input, data, 'replace')
      expect([parsed.echoes, parsed.characters]).toEqual([[], []])
      expect(parsed.warnings.length).toBeGreaterThan(0)
    }
  })
})
