import { resolveWuwaCombat } from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  DEFAULT_ENEMY,
  defaultRotation,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import type { WuwaStats } from 'lib/games/wuwa/stats/computeStats'
import { wuwaTeamBuffsFor } from 'lib/games/wuwa/team/teamBuffs'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// What the check of every Resonator against the in-game text found wrong (Jan 1 2027)

const STATS: WuwaStats = {
  hp: 20000,
  atk: 2000,
  def: 1000,
  critRate: 50,
  critDmg: 200,
  energyRegen: 200,
  healingBonus: 0,
  elementDmg: 0,
  basicDmg: 0,
  heavyDmg: 0,
  skillDmg: 0,
  libDmg: 0,
}

type Settings = Record<string, boolean | number>

// One cast of a line, without the stat bonuses for the whole build
function line(charId: string, label: string, sequence: number, settings: Settings = {}, teammates: string[] = [], stats = STATS) {
  const hit = characterHits(charId).find((entry) => `${entry.section}:${entry.label}`.replace(/ (DMG|Damage)$/, '') === label)
  expect(hit, label).toBeDefined()
  const { lineBuffs, lineScale, retype, statsFromStats, amplify } = resolveWuwaCombat(charId, sequence, settings, teammates)
  return rotationDamage(stats, {
    charId,
    characterLevel: 90,
    rotation: { counts: { [hit!.key]: 1 }, skillLevel: 10 },
    enemy: DEFAULT_ENEMY,
    baseAtk: 1000,
    lineBuffs,
    lineScale,
    retype,
    statsFromStats,
    amplify,
  })
}

// What an effect is worth on a line, against switching it off
const worth = (charId: string, label: string, id: string, off: boolean | number, sequence = 0, teammates: string[] = []) =>
  line(charId, label, sequence, {}, teammates) / line(charId, label, sequence, { [id]: off }, teammates)

const resonator = (charId: string, sequence = 0): CharacterState => ({
  charId,
  level: 90,
  sequence,
  weaponLevel: 90,
  refinement: 1,
  echoIds: [],
  minorFortes: true,
} as unknown as CharacterState)

const buffs = (receiver: CharacterState, mates: CharacterState[]) =>
  Object.fromEntries(
    wuwaTeamBuffsFor(receiver, { teammates: mates.map(({ charId }) => charId), settings: {} }, { characters: [receiver, ...mates], echoes: [] })
      .applied.map(({ key, value }) => [key, value]),
  )

describe('attacks the skill data left out', () => {
  it('has Hounds Roar, which fills Calcharo\'s three Death Messengers', () => {
    const { counts } = defaultRotation('calcharo')
    const string = characterHits('calcharo').filter((hit) => hit.label.startsWith('Hounds Roar'))
    expect(string.length).toBe(5)
    expect(string.reduce((sum, hit) => sum + hit.terms[0][2][9], 0)).toBeCloseTo(937.35, 2)
    expect(string.every((hit) => counts[hit.key] === 3)).toBe(true)
  })

  it('has both strengths of Danjin\'s finishers and plays the full one', () => {
    const { counts } = defaultRotation('danjin')
    expect(counts['forte:Full Energy Chaoscleave Damage']).toBe(1)
    expect(counts['forte:Chaoscleave Damage']).toBeUndefined()
    expect(line('danjin', 'forte:Full Energy Chaoscleave', 0) / line('danjin', 'forte:Chaoscleave', 0)).toBeCloseTo(2.4, 3)
  })
})

describe('kits', () => {
  it('counts what was missing', () => {
    expect(resolveWuwaCombat('lingyang', 0, {}).bonus.glacioDmg).toBe(50)
    expect(resolveWuwaCombat('rebecca', 0, {}).bonus.atkPct).toBe(40)
    expect(worth('encore', 'liberation:Stage 4', 'encore-angry-cosmos', false)).toBeCloseTo(1.1, 6)
    expect(worth('encore', 'normal:Stage 4', 'encore-angry-cosmos', false)).toBeCloseTo(1, 6)
    expect(worth('qiuyuan', 'forte:Thus Spoke the Blade: To Save', 'qiuyuan-quietude', false)).toBeCloseTo(1.5, 6)
    expect(worth('qiuyuan', 'forte:Thus Spoke the Blade: Inkwash Stage 1', 'qiuyuan-quietude', false)).toBeCloseTo(1, 6)
  })

  it('ends Quietude Within with Straw Cape, whose Outro replaces the usual one', () => {
    expect(worth('qiuyuan', 'forte:Thus Spoke the Blade: To Save', 'qiuyuan-quietude', false, 3)).toBeCloseTo(1, 6)
    expect(resolveWuwaCombat('qiuyuan', 3, {}).extraCasts).toContainEqual({ section: 'outro', casts: -1 })
  })

  it('counts attacks as the kind the text says', () => {
    const kind = (charId: string, label: string, stat: 'basicDmg' | 'heavyDmg' | 'libDmg', sequence = 0, settings: Settings = {}) =>
      line(charId, label, sequence, settings, [], { ...STATS, [stat]: 100 }) / line(charId, label, sequence, settings)
    expect(kind('lupa', 'normal:Mid-air Attack - Firestrike', 'heavyDmg')).toBeCloseTo(2, 6)
    expect(kind('lupa', 'normal:Mid-air Attack Stage 3', 'heavyDmg')).toBeCloseTo(1, 6)
    expect(kind('camellya', 'normal:Heavy Attack', 'basicDmg')).toBeCloseTo(2, 6)
    expect(kind('denia', 'normal:Basic Attack - Stagecraft Form Stage 4', 'libDmg', 2)).toBeCloseTo(1, 6)
    expect(kind('denia', 'normal:Basic Attack - Stagecraft Form Stage 4', 'libDmg', 3)).toBeCloseTo(2, 6)
    expect(kind('denia', 'skill:Phantom Bubble - Stagecraft Form', 'libDmg', 3)).toBeCloseTo(1, 6)
    expect(kind('denia', 'skill:Phantom Bubble - Stagecraft Form', 'libDmg', 3, { 'denia-s3-4': true })).toBeCloseTo(2, 6)
  })

  it('keeps Sequences to the attacks they name', () => {
    expect(worth('calcharo', 'liberation:"Necessary Means"', 'calcharo-s3', false, 3)).toBeCloseTo(1, 6)
    expect(worth('calcharo', 'liberation:Hounds Roar Stage 1', 'calcharo-s3', false, 3)).toBeCloseTo(1.25, 6)
    expect(line('changli', 'liberation:Skill', 1) / line('changli', 'liberation:Skill', 0)).toBeCloseTo(1, 6)
    expect(line('changli', 'forte:Flaming Sacrifice', 1) / line('changli', 'forte:Flaming Sacrifice', 0)).toBeCloseTo(1.1, 6)
    const starflash = (settings: Settings) => line('phoebe', 'forte:Heavy Attack: Starflash', 3, settings)
    const neither = { 'phoebe-s3': false, 'phoebe-s3-2': false }
    expect(starflash({ ...neither, 'phoebe-s3-2': true }) / starflash(neither)).toBeCloseTo(3.49, 6)
  })

  it('raises Qingxiao\'s Mindlock limit at Sequence 2 and her Tune Strain response at Sequence 6', () => {
    const reckoning = (sequence: number, stacks: number) =>
      line('qingxiao', 'forte:Heaven\'s Reckoning: Ephemeral Transcendence', sequence, { 'qingxiao-to-know-to-banish': stacks })
    expect(reckoning(0, 25)).toBeCloseTo(reckoning(0, 15), 6)
    expect(reckoning(2, 25)).toBeGreaterThan(reckoning(2, 15))
    expect(resolveWuwaCombat('qingxiao', 6, { 'qingxiao-tune-strain': 2 }).tuneStrain).toBeCloseTo(2.4, 6)
    expect(resolveWuwaCombat('qingxiao', 5, { 'qingxiao-tune-strain': 2 }).tuneStrain).toBe(2)
  })
})

describe('whole-team buffs reach whoever gives them', () => {
  it('counts the Outros for everyone, and not those for the others only', () => {
    // Hsin's Unison Boon isn't her Outro
    const own = (charId: string) => resolveWuwaCombat(charId, 0, { 'hsin-unison-boon': 0 }).amplify.all ?? 0
    for (const charId of ['verina', 'the-shorekeeper', 'buling']) expect(own(charId), charId).toBe(15)
    for (const charId of ['lily', 'suisui', 'mornye', 'lucielle']) expect(own(charId), charId).toBe(25)
    for (const charId of ['baizhi', 'aemeath', 'hiyuki', 'zani', 'hsin']) expect(own(charId), charId).toBe(0)
  })

  it('gives Shorekeeper her Stellarealm where she hits in it', () => {
    const off = (label: string, sequence: number) => worth('the-shorekeeper', label, 'shorekeeper-own-stellarealm', false, sequence)
    // 20% Crit DMG from 200% Energy Regen on a guaranteed crit
    expect(off('intro:Discernment', 0)).toBeCloseTo(2.2 / 2, 6)
    expect(off('normal:Stage 1', 0)).toBeCloseTo(1, 6)
    // 10% Crit Rate too: 1 + 0.6 x 1.2 against 1.5
    expect(off('normal:Stage 1', 1)).toBeCloseTo(1.72 / 1.5, 6)
  })

  it('gives Mornye her Interfered Marker when the team can use it', () => {
    const marker = (sequence: number, teammates: string[] = []) =>
      worth('mornye', 'normal:Basic Attack Stage 1', 'mornye-interfered-marker', 0, sequence, teammates)
    // 25% at 200% Energy Regen, 40% of the time, next to her own 25%
    expect(marker(0)).toBeCloseTo(1.35 / 1.25, 6)
    expect(marker(1)).toBeCloseTo(1.5 / 1.25, 6)
    expect(marker(0, ['verina', 'jinhsi'])).toBeCloseTo(1, 6)
  })

  it('gives Lucielle both Heartforge effects from Sequence 1', () => {
    const forge = (sequence: number) =>
      worth('lucielle', 'normal:Basic Attack - Rod Technique Stage 1', 'lucielle-heartforge', 0, sequence, ['verina', 'jinhsi'])
    expect(forge(0)).toBeCloseTo(1, 6)
    // 12.5% of 1,000 base ATK each at 200% Energy Regen
    expect(forge(1)).toBeCloseTo(2250 / 2000, 6)
  })
})

describe('team buffs', () => {
  it('gives Hsin and Suoming three Unison Boon, four with Hsin\'s Sequence 6, worth half more with Suoming\'s', () => {
    const boon = (hsin: number, suoming: number) => [
      buffs(resonator('hsin', hsin), [resonator('suoming', suoming)])['suoming:unison-boon'],
      buffs(resonator('suoming', suoming), [resonator('hsin', hsin)])['hsin:unison-boon'],
    ]
    expect(boon(0, 0)).toEqual([9, 9])
    expect(boon(6, 0)).toEqual([12, 12])
    expect(boon(0, 6)).toEqual([13.5, 13.5])
    expect(boon(6, 6)).toEqual([18, 18])
    const given = (suoming: number) => buffs(resonator('hsin'), [resonator('suoming', suoming)])
    expect(given(2)['suoming:suoming-s2-3']).toBe(18)
    expect(given(6)['suoming:suoming-s2-3']).toBe(27)
    expect(given(6)['suoming:suoming-s6']).toBe(30)
    // Aligned Seals says "up to 40%"
    expect(given(0)['suoming:aligned-seals']).toBe(70)
    expect(resolveWuwaCombat('hsin', 6, {}).applied.find(({ effect }) => effect.id === 'hsin-s1-2')?.setting).toBe(4)
  })

  it('keeps Baizhi\'s Outro for the incoming Resonator', () => {
    const { applied } = wuwaTeamBuffsFor(resonator('jinhsi'), { teammates: ['baizhi'], settings: {} }, {
      characters: [resonator('jinhsi'), resonator('baizhi')],
      echoes: [],
    })
    expect(applied.find(({ key }) => key === 'baizhi:outro-all')?.buff.incoming).toBe(true)
  })
})
