import {
  type CombatSetup,
  kitEffectsOf,
  resolveCombat,
  type ResolvedCombat,
} from 'lib/games/genshin/damage/combatEffects'
import { hasTalentData } from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import type { ScreenStats } from 'lib/games/genshin/data/screenPassives'
import { GENSHIN_ROSTER_IDS } from 'lib/games/genshin/state/roster'
import {
  type BuffContext,
  CHARACTER_BUFFS,
} from 'lib/games/genshin/team/buffs'
import type {
  Element,
  GenshinCharacter,
} from 'lib/games/genshin/types'
import {
  KIT_EFFECTS,
  resolveWuwaCombat,
} from 'lib/games/wuwa/damage/combatEffects'
import { SEQUENCE_TEAM_BUFFS } from 'lib/games/wuwa/damage/sequences'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import skills from 'lib/games/wuwa/data/generated/skills.json'
import {
  OUTRO_BUFFS,
  RESONATOR_BUFFS,
  type WuwaBuffContext,
} from 'lib/games/wuwa/team/buffs'
import { STATUS_TEAM_BUFFS } from 'lib/games/wuwa/team/statusBuffs'
import { resolveZzzCombat } from 'lib/games/zzz/damage/combatEffects'
import { FACTIONS } from 'lib/games/zzz/data/factions'
import { TOP_SKILL_LEVELS } from 'lib/games/zzz/data/skillLevels'
import {
  AGENT_BUFFS,
  type SquadMember,
  type ZzzBuffContext,
} from 'lib/games/zzz/team/buffs'
import { TEST_AGENTS } from 'lib/games/zzz/testing/testAgents'
import {
  describe,
  expect,
  it,
} from 'vitest'

// A character's buff for "all party members" is theirs too, but team buffs are only looked up for teammates, so their own kit needs it
// as well. This compares what everyone gives with what their own kit has, at no and at every constellation, with everything switched on.
// A gap is either a missing own entry (Genshin: `own: true`, team/ownShare.ts) or a line below saying why it isn't theirs.

// "<character> <stat>", why. KNOWN MISS: theirs by the in-game text, and not counted yet
const GENSHIN_NOT_THEIRS: Record<string, string> = {
  'Chevreuse atkPct': 'Hers is a final ATK bonus (chevreuse-a4-own)',
  'Citlali elementalMastery': 'C2: 125 for her, 250 for the others',
  'Columbina atk': 'C2: only on the field, and her hits go by Max HP',
  'Iansan atkPct': 'C2: for the active member while she is off the field',
  'Illuga specialFlat:lunarcrystallize': 'Left out: only his Geo hits get his own song',
  'Mitya elementalMastery': 'C2: the Steady State and Overloaded amounts are one or the other',
  'Nicole extraHit': 'Her own Arcane Projections are lines of her rotation',
  'Qiqi specialFlat:stellarconduct': 'C6: "your current active character (other than Qiqi)"',
  'Qiqi specialFlat:stellarswirl': 'C6: "your current active character (other than Qiqi)"',
  'Vodyanitsa resShred:Anemo': 'She deals Hydro DMG',
  'Vodyanitsa specialFlat:stellarswirl': 'She is Hydro: an Anemo member deals the Stellar Swirls',
}
const WUWA_NOT_THEIRS: Record<string, string> = {
  'aemeath amplify:all': 'Outro: "all Resonators in the team except Aemeath"',
  'anna elementDmg': 'S2: for the incoming Resonator with Bloodbathed',
  'hiyuki amplify:all': 'Outro: "nearby Resonators other than Hiyuki"',
  'hsin amplify:all': 'Outro: "Resonators in the team other than Hsin"',
  'lily atkPct': 'Dream Aroma ends when she comes back, and Silvered Dream is for the active Resonator. Left out: her off-field hits',
  'lily critRate': 'S2: with Dream Aroma, as above',
  'lily critDmg': 'S2: with Dream Aroma, as above',
  'lily echoCrit': 'Silvered Dream: for the active Resonator after her Outro',
  'lily echoCritDmg': 'Silvered Dream: for the active Resonator after her Outro',
  'suisui amplify:all': 'Reflecting Shadows: for the active Resonator, and her dance ends when she is the active one',
  'suisui atkPct': 'Undulating Mist: "grants the incoming Resonator"',
  'the-shorekeeper critRate': 'Inner Stellarealm: hers is on some lines only (shorekeeper-own-stellarealm)',
  'the-shorekeeper critDmg': 'Supernal Stellarealm: hers is on some lines only (shorekeeper-own-stellarealm)',
  'zani amplify:all': 'Outro: "DMG dealt by other Resonators in the team"',
}
const ZZZ_NOT_THEIRS: Record<string, string> = {
  '1211 DEF': 'Rina: her damage goes by ATK',
  '1211 PEN Ratio': 'Rina: a share of her own, for the others',
  '1421 Sheer Force (flat)': 'Pan Yinhu: only Rupture agents use Sheer Force',
  '1451 Sheer Force (flat)': 'Lucia: only Rupture agents use Sheer Force',
  '1451 sheerDmg': 'Lucia: only Rupture agents deal Sheer DMG',
  '1581 anomaly': 'Remielle: her own Luminize has its bonuses in optimizer/luminize.ts',
  '1581 anomalyBuff': 'Remielle: her own Luminize has its bonuses in optimizer/luminize.ts',
  '1661 DEF': 'Robin: their damage goes by ATK and HP',
}

type Amounts = Record<string, number>
const adder = (amounts: Amounts) => (key: string, value: number | undefined) => {
  amounts[key] = (amounts[key] ?? 0) + (value ?? 0)
}
const gaps = (id: string, given: Amounts, own: Amounts[]) =>
  Object.entries(given).filter(([key, value]) => !own.some((amounts) => (amounts[key] ?? 0) >= value * 0.9)).map(([key]) => `${id} ${key}`)
const settled = (found: string[], known: Record<string, string>) => expect([...new Set(found)].sort()).toEqual(Object.keys(known).sort())

const GENSHIN_STATS = {
  baseAtk: 800,
  baseHp: 13000,
  baseDef: 800,
  hp: 50000,
  atk: 3000,
  def: 2000,
  elementalMastery: 900,
  energyRecharge: 250,
  critRate: 80,
  critDmg: 200,
}

// A bonus some of their own hits get counts like the one the team gets
function genshinOwn(own: ResolvedCombat): Amounts {
  const amounts: Amounts = {}
  const add = adder(amounts)
  for (const source of [own.premod, ...own.finals.map((final) => final(GENSHIN_STATS as unknown as ScreenStats))]) {
    for (const [stat, value] of Object.entries(source)) add(stat, value)
  }
  const reaction = (key: string, value: number) => {
    add(`special:${key}`, value)
    add(`reactionBonus:${key}`, value)
    if (key === 'bloom' || key === 'vaporize') add(`${key}Bonus`, value)
    if (key === 'lunarcharged') add('lunarBonus', value)
  }
  // With what their kit adds to it
  const statOf = (stat: string) => (GENSHIN_STATS[stat as keyof typeof GENSHIN_STATS] ?? 0) + (stat === 'atk' ? amounts.atk ?? 0 : 0)
  for (const [key, value] of Object.entries(own.reactions)) reaction(key, value)
  for (const [key, value] of Object.entries(own.reactionsPerEm)) reaction(key, value * GENSHIN_STATS.elementalMastery)
  for (const { keys, stat, per, over = 0, cap = Infinity } of own.reactionsFromStat) {
    for (const key of keys) reaction(key, Math.min(cap, per * Math.max(0, statOf(stat) - over)))
  }
  for (const [key, value] of Object.entries(own.reactionCrit)) add(`reactionCrit:${key}`, value)
  for (const [key, value] of Object.entries(own.reactionFlats)) add(`reactionFlat:${key}`, value.perEm * GENSHIN_STATS.elementalMastery)
  for (const [key, value] of Object.entries(own.elevation)) add(`specialElevation:${key}`, value)
  for (const [key, value] of Object.entries(own.reactionExtra)) add(`specialExtra:${key}`, value)
  for (const [key, value] of Object.entries(own.talentBoost)) add(`talentLevel:${key}`, value)
  for (const [key, value] of Object.entries(own.debuffs.resShred)) add(`resShred:${key}`, value)
  for (const [key, { rate, dmg }] of Object.entries(own.specialCrit)) {
    add(`specialCritRate:${key}`, rate)
    add(`specialCritDmg:${key}`, dmg)
  }
  for (const [key, { perAtk, stat = 'atk' }] of Object.entries(own.specialFlatPerAtk)) add(`specialFlat:${key}`, perAtk / 100 * statOf(stat))
  add('stellarSwirlBase', own.stellarSwirlBase)
  add('defShred', own.debuffs.defShred)
  add('defIgnore', own.debuffs.defIgnore)
  for (const buff of own.hitBuffs) {
    add('hitBuff', Infinity)
    add('critRate', buff.critRate)
    add('critDmg', buff.critDmg)
    if (buff.addTerms || buff.addFromStat) add('hitFlat', Infinity)
  }
  if (own.hitFlats.length > 0) add('hitFlat', Infinity)
  return amounts
}

describe('What a character gives the whole party reaches them too', () => {
  it('Genshin', () => {
    const found: string[] = []
    for (const id of GENSHIN_ROSTER_IDS.filter(hasTalentData)) {
      const element = elementOfCharacter(id)!
      // Three of their own element for what counts members, and one of each other
      const others = (['Pyro', 'Hydro', 'Electro', 'Cryo', 'Geo', 'Anemo', 'Dendro'] as const).filter((other) => other !== element)
      const elements: Element[] = [element, element, element, ...others]
      const reactions = ['lunarcharged', 'lunarbloom', 'lunarcrystallize', 'stellarconduct', 'stellarswirl'] as BuffContext['reactions']
      for (const constellation of [0, 6]) {
        const character = {
          id,
          name: id,
          element,
          level: 90,
          ascension: 6,
          constellation,
          talents: { auto: 9, skill: 9, burst: 9 },
          artifactIds: {},
          stats: {},
        } as unknown as GenshinCharacter
        const party = { elements, moonsign: 2, reactions, members: [character], onField: true, gleamingMoon: [] }
        // Some stacks pick a form, so both the most and one
        const own = [Infinity, 1].map((most) => {
          const settings = Object.fromEntries(
            kitEffectsOf(id).map((effect) => [effect.id, effect.toggle?.kind === 'stacks' ? Math.min(most, effect.toggle.max) : true]),
          )
          return genshinOwn(resolveCombat(character, { sets: [], settings, hexerei: 4, onField: true, party } as CombatSetup, new Map()))
        })
        const given: Amounts = {}
        const add = adder(given)
        for (const buff of CHARACTER_BUFFS[id] ?? []) {
          if (buff.target === 'others' || buff.target === 'next') continue
          const { toggle } = buff
          const setting = toggle?.kind === 'stacks'
            ? toggle.max(character)
            : toggle?.kind === 'element'
            ? toggle.options.includes(element) ? element : toggle.options[0]
            : true
          const context: BuffContext = {
            giver: character,
            giverStats: GENSHIN_STATS,
            giverBaseAtk: 800,
            giverBaseHp: 13000,
            giverBaseDef: 800,
            receiver: character,
            setting,
            elements,
            hexerei: 4,
            moonsign: 2,
            reactions,
            teamMaxElementalMastery: 900,
          }
          const stat = typeof buff.stat === 'function' ? buff.stat(context) : buff.stat
          const value = stat ? buff.value(context) : 0
          // Two that don't stack count once
          if (stat && value > 0) {
            for (const key of buff.reactionKeys?.map((one) => `${stat}:${one}`) ?? [stat]) {
              add(key, buff.nonStacking ? Math.max(0, value - (given[key] ?? 0)) : value)
            }
          }
        }
        found.push(...gaps(id, given, own))
      }
    }
    settled(found, GENSHIN_NOT_THEIRS)
  })

  it('Wuthering Waves', () => {
    const giverStats = { atk: 2500, hp: 40000, def: 2500, critRate: 80, critDmg: 250, energyRegen: 260 } as WuwaBuffContext['giverStats']
    const valueOf = (value: unknown): number => {
      if (typeof value === 'number') return value
      if (typeof value !== 'object' || value === null || !('stat' in value)) return 0
      const { stat, above = 0, upTo, per } = value as { stat: keyof typeof giverStats, above?: number, upTo: number, per: number }
      return Math.min(upTo - above, Math.max(0, (giverStats[stat] ?? 0) - above)) * per
    }
    const found: string[] = []
    for (const id of Object.keys(skills.characters)) {
      const element = CHARACTER_INFO[id]?.element
      for (const sequence of [0, 6]) {
        const effects = resolveWuwaCombat(id, sequence, {}).applied.map(({ effect }) => effect)
        const settings = Object.fromEntries(effects.map((effect) => [effect.id, effect.toggle?.kind === 'stacks' ? effect.toggle.max : true]))
        const own = resolveWuwaCombat(id, sequence, settings)
        const amounts: Amounts = { defIgnore: own.defIgnore, resShred: own.resShred, tuneBreakBoost: own.tuneBreakBoost }
        const add = adder(amounts)
        for (const [stat, value] of Object.entries(own.bonus)) add(stat === element ? 'elementDmg' : stat, value)
        for (const [kind, value] of Object.entries(own.amplify)) add(`amplify:${kind}`, value)
        for (const { to, ...from } of own.statsFromStats) add(to === 'atk' ? 'atkFlat' : to, valueOf(from))
        // Lines named one by one don't show that the whole team's buff is there
        for (const line of own.lineBuffs.filter((buff) => !('labelStart' in buff) && !('section' in buff))) {
          const echo = line.types?.includes('echo')
          add(echo ? 'echoCrit' : 'critRate', valueOf(line.critRate))
          add(echo ? 'echoCritDmg' : 'critDmg', valueOf(line.critDmg))
          add(echo ? 'echoDmg' : 'elementDmg', valueOf(line.dmgBonus))
          add('atkPct', valueOf(line.atkPct))
          if (!line.types) add('amplify:all', valueOf(line.amplify))
        }
        const giver = { charId: id, level: 90, sequence, refinement: 1, echoIds: [] } as unknown as WuwaBuffContext['giver']
        const given: Amounts = {}
        const give = adder(given)
        for (const buff of [RESONATOR_BUFFS, OUTRO_BUFFS, STATUS_TEAM_BUFFS, SEQUENCE_TEAM_BUFFS].flatMap((buffs) => buffs[id] ?? [])) {
          if ((buff.minSequence ?? 0) > sequence || buff.incoming || (buff.onlyFor && !buff.onlyFor(id)) || (buff.element && buff.element !== element)) continue
          const value = buff.value({ giver, giverStats, receiver: giver, setting: buff.toggle?.kind === 'stacks' ? buff.toggle.max : true })
          if (value > 0) give(buff.stat === element ? 'elementDmg' : buff.stat, value)
        }
        found.push(...gaps(id, given, [amounts]))
      }
    }
    expect(Object.keys(KIT_EFFECTS).filter((id) => !(id in skills.characters))).toEqual([])
    settled(found, WUWA_NOT_THEIRS)
  })

  it('Zenless Zone Zero', () => {
    const stats: Record<string, number> = {
      atk: 3500,
      hp: 25000,
      def: 1500,
      impact: 200,
      critRate: 80,
      critDmg: 200,
      anomalyMastery: 300,
      anomalyProficiency: 400,
      energyRegen: 3,
      pen: 200,
      penRatio: 30,
      sheerForce: 3000,
    }
    const member = (id: string, mindscape: number): SquadMember => {
      const { element, specialty } = TEST_AGENTS[id]
      return { agentId: id, name: id, element, specialty, faction: FACTIONS[id], mindscape, levels: TOP_SKILL_LEVELS, potential: 6 }
    }
    const found: string[] = []
    for (const [id, buffs] of Object.entries(AGENT_BUFFS)) {
      for (const mindscape of [0, 6]) {
        const mates = Object.keys(TEST_AGENTS).filter((mate) => mate !== id).map((mate) => member(mate, 6))
        const resolve = (settings: Record<string, boolean | number>) =>
          resolveZzzCombat(id, mindscape, settings, undefined, true, mates.map((mate) => ({ ...mate, id: mate.agentId })), TOP_SKILL_LEVELS, 6)
        const own = resolve(
          Object.fromEntries(resolve({}).applied.map(({ effect }) => [effect.id, effect.toggle?.kind === 'stacks' ? effect.toggle.max : true])),
        )
        const amounts: Amounts = {
          defShred: own.defIgnore + (own.defIgnoreFromStat ? Infinity : 0),
          resShred: own.resIgnore,
          dmgTaken: own.dmgTaken,
          stunBonus: own.stunBonus,
          directDmg: own.directDmg,
          stunAlways: own.stunAlways,
          sheerDmg: own.sheerDmg,
          sharpDmg: own.sharpDmg,
          lacerationDmg: own.lacerationBonus,
          aftershockDmg: own.kindBonus.aftershock ?? 0,
          chainDmg: own.kindBonus.chain ?? 0,
          ultDmg: own.kindBonus.ult ?? 0,
          aftershockDefIgnore: own.aftershockDefIgnore,
          // A share of their own CRIT DMG, and multipliers rather than percent
          aftershockCritDmg: own.aftershockCritDmg > 0 ? Infinity : 0,
          chainFinal: ((own.hitScale.chain ?? 1) - 1) * 100,
          ultFinal: ((own.hitScale.ult ?? 1) - 1) * 100,
          daze: own.daze.some(({ bonus }) => bonus) ? Infinity : 0,
          dazeImpact: own.daze.some(({ impact }) => impact) ? Infinity : 0,
        }
        const add = adder(amounts)
        for (const { stat, value, fromStat } of own.statEffects) {
          add(stat, value + (fromStat ? Math.min(fromStat.max ?? Infinity, fromStat.per * Math.max(0, stats[fromStat.stat] - (fromStat.above ?? 0))) : 0))
        }
        const { anomaly, disorder, abloom } = own.anomalyBonus
        const has = (...values: (number | undefined)[]) => values.some(Boolean) ? Infinity : 0
        Object.assign(amounts, {
          anomalyBuff: has(anomaly?.buff, anomaly?.buffPerAm),
          disorderBuff: has(disorder?.buff, disorder?.buffPerAm),
          disorderStun: disorder?.stun ?? 0,
          abloomBuff: has(abloom?.buff, abloom?.buffPerAm),
          abloomDefIgnore: abloom?.defIgnore ?? 0,
        })
        const giver = member(id, mindscape)
        const given: Amounts = {}
        const give = adder(given)
        for (const buff of buffs) {
          if (buff.element && buff.element !== giver.element) continue
          const value = buff.value({
            giver,
            giverStats: stats as unknown as ZzzBuffContext['giverStats'],
            receiver: giver,
            squad: [giver, ...mates],
            refinement: 1,
            setting: buff.toggle?.kind === 'stacks' ? buff.toggle.max(giver) : true,
          })
          if (!(value > 0)) continue
          if (!buff.anomalies) give(buff.stat, value)
          // The same anomalies get something from their own kit
          else for (const kind of Object.keys(buff.anomalies(value, giver, [giver, ...mates]))) if (!(kind in own.anomalyBonus)) found.push(`${id} ${kind}`)
        }
        found.push(...gaps(id, given, [amounts]))
      }
    }
    settled(found, ZZZ_NOT_THEIRS)
  })
})
