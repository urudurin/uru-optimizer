import {
  type CombatSetup,
  resolveCombat,
  setCountsOf,
} from 'lib/games/genshin/damage/combatEffects'
import {
  characterHits,
  DEFAULT_ENEMY,
  NO_DEBUFFS,
  rotationDamage,
} from 'lib/games/genshin/damage/damage'
import {
  computeGenshinStats,
  prepareCharacter,
} from 'lib/games/genshin/stats/computeStats'
import type {
  Artifact,
  ArtifactSlot,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const character = (id: string, parts: Partial<GenshinCharacter> = {}): GenshinCharacter => ({
  id,
  name: id,
  level: 90,
  ascension: 6,
  constellation: 0,
  talents: { auto: 9, skill: 9, burst: 9 },
  artifactIds: {},
  stats: {},
  statsDate: '',
  ...parts,
})

const SLOTS: ArtifactSlot[] = ['flower', 'plume', 'sands', 'goblet', 'circlet']
// Five artifacts, the first `count` of setId, with no stats so only set effects show
function wearing(setId: string, count: number): Artifact[] {
  return SLOTS.map((slot, i) => ({
    id: `${slot}-${i}`,
    slot,
    setId: i < count ? setId : 'Other',
    setName: setId,
    rarity: 5,
    level: 20,
    main: { stat: 'hp', value: 0 },
    substats: [],
  }))
}

const none: CombatSetup = { sets: [], settings: {} }

describe('combat effects', () => {
  it('works out Hu Tao\'s ATK from her HP in combat, capped at 400% of base ATK, and leaves the stat screen alone', () => {
    const hutao = character('HuTao', { element: 'Pyro' })
    const screen = computeGenshinStats(hutao, []).stats
    const combat = computeGenshinStats(hutao, [], {}, undefined, none).stats
    const baseAtk = prepareCharacter(hutao)!.baseAtk
    expect(combat.atk! - screen.atk!).toBeCloseTo(Math.min(screen.hp! * 0.05957, baseAtk * 4), 6)
    expect(combat.pyroDmg! - (screen.pyroDmg ?? 0)).toBe(33)
    // Turned off
    const off = computeGenshinStats(hutao, [], {}, undefined, { sets: [], settings: { 'hutao-skill-atk': false } }).stats
    expect(off.atk).toBeCloseTo(screen.atk!, 6)
  })

  it('counts 4-piece effects only for picked sets worn 4 times, and combat-only 2-pieces', () => {
    const raiden = character('RaidenShogun', { element: 'Electro' })
    // Her Skill's Eye (its own Burst DMG Bonus) off, to see the sets alone
    const settings = { 'raiden-eye-own': false }
    const none: CombatSetup = { sets: [], settings }
    const emblem: CombatSetup = { sets: ['EmblemOfSeveredFate'], settings }
    const four = computeGenshinStats(raiden, wearing('EmblemOfSeveredFate', 4), {}, undefined, emblem).stats
    expect(four.burstDmg).toBeCloseTo(Math.min(75, four.energyRecharge! * 0.25), 6)
    expect(computeGenshinStats(raiden, wearing('EmblemOfSeveredFate', 3), {}, undefined, emblem).stats.burstDmg ?? 0).toBe(0)
    expect(computeGenshinStats(raiden, wearing('EmblemOfSeveredFate', 4), {}, undefined, none).stats.burstDmg ?? 0).toBe(0)
    // Noblesse Oblige's 2-piece Burst DMG only in combat
    expect(computeGenshinStats(raiden, wearing('NoblesseOblige', 2), {}, undefined, none).stats.burstDmg).toBe(20)
    expect(computeGenshinStats(raiden, wearing('NoblesseOblige', 2)).stats.burstDmg ?? 0).toBe(0)
  })

  it('gives the Lunar sets\' 4-piece effects to the wearer', () => {
    const flins = character('Flins', { element: 'Electro' })
    const four = (setId: string) => setCountsOf(Array(4).fill(setId))
    // Flins' own A1 Lunar-Charged bonus off, to see the sets alone
    const aubade = resolveCombat(flins, { sets: ['AubadeOfMorningstarAndMoon'], settings: { 'flins-a1': false } }, four('AubadeOfMorningstarAndMoon'))
    expect(aubade.reactions).toEqual({ lunarcharged: 60, lunarbloom: 60, lunarcrystallize: 60 })
    const offField = resolveCombat(
      flins,
      { sets: ['AubadeOfMorningstarAndMoon'], settings: { 'aubade-lunar': 1, 'flins-a1': false } },
      four('AubadeOfMorningstarAndMoon'),
    )
    expect(offField.reactions.lunarcharged).toBe(20)
    const night = resolveCombat(flins, { sets: ['NightOfTheSkysUnveiling'], settings: { 'flins-a1': false } }, four('NightOfTheSkysUnveiling'))
    expect(night.premod.critRate).toBe(30)
    expect(night.reactions.lunarbloom).toBe(20)
    const silken = resolveCombat(flins, { sets: ['SilkenMoonsSerenade'], settings: { 'silken-moon-em': 1 } }, four('SilkenMoonsSerenade'))
    expect(silken.premod.elementalMastery).toBe(60)
  })

  it('collects reaction bonuses and debuffs, with stack counts', () => {
    const crimson: CombatSetup = { sets: ['CrimsonWitchOfFlames'], settings: { 'crimson-witch-stacks': 1 } }
    const resolved = resolveCombat(character('Xiangling', { element: 'Pyro' }), crimson, setCountsOf(Array(4).fill('CrimsonWitchOfFlames')))
    expect(resolved.premod.pyroDmg).toBe(7.5)
    expect(resolved.reactions).toEqual({ vaporize: 15, melt: 15, overloaded: 40, burning: 40, burgeon: 40 })
    const deepwood = resolveCombat(
      character('Nahida', { element: 'Dendro' }),
      { sets: ['DeepwoodMemories'], settings: {} },
      setCountsOf(Array(4).fill('DeepwoodMemories')),
    )
    expect(deepwood.debuffs.resShred).toEqual({ Dendro: 30 })
  })

  it('gives each hit its own kind\'s DMG Bonus and adds reaction bonuses inside the reaction', () => {
    const guoba = characterHits('Xiangling').find((hit) => hit.label === 'Flame DMG')!
    const stats = { atk: 2000, critRate: 50, critDmg: 100, elementalMastery: 100, pyroDmg: 40 }
    const setup = {
      characterId: 'Xiangling',
      characterLevel: 90,
      element: 'Pyro' as const,
      rotation: { counts: { [guoba.key]: 1 }, infusion: false, reaction: 'none' as const, reactionShare: 100 },
      talents: { auto: 9, skill: 9, burst: 9 },
      enemy: DEFAULT_ENEMY,
      debuffs: NO_DEBUFFS,
    }
    const plain = rotationDamage(stats, setup)
    // Skill DMG counts for a Skill hit, Burst DMG doesn't
    expect(rotationDamage({ ...stats, skillDmg: 20 }, setup) / plain).toBeCloseTo(1.6 / 1.4, 6)
    expect(rotationDamage({ ...stats, burstDmg: 20 }, setup)).toBeCloseTo(plain, 6)
    // Crimson Witch's +15% Vaporize goes inside the bracket
    const vape = { ...setup, rotation: { ...setup.rotation, reaction: 'vaporize' as const } }
    const em = 2.78 * 100 / 1500
    expect(rotationDamage(stats, { ...vape, reactionBonus: { vaporize: 15 } }) / plain).toBeCloseTo(1.5 * (1 + em + 0.15), 6)
  })
})

describe('hit-specific and weapon combat effects', () => {
  const stats = { atk: 2000, hp: 30000, critRate: 50, critDmg: 100, elementalMastery: 600, dendroDmg: 0, hydroDmg: 0, electroDmg: 0 }
  // One line of a character's rotation through the damage formula, with their resolved combat effects
  function lineDamage(who: GenshinCharacter, label: string, combat: CombatSetup = { sets: [], settings: {} }, talent?: string) {
    const hit = characterHits(who.id).find((h) => h.label === label && (!talent || h.talent === talent))!
    const resolved = resolveCombat(who, combat, new Map())
    return rotationDamage(stats, {
      characterId: who.id,
      characterLevel: 90,
      element: who.element,
      rotation: { counts: { [hit.key]: 1 }, infusion: false, reaction: 'none', reactionShare: 100 },
      talents: { auto: 9, skill: 9, burst: 9 },
      enemy: DEFAULT_ENEMY,
      debuffs: NO_DEBUFFS,
      hitBuffs: resolved.hitBuffs,
    })
  }

  it('gives Nahida\'s Tri-Karma Purification DMG and CRIT Rate from Elemental Mastery above 200, and nothing else', () => {
    const nahida = character('Nahida', { element: 'Dendro' })
    const off = { sets: [], settings: {} }
    const young = character('Nahida', { element: 'Dendro', ascension: 3 })
    // 400 EM over 200: +40% DMG, +12% CRIT Rate
    expect(lineDamage(nahida, 'Tri-Karma Purification DMG', off) / lineDamage(young, 'Tri-Karma Purification DMG', off)).toBeCloseTo(1.4 * (1 + 0.62) / 1.5, 6)
    expect(lineDamage(nahida, 'Press DMG', off)).toBeCloseTo(lineDamage(young, 'Press DMG', off), 6)
  })

  it('scales Neuvillette\'s Equitable Judgment by his Draconic Glories', () => {
    const neuvillette = character('Neuvillette', { element: 'Hydro' })
    const judgment = 'Charged Attack: Equitable Judgment'
    const none = lineDamage(neuvillette, judgment, { sets: [], settings: { 'neuvillette-a1': 0 } })
    expect(lineDamage(neuvillette, judgment) / none).toBeCloseTo(1.6, 6)
    expect(lineDamage(neuvillette, judgment, { sets: [], settings: { 'neuvillette-a1': 2 } }) / none).toBeCloseTo(1.25, 6)
  })

  it('adds Raiden\'s Resolve as ATK to the initial slash and Musou Isshin hits', () => {
    const raiden = character('RaidenShogun', { element: 'Electro' })
    const slash = characterHits('RaidenShogun').find((h) => h.label === 'Musou no Hitotachi Base DMG')!
    const base = slash.terms[0][1][8]
    const none = lineDamage(raiden, slash.label, { sets: [], settings: { 'raiden-resolve': 0 } })
    // Burst level 9 at C0: 6.6096% ATK per stack, 60 stacks
    expect(lineDamage(raiden, slash.label) / none).toBeCloseTo((base + 60 * 6.6096) / base, 6)
    const isshin = characterHits('RaidenShogun').find((h) => h.talent === 'burst' && h.label === '1-Hit DMG')!
    const isshinNone = lineDamage(raiden, isshin.label, { sets: [], settings: { 'raiden-resolve': 0 } }, 'burst')
    expect(lineDamage(raiden, isshin.label, undefined, 'burst') / isshinNone).toBeCloseTo((isshin.terms[0][1][8] + 60 * 1.2345) / isshin.terms[0][1][8], 6)
  })

  it('works out weapon effects by refinement, including Burst-only CRIT Rate', () => {
    const weapon = (id: string, refinement: number) => ({ id, name: id, rarity: 5, level: 90, refinement })
    const mist = resolveCombat(character('KamisatoAyaka', { element: 'Cryo', weapon: weapon('MistsplitterReforged', 1) }), {
      sets: [],
      settings: { 'ayaka-a4': false },
    }, new Map())
    expect(mist.premod.cryoDmg).toBe(28)
    const mist5 = resolveCombat(character('KamisatoAyaka', { element: 'Cryo', weapon: weapon('MistsplitterReforged', 5) }), {
      sets: [],
      settings: { 'ayaka-a4': false },
    }, new Map())
    expect(mist5.premod.cryoDmg).toBe(56)
    const raiden = character('RaidenShogun', { element: 'Electro', weapon: weapon('TheCatch', 5) })
    const caught = resolveCombat(raiden, { sets: [], settings: { 'raiden-resolve': 0, 'raiden-eye-own': false } }, new Map())
    expect(caught.premod.burstDmg).toBe(32)
    expect(caught.hitBuffs).toContainEqual({ categories: ['burst'], critRate: 12 })
  })
  it('genshin-optimizer kits: Arlecchino\'s Bond of Life, Skirk\'s Death\'s Crossing scale, Itto\'s ATK from DEF', () => {
    // Arlecchino at Normal Attack level 9: 221.2% of ATK per 100% Bond, 85% Bond on average
    const arle = character('Arlecchino', { element: 'Pyro' })
    const first = characterHits('Arlecchino').find((h) => h.talent === 'auto' && h.label === '1-Hit DMG')!
    const base = first.terms[0][1][8]
    const noBond = lineDamage(arle, first.label, { sets: [], settings: { 'arlecchino-bond': 0 } })
    expect(lineDamage(arle, first.label) / noBond).toBeCloseTo((base + 0.85 * 221.2) / base, 6)

    // Skirk: x1.7 on Seven-Phase Flash hits with 3 stacks
    const skirk = character('Skirk', { element: 'Cryo' })
    const flash = characterHits('Skirk').find((h) => h.talent === 'skill' && h.label === '1-Hit DMG')!
    const noStacks = lineDamage(skirk, flash.label, { sets: [], settings: { 'skirk-a4': 0 } }, 'skill')
    expect(lineDamage(skirk, flash.label, undefined, 'skill') / noStacks).toBeCloseTo(1.7, 6)

    // Itto: ATK + 97.92% of DEF at Burst level 9, only in combat
    const itto = character('AratakiItto', { element: 'Geo' })
    const off = computeGenshinStats(itto, [], {}, undefined, { sets: [], settings: { 'itto-burst': false } }).stats
    const on = computeGenshinStats(itto, [], {}, undefined, none).stats
    expect((on.atk ?? 0) - (off.atk ?? 0)).toBeCloseTo((off.def ?? 0) * 0.9792, 3)
  })
  it('works out stat-based kit effects: Alyosha\'s Skill DMG from Energy Recharge, Nilou\'s C6 CRIT from HP', () => {
    const alyosha = character('Alyosha', { element: 'Electro' })
    const a = computeGenshinStats(alyosha, [], {}, undefined, none).stats
    expect(a.skillDmg).toBeCloseTo(0.35 * Math.min(200, a.energyRecharge ?? 0), 6)
    const nilou = (constellation: number) => character('Nilou', { element: 'Hydro', constellation })
    const plain = computeGenshinStats(nilou(0), [], {}, undefined, none).stats
    const c6 = computeGenshinStats(nilou(6), [], {}, undefined, none).stats
    expect((c6.critRate ?? 0) - (plain.critRate ?? 0)).toBeCloseTo(Math.min(30, (plain.hp ?? 0) / 1000 * 0.6), 4)
  })
  it('elevates a Lunar kind\'s damage as its own multiplier (Flins C6)', () => {
    const flins = (constellation: number) => character('Flins', { element: 'Electro', constellation })
    expect(resolveCombat(flins(6), none, new Map()).elevation).toEqual({ lunarcharged: 35 })
    expect(resolveCombat(flins(0), none, new Map()).elevation).toEqual({})
  })
  it('gives Nefer\'s Veils of Falsehood: Phantasm Performance x1.24 and Burst DMG +37% per Veil at 3 (Burst level 9)', () => {
    const nefer = character('Nefer', { element: 'Dendro' })
    expect(resolveCombat(nefer, none, new Map()).premod).toMatchObject({ burstDmg: 3 * 37, elementalMastery: 100 })
    const phantasm = 'Phantasm Performance 1-Hit DMG (Nefer)'
    const noVeils = lineDamage(nefer, phantasm, { sets: [], settings: { 'nefer-a1': 0 } })
    expect(lineDamage(nefer, phantasm) / noVeils).toBeCloseTo(1.24, 6)
  })
  it('gives Odette\'s Snow Swan\'s Dream to her Stellar Glimmer reactions, by Burst level', () => {
    const odette = character('Odette', { element: 'Cryo' })
    // And A1's 15% per Marvelous Splendor stack, 4 stacks
    expect(resolveCombat(odette, none, new Map()).reactions).toEqual({ stellarconduct: 46 + 60, stellarswirl: 46 + 60 })
    const off = { 'odette-snow-swan': false, 'odette-a1-own': false }
    expect(Object.values(resolveCombat(odette, { sets: [], settings: off }, new Map()).reactions).filter(Boolean)).toEqual([])
    // C2 (from the user's screenshot): ATK +7% per Splendor stack, 8 stacks with C1, and Cryo RES -20%
    const c2 = resolveCombat(character('Odette', { element: 'Cryo', constellation: 2 }), none, new Map())
    expect(c2.premod.atkPct).toBe(56)
    expect(c2.debuffs.resShred).toEqual({ Cryo: 20 })
    expect(resolveCombat(odette, none, new Map()).premod.atkPct ?? 0).toBe(0)
  })
  it('adds teammates\' flat DMG per hit to only as many hits as it has triggers (Shenhe\'s Icy Quill)', () => {
    const ganyu = character('Ganyu', { element: 'Cryo' })
    const lotus = characterHits('Ganyu').find((h) => h.talent === 'skill')!
    const setup = (hitFlats?: { flat: number, triggers: number, elements: ('Cryo' | 'Hydro')[] }[]) => ({
      characterId: ganyu.id,
      characterLevel: 90,
      element: ganyu.element,
      rotation: { counts: { [lotus.key]: 2 }, infusion: false, reaction: 'none' as const, reactionShare: 100 },
      talents: { auto: 9, skill: 9, burst: 9 },
      enemy: DEFAULT_ENEMY,
      debuffs: NO_DEBUFFS,
      hitFlats,
    })
    const none = rotationDamage(stats, setup())
    const one = rotationDamage(stats, setup([{ flat: 1000, triggers: 1, elements: ['Cryo'] }])) - none
    const both = rotationDamage(stats, setup([{ flat: 1000, triggers: 7, elements: ['Cryo'] }])) - none
    expect(one).toBeGreaterThan(0)
    expect(both / one).toBeCloseTo(2, 6)
    // A Hydro flat doesn't reach Cryo hits
    expect(rotationDamage(stats, setup([{ flat: 1000, triggers: 7, elements: ['Hydro'] }]))).toBeCloseTo(none, 6)
  })

  it('gives Mizuki Swirl DMG per point of Elemental Mastery in Dreamdrifter (0.42% at Skill level 9)', () => {
    const mizuki = character('YumemizukiMizuki', { element: 'Anemo' })
    expect(resolveCombat(mizuki, none, new Map()).reactionsPerEm).toEqual({ swirl: 0.42, stellarswirl: expect.closeTo(0.042, 6) })
  })
  it('gives Durin\'s C6 Burst its own DEF ignore: 30%, 70% for his dark-form Burst', () => {
    const durin = (constellation: number) => character('Durin', { element: 'Pyro', constellation })
    const light = 'Dragon of White Flame DMG'
    const dark = 'Dragon of Dark Decay DMG'
    // Level 90 against the default level 100 enemy
    const def = (ignore: number) => 190 / (190 + 200 * (1 - ignore))
    expect(lineDamage(durin(6), light) / lineDamage(durin(5), light)).toBeCloseTo(def(0.3) / def(0), 6)
    // C4's Burst DMG +40% is in both, C6 only adds DEF ignore
    expect(lineDamage(durin(6), dark) / lineDamage(durin(5), dark)).toBeCloseTo(def(0.7) / def(0), 6)
  })
  it('adds Durin\'s Hexerei Vaporize and Melt bonus with 2 Hexerei in the party', () => {
    const durin = character('Durin', { element: 'Pyro' })
    expect(resolveCombat(durin, none, new Map()).reactions.vaporize).toBe(40)
    expect(resolveCombat(durin, { ...none, hexerei: 2 }, new Map()).reactions.vaporize).toBe(70)
  })
  it('gives Lohen and Prune their Hexerei bonuses only with 2 Hexerei in the party', () => {
    const lohen = character('Lohen', { element: 'Anemo' })
    expect(resolveCombat(lohen, none, new Map()).premod.normalDmg ?? 0).toBe(0)
    expect(resolveCombat(lohen, { ...none, hexerei: 2 }, new Map()).premod).toMatchObject({ normalDmg: 40, chargedDmg: 40 })
    expect(resolveCombat(character('Prune', { element: 'Anemo' }), { ...none, hexerei: 2 }, new Map()).premod.atkPct).toBe(60)
  })
  it('gives Durin\'s A4: Dragon hits deal 3% more per 100 ATK, up to 75%', () => {
    const durin = character('Durin', { element: 'Pyro' })
    const young = character('Durin', { element: 'Pyro', ascension: 3 })
    const dragon = 'Dragon of White Flame DMG'
    expect(lineDamage(durin, dragon) / lineDamage(young, dragon)).toBeCloseTo(1 + Math.min(0.75, (stats.atk ?? 0) * 0.0003), 6)
  })
})
