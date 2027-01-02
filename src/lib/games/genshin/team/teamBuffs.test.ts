import {
  computeGenshinStats,
  prepareCharacter,
} from 'lib/games/genshin/stats/computeStats'
import {
  teamBuffsFor,
  type TeamSetup,
} from 'lib/games/genshin/team/teamBuffs'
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

const xiangling = character('Xiangling', { element: 'Pyro' })
const bennett = character('Bennett', { element: 'Pyro' })
const kazuha = character('KaedeharaKazuha', { element: 'Anemo' })
const furina = character('Furina', { element: 'Hydro', talents: { auto: 1, skill: 10, burst: 10 } })
const sucrose = character('Sucrose', { element: 'Anemo' })

// Four Noblesse Oblige pieces, worn by whoever's id is given
function noblesse(owner: string): Artifact[] {
  return (['flower', 'plume', 'sands', 'goblet'] as ArtifactSlot[]).map((slot) => ({
    id: `${owner}-${slot}`,
    slot,
    setId: 'NoblesseOblige',
    setName: 'Noblesse Oblige',
    rarity: 5,
    level: 20,
    main: { stat: 'hp', value: 0 },
    substats: [],
    equippedBy: owner,
  }))
}
const wearing = (c: GenshinCharacter): GenshinCharacter => ({ ...c, artifactIds: Object.fromEntries(noblesse(c.id).map((a) => [a.slot, a.id])) })

const setup = (teammates: string[], parts: Partial<TeamSetup> = {}): TeamSetup => ({ teammates, onField: true, settings: {}, ...parts })

describe('team buffs', () => {
  it('Bennett\'s Burst gives the on-field character ATK from his base ATK, by Burst level', () => {
    const result = teamBuffsFor(xiangling, setup(['Bennett']), { characters: [xiangling, bennett], artifacts: [] })
    const baseAtk = prepareCharacter(bennett)!.baseAtk

    expect(result.total.atk).toBeCloseTo(baseAtk * 0.952)
    expect(teamBuffsFor(xiangling, setup(['Bennett'], { onField: false }), { characters: [xiangling, bennett], artifacts: [] }).total.atk).toBeUndefined()
    const c5 = { ...bennett, constellation: 5 }
    expect(teamBuffsFor(xiangling, setup(['Bennett']), { characters: [xiangling, c5], artifacts: [] }).total.atk).toBeCloseTo(baseAtk * (1.12 + 0.2))
  })

  it('applies teammate overrides (constellation, 4-piece set) without the saved character changing', () => {
    const baseAtk = prepareCharacter(bennett)!.baseAtk
    const data = { characters: [xiangling, bennett], artifacts: [] }
    const c5 = teamBuffsFor(xiangling, setup(['Bennett'], { overrides: { Bennett: { rank: 5, fourPiece: 'NoblesseOblige' } } }), data)
    expect(c5.total.atk).toBeCloseTo(baseAtk * (1.12 + 0.2))
    expect(c5.premod.atkPct).toBe(20)
    expect(bennett.constellation).toBe(0)

    // No 4-piece takes off the Noblesse he wears
    const worn = teamBuffsFor(xiangling, setup(['Bennett'], { overrides: { Bennett: { fourPiece: 'none' } } }), {
      characters: [xiangling, wearing(bennett)],
      artifacts: noblesse('Bennett'),
    })
    expect(worn.premod.atkPct).toBeUndefined()
  })

  it('Kazuha gives DMG Bonus for the swirled element from his Elemental Mastery, defaulting to the receiver\'s element', () => {
    const result = teamBuffsFor(xiangling, setup(['KaedeharaKazuha']), { characters: [xiangling, kazuha], artifacts: [] })
    const kazuhaEm = computeGenshinStats(kazuha, []).stats.elementalMastery!

    expect(result.premod.pyroDmg).toBeCloseTo(kazuhaEm * 0.04)
    const cryo = teamBuffsFor(xiangling, setup(['KaedeharaKazuha'], { settings: { 'KaedeharaKazuha:kazuha-a4': 'Cryo' } }), {
      characters: [xiangling, kazuha],
      artifacts: [],
    })
    expect(cryo.premod).toEqual({ cryoDmg: expect.closeTo(kazuhaEm * 0.04) })
    expect(result.applied.find((a) => a.buff.id === 'kazuha-c2')?.reason).toBe('Needs KaedeharaKazuha at C2')
  })

  it('Furina\'s Fanfare gives DMG Bonus per point, 250 on average by default', () => {
    const result = teamBuffsFor(xiangling, setup(['Furina']), { characters: [xiangling, furina], artifacts: [] })
    expect(result.premod.allDmg).toBeCloseTo(250 * 0.25)
    const half = teamBuffsFor(xiangling, setup(['Furina'], { settings: { 'Furina:furina-fanfare': 150 } }), { characters: [xiangling, furina], artifacts: [] })
    expect(half.premod.allDmg).toBeCloseTo(150 * 0.25)
  })

  it('counts buffs that don\'t stack once, and skips ones turned off or for another element', () => {
    const team = [wearing(bennett), wearing(kazuha)]
    const artifacts = [...noblesse('Bennett'), ...noblesse('KaedeharaKazuha')]
    const result = teamBuffsFor(xiangling, setup(['Bennett', 'KaedeharaKazuha']), { characters: [xiangling, ...team], artifacts })
    const noblesses = result.applied.filter((a) => a.buff.id === 'noblesse-4pc')

    expect(result.premod.atkPct).toBe(20)
    expect(noblesses.map((a) => a.counted)).toEqual([true, false])
    expect(noblesses[1].reason).toBe('Doesn\'t stack with Bennett\'s 4-piece set')

    const off = teamBuffsFor(xiangling, setup(['Bennett'], { settings: { 'Bennett:bennett-burst-atk': false } }), {
      characters: [xiangling, bennett],
      artifacts: [],
    })
    expect(off.applied[0]).toMatchObject({ counted: false, reason: 'Turned off' })

    const sucroseForCryo = teamBuffsFor(xiangling, setup(['Sucrose'], { settings: { 'Sucrose:sucrose-a1': 'Cryo' } }), {
      characters: [xiangling, sucrose],
      artifacts: [],
    })
    expect(sucroseForCryo.applied.find((a) => a.buff.id === 'sucrose-a1')?.reason).toBe('Only for Cryo members')
  })

  it('counts enemy shred apart from stats: Viridescent Venerer, Zhongli and Lisa', () => {
    const vvWorn = noblesse('Sucrose').map((a) => ({ ...a, id: `vv-${a.slot}`, setId: 'ViridescentVenerer' }))
    const vvSucrose = { ...sucrose, artifactIds: Object.fromEntries(vvWorn.map((a) => [a.slot, a.id])) }
    const zhongli = character('Zhongli', { element: 'Geo' })
    const lisa = character('Lisa', { element: 'Electro' })
    const result = teamBuffsFor(xiangling, setup(['Sucrose', 'Zhongli', 'Lisa']), { characters: [xiangling, vvSucrose, zhongli, lisa], artifacts: vvWorn })

    expect(result.debuffs).toEqual({ defShred: 15, resShred: { Pyro: 40, all: 20 } })
    // Shred never shows up as a stat
    expect(Object.keys({ ...result.premod, ...result.total }).some((stat) => stat.includes('Shred'))).toBe(false)
  })

  it('counts Viridescent Venerer only on an Anemo wearer, and Archaic Petra only with a Geo character in the party', () => {
    const zhongli = character('Zhongli', { element: 'Geo' })
    const ningguang = character('Ningguang', { element: 'Geo' })
    const wears = (receiver: GenshinCharacter, mates: GenshinCharacter[], owner: string, fourPiece: string) => {
      const result = teamBuffsFor(receiver, setup(mates.map((c) => c.id), { overrides: { [owner]: { fourPiece } } }), {
        characters: [receiver, ...mates],
        artifacts: [],
      })
      return { ...result, set: result.applied.find((a) => ['vv-4pc-shred', 'petra-4pc'].includes(a.buff.id))! }
    }
    expect(wears(xiangling, [sucrose], 'Sucrose', 'ViridescentVenerer').debuffs.resShred.Pyro).toBe(40)
    const vv = wears(xiangling, [bennett, sucrose], 'Bennett', 'ViridescentVenerer')
    expect(vv.debuffs.resShred.Pyro).toBeUndefined()
    expect(vv.set).toMatchObject({ counted: false, reason: 'Bennett can\'t Swirl' })

    expect(wears(xiangling, [zhongli], 'Zhongli', 'ArchaicPetra').premod.pyroDmg).toBe(35)
    // Whoever is Geo, the wearer picks the shard up
    expect(wears(xiangling, [furina, zhongli], 'Furina', 'ArchaicPetra').premod.pyroDmg).toBe(35)
    // Crystallize shards are never Geo; Lunar-Crystallize gives Geo DMG
    expect(wears(ningguang, [furina], 'Furina', 'ArchaicPetra').set).toMatchObject({ counted: false, reason: 'Geo needs Lunar-Crystallize' })
    const zibai = character('Zibai', { element: 'Geo' })
    expect(wears(ningguang, [furina, zibai], 'Zibai', 'ArchaicPetra').set).toMatchObject({ counted: true, stat: 'geoDmg', value: 35 })
    const petra = wears(xiangling, [furina], 'Furina', 'ArchaicPetra')
    expect(petra.premod.pyroDmg).toBeUndefined()
    expect(petra.set).toMatchObject({ counted: false, reason: 'Needs a Geo character in the party' })
  })

  it('gives the party Silken Moon\'s Serenade\'s Elemental Mastery and Lunar Reaction DMG, and Night of the Sky\'s once with it', () => {
    const flins = character('Flins', { element: 'Electro' })
    const wearing4 = (owner: string, setId: string): Artifact[] =>
      noblesse(owner).map((a) => ({ ...a, id: `${owner}-${setId}-${a.slot}`, setId, setName: setId }))
    const silken = wearing4('Furina', 'SilkenMoonsSerenade')
    const night = wearing4('Bennett', 'NightOfTheSkysUnveiling')
    const dressed = (c: GenshinCharacter, pieces: Artifact[]) => ({ ...c, artifactIds: Object.fromEntries(pieces.map((a) => [a.slot, a.id])) })
    const team = [flins, dressed(furina, silken), dressed(bennett, night)]
    const data = { characters: team, artifacts: [...silken, ...night] }
    const result = teamBuffsFor(flins, setup(['Furina', 'Bennett']), data)
    // One Lunar character is Nascent Gleam: +60. Night of the Sky's Intent needs its wearer on the field, so +10% once
    expect(result.premod.elementalMastery).toBe(60)
    expect(result.lunarBonus).toBe(10)
    // Off the field Bennett can hold Intent: two different effects, still counted once
    expect(teamBuffsFor(flins, setup(['Furina', 'Bennett'], { onField: false }), data).lunarBonus).toBe(20)
  })

  it('works out Moonsign from the Lunar characters in the party, and gives Ascendant Gleam from non-Moonsign teammates, at most 36%, once', () => {
    const flins = character('Flins', { element: 'Electro' })
    const ineffa = character('Ineffa', { element: 'Electro' })
    // One Lunar character: Nascent Gleam, no Ascendant Gleam buff
    const nascent = teamBuffsFor(flins, setup(['Furina', 'Bennett']), { characters: [flins, furina, bennett], artifacts: [] })
    expect(nascent.moonsign).toBe(1)
    expect(nascent.applied.some((a) => a.buff.id === 'moonsign-ascendant-gleam')).toBe(false)

    // Two: Ascendant Gleam from Furina and Bennett (not Ineffa, who is Moonsign), on by default
    const team = [flins, ineffa, furina, bennett]
    const result = teamBuffsFor(flins, setup(['Ineffa', 'Furina', 'Bennett']), { characters: team, artifacts: [] })
    expect(result.moonsign).toBe(2)
    expect(result.applied.filter((a) => a.buff.id === 'moonsign-ascendant-gleam').map((a) => a.giver?.id)).toEqual(['Furina', 'Bennett'])
    const furinaHp = computeGenshinStats(furina, []).stats.hp!
    const bennettAtk = computeGenshinStats(bennett, []).stats.atk!
    // Hydro: 0.6% per 1,000 HP; Pyro: 0.9% per 100 ATK. Only the bigger one counts
    expect(result.lunarBonus).toBeCloseTo(Math.min(36, Math.max(furinaHp * 0.0006, bennettAtk * 0.009)), 6)
    // Not a stat
    expect(Object.keys({ ...result.premod, ...result.total })).not.toContain('lunarBonus')
    // Ineffa's Moonsign Benediction: Lunar-Charged Base DMG +0.7% per 100 of her ATK, up to 14%
    const ineffaAtk = computeGenshinStats(ineffa, []).stats.atk!
    expect(result.baseBonus.lunarcharged).toBeCloseTo(Math.min(14, ineffaAtk * 0.007), 6)
  })

  it('gives Lunar kit bonuses: flat damage per hit from the giver\'s stats, one kind\'s CRIT and DMG, and Columbina\'s Lunar DMG', () => {
    const flins = character('Flins', { element: 'Electro' })
    const lauma = character('Lauma', { element: 'Dendro' })
    const nahida = character('Nahida', { element: 'Dendro', constellation: 2 })
    const columbina = character('Columbina', { element: 'Hydro' })
    const team = [flins, lauma, nahida, columbina]
    const result = teamBuffsFor(flins, setup(['Lauma', 'Nahida', 'Columbina']), { characters: team, artifacts: [] })
    // Pale Hymn at burst level 9: 377.808% of Lauma's Elemental Mastery per Lunar-Bloom hit
    const laumaEm = computeGenshinStats(lauma, []).stats.elementalMastery ?? 0
    expect(result.specialFlat.lunarbloom).toBeCloseTo(3.77808 * laumaEm, 6)
    // Nahida C2 and Lauma A1 CRIT for Lunar-Bloom
    expect(result.specialCrit.lunarbloom).toEqual({ rate: 20, dmg: 40 })
    // Columbina's domain: Lunar Reaction DMG at burst level 9 (Ascendant Gleam adds its own on top)
    expect(result.applied.find((a) => a.buff.id === 'columbina-burst-lunar')).toMatchObject({ value: 37, counted: true })
    // Teammates' stats for Stellar Swirl contribution
    expect(result.members.map((m) => m.id)).toEqual(['Lauma', 'Nahida', 'Columbina'])
  })

  it('adds elemental resonance for a team of 4', () => {
    const team = [bennett, kazuha, furina]
    const result = teamBuffsFor(xiangling, setup(['Bennett', 'KaedeharaKazuha', 'Furina']), { characters: [xiangling, ...team], artifacts: [] })
    expect(result.resonance).toEqual(['Pyro'])
    expect(result.premod.atkPct).toBe(25)
    expect(teamBuffsFor(xiangling, setup(['Bennett']), { characters: [xiangling, bennett], artifacts: [] }).resonance).toEqual([])
  })

  it('the calculator adds premod buffs before HP/ATK/DEF % and total buffs to the final stat', () => {
    const bare = computeGenshinStats(xiangling, []).stats
    const buffed = computeGenshinStats(xiangling, [], {}, { premod: { atkPct: 20, pyroDmg: 15 }, total: { atk: 500 } }).stats
    const baseAtk = prepareCharacter(xiangling)!.baseAtk

    expect(buffed.atk).toBeCloseTo(bare.atk! + baseAtk * 0.2 + 500)
    expect(buffed.pyroDmg).toBeCloseTo((bare.pyroDmg ?? 0) + 15)
  })
  it('genshin-optimizer givers: Xilonen and Citlali shred the receiver\'s element, Faruzan gives Anemo DMG, Gorou needs a Geo receiver for C6', () => {
    const xilonen = character('Xilonen', { element: 'Geo' })
    const citlali = character('Citlali', { element: 'Cryo' })
    // Skill level 9 at C0: Xilonen -33%; Citlali A1 -20% for Pyro
    const forXiangling = teamBuffsFor(xiangling, setup(['Xilonen', 'Citlali']), { characters: [xiangling, xilonen, citlali], artifacts: [] })
    expect(forXiangling.debuffs.resShred).toEqual({ Pyro: 53 })
    const forKazuha = teamBuffsFor(kazuha, setup(['Xilonen', 'Citlali']), { characters: [kazuha, xilonen, citlali], artifacts: [] })
    expect(forKazuha.debuffs.resShred).toEqual({})
    expect(forKazuha.applied.find((a) => a.buff.id === 'citlali-a1')?.reason).toBe('Only for Pyro and Hydro members')

    const faruzan = character('Faruzan', { element: 'Anemo' })
    const withFaruzan = teamBuffsFor(kazuha, setup(['Faruzan']), { characters: [kazuha, faruzan], artifacts: [] })
    expect(withFaruzan.premod.anemoDmg).toBeCloseTo(30.6, 6)
    expect(withFaruzan.debuffs.resShred).toEqual({ Anemo: 30 })

    const gorou = character('Gorou', { element: 'Geo', constellation: 6 })
    const pyroWithGorou = teamBuffsFor(xiangling, setup(['Gorou']), { characters: [xiangling, gorou], artifacts: [] })
    expect(pyroWithGorou.applied.find((a) => a.buff.id === 'gorou-c6')?.reason).toBe('Only for Geo members')
  })
  it('gives Nilou\'s Bountiful Core Bloom DMG from her HP above 30,000, once Golden Chalice\'s Bounty is switched on', () => {
    const nilou = character('Nilou', { element: 'Hydro' })
    const off = teamBuffsFor(xiangling, setup(['Nilou']), { characters: [xiangling, nilou], artifacts: [] })
    expect(off.bloomBonus).toBe(0)
    const on = teamBuffsFor(xiangling, setup(['Nilou'], { settings: { 'Nilou:nilou-a4-bloom': true } }), { characters: [xiangling, nilou], artifacts: [] })
    const hp = on.applied.find((a) => a.buff.id === 'nilou-a4-bloom')!
    expect(on.bloomBonus).toBe(hp.value)
    expect(on.bloomBonus).toBeLessThanOrEqual(400)
  })

  it('gives Illuga\'s Lightkeeper\'s Oath CRIT to Geo members only, and Demonhunter\'s Dusk Lunar-Crystallize DMG from his EM', () => {
    const illuga = character('Illuga', { element: 'Geo' })
    const navia = character('Navia', { element: 'Geo' })
    const forNavia = teamBuffsFor(navia, setup(['Illuga']), { characters: [navia, illuga], artifacts: [] })
    expect(forNavia.applied.find((a) => a.buff.id === 'illuga-a1-crit')?.value).toBe(5)
    expect(forNavia.applied.find((a) => a.buff.id === 'illuga-a1-crit-dmg')?.value).toBe(10)
    const forXiangling = teamBuffsFor(xiangling, setup(['Illuga']), { characters: [xiangling, illuga], artifacts: [] })
    expect(forXiangling.applied.find((a) => a.buff.id === 'illuga-a1-crit')?.reason).toBe('Only for Geo DMG (Geo members)')
    const dusk = forNavia.applied.find((a) => a.buff.id === 'illuga-a4-lunarcrystallize')!
    expect(dusk.value).toBeGreaterThan(0)
  })
  it('turns Shenhe\'s Icy Quill into flat DMG for a press\'s 5 Cryo hits, Lauma\'s Pale Hymn into 36 Lunar-Bloom hits, and needs Vodyanitsa above 40,000 HP', () => {
    const shenhe = character('Shenhe', { element: 'Cryo' })
    const ganyu = character('Ganyu', { element: 'Cryo' })
    const quill = teamBuffsFor(ganyu, setup(['Shenhe']), { characters: [ganyu, shenhe], artifacts: [] })
    expect(quill.hitFlats).toEqual([{ flat: expect.any(Number), triggers: 5, elements: ['Cryo'] }])
    expect(quill.hitFlats[0].flat).toBeGreaterThan(0)

    const lauma = character('Lauma', { element: 'Dendro' })
    const pale = teamBuffsFor(ganyu, setup(['Lauma']), { characters: [ganyu, lauma], artifacts: [] })
    expect(pale.specialFlatHits.lunarbloom).toBe(36)

    // Without artifacts her Max HP is far below 40,000, so Lead Vocal adds nothing
    const vodyanitsa = character('Vodyanitsa', { element: 'Hydro' })
    const lead = teamBuffsFor(ganyu, setup(['Vodyanitsa']), { characters: [ganyu, vodyanitsa], artifacts: [] })
    expect(lead.hitFlats).toEqual([])
  })
  it('gives Citlali\'s C1 Stellar Blades as flat DMG on 13 hits of any element, only from C1', () => {
    const c0 = teamBuffsFor(xiangling, setup(['Citlali']), { characters: [xiangling, character('Citlali', { element: 'Cryo' })], artifacts: [] })
    expect(c0.applied.find((a) => a.buff.id === 'citlali-c1')?.value).toBe(0)
    const c1 = teamBuffsFor(xiangling, setup(['Citlali']), {
      characters: [xiangling, character('Citlali', { element: 'Cryo', constellation: 1 })],
      artifacts: [],
    })
    expect(c1.hitFlats).toEqual([{ flat: expect.any(Number), triggers: 13, elements: expect.arrayContaining(['Pyro', 'Physical']) }])
  })
  it('gives Illuga\'s Nightingale\'s Song to Geo hits (21 stacks, 36 with someone who makes Geo Constructs), A4 on the same stacks, and only to the active member', () => {
    const illuga = character('Illuga', { element: 'Geo' })
    const navia = character('Navia', { element: 'Geo' })
    const result = teamBuffsFor(navia, setup(['Illuga']), { characters: [navia, illuga], artifacts: [] })
    expect(result.hitFlats.map((h) => [h.triggers, h.elements])).toEqual([[21, ['Geo']], [21, ['Geo']]])
    expect(result.specialFlatHits.lunarcrystallize).toBe(21)
    const zhongli = character('Zhongli', { element: 'Geo' })
    const constructs = teamBuffsFor(navia, setup(['Illuga', 'Zhongli']), { characters: [navia, illuga, zhongli], artifacts: [] })
    expect(constructs.hitFlats.map((h) => h.triggers)).toEqual([36, 36])
    expect(constructs.specialFlatHits.lunarcrystallize).toBe(36)
    expect(teamBuffsFor(navia, setup(['Illuga'], { onField: false }), { characters: [navia, illuga], artifacts: [] }).hitFlats).toEqual([])
  })
  it('needs 2 Hexerei characters in the party for Hexerei effects (Fischl alone no, Fischl with Sucrose yes)', () => {
    const fischl = character('Fischl', { element: 'Electro' })
    const alone = teamBuffsFor(xiangling, setup(['Fischl'], { settings: { 'Fischl:fischl-hexerei': 1 } }), { characters: [xiangling, fischl], artifacts: [] })
    expect(alone.applied.find((a) => a.buff.id === 'fischl-hexerei')?.reason).toBe('Needs 2 Hexerei characters in the party')
    const both = teamBuffsFor(xiangling, setup(['Fischl', 'Sucrose'], { settings: { 'Fischl:fischl-hexerei': 1 } }), {
      characters: [xiangling, fischl, sucrose],
      artifacts: [],
    })
    expect(both.applied.find((a) => a.buff.id === 'fischl-hexerei')?.value).toBe(22.5)
  })
  it('gives Mona\'s Hexerei Vaporize bonus to others with 2 Hexerei in the party, 5% per stack', () => {
    const mona = character('Mona', { element: 'Hydro' })
    const party = { characters: [xiangling, mona, sucrose], artifacts: [] }
    expect(teamBuffsFor(xiangling, setup(['Mona', 'Sucrose']), party).vaporizeBonus).toBe(15)
    expect(teamBuffsFor(xiangling, setup(['Mona']), { characters: [xiangling, mona], artifacts: [] }).vaporizeBonus).toBe(0)
  })
})
