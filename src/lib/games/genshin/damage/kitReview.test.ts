import {
  kitEffectsOf,
  resolveCombat,
} from 'lib/games/genshin/damage/combatEffects'
import {
  characterHits,
  type DamageSetup,
  defaultRotation,
  hasTalentData,
  type HitBuff,
  rotationDamage,
  type SpecialKind,
} from 'lib/games/genshin/damage/damage'
import { EXTRA_HIT_LINES } from 'lib/games/genshin/damage/extraHitLines'
import { KIT_SCALINGS } from 'lib/games/genshin/damage/kitScalings'
import talentData from 'lib/games/genshin/data/generated/talents.json'
import {
  genshinDamageDefaults,
  genshinDamageSetup,
} from 'lib/games/genshin/optimizer/damageSetup'
import { computeGenshinStats } from 'lib/games/genshin/stats/computeStats'
import { CHARACTER_BUFFS } from 'lib/games/genshin/team/buffs'
import { teamBuffsFor } from 'lib/games/genshin/team/teamBuffs'
import {
  type Element,
  ELEMENT_DMG_STAT,
  type GenshinCharacter,
} from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// The Dec 2026 review of every kit: the tables agree with each other, and hand-worked numbers for each new kind of effect
const IDS = Object.keys(talentData.characters)

const character = (id: string, element: Element, constellation = 0): GenshinCharacter => ({
  id,
  name: id,
  element,
  level: 90,
  ascension: 6,
  constellation,
  talents: { auto: 9, skill: 9, burst: 9 },
  artifactIds: {},
  stats: {},
  statsDate: '',
})

function setupFor(open: GenshinCharacter, teammates: GenshinCharacter[] = [], combatSettings = {}, buffSettings = {}) {
  const settings = {
    ...genshinDamageDefaults(open.id, open.constellation),
    teammates: teammates.map((c) => c.id),
    onField: true,
    combatSettings,
    buffSettings,
  }
  return genshinDamageSetup(open, settings, undefined, { characters: [open, ...teammates], artifacts: [] }).damageSetup
}

const DEF = 190 / 390
const RES = 0.9
const damage = (setup: DamageSetup, counts: Record<string, number>, stats: Record<string, number>, infusion = false) =>
  rotationDamage({ critRate: 0, critDmg: 0, ...stats }, { ...setup, teamHits: [], rotation: { counts, infusion, reaction: 'none', reactionShare: 100 } })
const everyOff = (id: string, but: string[] = []) =>
  Object.fromEntries(kitEffectsOf(id).filter((effect) => effect.toggle && !but.includes(effect.id)).map((effect) => [effect.id, false]))

describe('every kit', () => {
  const contexts = [
    { constellation: 6, reactions: ['lunarcharged', 'lunarbloom', 'lunarcrystallize', 'stellarconduct', 'stellarswirl'] as const },
    { constellation: 0, reactions: [] as const },
  ]

  it('has an entry for every character but the ones that only heal, shield or raise attack speed', () => {
    expect(IDS.filter((id) => kitEffectsOf(id).length === 0 && !(CHARACTER_BUFFS[id]?.length)).sort()).toEqual(['Dahlia'])
  })

  it('gives each effect and team buff its own id', () => {
    for (const id of IDS) {
      const own = kitEffectsOf(id).map((effect) => effect.id)
      expect(own, id).toEqual([...new Set(own)])
      const team = (CHARACTER_BUFFS[id] ?? []).map((buff) => buff.id)
      expect(team, id).toEqual([...new Set(team)])
    }
  })

  it('shows each own effect once', () => {
    const repeated = IDS.flatMap((id) => {
      const labels = kitEffectsOf(id).map((effect) => effect.label)
      return labels.filter((label, i) => labels.indexOf(label) !== i).map((label) => `${id}: ${label}`)
    })
    expect(repeated).toEqual([])
  })

  it('only names lines that exist, and gives finite numbers', () => {
    const problems: string[] = []
    for (const id of IDS) {
      const labels = new Set(characterHits(id).flatMap((hit) => [hit.label, hit.key]))
      for (const { constellation, reactions } of contexts) {
        const open = character(id, 'Pyro', constellation)
        for (const effect of kitEffectsOf(id)) {
          const context = {
            character: open,
            refinement: 1,
            onField: true,
            setting: effect.toggle?.kind === 'stacks' ? effect.toggle.max : true,
            hexerei: 4,
            party: { elements: ['Pyro', 'Hydro', 'Electro', 'Cryo'] as Element[], moonsign: 2, reactions: [...reactions] },
          }
          const buffs: HitBuff[] = effect.hits?.(context) ?? []
          for (const label of buffs.flatMap((buff) => [...(buff.labels ?? []), ...(buff.excludeLabels ?? [])])) {
            if (!labels.has(label)) problems.push(`${effect.id}: ${label}`)
          }
          const parts = [
            effect.premod?.(context),
            effect.final?.({ baseAtk: 800, hp: 30000, atk: 2000, def: 1000, elementalMastery: 300, energyRecharge: 150, critRate: 50 }, context),
            effect.reactions?.(context),
            effect.debuffs?.(context),
            buffs,
          ]
          if (/NaN/.test(JSON.stringify(parts, (_, value) => (typeof value === 'number' && Number.isNaN(value) ? 'NaN' : value)))) {
            problems.push(`${effect.id}: not a number`)
          }
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('has terms for every extra line, and only counts constellation lines where a hand-written rotation does', () => {
    // Put in on purpose by DEFAULT_COUNTS
    const inRotation: Record<string, number> = {
      'auto:C1: swimming fish DMG': 5,
      'skill:C6: Tri-Karma Purification: Karmic Oblivion DMG': 6,
    }
    for (const [id, lines] of Object.entries(EXTRA_HIT_LINES)) {
      expect(hasTalentData(id), id).toBe(true)
      for (const line of lines) {
        expect(line.terms.length, `${id}: ${line.label}`).toBeGreaterThan(0)
        for (const [, values] of line.terms) expect(values.length, `${id}: ${line.label}`).toBeGreaterThanOrEqual(15)
        const key = `${line.talent}:${line.label}`
        if (!line.minConstellation) continue
        expect(defaultRotation(id, [], [], line.minConstellation - 1).counts[key] ?? 0, `${id}: ${key}`).toBe(0)
        expect(defaultRotation(id, [], [], 6).counts[key] ?? 0, `${id}: ${key}`).toBe(inRotation[key] ?? 0)
      }
    }
    for (const [name, values] of Object.entries(KIT_SCALINGS)) expect(values.length, name).toBe(15)
  })
})

describe('kit review: hand-worked numbers', () => {
  it('counts special attacks as the kind the game does', () => {
    const category = (id: string, key: string) => characterHits(id).find((hit) => hit.key === key)?.category
    expect(category('Tighnari', 'auto:Clusterbloom Arrow DMG')).toBe('charged')
    expect(category('Mualani', 'skill:Sharky\'s Bite Base DMG')).toBe('normal')
    expect(category('Gaming', 'skill:Plunging Attack: Charmed Cloudstrider DMG')).toBe('plunging')
    expect(category('Cyno', 'burst:1-Hit DMG')).toBe('normal')
    expect(category('RaidenShogun', 'burst:1-Hit DMG')).toBe('burst')
  })

  it('Mualani: Sharky\'s Bite gains Max HP by Wave Momentum', () => {
    const mualani = character('Mualani', 'Hydro')
    const base = characterHits('Mualani').find((hit) => hit.key === 'skill:Sharky\'s Bite Base DMG')!.terms[0][1][8]
    const at = (n: number) => damage(setupFor(mualani, [], { 'mualani-momentum': n }), { 'skill:Sharky\'s Bite Base DMG': 1 }, { hp: 40000 })
    expect(at(0)).toBeCloseTo(base / 100 * 40000 * DEF * RES, 4)
    // 3 stacks of 7.378% and 36.89% for the Surging Bite
    expect(at(3)).toBeCloseTo((base + 3 * 7.378 + 36.89) / 100 * 40000 * DEF * RES, 4)
  })

  it('Yun Jin: 30 Normal Attack hits add a share of her DEF, by the elements in the party', () => {
    const yoimiya = character('Yoimiya', 'Pyro')
    const yunjin = character('YunJin', 'Geo')
    const off = everyOff('Yoimiya')
    const def = computeGenshinStats(yunjin, []).stats.def!
    const setup = setupFor(yoimiya, [yunjin, character('Xingqiu', 'Hydro')], off, {})
    const alone = setupFor(yoimiya, [], off)
    const extra = (count: number) =>
      damage(setup, { 'auto:2-Hit DMG': count }, { atk: 2000 }, true) - damage(alone, { 'auto:2-Hit DMG': count }, { atk: 2000 }, true)
    // Burst level 9: 54.672%, and 7.5% more with 3 elements
    expect(extra(10)).toBeCloseTo(10 * (0.54672 + 0.075) * def * DEF * RES, 3)
    expect(extra(60)).toBeCloseTo(30 * (0.54672 + 0.075) * def * DEF * RES, 3)
    // Charged Attacks get nothing
    expect(damage(setup, { 'auto:Kindling Arrow DMG': 1 }, { atk: 2000 })).toBeCloseTo(damage(alone, { 'auto:Kindling Arrow DMG': 1 }, { atk: 2000 }), 6)
  })

  it('Clorinde: A1\'s flat DMG stops at 1,800 per hit', () => {
    const clorinde = character('Clorinde', 'Electro')
    const key = 'skill:Swift Hunt DMG (1)'
    const extra = (atk: number) =>
      damage(setupFor(clorinde, [], { 'clorinde-a1': 3 }), { [key]: 1 }, { atk }) - damage(setupFor(clorinde, [], { 'clorinde-a1': 0 }), { [key]: 1 }, { atk })
    expect(extra(2000)).toBeCloseTo(1200 * DEF * RES, 4)
    expect(extra(4000)).toBeCloseTo(1800 * DEF * RES, 4)
  })

  it('Nahida C2: Hyperbloom CRITs at 20% for 100%, for her and the party, and the enemy\'s DEF drops 30%', () => {
    const kuki = character('KukiShinobu', 'Electro')
    const line = { 'reaction:hyperbloom': 1 }
    const plain = damage(setupFor(kuki, [character('Nahida', 'Dendro')]), line, { elementalMastery: 800 })
    const c2 = setupFor(kuki, [character('Nahida', 'Dendro', 2)])
    expect(damage(c2, line, { elementalMastery: 800 }) / plain).toBeCloseTo(1.2, 6)
    expect(c2.debuffs?.defShred).toBe(30)
    const nahida = character('Nahida', 'Dendro', 2)
    expect(setupFor(nahida).reactionCrit?.bloom).toBe(20)
    expect(setupFor(nahida).specialCrit?.lunarbloom).toEqual({ rate: 10, dmg: 20 })
  })

  it('Lauma: Pale Hymn adds 472.192% of her Elemental Mastery to each Hyperbloom inside its multiplier', () => {
    const kuki = character('KukiShinobu', 'Electro')
    const lauma = character('Lauma', 'Dendro')
    const em = computeGenshinStats(lauma, []).stats.elementalMastery ?? 0
    const setup = setupFor(kuki, [lauma])
    expect(setup.reactionFlat?.hyperbloom?.flat).toBeCloseTo(4.72192 * em, 4)
    expect(setup.reactionFlat?.hyperbloom?.hits).toBe(36)
  })

  it('Raiden Shogun: Burst DMG for others by their own energy cost, and her Burst ignores DEF at C2', () => {
    const cost = (id: string, element: Element) => setupBurst(character(id, element))
    const setupBurst = (open: GenshinCharacter) => {
      const settings = { ...genshinDamageDefaults(open.id, 0), teammates: ['RaidenShogun'], onField: true }
      const result = genshinDamageSetup(open, settings, undefined, { characters: [open, character('RaidenShogun', 'Electro')], artifacts: [] })
      return result.teamResult.premod.burstDmg
    }
    // Skill level 9: 0.3% per point
    expect(cost('Xiangling', 'Pyro')).toBeCloseTo(24, 6)
    expect(cost('Bennett', 'Pyro')).toBeCloseTo(18, 6)
    const raiden = (c: number) => damage(setupFor(character('RaidenShogun', 'Electro', c)), { 'burst:1-Hit DMG': 1 }, { atk: 2000 })
    expect(raiden(2) / raiden(0)).toBeCloseTo((190 / (190 + 200 * 0.4)) / DEF, 6)
  })

  it('Eula deals Physical DMG with Lightfall Sword, and shreds Physical RES', () => {
    const eula = character('Eula', 'Cryo')
    const key = 'burst:Lightfall Sword Base DMG'
    const setup = setupFor(eula, [], { ...everyOff('Eula', ['eula-lightfall']), 'eula-lightfall': 10 })
    const base = characterHits('Eula').find((hit) => hit.key === key)!.terms[0][1][8]
    // 10 stacks of 137.776% at Burst level 9
    expect(damage(setup, { [key]: 1 }, { atk: 2000, physicalDmg: 50, cryoDmg: 100 })).toBeCloseTo((base + 1377.76) / 100 * 2000 * 1.5 * DEF * RES, 3)
    const shred = setupFor(eula, [], { 'eula-lightfall': 10 })
    expect(shred.debuffs?.resShred?.Physical).toBe(24)
  })

  it('an infusion that only some attacks have, and elemental-only bonuses on it', () => {
    const candace = character('Candace', 'Hydro')
    const key = 'auto:1-Hit DMG'
    const base = characterHits('Candace').find((hit) => hit.key === key)!.terms[0][1][8]
    const setup = setupFor(candace, [], { 'candace-c2': false })
    // Hydro with +20% and 0.5% per 1,000 of 40,000 HP
    expect(damage(setup, { [key]: 1 }, { atk: 1000, hp: 40000, hydroDmg: 30, physicalDmg: 90 })).toBeCloseTo(base / 100 * 1000 * 1.7 * DEF * RES, 4)
    // For others only elemental Normal Attacks count
    const ayato = character('KamisatoAyato', 'Hydro')
    const team = setupFor(ayato, [candace], everyOff('KamisatoAyato'))
    const alone = setupFor(ayato, [], everyOff('KamisatoAyato'))
    const ratio = (infusion: boolean) => damage(team, { [key]: 1 }, { atk: 1000 }, infusion) / damage(alone, { [key]: 1 }, { atk: 1000 }, infusion)
    expect(ratio(false)).toBeCloseTo(1, 6)
    expect(ratio(true)).toBeGreaterThan(1.2)
  })

  it('Zibai: A1 adds 60% of DEF to the Stride after its multiplier; Odette A4 scales with ATK above 1,000', () => {
    const zibai = character('Zibai', 'Geo')
    const key = 'skill:Spirit Steed\'s Stride 2-Hit DMG'
    const hit = characterHits('Zibai').find((h) => h.key === key)!
    expect(hit.special).toBe('lunarcrystallize')
    const on = damage(setupFor(zibai), { [key]: 1 }, { def: 2000, elementalMastery: 0 })
    const off = damage(setupFor(zibai, [], { 'zibai-a1': false }), { [key]: 1 }, { def: 2000, elementalMastery: 0 })
    expect(on - off).toBeCloseTo(0.6 * 2000 * RES, 3)

    const odette = character('Odette', 'Cryo')
    const line = characterHits('Odette').find((h) => h.label === '"Wing" Dance Move Stellar-Conduct Swirl DMG')!
    // Against her without the passive (ascension 3), since her Base DMG passive grows with ATK too
    const at = (atk: number) => damage(setupFor(odette), { [line.key]: 1 }, { atk }) / damage(setupFor({ ...odette, ascension: 3 }), { [line.key]: 1 }, { atk })
    expect(at(2000) / at(1000)).toBeCloseTo(1.15, 6)
    expect(at(5000) / at(1000)).toBeCloseTo(1.3, 6)
  })

  it('buffs the giver gets too are counted once for them and once for the team', () => {
    const ganyu = character('Ganyu', 'Cryo', 4)
    const own = setupFor(ganyu)
    expect(own.debuffs?.resShred?.Cryo).toBe(15)
    const shenhe = setupFor(character('Shenhe', 'Cryo'), [ganyu], { 'shenhe-burst-own': false })
    expect(shenhe.debuffs?.resShred?.Cryo).toBe(15)
  })

  it('4-pieces: Gilded Dreams by the party, Long Night\'s Oath, Deep Galleries', () => {
    const premod = (open: GenshinCharacter, set: string, elements: Element[], settings = {}) =>
      resolveCombat(
        open,
        { sets: [set], settings: { ...everyOff(open.id), ...settings }, party: { elements, moonsign: 0, reactions: [] } },
        new Map([[set, 4]]),
      ).premod
    const alhaitham = character('Alhaitham', 'Dendro')
    // One other Dendro, two of other elements
    const gilded = premod(alhaitham, 'GildedDreams', ['Dendro', 'Dendro', 'Electro', 'Hydro'])
    expect([gilded.atkPct, gilded.elementalMastery]).toEqual([14, 100])
    expect(premod(character('Varesa', 'Electro'), 'LongNightsOath', ['Electro'], { 'long-nights-oath-4pc': 3 }).plungingDmg).toBe(45)
    const galleries = premod(character('Skirk', 'Cryo'), 'FinaleOfTheDeepGalleries', ['Cryo'], { 'deep-galleries-burst': false })
    expect([galleries.normalDmg, galleries.burstDmg ?? 0]).toEqual([60, 0])
  })

  it('4-pieces: Celestial Gift, Scarlet Proof and Empyrean Sojourn', () => {
    const given = (receiver: GenshinCharacter, giver: GenshinCharacter, onField = true) => {
      const data = { characters: [receiver, giver], artifacts: [] }
      const setup = { teammates: [giver.id], onField, settings: {} }
      const key = ELEMENT_DMG_STAT[receiver.element!]
      const dmg = (fourPiece: string) => teamBuffsFor(receiver, { ...setup, overrides: { [giver.id]: { fourPiece } } }, data).premod[key] ?? 0
      return dmg('CelestialGift') - dmg('none')
    }
    const nicole = character('Nicole', 'Pyro')
    // Alone in Hexerei: her element only. With Varka or Durin: 40%, for whoever is on the field too
    expect(given(character('HuTao', 'Pyro'), nicole)).toBe(20)
    expect(given(character('Ganyu', 'Cryo'), nicole)).toBe(0)
    expect(given(character('Durin', 'Pyro'), nicole, false)).toBe(40)
    expect(given(character('Varka', 'Anemo'), nicole)).toBe(40)
    expect(given(character('Varka', 'Anemo'), nicole, false)).toBe(0)
    expect(given(character('HuTao', 'Pyro'), character('Bennett', 'Pyro'))).toBe(0)

    const worn = (open: GenshinCharacter, set: string, reactions: SpecialKind[] = [], hexerei = 0) =>
      resolveCombat(
        open,
        { sets: [set], settings: everyOff(open.id), hexerei, party: { elements: [open.element!], moonsign: 0, reactions } },
        new Map([[set, 4]]),
      )
    const vesna = character('Vesna', 'Anemo')
    expect(worn(vesna, 'ScarletProof', ['stellarswirl']).premod.critRate).toBe(16)
    expect(worn(vesna, 'ScarletProof').premod.critRate ?? 0).toBe(0)
    expect(worn(nicole, 'CelestialGift', [], 2).premod.pyroDmg).toBe(40)
    expect(worn(vesna, 'EmpyreanSojourn').premod.skillDmg).toBe(25)
  })
})
