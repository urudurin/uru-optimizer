import {
  characterHits,
  type DamageSetup,
  DEFAULT_ENEMY,
  defaultRotation,
  NO_DEBUFFS,
  rotationDamage,
  rotationModes,
} from 'lib/games/genshin/damage/damage'
import {
  genshinDamageDefaults,
  genshinDamageSetup,
} from 'lib/games/genshin/optimizer/damageSetup'
import type { GenshinCharacter } from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const character = (id: string, element: 'Cryo' | 'Electro' | 'Anemo', constellation = 0, weapon?: string): GenshinCharacter => ({
  id,
  name: id,
  element,
  level: 90,
  ascension: 6,
  constellation,
  talents: { auto: 9, skill: 9, burst: 9 },
  ...(weapon ? { weapon: { id: weapon, name: weapon, rarity: 5, level: 90, ascension: 6, refinement: 1 } } : {}),
  artifactIds: {},
  stats: {},
  statsDate: '',
})

function setupFor(open: GenshinCharacter, teammates: GenshinCharacter[] = [], combatSettings = {}, set?: string) {
  const settings = { ...genshinDamageDefaults(open.id, open.constellation), teammates: teammates.map((c) => c.id), onField: true, combatSettings }
  return genshinDamageSetup(open, settings, set, { characters: [open, ...teammates], artifacts: [] })
}

const line = (id: string, key: string, count = 1) => ({ counts: { [key]: count }, infusion: false, reaction: 'none' as const, reactionShare: 100 })
const PURGE = 'skill:Will to Purge Stellar-Conduct DMG'
// 100% ATK of Stellar damage at 10% RES and no Elemental Mastery is ATK x 0.9; Danica's own passive gives 14% at 2,000 ATK
const stats = { atk: 2000, critRate: 50, critDmg: 100 }
const purge = 2000 * 1.356736 * 1.14 * 0.9

const danica = (extra: Partial<DamageSetup> = {}): DamageSetup => ({
  characterId: 'Danica',
  characterLevel: 90,
  element: 'Electro',
  rotation: line('Danica', PURGE),
  talents: { auto: 9, skill: 9, burst: 9 },
  enemy: DEFAULT_ENEMY,
  debuffs: NO_DEBUFFS,
  ...extra,
})

describe('Anastasya and Danica', () => {
  it('counts only lines they have by default, one Blessing at a time', () => {
    for (const [id, constellation] of [['Anastasya', 0], ['Anastasya', 6], ['Danica', 0]] as const) {
      const keys = new Set(characterHits(id).map((hit) => hit.key))
      for (const elements of [[], ['Anemo' as const], ['Electro' as const, 'Anemo' as const]]) {
        expect(Object.keys(defaultRotation(id, elements, [], constellation).counts).filter((key) => !keys.has(key))).toEqual([])
      }
    }
    const names = (elements: ('Anemo' | 'Electro')[]) => Object.keys(defaultRotation('Anastasya', elements).counts).join()
    expect(names([])).not.toMatch(/Swirl|Palestar|Triumph|New World/)
    expect(names(['Anemo'])).toMatch(/Stellar Swirl/)
    expect(names(['Anemo'])).not.toMatch(/Stellar-Conduct/)
    expect(names(['Anemo', 'Electro'])).not.toMatch(/Swirl/)
  })

  it('has an off-field mode: Blessing of Love, Palestar Crown lines, no Accolade of her own until C1', () => {
    const keys = new Set(characterHits('Anastasya').map((hit) => hit.key))
    for (const constellation of [0, 1, 6]) {
      for (const elements of [[], ['Anemo' as const]]) {
        const [on, off] = rotationModes('Anastasya', elements, constellation)
        expect([...Object.keys(on.counts), ...Object.keys(off.counts)].filter((key) => !keys.has(key))).toEqual([])
        expect(on.counts).toEqual(defaultRotation('Anastasya', elements, [], constellation).counts)
        expect(Object.keys(off.counts).join()).not.toMatch(/Hold|Doom|Evernight|-Hit/)
      }
    }
    const [on, off] = rotationModes('Anastasya')
    expect(off.onField).toBe(false)
    const critDmg = (constellation: number, settings: Record<string, boolean | number>) =>
      setupFor(character('Anastasya', 'Cryo', constellation), [], settings).resolvedCombat.premod.critDmg ?? 0
    expect(critDmg(0, on.combatSettings)).toBe(48)
    expect(critDmg(0, off.combatSettings)).toBe(0)
    expect(critDmg(1, rotationModes('Anastasya', [], 1)[1].combatSettings)).toBe(12)
    expect(setupFor(character('Anastasya', 'Cryo'), [], off.combatSettings).damageSetup.reactionBonus?.stellarconduct).toBe(28.5)
    expect(rotationModes('Danica')).toEqual([])
  })

  it('treats replaced Normal Attacks as Normal Attack DMG and Doom as Skill DMG', () => {
    const category = (id: string, key: string) => characterHits(id).find((hit) => hit.key === key)?.category
    expect(category('Anastasya', 'skill:5-Hit Cryo DMG ×3')).toBe('normal')
    expect(category('Anastasya', 'burst:Doom 1-Hit Cryo DMG ×5')).toBe('skill')
    expect(category('Danica', 'skill:Storm Anchor Normal Attack 1-Hit Electro DMG')).toBe('normal')
  })

  it('adds Will to Purge\'s own DMG Bonus and CRIT from ATK to that line only', () => {
    expect(rotationDamage(stats, danica())).toBeCloseTo(purge * 1.5, 2)
    const special = { bonus: 60, critFromAtk: { rate: 0.005, rateCap: 10, dmg: 0.05, dmgCap: 100 } }
    const hitBuffs = [{ labels: ['Will to Purge Stellar-Conduct DMG'], special }]
    // +60% DMG; 2,000 ATK gives CRIT Rate +10 and CRIT DMG +100
    expect(rotationDamage(stats, danica({ hitBuffs }))).toBeCloseTo(purge * 1.6 * (1 + 0.6 * 2), 2)
    const protect = line('Danica', 'skill:Will to Protect Stellar-Conduct DMG')
    expect(rotationDamage(stats, danica({ hitBuffs, rotation: protect }))).toBeCloseTo(rotationDamage(stats, danica({ rotation: protect })), 6)
  })

  it('adds flat DMG from her ATK to a limited number of hits (C2)', () => {
    const flat = 5 * 2000 * 0.9 * 1.5
    const specialFlatPerAtk = { stellarconduct: { perAtk: 500, hits: 5 } }
    const at = (count: number) => rotationDamage(stats, danica({ rotation: line('Danica', PURGE, count), specialFlatPerAtk }))
    expect(at(1)).toBeCloseTo(purge * 1.5 + flat, 2)
    expect(at(10)).toBeCloseTo(10 * purge * 1.5 + 5 * flat, 1)
  })

  it('raises triggered Stellar Swirls by 10%, not talent hits', () => {
    const base = danica({ characterId: 'Anastasya', element: 'Cryo' })
    const ratio = (key: string) =>
      rotationDamage(stats, { ...base, rotation: line('Anastasya', key), stellarSwirlBase: 10 })
      / rotationDamage(stats, { ...base, rotation: line('Anastasya', key) })
    expect(ratio('reaction:stellarvortex2')).toBeCloseTo(1.1, 6)
    expect(ratio('skill:5-Hit Stellar Swirl DMG')).toBeCloseTo(1, 6)
  })

  it('gives teammates RES shred, ATK, Accolades and elevation', () => {
    const c0 = setupFor(character('Anastasya', 'Cryo'), [character('Danica', 'Electro')])
    expect(c0.damageSetup.debuffs.resShred).toEqual({ Electro: 30, Cryo: 30 })
    expect(c0.damageSetup.baseBonus?.stellarconduct).toBeGreaterThan(0)
    expect(c0.damageSetup.elevation).toEqual({})
    const c6 = setupFor(character('Anastasya', 'Cryo', 6), [character('Danica', 'Electro', 6)])
    // Her own 5% (C2) and 20% (C6, Honor), Danica's 15%
    expect(c6.damageSetup.elevation).toEqual({ stellarconduct: 40, stellarswirl: 25 })
    expect(c6.teamResult.total.atk).toBeGreaterThan(c0.teamResult.total.atk! * 2)

    const buffed = setupFor(character('Danica', 'Electro'), [character('Anastasya', 'Cryo')]).teamResult
    // Her Accolade, and a third of Anastasya's
    expect(buffed.premod.critDmg).toBeCloseTo(12 + 4, 6)
    expect(buffed.specialBonus).toEqual({ stellarconduct: 28.5, stellarswirl: 28.5 })
    const c4 = setupFor(character('Danica', 'Electro'), [character('Anastasya', 'Cryo', 4)]).teamResult
    // C1: the split Accolade counts three times; C4: x1.3; Elemental Mastery for non-Cryo members
    expect(c4.premod.critDmg).toBeCloseTo((12 + 12) * 1.3, 6)
    expect(c4.premod.elementalMastery).toBeCloseTo((60 + 60) * 1.3, 6)
  })

  it('switches Anastasya\'s Blessing, and adds Silverdawn\'s and Epochal Advent\'s Stellar CRIT', () => {
    const honor = setupFor(character('Anastasya', 'Cryo', 2)).damageSetup
    expect(honor.hitBuffs?.[0].scale).toBe(0.3)
    expect(honor.reactionBonus?.stellarconduct ?? 0).toBe(0)
    const love = setupFor(character('Anastasya', 'Cryo', 2), [], { 'anastasya-blessing': 1 }).damageSetup
    expect(love.hitBuffs).toEqual([])
    expect(love.reactionBonus?.stellarconduct).toBe(28.5)
    const geared = setupFor(character('Anastasya', 'Cryo', 2, 'Silverdawn'), [], { 'anastasya-blessing': 1 }, 'EpochalAdvent').damageSetup
    expect(geared.specialCrit?.stellarconduct).toEqual({ rate: 40, dmg: 90 })
  })
})
