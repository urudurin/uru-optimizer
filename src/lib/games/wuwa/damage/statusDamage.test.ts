import { resolveWuwaCombat } from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  type DamageSetup,
  DEFAULT_ENEMY,
  defaultRotation,
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/wuwa/damage/damage'
import {
  countsAsStatus,
  DEFAULT_STATUS_LINES,
  fixedBase,
  fixedLines,
  statusMultiplier,
} from 'lib/games/wuwa/damage/statusDamage'
import { STATUS_KITS } from 'lib/games/wuwa/damage/statusKits'
import { CHARACTERS } from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import type { WuwaStats } from 'lib/games/wuwa/stats/computeStats'
import { STATUS_TEAM_BUFFS } from 'lib/games/wuwa/team/statusBuffs'
import { wuwaTeamBuffsFor } from 'lib/games/wuwa/team/teamBuffs'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const stats: WuwaStats = {
  hp: 40000,
  atk: 2000,
  def: 1000,
  critRate: 60,
  critDmg: 250,
  energyRegen: 130,
  healingBonus: 0,
  elementDmg: 70,
  basicDmg: 20,
  heavyDmg: 20,
  skillDmg: 20,
  libDmg: 20,
}
const stronger = { ...stats, atk: 3000, critDmg: 300, elementDmg: 100 }

// Level 90 against level 100 with 10% RES: DEF 1520 / (1520 + 1592), RES 0.9
const ENEMY = 1520 / 3112 * 0.9

const setup = (charId: string, counts: Record<string, number>, more: Partial<DamageSetup> = {}): DamageSetup => ({
  charId,
  characterLevel: 90,
  rotation: { counts, skillLevel: 10, ...more.rotation },
  enemy: DEFAULT_ENEMY,
  ...more,
})
const damage = (charId: string, counts: Record<string, number>, more?: Partial<DamageSetup>, build = stats) =>
  rotationDamage(build, setup(charId, counts, more))

const character = (charId: string, sequence = 0): CharacterState => ({
  charId,
  level: 90,
  sequence,
  weaponId: null,
  refinement: 1,
  minorFortes: true,
  echoIds: [],
} as unknown as CharacterState)

describe('Negative Status, Tune and Hack damage', () => {
  it('has the multipliers per stack of the source', () => {
    // The datamine's own Zani rows: 30%, 54.39% ... 249.51%
    expect(statusMultiplier('frazzle', 1)).toBeCloseTo(30)
    expect(statusMultiplier('frazzle', 10)).toBeCloseTo(249.51)
    expect(statusMultiplier('erosion', 1)).toBe(45)
    expect(statusMultiplier('erosion', 3)).toBe(225)
    expect(statusMultiplier('burst', 10)).toBeCloseTo(575)
    // Below zero on paper
    expect(statusMultiplier('burst', 2)).toBe(0)
    expect(statusMultiplier('chafe', 10)).toBeCloseTo(203.78)
    expect(statusMultiplier('chafe', 0)).toBe(0)
    expect(fixedBase('flare', 90)).toBe(3674)
    expect(fixedBase('flare', 80)).toBe(2005)
    expect(fixedBase('tune', 90)).toBe(10027)
    expect(fixedBase('hack', 90, 'common')).toBe(716)
  })

  it('is fixed: base x multiplier x DEF x RES, the same for every build', () => {
    const counts = { 'status:frazzle': 4 }
    const rotation = { counts, skillLevel: 10, statusStacks: { frazzle: 5 } }
    const expected = 4 * 3674 * (24.39 * 5 + 5.61) / 100 * ENEMY
    expect(damage('rover-spectro', counts, { rotation })).toBeCloseTo(expected)
    expect(damage('rover-spectro', counts, { rotation }, stronger)).toBeCloseTo(expected)
    // Only its own DMG Amplified reaches it
    expect(damage('rover-spectro', counts, { rotation, amplify: { all: 50, basic: 50, erosion: 50 } })).toBeCloseTo(expected)
    expect(damage('rover-spectro', counts, { rotation, amplify: { frazzle: 100, status: 30 } })).toBeCloseTo(expected * 2.3)
  })

  it('works a Tune Rupture Response out from the Tune base and Tune Break Boost', () => {
    const response = characterHits('lynae').find((hit) => hit.label.startsWith('Tune Rupture Response'))!
    const one = 10027 * 18.8075 * ENEMY
    // Lynae starts with 10
    expect(damage('lynae', { [response.key]: 1 })).toBeCloseTo(one * 1.1)
    expect(damage('lynae', { [response.key]: 1 }, { tuneBreakBoost: 40 }, stronger)).toBeCloseTo(one * 1.5)
    expect(damage('lynae', { [response.key]: 1 }, { enemy: { ...DEFAULT_ENEMY, tuneClass: 'common' } })).toBeCloseTo(one * 1.1 * 716 / 10027)
  })

  it('counts Tune Break for anyone', () => {
    expect(damage('verina', { 'tune:break': 1 })).toBeCloseTo(10027 * 16 * ENEMY)
    expect(fixedLines('verina').map((line) => line.key)).toEqual(['tune:break'])
  })

  it('raises the whole rotation with Tune Strain - Interfered', () => {
    const counts = { [characterHits('luuk-herssen')[0].key]: 1 }
    const plain = damage('luuk-herssen', counts)
    // 0.12% x (10 + 40) x 2 stacks, and 5% Amplified per 10 points
    expect(damage('luuk-herssen', counts, { tuneBreakBoost: 40, tuneStrain: 2 })).toBeCloseTo(plain * 1.12)
    expect(damage('luuk-herssen', counts, { tuneBreakBoost: 40, amplifyPerBoost: [{ per: 0.5, max: 30 }] })).toBeCloseTo(plain * 1.25)
    expect(damage('luuk-herssen', counts, { tuneBreakBoost: 90, amplifyPerBoost: [{ per: 0.5, max: 30 }] })).toBeCloseTo(plain * 1.3)
  })

  it('only takes boosts that name the line or its type', () => {
    const [response] = characterHits('lucy').filter((hit) => hit.label.startsWith('Hack Response'))
    const counts = { [response.key]: 1 }
    const plain = damage('lucy', counts)
    const more = (sequence: number) => {
      const kit = resolveWuwaCombat('lucy', sequence, {})
      return damage('lucy', counts, { lineScale: kit.lineScale, lineBuffs: kit.lineBuffs })
    }
    expect(more(3)).toBeCloseTo(plain * 1.65)
    expect(more(6)).toBeCloseTo(plain * 1.65 * 1.6)
    // A buff on everything she does isn't about Hack damage
    expect(damage('lucy', counts, { lineBuffs: [{ taken: 40, dmgBonus: 100 }], lineScale: [{ section: 'forte', scale: 1 }] })).toBeCloseTo(plain)
  })

  it('gives Zani the Spectro Frazzle DMG Amplified on the attacks that count as it', () => {
    const slash = characterHits('zani').find((hit) => hit.label.startsWith('Heavy Slash - Daybreak'))!
    const basic = characterHits('zani').find((hit) => hit.section === 'normal')!
    expect(damage('zani', { [slash.key]: 1 }, { amplify: { frazzle: 100 } })).toBeCloseTo(damage('zani', { [slash.key]: 1 }) * 2)
    expect(damage('zani', { [basic.key]: 1 }, { amplify: { frazzle: 100 } })).toBeCloseTo(damage('zani', { [basic.key]: 1 }))
    expect(characterHits('zani').filter((hit) => countsAsStatus('zani', hit)).length).toBeGreaterThan(4)
    expect(characterHits('cartethyia').filter((hit) => countsAsStatus('cartethyia', hit)).length).toBeGreaterThan(0)
  })

  it('adds the hits a kit has no line for', () => {
    const { extraHits } = resolveWuwaCombat('aemeath', 0, {})
    // 15 hits, a third of them with 10 Rupturous Trail (+40%), and 20 from Stardust Resonance; Tune Break Boost 10
    expect(damage('aemeath', {}, { extraHits })).toBeCloseTo((15 * (1 + 0.4 / 3) + 20) * 10027 * 1.0935 * 1.1 * ENEMY)
    expect(resolveWuwaCombat('hiyuki', 0, {}).extraHits).toEqual([])
    expect(resolveWuwaCombat('hiyuki', 0, { 'hiyuki-snow-rust': 2 }).extraHits[0]).toMatchObject({ type: 'chafe', multiplier: 102 })
  })

  it('splits into breakdown lines that add up', () => {
    for (const id of ['hiyuki', 'lynae', 'aemeath', 'luuk-herssen', 'cartethyia', 'zani']) {
      const kit = resolveWuwaCombat(id, 6, {})
      const full = setup(id, {}, { ...kit, rotation: defaultRotation(id) })
      const lines = rotationLines(id, full.rotation, full.extraHits).filter((line) => line.count > 0)
      const sum = lines.reduce((total, line) => total + rotationDamage(stats, { ...full, rotation: singleLineRotation(full.rotation, line) }), 0)
      expect(sum / rotationDamage(stats, full), id).toBeCloseTo(1)
    }
  })

  it('reaches the default rotations, with stacks', () => {
    expect(defaultRotation('hiyuki')).toMatchObject({ counts: { 'status:chafe': 23 }, statusStacks: { chafe: 10 } })
    expect(defaultRotation('verina').statusStacks).toBeUndefined()
    for (const [id, lines] of Object.entries(DEFAULT_STATUS_LINES)) {
      const keys = fixedLines(id).map((line) => line.key)
      for (const kind of Object.keys(lines)) expect(keys, id).toContain(`status:${kind}`)
    }
  })

  it('counts teammates only where they help', () => {
    const team = (receiver: string, mate: string, settings = {}, sequence = 0) =>
      wuwaTeamBuffsFor(character(receiver), { teammates: [mate], settings }, { characters: [character(mate, sequence)], echoes: [] })
    expect(team('cartethyia', 'ciaccona').amplify.erosion).toBe(100)
    expect(team('verina', 'ciaccona').amplify.erosion).toBeUndefined()
    // Phoebe starts in Absolution, but plays Confession for Zani
    expect(team('rover-spectro', 'phoebe').amplify.frazzle).toBeUndefined()
    expect(team('rover-spectro', 'phoebe', { 'phoebe:confession-frazzle': true }).amplify.frazzle).toBe(100)
    expect(team('zani', 'phoebe').amplify.frazzle).toBe(100)
    expect(team('luuk-herssen', 'lynae').tuneBreakBoost).toBe(40)
    expect(team('lucy', 'rebecca').tuneBreakBoost).toBe(30)
    expect(team('anna', 'rebecca').tuneBreakBoost).toBe(0)
    expect(team('hiyuki', 'chisa', {}, 6).amplify.status).toBe(30)
  })

  it('raises the Aero Erosion limit from 3 to 6 with Rover (Aero)', () => {
    expect(defaultRotation('cartethyia').statusStacks).toEqual({ erosion: 2 })
    expect(defaultRotation('cartethyia', ['ciaccona', 'rover-aero']).statusStacks).toEqual({ erosion: 5 })
    expect(defaultRotation('rover-spectro', ['rover-aero']).statusStacks).toEqual({ frazzle: 8 })
    expect(wuwaMetadata('cartethyia').simulation?.rotation?.statusStacks).toEqual({ erosion: 5 })
    const kit = (teammates: string[], settings = {}) => {
      const { amplify, lineBuffs } = resolveWuwaCombat('cartethyia', 0, settings, teammates)
      return [amplify.all, lineBuffs.find((buff) => buff.labelStart === 'Blade of Howling Squall')?.amplify]
    }
    expect(kit(['ciaccona'])).toEqual([30, 60])
    expect(kit(['ciaccona', 'rover-aero'])).toEqual([50, 100])
    expect(kit(['ciaccona'], { 'cartethyia-imprint': 6 })).toEqual([60, 60])
  })

  it('names Resonators who exist, with an id per effect', () => {
    for (const id of [...Object.keys(STATUS_KITS), ...Object.keys(STATUS_TEAM_BUFFS)]) expect(CHARACTERS[id], id).toBeDefined()
    const ids = Object.values(STATUS_KITS).flat().map((effect) => effect.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
