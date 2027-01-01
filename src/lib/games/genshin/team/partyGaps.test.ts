// @vitest-environment jsdom
import { resolveCombat } from 'lib/games/genshin/damage/combatEffects'
import {
  characterHits,
  DEFAULT_ENEMY,
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import { genshinMetadata } from 'lib/games/genshin/data/metadata'
import {
  genshinDamageDefaults,
  genshinDamageSetup,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import {
  computeGenshinStats,
  prepareCharacter,
} from 'lib/games/genshin/stats/computeStats'
import {
  type TeamBuffResult,
  teamBuffsFor,
} from 'lib/games/genshin/team/teamBuffs'
import type { GenshinCharacter } from 'lib/games/genshin/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const character = (id: string, weapon?: string, refinement = 1, constellation = 0): GenshinCharacter => ({
  id,
  name: id,
  element: elementOfCharacter(id),
  level: 90,
  ascension: 6,
  constellation,
  talents: { auto: 9, skill: 9, burst: 9 },
  ...(weapon ? { weapon: { id: weapon, name: weapon, rarity: 5, level: 90, refinement } } : {}),
  artifactIds: {},
  stats: {},
  statsDate: '',
})

const teamOf = (receiver: GenshinCharacter, ...teammates: GenshinCharacter[]) =>
  teamBuffsFor(receiver, { teammates: teammates.map((c) => c.id), onField: true, settings: {} }, { characters: [receiver, ...teammates], artifacts: [] })
const applied = (result: TeamBuffResult, id: string) => result.applied.find((entry) => entry.buff.id === id)
const statsOf = (c: GenshinCharacter) => computeGenshinStats(c, []).stats

describe('teammates\' weapons', () => {
  it('follow the giver\'s refinement', () => {
    const wanderer = character('Wanderer')
    expect(teamOf(wanderer, character('KukiShinobu', 'FreedomSworn'), character('Bennett')).premod).toMatchObject({
      atkPct: 20,
      normalDmg: 16,
      chargedDmg: 16,
      plungingDmg: 16,
    })
    expect(teamOf(wanderer, character('KukiShinobu', 'FreedomSworn', 5), character('Bennett')).premod).toMatchObject({ atkPct: 40, normalDmg: 32 })
    expect(teamOf(wanderer, character('Xianyun', 'CranesEchoingCall', 2)).premod.plungingDmg).toBe(41)
    expect(teamOf(wanderer, character('Xianyun', 'CranesEchoingCall', 5)).premod.plungingDmg).toBe(80)
    const override = { teammates: ['Xianyun'], onField: true, settings: {}, overrides: { Xianyun: { refinement: 5 } } }
    expect(teamBuffsFor(wanderer, override, { characters: [wanderer, character('Xianyun', 'CranesEchoingCall')], artifacts: [] }).premod.plungingDmg).toBe(80)
  })

  it('grow with the wearer\'s stats', () => {
    const nilou = character('Nilou', 'KeyOfKhajNisut')
    expect(teamOf(character('Nahida'), nilou).total.elementalMastery).toBeCloseTo(statsOf(nilou).hp! * 0.002)
    // 8% per 1,000 DEF, with the DEF +16% its two stacks give first
    const xilonen = character('Xilonen', 'PeakPatrolSong')
    const def = statsOf(xilonen).def! + 0.16 * prepareCharacter(xilonen)!.baseDef
    expect(teamOf(character('Mavuika'), xilonen).total.pyroDmg).toBeCloseTo(def / 1000 * 8)
    const kuki = character('KukiShinobu', 'XiphosMoonlight')
    expect(teamOf(character('Nahida'), kuki).total.energyRecharge).toBeCloseTo(statsOf(kuki).elementalMastery! * 0.036 * 0.3)
  })

  it('count only from a wearer who can set them off', () => {
    const diluc = character('Diluc')
    expect(teamOf(diluc, character('Citlali', 'StarcallersWatch')).premod.allDmg).toBe(28)
    expect(applied(teamOf(diluc, character('Sucrose', 'StarcallersWatch')), 'starcallers-watch')).toMatchObject({
      counted: false,
      reason: 'Sucrose doesn\'t make a shield',
    })
    expect(teamOf(diluc, character('Escoffier', 'SymphonistOfScents')).premod.atkPct).toBe(32)
    expect(applied(teamOf(diluc, character('Xiangling', 'SymphonistOfScents')), 'symphonist-of-scents')?.counted).toBe(false)
    // Lisa's Electro reaches the Pyro member it reacts with, not a Geo one
    expect(teamOf(diluc, character('Lisa', 'HakushinRing')).premod.pyroDmg).toBe(10)
    expect(applied(teamOf(character('Navia'), character('Lisa', 'HakushinRing')), 'hakushin-ring')?.counted).toBe(false)
    // Two Hexerei members: x1.75, only for the active one
    expect(teamOf(character('Klee'), character('Durin', 'AthameArtis')).premod.atkPct).toBe(28)
    expect(teamOf(diluc, character('Durin', 'AthameArtis')).premod.atkPct).toBe(16)
    // Only below 30% HP, so off until switched on
    expect(applied(teamOf(diluc, character('Dehya', 'WolfsGravestone')), 'wolfs-gravestone')?.counted).toBe(false)
  })

  it('reach the wearer too, once with a teammate\'s copy', () => {
    const itto = character('KaedeharaKazuha', 'FreedomSworn')
    const party = { elements: ['Anemo' as const, 'Pyro' as const], moonsign: 0, reactions: [] }
    const alone = resolveCombat(itto, { sets: [], settings: {}, party }, new Map())
    expect(alone.premod).toMatchObject({ atkPct: 20, normalDmg: 16, allDmg: 10 })
    const covered = resolveCombat(
      itto,
      { sets: [], settings: {}, party, fromTeam: { 'millennial-movement-atk': 20, 'millennial-movement-normalDmg': 16 } },
      new Map(),
    )
    expect(covered.premod).toMatchObject({ atkPct: 0, normalDmg: 0, chargedDmg: 16 })
  })
})

describe('party counts and conditions', () => {
  it('Deepwood Memories shreds Dendro RES once', () => {
    const nahida = character('Nahida')
    const setup = genshinDamageSetup(
      nahida,
      { ...genshinDamageDefaults('Nahida'), teammates: ['Yaoyao'], teammateOverrides: { Yaoyao: { fourPiece: 'DeepwoodMemories' } } },
      'DeepwoodMemories',
      { characters: [nahida, character('Yaoyao')], artifacts: [] },
    )
    expect(setup.damageSetup.debuffs.resShred.Dendro).toBe(30)
  })

  it('Gorou\'s Geo DMG needs 3 Geo members, his C6 counts them', () => {
    const itto = character('AratakiItto')
    const gorou = character('Gorou', undefined, 1, 6)
    expect(applied(teamOf(itto, gorou), 'gorou-skill-geo')).toMatchObject({ counted: false, reason: 'Needs 3 Geo members' })
    expect(applied(teamOf(itto, gorou), 'gorou-c6')?.value).toBe(20)
    const three = teamOf(itto, gorou, character('Albedo'))
    expect(applied(three, 'gorou-skill-geo')?.value).toBe(15)
    expect(applied(three, 'gorou-c6')?.value).toBe(40)
  })

  it('Escoffier\'s shred and Chevreuse\'s Overloaded shred read the party', () => {
    const ayaka = character('KamisatoAyaka')
    expect(applied(teamOf(ayaka, character('Escoffier'), character('Bennett')), 'escoffier-a4')?.value).toBe(10)
    const raiden = character('RaidenShogun')
    expect(teamOf(raiden, character('Chevreuse'), character('Bennett')).debuffs.resShred.Electro).toBe(40)
    expect(teamOf(raiden, character('Chevreuse'), character('Xingqiu')).debuffs.resShred.Electro).toBeUndefined()
  })

  it('Tartaglia adds a Normal Attack level, Skirk a Skill level in a Hydro and Cryo party', () => {
    const ayaka = character('KamisatoAyaka')
    expect(teamOf(ayaka, character('Tartaglia'), character('Skirk')).talentBoost).toEqual({ auto: 1, skill: 1, burst: 0 })
    expect(teamOf(ayaka, character('Skirk')).talentBoost.skill).toBe(0)
  })
})

describe('Zibai, Linnea, Columbina and Illuga at C6 (the user\'s team, Dec 30 2026)', () => {
  const zibai = character('Zibai', 'PrimordialJadeCutter')
  const setup = genshinDamageSetup(
    zibai,
    genshinScoringDefaults('Zibai'),
    'NightOfTheSkysUnveiling',
    { characters: [zibai, character('Linnea'), character('Columbina'), character('Illuga')], artifacts: [] },
  )
  const { teamResult } = setup

  it('is the Default team', () => {
    const { sets, teammates } = genshinMetadata('Zibai').simulation!
    expect(sets?.[0]).toEqual(['NightOfTheSkysUnveiling'])
    expect(teammates?.map(({ id, rank, fourPiece }) => [id, rank, fourPiece])).toEqual([
      ['Linnea', undefined, 'AubadeOfMorningstarAndMoon'],
      ['Columbina', undefined, 'AubadeOfMorningstarAndMoon'],
      ['Illuga', 6, 'SilkenMoonsSerenade'],
    ])
  })

  it('counts what each of them gives', () => {
    const given = Object.fromEntries(teamResult.applied.filter((entry) => entry.counted).map((entry) => [entry.buff.id, entry.value]))
    expect(given).toMatchObject({
      'linnea-a1': 30,
      'golden-frostbound-geo': 20,
      'golden-frostbound-lunarcrystallize': 20,
      'silken-moon-em-team': 120,
      'columbina-burst-lunar': 37,
      'illuga-a1-crit': 10,
      'illuga-a1-crit-dmg': 30,
      'illuga-a1-em': 80,
      'illuga-c4': 200,
      'resonance-geo': 15,
      'resonance-geo-shred': 20,
    })
    expect(teamResult.debuffs.resShred.Geo).toBe(50)
    // No one makes Geo Constructs: 21 stacks. Columbina, Linnea, Zibai and Illuga are Hydro or Geo: the A4's most
    expect(teamResult.specialFlatHits.lunarcrystallize).toBe(21)
    expect(applied(teamResult, 'illuga-a4-geo')?.setting).toBe(3)
  })

  it('starts Zibai\'s own effects from this party', () => {
    const settings = Object.fromEntries(setup.resolvedCombat.applied.map(({ effect, setting }) => [effect.id, setting]))
    // Two other Geo members, one Hydro; Intent and Linnea's Devotion are two Gleaming Moon effects
    expect(settings).toMatchObject({ 'zibai-a4-geo': 2, 'zibai-a4-hydro': 1, 'night-sky-crit': 2, 'night-sky-lunar': 2 })
    // 37 from Columbina's Burst + 20 from the two effects + 20 from Linnea's weapon (+ C0 Zibai's nothing)
    expect(setup.damageSetup.reactionBonus?.lunarcrystallize).toBeCloseTo(77)
  })

  it('splits into lines that add up to the whole rotation', () => {
    const { damageSetup } = setup
    const stats = { ...statsOf(zibai), critRate: 50, critDmg: 100 }
    const lines = rotationLines('Zibai', 'Geo', damageSetup.rotation, damageSetup.teamReactions).filter((line) => line.count > 0)
    const sum = lines.reduce((total, line) => total + rotationDamage(stats, { ...damageSetup, rotation: singleLineRotation(damageSetup.rotation, line) }), 0)
    const whole = rotationDamage(stats, damageSetup)
    expect(sum / whole).toBeCloseTo(1, 6)
  })

  it('shares Nightingale\'s Song between Geo and Lunar-Crystallize hits', () => {
    const hits = characterHits('Zibai')
    const geo = hits.find((hit) => hit.label === 'Lunar Phase Shift 1-Hit DMG')!
    const lunar = hits.find((hit) => hit.special === 'lunarcrystallize' && hit.times === 1)!
    // 30 Geo and 12 Lunar-Crystallize hits for 21 stacks: half of each. DEF x0.5 at level 90 against 90, RES x0.9
    // 30 x 100 x 0.5 x 0.5 x 0.9 + 12 x 200 x 0.5 x 0.9 = 675 + 1,080
    const damage = rotationDamage({}, {
      characterId: 'Zibai',
      characterLevel: 90,
      element: 'Geo',
      rotation: { ...genshinDamageDefaults('Zibai').rotation, counts: { [geo.key]: 30, [lunar.key]: 12 } },
      talents: { auto: 9, skill: 9, burst: 9 },
      enemy: { ...DEFAULT_ENEMY, level: 90, res: 10 },
      debuffs: { defShred: 0, resShred: {} },
      hitFlats: [{ flat: 100, triggers: 21, elements: ['Geo'], sharesWith: 'lunarcrystallize' }],
      specialFlat: { lunarcrystallize: 200 },
      specialFlatHits: { lunarcrystallize: 21 },
    })
    expect(damage).toBeCloseTo(1755)
  })
})
