import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import { GENSHIN_RECOMMENDATIONS } from 'lib/games/genshin/data/recommendations'
import { genshinArtifactWeights } from 'lib/games/genshin/stats/artifactScore'
import type { GenshinCharacter } from 'lib/games/genshin/types'
import { scoringStore } from 'lib/games/shared/scoringOverrides'
import { wuwaEchoWeights } from 'lib/games/wuwa/stats/echoScore'
import type { CharacterState } from 'lib/games/wuwa/types'
import type { Specialty } from 'lib/games/zzz/data/dataTypes'
import { substatWeights } from 'lib/games/zzz/data/substatWeights'
import { ZzzStats } from 'lib/games/zzz/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const genshin = (id: string, more: Partial<GenshinCharacter> = {}): GenshinCharacter => ({
  id,
  name: id,
  level: 90,
  constellation: 0,
  artifactIds: {},
  stats: {},
  statsDate: '',
  ...more,
})
const wuwa = (charId: string, more: Partial<CharacterState> = {}): CharacterState => ({
  charId,
  level: 90,
  sequence: 0,
  weaponLevel: 90,
  refinement: 1,
  minorFortes: true,
  echoIds: [],
  ...more,
})

describe('gear score weights are fixed per character, like Fribbels\'', () => {
  it('a weapon, constellation or scoring setup does not change them, but for Energy Recharge and Favonius weapons', () => {
    const bare = genshinArtifactWeights(genshin('Anastasya'))
    const weapon = { id: 'BreezeborneRefrain', name: 'Breezeborne Refrain', rarity: 4, level: 90, refinement: 1 }
    scoringStore('genshin').setState({ modes: { Anastasya: 'custom' } })
    expect(genshinArtifactWeights(genshin('Anastasya', { constellation: 6, weapon }))).toEqual(bare)
    scoringStore('genshin').setState({ modes: {} })
    expect(wuwaEchoWeights(wuwa('hsin', { sequence: 6, weaponId: 'blooming-jadehaven' }))).toEqual(wuwaEchoWeights(wuwa('hsin')))
  })

  it('Genshin: Elemental Mastery counts for Stellar characters, and supports can go without CRIT', () => {
    expect(bareWeights('Anastasya')).toEqual({ critRate: 1, critDmg: 1, atkPct: 0.8, atk: 0.32, energyRecharge: 0.5, elementalMastery: 0.9 })
    expect(bareWeights('Sandrone').elementalMastery).toBe(0.6)
    for (const id of ['Illuga', 'Vodyanitsa']) expect(bareWeights(id).critRate, id).toBeUndefined()
  })

  it('Genshin: anyone holding a Favonius weapon wants CRIT Rate', () => {
    const lance = { id: 'FavoniusLance', name: 'Favonius Lance', rarity: 4, level: 90, refinement: 1 }
    for (const id of ['Illuga', 'Zhongli', 'Bennett', 'RaidenShogun']) {
      const { energyRecharge, ...rest } = genshinArtifactWeights(genshin(id, { weapon: lance }))
      const { energyRecharge: usual, ...bare } = bareWeights(id)
      expect(rest, id).toEqual({ ...bare, critRate: 1 })
      // It lowers the goal, for those who have one
      if (id === 'Zhongli') expect(energyRecharge, id).toBe(usual)
      else expect(energyRecharge, id).toBeLessThan(usual)
    }
  })

  it('Genshin: Energy Recharge counts less once a constellation lowers the goal, and nothing else changes', () => {
    const er = (id: string, constellation: number) => genshinArtifactWeights(genshin(id, { constellation })).energyRecharge
    expect([0, 1, 6].map((c) => er('Illuga', c))).toEqual([0.85, 0.55, 0.55])
    expect([0, 3, 4].map((c) => er('Furina', c))).toEqual([0.9, 0.9, 0.5])
    // No goal left: what someone who needs none gets
    expect([1, 2].map((c) => er('Layla', c))).toEqual([0.7, 0.25])
    // Wanderer needs it from C2 on only
    expect([1, 2].map((c) => er('Wanderer', c))).toEqual([0.25, 0.75])
    expect([0, 1, 6].map((c) => er('Valeriy', c))).toEqual([1, 0.65, 0.65])
    // Danica's usual team has a second Electro
    expect([0, 1].map((c) => er('Danica', c))).toEqual([1, 0.25])
    // None off the field, where Mitya usually is
    expect([0, 1].map((c) => er('Mitya', c))).toEqual([0.25, 0.25])
    for (const id of ['HuTao', 'Bennett']) expect(er(id, 6), id).toBe(er(id, 0))
    expect(genshinArtifactWeights(genshin('Illuga', { constellation: 6 }))).toEqual({ ...bareWeights('Illuga'), energyRecharge: 0.55 })
  })

  it('Genshin: Danica wants ATK and Energy Recharge as a support, CRIT on the field, and CRIT Rate for Favonius', () => {
    const favonius = { id: 'FavoniusGreatsword', name: 'Favonius Greatsword', rarity: 4, level: 90, refinement: 1 }
    expect(bareWeights('Danica')).toEqual({ atkPct: 1, atk: 0.4, energyRecharge: 1 })
    expect(genshinArtifactWeights(genshin('Danica', { weapon: favonius }))).toEqual({ atkPct: 1, atk: 0.4, energyRecharge: 0.85, critRate: 1 })
    scoringStore('genshin').setState({ modes: { Danica: 'custom' }, overrides: { byCharacter: { Danica: { onField: true } } } })
    expect(bareWeights('Danica')).toMatchObject({ critRate: 1, critDmg: 1 })
    // It lowers her goal on the field, from 130% to 110%
    expect(genshinArtifactWeights(genshin('Danica', { weapon: favonius }))).toEqual({ ...bareWeights('Danica'), energyRecharge: 0.5 })
    scoringStore('genshin').setState({ modes: {}, overrides: { byCharacter: {} } })
  })

  it('Genshin: Raiden wants Elemental Mastery in a Hyperbloom setup, and her usual stats in every other', () => {
    const usual = bareWeights('RaidenShogun')
    expect(usual).toMatchObject({ critRate: 1, critDmg: 1 })
    const weights = (onField: boolean, teammates: string[], counts: Record<string, number>) => {
      const rotation = { ...genshinMetadata('RaidenShogun').rotation, counts }
      scoringStore('genshin').setState({ modes: { RaidenShogun: 'custom' }, overrides: { byCharacter: { RaidenShogun: { onField, teammates, rotation } } } })
      const result = bareWeights('RaidenShogun')
      scoringStore('genshin').setState({ modes: {}, overrides: { byCharacter: {} } })
      return result
    }
    const hyperbloom = { 'reaction:hyperbloom': 15 }
    expect(weights(false, ['Nahida', 'Xingqiu'], hyperbloom)).toEqual({ elementalMastery: 1, energyRecharge: 0.9 })
    expect(weights(false, ['Nahida', 'Xingqiu'], { 'burst:1-Hit DMG': 3 })).toEqual(usual)
    expect(weights(false, ['Eula', 'Rosaria'], hyperbloom)).toEqual(usual)
    expect(weights(true, ['Nahida', 'Xingqiu'], hyperbloom)).toEqual(usual)
  })

  it('ZZZ: only Miyabi among Anomaly agents wants CRIT, and PEN does nothing for Rupture', () => {
    const weights = (id: string, specialty: Specialty) => substatWeights({ id, specialty })
    expect(weights('1091', 'Anomaly')).toMatchObject({ [ZzzStats.CRIT_RATE]: 1, [ZzzStats.CRIT_DMG]: 1, [ZzzStats.ANOMALY_PROFICIENCY]: 0.3 })
    for (const id of ['1581', '1261', '1221']) {
      expect(weights(id, 'Anomaly')[ZzzStats.CRIT_RATE], id).toBeUndefined()
      expect(weights(id, 'Anomaly')[ZzzStats.ANOMALY_PROFICIENCY], id).toBe(1)
    }
    expect(weights('1371', 'Rupture')[ZzzStats.PEN]).toBeUndefined()
    // A flat stat is 0.4 of its % version
    expect(weights('1191', 'Attack')).toMatchObject({ [ZzzStats.ATK_P]: 0.75, [ZzzStats.ATK]: 0.3 })
  })

  it('ZZZ Stun agents: CRIT Rate before CRIT DMG, but anomaly stats for Nangong Yu and ATK for Ju Fufu', () => {
    const stun = (id: string) => substatWeights({ id, specialty: 'Stun' })
    expect(stun('1141')).toMatchObject({ [ZzzStats.CRIT_RATE]: 1, [ZzzStats.CRIT_DMG]: 0.5, [ZzzStats.ATK_P]: 0.75 })
    expect(stun('1361')).toMatchObject({ [ZzzStats.CRIT_RATE]: 1, [ZzzStats.CRIT_DMG]: 0.75 })
    expect(stun('1511')).toMatchObject({ [ZzzStats.ANOMALY_PROFICIENCY]: 1, [ZzzStats.ATK_P]: 1, [ZzzStats.CRIT_RATE]: 0.25 })
    expect(stun('1391')).toMatchObject({ [ZzzStats.ATK_P]: 1, [ZzzStats.CRIT_RATE]: 0.75 })
  })

  it('ZZZ Support and Defense agents: anomaly stats for Nicole and Yuzuha, no DEF for Caesar', () => {
    const weights = (id: string, specialty: Specialty) => substatWeights({ id, specialty })
    for (const id of ['1031', '1411']) expect(weights(id, 'Support')[ZzzStats.ANOMALY_PROFICIENCY], id).toBe(1)
    expect(weights('1131', 'Support')[ZzzStats.ANOMALY_PROFICIENCY]).toBe(0.6)
    expect(weights('1071', 'Defense')).toMatchObject({ [ZzzStats.CRIT_RATE]: 1, [ZzzStats.ATK_P]: 1, [ZzzStats.CRIT_DMG]: 0.5 })
    expect(weights('1071', 'Defense')[ZzzStats.DEF_P]).toBeUndefined()
    expect(weights('1121', 'Defense')).toMatchObject({ [ZzzStats.DEF_P]: 1, [ZzzStats.CRIT_RATE]: 0.6, [ZzzStats.CRIT_DMG]: 0.6 })
  })

  it('Genshin supports with one main set have Scroll as a second choice', () => {
    for (const id of ['Bennett', 'KaedeharaKazuha', 'Sucrose', 'Sayu', 'TravelerAnemo', 'Ifa']) {
      expect(GENSHIN_RECOMMENDATIONS[id].sets.map((s) => s[0]), id)
        .toEqual([id === 'Bennett' ? 'NoblesseOblige' : 'ViridescentVenerer', 'ScrollOfTheHeroOfCinderCity'])
    }
  })

  it('Sandrone is compared with Disenchantment, not Epochal Advent (the user)', () => {
    expect(GENSHIN_RECOMMENDATIONS.Sandrone.sets[0]).toEqual(['DisenchantmentInDeepShadow'])
    expect(GENSHIN_RECOMMENDATIONS.Sandrone.sets.flat()).not.toContain('EpochalAdvent')
  })
})

function bareWeights(id: string) {
  return genshinArtifactWeights(genshin(id))
}
