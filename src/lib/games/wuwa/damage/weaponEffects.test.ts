import {
  characterHits,
  type DamageSetup,
  DEFAULT_ENEMY,
  defaultRotation,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import { NOT_TRIGGERED } from 'lib/games/wuwa/damage/setTriggers'
import {
  resolveWuwaWeaponEffects,
  WEAPON_EFFECTS,
  WEAPONS_WITHOUT_EFFECTS,
} from 'lib/games/wuwa/damage/weaponEffects'
import {
  CHARACTERS,
  WEAPONS,
} from 'lib/games/wuwa/data/gameData'
import {
  wuwaDamageDefaults,
  type WuwaDamageSettings,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { optimizeEchoes } from 'lib/games/wuwa/optimizer/echoOptimizer'
import {
  computeWuwaStats,
  type WuwaStats,
} from 'lib/games/wuwa/stats/computeStats'
import { WEAPON_TEAM_BUFFS } from 'lib/games/wuwa/team/weaponBuffs'
import type {
  CharacterState,
  Cost,
  Echo,
  StatKey,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// What a Resonator's own weapon adds to rotation damage, with numbers worked out by hand from the weapon text

const resonator = (charId: string, weaponId?: string, refinement = 1): CharacterState => ({
  charId,
  level: 90,
  sequence: 0,
  weaponId,
  weaponLevel: 90,
  refinement,
  minorFortes: true,
  echoIds: [null, null, null, null, null],
})

const effects = (charId: string, weaponId: string, options: { rank?: number, team?: string[], settings?: Record<string, boolean | number> } = {}) =>
  resolveWuwaWeaponEffects(resonator(charId, weaponId, options.rank), options.settings ?? {}, options.team ?? [])

type Teammate = [charId: string, weaponId: string, refinement?: number]

function setupOf(character: CharacterState, team: Teammate[] = [], settings: Partial<WuwaDamageSettings> = {}, byDamage = true) {
  const roster = { characters: [character, ...team.map(([id, weapon, rank]) => resonator(id, weapon, rank))], echoes: [] }
  return wuwaDamageSetup(
    character,
    { ...wuwaDamageDefaults(character.charId), teammates: team.map(([id]) => id), ...settings },
    [],
    undefined,
    byDamage,
    roster,
  )
}

const stats: WuwaStats = {
  hp: 40000,
  atk: 1000,
  def: 1000,
  critRate: 10,
  critDmg: 150,
  energyRegen: 100,
  healingBonus: 0,
  elementDmg: 0,
  basicDmg: 0,
  heavyDmg: 0,
  skillDmg: 0,
  libDmg: 0,
}

// One line's damage with the weapon's hit-by-hit effects (not its stat bonuses) against the same line without
function gain(charId: string, weaponId: string, find: (hit: { label: string, section: string }) => boolean, settings = {}, team: string[] = [], rank = 1) {
  const hit = characterHits(charId).find(find)!
  const plain: DamageSetup = { charId, characterLevel: 90, rotation: { counts: { [hit.key]: 2 }, skillLevel: 10 }, enemy: DEFAULT_ENEMY, baseAtk: 500 }
  const { amplify, lineBuffs, defIgnore, resShred } = effects(charId, weaponId, { settings, team, rank })
  const enemy = { ...DEFAULT_ENEMY, defIgnore, resShred }
  return rotationDamage(stats, { ...plain, amplify, lineBuffs, enemy }) / rotationDamage(stats, plain)
}
const label = (start: string) => (hit: { label: string }) => hit.label.startsWith(start)
// Level 90 against level 100: 1520 / (1520 + 1592 x (1 - ignored))
const def = (ignored: number) => 3112 / (1520 + 1592 * (1 - ignored))

describe('own weapon effects', () => {
  it('cover every weapon, or say why there is nothing to count', () => {
    for (const id of Object.keys(WEAPONS)) expect(id in WEAPON_EFFECTS, id).toBe(!(id in WEAPONS_WITHOUT_EFFECTS))
    for (const id of [...Object.keys(WEAPON_EFFECTS), ...Object.keys(WEAPONS_WITHOUT_EFFECTS)]) expect(WEAPONS[id], id).toBeDefined()
    // Every weapon with a team part has the wielder's share too, but the one that only helps the incoming Resonator
    expect(Object.keys(WEAPON_TEAM_BUFFS).filter((id) => !(id in WEAPON_EFFECTS))).toEqual(['static-mist'])
  })

  it('have unique ids, a toggle, and someone who can hold the weapon starts with each one on', () => {
    // sword18 needs low HP, Yearning Mind Suoming's Seal Master, which starts off, and nobody with pistols gains Unison
    const alwaysOff = ['own-weapon-sword18', 'own-weapon-unspoken-rue-yearning', 'own-weapon-lullaby-unison-team']
    for (const [weaponId, { weaponType }] of Object.entries(WEAPONS)) {
      const holders = Object.keys(CHARACTERS).filter((id) => CHARACTERS[id].weaponType === weaponType)
      // Teammates who bring every status and Tune state between them
      const all = holders.flatMap((id) => [['phoebe', 'ciaccona'], ['luuk-herssen', 'chisa']].map((team) => effects(id, weaponId, { team }).applied))
      const ids = new Set(all.flat().map((applied) => applied.effect.id))
      for (const applied of all) expect(new Set(applied.map((one) => one.effect.id)).size).toBe(applied.length)
      expect(all.flat().every((one) => one.effect.toggle)).toBe(true)
      for (const id of ids) if (!alwaysOff.includes(id)) expect(all.flat().some((one) => one.effect.id === id && one.counted), id).toBe(true)
    }
  })

  it('grow with the Rank, evenly or as listed', () => {
    expect(effects('jinhsi', 'ages-of-harvest').bonus).toEqual({ skillDmg: 48 })
    expect(effects('jinhsi', 'ages-of-harvest', { rank: 5 }).bonus).toEqual({ skillDmg: 96 })
    expect(effects('augusta', 'aureate-zenith', { rank: 3 }).bonus).toEqual({ atkPct: 15.1, heavyDmg: 22.6 })
    expect(effects('jiyan', 'autumntrace', { rank: 2, settings: { 'own-weapon-autumntrace': 3 } }).bonus.atkPct).toBeCloseTo(6.2 * 3, 9)
  })

  it('start off when the kit can\'t trigger them, and can be switched on', () => {
    const jinhsi = effects('jinhsi', 'thunderflare-dominion')
    expect(jinhsi.applied.map(({ counted, reason }) => [counted, reason])).toEqual([[true, undefined], [false, NOT_TRIGGERED]])
    expect(effects('jinhsi', 'thunderflare-dominion', { settings: { 'own-weapon-thunderflare-dominion-shield': 5 } }).lineBuffs[0].defIgnore).toBe(36)
    // A teammate's Spectro Frazzle is enough to hit an enemy with it
    expect(effects('zani', 'legend-of-drunken-hero').bonus).toEqual({})
    expect(effects('zani', 'legend-of-drunken-hero', { team: ['phoebe'] }).bonus).toEqual({ atkPct: 16 })
    // Another element
    expect(effects('camellya', 'unspoken-rue').applied[2]).toMatchObject({ counted: false, reason: 'Doesn\'t help a non-electro Resonator' })
  })

  it('count short one-off buffs for part of the time', () => {
    expect(effects('carlotta', 'last-dance').bonus.skillDmg).toBe(48)
    expect(effects('chixia', 'last-dance').bonus.skillDmg).toBeCloseTo(48 * 0.45, 9)
  })

  it('amplify, ignore DEF and RES, for the hits they name', () => {
    // Azure Oath: Heavy Attack DMG Amplified 36%, 12% DEF ignored; nothing for a Basic Attack
    const heavy = characterHits('yangyang-xuanling').find((hit) => hit.terms.every(([type]) => type === 'heavy'))!
    const basic = characterHits('yangyang-xuanling').find((hit) => hit.terms.every(([type]) => type === 'basic'))!
    expect(gain('yangyang-xuanling', 'azure-oath', (hit) => hit.label === heavy.label && hit.section === heavy.section)).toBeCloseTo(1.36 * def(0.12), 9)
    expect(gain('yangyang-xuanling', 'azure-oath', (hit) => hit.label === basic.label && hit.section === basic.section)).toBeCloseTo(1, 9)
    // Blazing Justice: 8% DEF ignored by everything, 16% at Rank 5
    expect(gain('zani', 'blazing-justice', label('Stage 1'), {}, [], 5)).toBeCloseTo(def(0.16), 9)
    // Blooming Jadehaven: Resonance Skill DMG Amplified 36%, 10% of the 10% Electro RES ignored
    expect(gain('hsin', 'blooming-jadehaven', label('Resonance Skill - Answering Form'))).toBeCloseTo(1.36 / 0.9, 9)
    // Everbright Polestar: 32% DEF and 10% Fusion RES for Resonance Liberation DMG
    const liberation = characterHits('aemeath').find((hit) => hit.terms.every(([type]) => type === 'liberation'))!
    expect(gain('aemeath', 'everbright-polestar', (hit) => hit.label === liberation.label)).toBeCloseTo(def(0.32) / 0.9, 9)
  })

  it('keep what needs the wielder on the field off Coordinated Attacks, and the other way round', () => {
    const offField = { 'own-weapon-stringmaster-off-field': true }
    // 12% of the 500 base ATK on 1,000 ATK
    expect(gain('yinlin', 'stringmaster', label('Judgment Strike'), offField)).toBeCloseTo(1.06, 9)
    expect(gain('yinlin', 'stringmaster', label('Magnetic Roar'), offField)).toBeCloseTo(1, 9)
    const [on, off] = effects('zhezhi', 'rime-draped-sprouts').lineBuffs
    expect(on).toMatchObject({ types: ['basic'], field: 'on', dmgBonus: 36 })
    expect(off).toMatchObject({ types: ['basic'], field: 'off', dmgBonus: 52 })
    expect(gain('zhezhi', 'rime-draped-sprouts', label('Inklit Spirit'))).toBeCloseTo(1.52, 9)
  })

  it('give Calcharo his Crit in the Lawless Zone only', () => {
    // Crit Rate 10% -> 100%, Crit DMG 150% -> 186%
    expect(gain('calcharo', 'old-fang', label('"Death Messenger"'))).toBeCloseTo(1.86 / 1.05, 9)
    expect(gain('calcharo', 'old-fang', (hit) => hit.section === 'liberation' && hit.label.startsWith('Skill'))).toBeCloseTo((1 + 0.1 * 0.86) / 1.05, 9)
    expect(effects('jiyan', 'old-fang').applied).toEqual([])
  })

  it('swap Binding Mind for Yearning Mind while Suoming is Seal Master', () => {
    expect(effects('suoming', 'unspoken-rue').bonus).toEqual({ electroDmg: 54 })
    const sealed = effects('suoming', 'unspoken-rue', { settings: { 'suoming-seal-master': true } })
    expect(sealed.bonus).toEqual({ electroDmg: 30 })
    expect(sealed.lineBuffs).toEqual([{ field: 'on', dmgBonus: 40 }])
    expect(sealed.applied[1].reason).toBe('Replaced by Yearning Mind')
  })

  it('reach the main echo\'s hits when they name no lines', () => {
    const rotation = { counts: {}, skillLevel: 10, echo: { id: 'nightmare-inferno-rider', counts: { '0': 1 } } }
    const plain: DamageSetup = { charId: 'suoming', characterLevel: 90, rotation, enemy: DEFAULT_ENEMY }
    const ratio = (lineBuffs: DamageSetup['lineBuffs']) => rotationDamage(stats, { ...plain, lineBuffs }) / rotationDamage(stats, plain)
    expect(ratio([{ field: 'on', dmgBonus: 40 }])).toBeCloseTo(1.4, 9)
    expect(ratio([{ types: ['basic'], dmgBonus: 40 }, { field: 'off', dmgBonus: 40 }, { section: 'skill', dmgBonus: 40 }])).toBeCloseTo(1, 9)
  })
})

describe('own weapon effects in the damage setup', () => {
  it('count only when ranking by rotation damage, never on the stat screen', () => {
    const character = resonator('augusta', 'thunderflare-dominion')
    const heavy = (byDamage: boolean) => setupOf(character, [], {}, byDamage).combatBonus.heavyDmg ?? 0
    expect(heavy(true) - heavy(false)).toBe(20)
    expect(computeWuwaStats(character, []).stats.heavyDmg).toBe(0)
  })

  it('give nothing without a weapon', () => {
    const { weapon } = setupOf(resonator('augusta'))
    expect(weapon).toMatchObject({ applied: [], bonus: {}, amplify: {}, defIgnore: 0, resShred: 0, lineBuffs: [] })
    expect(setupOf(resonator('augusta', 'not-a-weapon')).weapon.applied).toEqual([])
  })

  it('give a team passive to its wielder once, whoever has the higher Rank', () => {
    // Skull Thrasher: ATK +24% at Rank 1, +48% at Rank 5
    const total = (mine: number, theirs?: number) => {
      const setup = setupOf(resonator('rebecca', 'skull-thrasher', mine), theirs ? [['lucy', 'skull-thrasher', theirs]] : [['lucy', 'spectral-trigger']])
      const bare = setupOf(resonator('rebecca'), [['lucy', 'spectral-trigger']])
      return { atk: (setup.combatBonus.atkPct ?? 0) - (bare.combatBonus.atkPct ?? 0), share: setup.weapon.applied[2] }
    }
    expect(total(1).atk).toBeCloseTo(24, 9)
    expect(total(1, 1).atk).toBeCloseTo(24, 9)
    expect(total(1, 1).share).toMatchObject({ counted: false, reason: 'Same weapon effect as Lucy\'s' })
    expect(total(1, 5).atk).toBeCloseTo(48, 9)
    expect(total(5, 1).atk).toBeCloseTo(48, 9)
    expect(total(5, 1).share.counted).toBe(true)
  })

  it('add the parts to the kit\'s and the team\'s', () => {
    const { damageSetup, kit } = setupOf(resonator('cartethyia', 'defiers-thorn'), [['ciaccona', 'woodland-aria'], ['rover-aero', 'bloodpacts-pledge']])
    const bare = setupOf(resonator('cartethyia'), [['ciaccona', 'woodland-aria'], ['rover-aero', 'bloodpacts-pledge']]).damageSetup
    expect(damageSetup.enemy.defIgnore - bare.enemy.defIgnore).toBe(8)
    expect(damageSetup.amplify.all! - bare.amplify.all!).toBe(20)
    expect(damageSetup.lineBuffs.length).toBeGreaterThanOrEqual(kit.lineBuffs.length)
  })

  it('show the always-on parts on the stat screen instead', () => {
    const crit = (weaponId?: string) => computeWuwaStats({ ...resonator('brant', weaponId), minorFortes: false }, []).stats.critRate
    // Unflickering Valor: Crit Rate +8% always on; its secondary stat is another one or adds to it
    const { secondary, passiveStats } = WEAPONS['unflickering-valor']
    expect(passiveStats!['1']).toEqual({ critRate: 8 })
    expect(crit('unflickering-valor') - crit()).toBeCloseTo(8 + (secondary.stat === 'critRate' ? secondary.byLevel['90'] : 0), 6)
    expect(WEAPONS['defiers-thorn'].passiveStats!['5']).toEqual({ hpPct: 24 })
    expect(WEAPONS['old-fang'].passiveStats!['1']).toEqual({ libDmg: 12 })
  })
})

describe('the echo search with own weapon effects', () => {
  // A small made-up inventory, the same every run
  const MAINS: Record<Cost, StatKey[]> = { 4: ['critRate', 'critDmg', 'atkPct'], 3: ['electroDmg', 'atkPct'], 1: ['atkPct', 'hpPct'] }
  const SUBS = ['critRate', 'critDmg', 'atkPct', 'heavyDmg', 'basicDmg', 'libDmg', 'skillDmg'] as const
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]
  const echoes: Echo[] = ([4, 3, 3, 1, 1] as Cost[]).flatMap((cost, c) =>
    Array.from({ length: 3 }, (_, i) => ({
      id: `e${c}-${i}`,
      defId: `d${c}-${i}`,
      cost,
      setId: pick(['void-thunder', 'lingering-tunes']),
      mainStat: pick(MAINS[cost]),
      level: 25,
      substats: SUBS.filter(() => random() < 0.6).slice(0, 5).map((stat) => ({ stat, value: 6 + 4 * random() })),
    }))
  )

  function bruteForce(score: (list: Echo[]) => number): number[] {
    const scores: number[] = []
    const walk = (start: number, chosen: Echo[], cost: number) => {
      const room = chosen.length < 5 && echoes.some((echo) => !chosen.includes(echo) && cost + echo.cost <= 12)
      if (!room) scores.push(score(chosen))
      for (let i = start; i < echoes.length; i++) {
        if (chosen.length < 5 && cost + echoes[i].cost <= 12) walk(i + 1, [...chosen, echoes[i]], cost + echoes[i].cost)
      }
    }
    walk(0, [], 0)
    return scores.sort((a, b) => b - a)
  }

  // Crit for some lines, per-line DEF and RES, on and off the field, amplified kinds
  const cases: [string, string, Record<string, boolean | number>][] = [
    ['calcharo', 'old-fang', {}],
    ['augusta', 'thousandfold-deliverance', {}],
    ['aemeath', 'everbright-polestar', {}],
    ['zhezhi', 'rime-draped-sprouts', {}],
    ['suoming', 'unspoken-rue', { 'suoming-seal-master': true }],
    ['suoming', 'somnoire-anchor', { 'own-weapon-somnoire-anchor': 10 }],
  ]
  for (const [charId, weaponId, combatSettings] of cases) {
    it(`finds the same top 5 as trying every loadout: ${charId} with ${weaponId}`, () => {
      const character = resonator(charId, weaponId)
      const { combatBonus, damageSetup } = setupOf(character, [], { combatSettings, rotation: defaultRotation(charId) })
      const outcome = optimizeEchoes({
        character,
        characters: [character],
        echoes,
        filters: { mainStats: {}, twoPieceSets: [], excludeEquippedByOthers: false },
        minStats: {},
        target: { kind: 'damage', setup: damageSetup },
        limit: 5,
        teamBonus: combatBonus,
      })
      if (!outcome.ok) throw new Error(outcome.reason)
      const expected = bruteForce((list) => rotationDamage(computeWuwaStats(character, list, combatBonus).stats, damageSetup)).slice(0, 5)
      expect(outcome.truncated).toBe(false)
      expect(outcome.builds.map((build) => build.score / expected[0])).toEqual(expected.map((score) => expect.closeTo(score / expected[0], 9)))
    })
  }
})

describe('Tune Strain for weapons', () => {
  it('comes from Denia only in the teams where she plays that mode', () => {
    const counted = (team: string[]) => effects('jianxin', 'pulsation-bracer', { team }).applied.some((entry) => entry.counted)
    expect([counted(['denia']), counted(['denia', 'qingxiao']), counted(['luuk-herssen'])]).toEqual([false, true, true])
  })
})
