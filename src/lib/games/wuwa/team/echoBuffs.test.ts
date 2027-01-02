import {
  resolveWuwaSetEffects,
  SET_FULL_EFFECTS,
} from 'lib/games/wuwa/damage/combatEffects'
import {
  type DamageSetup,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import { setEffectStarts } from 'lib/games/wuwa/damage/setTriggers'
import {
  wuwaBenchmarkFor,
  wuwaDamageDefaults,
  wuwaDamageSetup,
  wuwaScoringDefaults,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { computeWuwaStats } from 'lib/games/wuwa/stats/computeStats'
import { SET_TEAM_BUFFS } from 'lib/games/wuwa/team/buffs'
import { wuwaTeamBuffsFor } from 'lib/games/wuwa/team/teamBuffs'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const made = (charId: string, echoIds: string[] = []) =>
  ({ charId, level: 90, sequence: 0, refinement: 1, weaponLevel: 90, minorFortes: true, echoIds }) as CharacterState
const echo = (id: string, defId: string) => ({ id, defId, cost: 4, setId: 'rejuvenating-glow', mainStat: 'atkPct', level: 25, substats: [] }) as Echo

const team = (receiver: string, mains: Record<string, string>) =>
  wuwaTeamBuffsFor(made(receiver), { teammates: Object.keys(mains), settings: {} }, {
    characters: [made(receiver), ...Object.keys(mains).map((id) => made(id, [`${id}-main`, `${id}-other`]))],
    echoes: Object.entries(mains).flatMap(([id, defId]) => [echo(`${id}-main`, defId), echo(`${id}-other`, 'hyvatia')]),
  })
const counted = (result: ReturnType<typeof team>) => result.applied.filter((entry) => entry.echoId && entry.counted).map((entry) => entry.buff.id)

describe('Main echoes that help the team', () => {
  it('counts a teammate\'s first slot only, Phantoms too, and the same echo once', () => {
    expect(counted(team('jiyan', { verina: 'phantom-fallacy-of-no-return' }))).toEqual(['echo-fallacy-of-no-return'])
    expect(team('jiyan', { verina: 'fallacy-of-no-return' }).bonus.atkPct).toBe((team('jiyan', { verina: 'crownless' }).bonus.atkPct ?? 0) + 10)
    expect(counted(team('jiyan', { 'verina': 'fallacy-of-no-return', 'the-shorekeeper': 'fallacy-of-no-return' }))).toHaveLength(1)
  })

  it('gives an element\'s bonus to that element only', () => {
    expect(counted(team('brant', { mortefi: 'reminiscence-denia' }))).toEqual(['echo-reminiscence-denia'])
    expect(counted(team('jiyan', { mortefi: 'reminiscence-denia' }))).toEqual([])
  })

  it('gives the wearer Fallacy of No Return\'s ATK and Energy Regen, the ATK once with a teammate\'s', () => {
    const own = (mates: string[]) =>
      wuwaDamageSetup(made('verina'), { ...wuwaDamageDefaults('verina'), teammates: mates }, [], 'fallacy-of-no-return', true, {
        characters: [made('verina'), ...mates.map((id) => made(id, [`${id}-main`]))],
        echoes: mates.map((id) => echo(`${id}-main`, 'fallacy-of-no-return')),
      }).mainEcho.stats
    expect(own([])).toEqual({ energyRegen: 10, atkPct: 10 })
    expect(own(['baizhi'])).toEqual({ energyRegen: 10 })
  })

  it('gives our standard healers a main echo of their set', () => {
    const settings = wuwaScoringDefaults('jiyan')
    const mates = settings.teammates
    const { teamResult } = wuwaDamageSetup(made('jiyan'), settings, [], undefined, true, {
      characters: [made('jiyan'), ...mates.map((id) => made(id))],
      echoes: [],
    })
    expect(teamResult.applied.some((entry) => entry.echoId)).toBe(true)
  })
})

describe('Main echoes that help only their wearer', () => {
  const own = (charId: string, mainEcho: string, teammates: string[] = []) =>
    wuwaDamageSetup(made(charId), { ...wuwaDamageDefaults(charId), teammates }, [], mainEcho, true, {
      characters: [charId, ...teammates].map((id) => made(id)),
      echoes: [],
    })
      .mainEcho.stats

  it('counts what they give after the Echo Skill, Phantoms too', () => {
    expect(own('danjin', 'phantom-crownless')).toEqual({ havocDmg: 12, skillDmg: 12 })
    expect(own('jinhsi', 'jue')).toEqual({ skillDmg: 16 })
    expect(own('aalto', 'mech-abomination')).toEqual({ atkPct: 12 })
  })

  // Exact totals: these would double if the generated data ever listed them too
  it('counts main-slot bonuses the data leaves out', () => {
    expect(own('yangyang-xuanling', 'thousand-puppet-pavilion')).toEqual({ havocDmg: 12, heavyDmg: 12 })
    expect(own('cartethyia', 'reminiscence-fleurdelys')).toEqual({ aeroDmg: 20 })
    expect(own('ciaccona', 'reminiscence-fleurdelys')).toEqual({ aeroDmg: 10 })
  })

  it('counts a conditional bonus only for those who can set it off', () => {
    expect(own('hsin', 'reminiscence-suhsin-the-inevitable')).toEqual({ electroDmg: 20 })
    expect(own('calcharo', 'reminiscence-suhsin-the-inevitable')).toEqual({ electroDmg: 10 })
    expect(own('jiyan', 'calamity-effigy')).toEqual({ aeroDmg: 10 })
  })
})

describe('Team sets on their wearer', () => {
  const bonusOf = (charId: string, setId: string, shared = {}, mates: string[] = []) =>
    resolveWuwaSetEffects([setId], 0, {}, { [setId]: shared }, setEffectStarts(charId, mates)).bonusBySet[setId] ?? {}

  it('starts on for those who can set it off', () => {
    expect(bonusOf('mornye', 'halo-of-starry-radiance')).toEqual({ atkPct: 25 })
    expect(bonusOf('verina', 'halo-of-starry-radiance')).toEqual({ atkPct: 20 })
    expect(bonusOf('suisui', 'song-of-feathered-trace')).toEqual({ atkFromEr: 25 })
    expect(bonusOf('lucielle', 'vow-for-tomorrow')).toEqual({ dmgFromEr: 25 })
    for (const setId of ['halo-of-starry-radiance', 'song-of-feathered-trace', 'vow-for-tomorrow']) expect(bonusOf('jiyan', setId)).toEqual({})
  })

  it('grows with the build\'s Energy Regen up to 250%, less what a teammate\'s copy gives', () => {
    const { damageSetup } = wuwaDamageSetup(made('suisui'), wuwaDamageDefaults('suisui'), [], undefined, true, { characters: [made('suisui')], echoes: [] })
    const setup: DamageSetup = { ...damageSetup, energyNeed: undefined }
    const { stats } = computeWuwaStats(made('suisui'), [])
    const damage = (energyRegen: number, dmgFromEr: number) => rotationDamage({ ...stats, energyRegen, dmgFromEr }, setup)
    const gain = (energyRegen: number, cap = 25) => damage(energyRegen, cap) / damage(energyRegen, 0)
    expect(gain(200)).toBeGreaterThan(gain(150))
    expect(gain(300)).toBeCloseTo(gain(250), 9)
    // 20% from a teammate: nothing left at 150% Energy Regen, 5% at 250%
    expect(gain(150, bonusOf('lucielle', 'vow-for-tomorrow', { glacioDmg: 20 }).dmgFromEr)).toBe(1)
    expect(gain(250, 5)).toBeGreaterThan(1)
  })

  it('Every set that helps its wearer too has an entry for them', () => {
    const missing = Object.entries(SET_TEAM_BUFFS).filter(([id, buffs]) =>
      buffs.some((buff) => buff.wearerToo) && !SET_FULL_EFFECTS[id]?.some((effect) => !effect.offByDefault)
    )
    expect(missing.map(([id]) => id)).toEqual([])
  })
})

describe('The benchmark\'s main echo', () => {
  it('is never Bell-Borne Geochelone unless it is worn', () => {
    const verina = made('verina')
    const setup = wuwaDamageSetup(verina, wuwaDamageDefaults('verina'), ['moonlit-clouds'], 'impermanence-heron', true, { characters: [verina], echoes: [] })
    const pieces = [{ ...echo('a', 'impermanence-heron'), setId: 'moonlit-clouds' }]
    expect(wuwaBenchmarkFor(verina, setup, undefined, 'impermanence-heron')(pieces).mainEcho).not.toBe('bell-borne-geochelone')
  })
})
