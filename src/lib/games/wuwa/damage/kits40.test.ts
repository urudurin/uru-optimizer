import {
  KIT_EFFECTS,
  resolveWuwaCombat,
} from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  type DamageSetup,
  DEFAULT_ENEMY,
  lineReaches,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import {
  CHARACTERS,
  ECHO_DEFINITIONS,
  SONATA_SETS,
} from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { SETS_REVIEWED } from 'lib/games/wuwa/data/recommendations'
import { optimizeEchoes } from 'lib/games/wuwa/optimizer/echoOptimizer'
import {
  computeWuwaStats,
  type WuwaStats,
} from 'lib/games/wuwa/stats/computeStats'
import { wuwaTeamBuffsFor } from 'lib/games/wuwa/team/teamBuffs'
import type {
  CharacterState,
  Cost,
  Echo,
  StatKey,
  SubstatKey,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// The kits, team buffs and sets of the 4.0 update, with numbers worked out by hand from the skill text

const stats: WuwaStats = {
  hp: 40000,
  atk: 1000,
  def: 1000,
  critRate: 10,
  critDmg: 150,
  energyRegen: 200,
  healingBonus: 0,
  elementDmg: 0,
  basicDmg: 0,
  heavyDmg: 0,
  skillDmg: 0,
  libDmg: 0,
}

// One line's damage with the kit against the same line without it
function gain(charId: string, labelStart: string, settings: Record<string, boolean | number> = {}, own: WuwaStats = stats) {
  const hit = characterHits(charId).find((h) => h.label.startsWith(labelStart))!
  const plain: DamageSetup = { charId, characterLevel: 90, rotation: { counts: { [hit.key]: 2 }, skillLevel: 10 }, enemy: DEFAULT_ENEMY }
  const { lineBuffs, statsFromStats } = resolveWuwaCombat(charId, 0, settings)
  return rotationDamage(own, { ...plain, lineBuffs, statsFromStats }) / rotationDamage(own, plain)
}
const crit = (rate: number, dmg: number) => 1 + rate / 100 * (dmg - 100) / 100

describe('WuWa 4.0', () => {
  it('has the new Resonators, sets and echoes', () => {
    expect(CHARACTERS['anna']).toBeDefined()
    expect(CHARACTERS['lucielle']).toBeDefined()
    expect(SONATA_SETS['thorns-of-ambition'].bonuses).toEqual([{ pieces: 2, stats: { fusionDmg: 10 } }])
    expect(SONATA_SETS['vow-for-tomorrow'].bonuses).toEqual([{ pieces: 2, stats: { healingBonus: 10 } }])
    expect(ECHO_DEFINITIONS['polemos']).toMatchObject({ cost: 4, setIds: ['thorns-of-ambition'] })
    expect(ECHO_DEFINITIONS['ceto']).toMatchObject({ cost: 4, setIds: ['vow-for-tomorrow'] })
    // Its trial copy has two more sets, the real echo doesn't
    expect(ECHO_DEFINITIONS['tick-tack'].setIds).toHaveLength(3)
  })

  it('names only lines that exist in every kit\'s line buffs', () => {
    for (const id of Object.keys(KIT_EFFECTS)) {
      const hits = characterHits(id)
      for (const buff of resolveWuwaCombat(id, 0, {}).lineBuffs) {
        expect(hits.some((h) => lineReaches(buff, h)), `${id}: ${buff.labelStart ?? buff.section}`)
          .toBe(true)
      }
    }
  })

  it('gives Brant ATK from Energy Regen above 150%, more in Aflame, up to 280%', () => {
    const at = (energyRegen: number) => ({ ...stats, energyRegen })
    // 200%: 50 x 20 = 1,000 ATK in Aflame on top of 1,000, 50 x 12 = 600 outside it and on the Liberation itself
    expect(gain('brant', 'Returned from Ashes', {}, at(200))).toBeCloseTo(2, 6)
    expect(gain('brant', 'Returned from Ashes', { 'brant-my-moment': false }, at(200))).toBeCloseTo(1.6, 6)
    const liberation = characterHits('brant').find((h) => h.section === 'liberation')!
    expect(resolveWuwaCombat('brant', 0, {}).lineBuffs.some((buff) => lineReaches(buff, liberation))).toBe(false)
    expect(gain('brant', 'Returned from Ashes', {}, at(150))).toBeCloseTo(1, 6)
    // Capped at 2,600 and 1,560
    expect(gain('brant', 'Returned from Ashes', {}, at(400))).toBeCloseTo(3.6, 6)
    expect(gain('brant', 'Returned from Ashes', { 'brant-my-moment': false }, at(400))).toBeCloseTo(2.56, 6)
  })

  it('gives Crit from Energy Regen to the named lines only, up to its cap', () => {
    // 200% Energy Regen: +50 Crit Rate, +100 Crit DMG
    expect(gain('lily', 'Intro Skill - Eternal Bloom')).toBeCloseTo(crit(60, 250) / crit(10, 150), 6)
    expect(gain('lily', 'Basic Attack Stage 1')).toBeCloseTo(1, 6)
    // Her Interfered Marker grows with Energy Regen too (kitCheck.test.ts)
    expect(gain('mornye', 'Skill DMG', { 'mornye-interfered-marker': 0 }, { ...stats, energyRegen: 400 })).toBeCloseTo(crit(90, 310) / crit(10, 150), 6)
    // Lucielle: +50 Crit Rate, +75% DMG
    expect(gain('lucielle', 'Skill DMG')).toBeCloseTo(crit(60, 150) / crit(10, 150) * 1.75, 6)
    // Crit Rate stops at 100%
    expect(gain('mornye', 'Skill DMG', { 'mornye-interfered-marker': 0 }, { ...stats, energyRegen: 260, critRate: 50 })).toBeCloseTo(
      crit(100, 310) / crit(50, 150),
      6,
    )
  })

  it('grows Jingran\'s ATK, Fusion DMG and Heavy Attacks with Max HP', () => {
    // 40,000 HP: ATK +1,440, Fusion DMG +60% and 25 x 2% (Fortune in Disguise), Soul Raid 234.29% + 15 x 21.10%
    const passives = 2.44 * 2.1
    expect(gain('jingran', 'Encroaching Yin')).toBeCloseTo(passives, 6)
    expect(gain('jingran', 'Heavy Attack - Soul Raid')).toBeCloseTo(passives * (234.29 + 15 * 21.1) / 234.29, 3)
    expect(gain('jingran', 'Heavy Attack - Soul Raid', { 'jingran-fire-of-life': false })).toBeCloseTo(passives, 6)
    // Nothing more above 50,000
    const at = (hp: number) => gain('jingran', 'Heavy Attack - Soul Raid', {}, { ...stats, hp })
    expect(at(60000)).toBeCloseTo(at(50000), 6)
  })

  it('raises the named lines of Suisui, Hiyuki, Anna and Yangyang: Xuanling', () => {
    expect(gain('suisui', 'Awakening Spring')).toBeCloseTo(crit(90, 150) / crit(10, 150) * 3.4, 6)
    expect(gain('hiyuki', 'Foreclaiming: Blade Liberation', { 'hiyuki-snowforged-blade': 1 })).toBeCloseTo((994.05 + 795.24) / 994.05, 4)
    // 2% for each of the 50 Bloodthirst a rotation gives her
    expect(gain('anna', 'Resonance Skill - Voracity: Eclipse')).toBeCloseTo(2, 6)
    expect(gain('anna', 'Resonance Skill - Voracity: Evernight')).toBeCloseTo(1, 6)
    expect(gain('yangyang-xuanling', 'Basic Attack - Havoc in Bloom Stage 3')).toBeCloseTo(crit(10, 460) / crit(10, 150), 6)
  })

  const resonator = (charId: string, echoIds: (string | null)[] = [null, null, null, null, null]): CharacterState => ({
    charId,
    level: 90,
    sequence: 0,
    weaponLevel: 90,
    refinement: 1,
    minorFortes: true,
    echoIds,
  })
  const setEchoes = (setId: string, ids: string[], mainStat: StatKey = 'atkPct'): Echo[] =>
    ids.map((defId, i) => ({ id: `${setId}-${i}`, defId, setId, cost: ECHO_DEFINITIONS[defId].cost as Cost, level: 25, mainStat, substats: [] }))

  it('gives the team buffs of Anna, Lucielle and Lily', () => {
    const jingran = resonator('jingran')
    const data = { characters: [jingran, resonator('anna'), resonator('lucielle'), resonator('lily')], echoes: [] }
    const anna = wuwaTeamBuffsFor(jingran, { teammates: ['anna'], settings: {} }, data)
    expect(anna.bonus).toEqual({ fusionDmg: 40 })
    expect(anna.amplify).toEqual({ all: 15, basic: 25 })
    const lucielle = wuwaTeamBuffsFor(jingran, { teammates: ['lucielle'], settings: {} }, data)
    expect(lucielle.amplify).toEqual({ all: 25 })
    expect(lucielle.bonus).toEqual({})
    // 100% Energy Regen without gear: nothing from Dream Aroma
    expect(wuwaTeamBuffsFor(jingran, { teammates: ['lily'], settings: {} }, data).bonus).toEqual({})
  })

  it('counts the new sets for the team only while the full set is worn', () => {
    const ids = Object.values(ECHO_DEFINITIONS).filter((echo) => echo.setIds.includes('vow-for-tomorrow')).slice(0, 5).map((echo) => echo.id)
    const echoes = setEchoes('vow-for-tomorrow', ids)
    const lucielle = resonator('lucielle', echoes.map((echo) => echo.id))
    const jingran = resonator('jingran')
    const buffs = (worn: CharacterState) => wuwaTeamBuffsFor(jingran, { teammates: ['lucielle'], settings: {} }, { characters: [jingran, worn], echoes }).bonus
    const { energyRegen } = computeWuwaStats(lucielle, echoes).stats
    expect(buffs(lucielle).fusionDmg).toBeCloseTo(Math.min(25, energyRegen / 10), 6)
    expect(buffs({ ...lucielle, echoIds: [...lucielle.echoIds.slice(0, 4), null] })).toEqual({})
  })

  it('finds Jingran\'s, Mornye\'s and Brant\'s best loadout with stat-scaled damage, as brute force does', () => {
    const defs = ['polemos', 'ceto', 'spiny-saucer', 'iron-roar', 'boomie-zoomie', 'deep-digger', 'scavenging-miner']
    const mains: StatKey[] = ['hpPct', 'atkPct', 'defPct']
    const subs: [SubstatKey, number][] = [['energyRegen', 12.4], ['hpPct', 11.6], ['critDmg', 21], ['critRate', 10.5], ['defPct', 14.7]]
    const echoes = defs.map((defId, i): Echo => ({
      ...setEchoes(ECHO_DEFINITIONS[defId].setIds[0], [defId], mains[i % 3])[0],
      id: `e${i}`,
      substats: [0, 1].map((n) => ({ stat: subs[(i + 2 * n) % 5][0], value: subs[(i + 2 * n) % 5][1] })),
    }))
    for (const charId of ['jingran', 'mornye', 'brant']) {
      const character = resonator(charId)
      const { lineBuffs, statsFromStats } = resolveWuwaCombat(charId, 0, {})
      const setup: DamageSetup = { charId, characterLevel: 90, rotation: wuwaMetadata(charId).rotation, enemy: DEFAULT_ENEMY, lineBuffs, statsFromStats }
      let best = 0
      for (let mask = 1; mask < 1 << echoes.length; mask++) {
        const worn = echoes.filter((_, i) => mask & 1 << i)
        if (worn.length > 5 || worn.reduce((sum, echo) => sum + echo.cost, 0) > 12) continue
        best = Math.max(best, rotationDamage(computeWuwaStats(character, worn).stats, setup))
      }
      const outcome = optimizeEchoes(
        {
          character,
          characters: [character],
          echoes,
          filters: { fullSet: undefined, twoPieceSets: [], mainStats: {}, excludeEquippedByOthers: false },
          target: { kind: 'damage', setup },
          minStats: {},
          limit: 3,
        } as unknown as Parameters<typeof optimizeEchoes>[0],
      )
      expect(outcome.ok && outcome.builds[0].score, charId).toBeCloseTo(best, 4)
    }
  })

  it('scores the healers on Energy Regen first with Healing Bonus mains, Jingran on HP', () => {
    for (const id of ['lucielle', 'lily', 'suisui', 'mornye']) {
      expect(wuwaMetadata(id).stats.energyRegen, id).toBe(1.25)
      expect(wuwaMetadata(id).parts[4], id).toEqual(['healingBonus'])
    }
    expect(wuwaMetadata('jingran').parts[1]).toEqual(['hpPct'])
    expect(wuwaMetadata('jingran').reviewed).toBe(SETS_REVIEWED)
  })
})
