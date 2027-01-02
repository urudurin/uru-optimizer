import {
  characterHits,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import {
  modeRotation,
  rotationModes,
} from 'lib/games/wuwa/damage/rotationModes'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { ROLE_SETS } from 'lib/games/wuwa/data/recommendations'
import { wuwaBenchmarkVariants } from 'lib/games/wuwa/optimizer/analysis'
import {
  wuwaDamageDefaults,
  type WuwaDamageSettings,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { computeWuwaStats } from 'lib/games/wuwa/stats/computeStats'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const resonator = (charId: string, sequence = 0): CharacterState => ({
  charId,
  level: 90,
  sequence,
  weaponId: undefined,
  weaponLevel: 90,
  refinement: 1,
  minorFortes: true,
  echoIds: [],
})
const setupOf = (charId: string, change: Partial<WuwaDamageSettings>, sequence = 0) =>
  wuwaDamageSetup(resonator(charId, sequence), { ...wuwaDamageDefaults(charId), ...change }, [], undefined, true, {
    characters: [resonator('lucilla', 2)],
    echoes: [],
  })

const wearing = (sets: string[]): Echo[] =>
  sets.map((setId, i) => ({ id: `e${i}`, defId: `d${i}`, cost: ([4, 3, 3, 1, 1] as const)[i], setId, mainStat: 'atkPct', level: 25, substats: [] }))
const setsOf = (echoes: Echo[]) => [...new Set(wuwaBenchmarkVariants(echoes, wuwaMetadata('lucilla')).map((build) => build.map((echo) => echo.setId).join()))]

describe('Lucilla', () => {
  it('gives Glacio Chafe teams RES shred, and Echo Skill dealers her Echo mode', () => {
    const { resShred, echoDmg, echoCritDmg, amplify } = setupOf('hiyuki', { teammates: ['lucilla'] }).teamResult
    expect({ resShred, echoDmg, echoCritDmg, echo: amplify.echo }).toEqual({ resShred: 8, echoDmg: 0, echoCritDmg: 0, echo: undefined })
    // 25% from Slow Motion and 40% at Sequence 2, 4 stacks of Zoom, and the Outro's 50%
    const galbrena = setupOf('galbrena', { teammates: ['lucilla'] })
    expect(galbrena.teamResult).toMatchObject({ resShred: 0, echoDmg: 65, echoCritDmg: 40, amplify: { echo: 50 } })
    expect(galbrena.damageSetup.lineBuffs).toContainEqual({ types: ['echo'], critDmg: 40 })
  })

  it('deals Echo Skill DMG with three lines in Echo mode', () => {
    const [chafe, echo] = rotationModes('lucilla')
    const keyOf = (start: string) => characterHits('lucilla').find((hit) => hit.label.startsWith(start))!.key
    const damage = (mode: typeof chafe, line: string, bonus: Record<string, number>) => {
      const { damageSetup } = setupOf('lucilla', {
        rotation: { ...modeRotation(mode, { counts: {}, skillLevel: 10 }), counts: { [keyOf(line)]: 1 } },
        combatSettings: { ...mode.combatSettings, 'lucilla-zoom': 0, 'lucilla-slow-motion': false },
      })
      return rotationDamage(computeWuwaStats(resonator('lucilla'), [], bonus).stats, damageSetup)
    }
    for (const line of ['Clear As Day', 'Letting It Go', 'Oblivion']) {
      expect(damage(echo, line, { echoDmg: 100 }) / damage(echo, line, {}), line).toBeCloseTo(2, 6)
      expect(damage(echo, line, { basicDmg: 100 }), line).toBeCloseTo(damage(echo, line, {}), 6)
      expect(damage(chafe, line, { basicDmg: 100 }) / damage(chafe, line, {}), line).toBeCloseTo(2, 6)
    }
    const tracing = 'Basic Attack - Tracing Forms Stage 3'
    expect(damage(echo, tracing, { basicDmg: 100 }) / damage(echo, tracing, {})).toBeCloseTo(2, 6)
  })

  it('is compared with builds in the same set when she wears one for the team', () => {
    const wishes = 'wishes-of-quiet-snowfall'
    expect(ROLE_SETS.lucilla[0].sets[0]).toEqual([wishes])
    expect(setsOf(wearing(Array(5).fill(wishes)))).toEqual([Array(5).fill(wishes).join()])
    // Four pieces, or a set for her other mode: the two for Glacio Chafe, next to the worn sets
    expect(setsOf(wearing([...Array(4).fill(wishes), 'moonlit-clouds'])).length).toBe(3)
    expect(setsOf(wearing(Array(5).fill('freezing-frost'))).length).toBe(3)
  })
})
