import {
  COMBAT_2PC_BONUSES,
  kitEffectsOf,
  SET_4PC_EFFECTS,
} from 'lib/games/genshin/damage/combatEffects'
import {
  characterHits,
  hasTalentData,
  rotationModes,
} from 'lib/games/genshin/damage/damage'
import stats from 'lib/games/genshin/data/generated/stats.json'
import talentData from 'lib/games/genshin/data/generated/talents.json'
import { MAIN_STAT_OPTIONS } from 'lib/games/genshin/data/mainStatOptions'
import {
  genshinMetadata,
  ratedAsSupport,
  usuallyOnField,
} from 'lib/games/genshin/data/metadata'
import { GENSHIN_RECOMMENDATIONS } from 'lib/games/genshin/data/recommendations'
import { SET_2PC_BONUSES } from 'lib/games/genshin/data/setBonuses'
import {
  statPriority as genshinPriority,
  weightsFromPriority as genshinWeights,
} from 'lib/games/genshin/data/statPriorities'
import type { MainStatSlot } from 'lib/games/genshin/optimizer/artifactOptimizer'
import {
  genshinDamageDefaults,
  genshinRole,
} from 'lib/games/genshin/optimizer/damageSetup'
import {
  type BuffContext,
  SET_4PC_BUFFS,
} from 'lib/games/genshin/team/buffs'
import type {
  Element,
  GenshinCharacter,
  GenshinStatKey,
} from 'lib/games/genshin/types'
import { metadataProblems } from 'lib/games/shared/characterMetadata'
import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import { hasSkillData } from 'lib/games/wuwa/damage/damage'
import { CHARACTERS } from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import {
  statPriority as wuwaPriority,
  weightsFromPriority as wuwaWeights,
} from 'lib/games/wuwa/data/statPriorities'
import { MAIN_STAT_MAX } from 'lib/games/wuwa/echoStats'
import type { Cost } from 'lib/games/wuwa/types'
import { agentHits } from 'lib/games/zzz/damage/damage'
import { AGENTS } from 'lib/games/zzz/data/agents'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import {
  getPreset,
  PRESETS,
} from 'lib/games/zzz/data/presets'
import { SQUADS } from 'lib/games/zzz/data/squads'
import { substatWeights } from 'lib/games/zzz/data/substatWeights'
import {
  describe,
  expect,
  it,
} from 'vitest'

const genshinIds = Object.keys((stats as { characters: Record<string, unknown> }).characters)
const wuwaIds = Object.keys(CHARACTERS)
const agents = Object.values(AGENTS)

describe('character metadata (after HSR ScoringMetadata)', () => {
  it('has weights, a source and a review date for every character in every game', () => {
    expect(genshinIds.length).toBeGreaterThan(50)
    expect(wuwaIds.length).toBeGreaterThan(30)
    // The hand-written agents (Enka's load at runtime)
    expect(agents.length).toBeGreaterThan(0)
    const problems = [
      ...genshinIds.flatMap((id) => metadataProblems(genshinMetadata(id)).map((p) => `genshin ${id}: ${p}`)),
      ...wuwaIds.flatMap((id) => metadataProblems(wuwaMetadata(id)).map((p) => `wuwa ${id}: ${p}`)),
      ...agents.flatMap((agent) => metadataProblems(zzzMetadata(agent)).map((p) => `zzz ${agent.id}: ${p}`)),
    ]
    expect(problems).toEqual([])
  })

  it('gives the same weights and defaults as the tables it came from (step 1 changes nothing)', () => {
    for (const id of genshinIds) {
      // The tables are for the field: Danica is a support with her own weights and default rank off it
      const metadata = GENSHIN_RECOMMENDATIONS[id]?.offField?.support ? genshinMetadata(id, 0, { onField: true, teamSets: [] }) : genshinMetadata(id)
      expect(metadata.stats).toEqual(genshinWeights(genshinPriority(id)))
      expect(metadata.sortOption).toBe(hasTalentData(id) ? 'damage' : 'avg:atk')
    }
    for (const id of wuwaIds) {
      expect(wuwaMetadata(id).stats).toEqual(wuwaWeights(wuwaPriority(id)))
      expect(wuwaMetadata(id).sortOption).toBe(hasSkillData(id) ? 'damage' : 'avg:atk')
    }
    for (const agent of agents) {
      expect(zzzMetadata(agent).stats).toEqual(substatWeights(agent))
      expect(zzzMetadata(agent).parts).toEqual(getPreset(agent).mainStats)
      expect(zzzMetadata(agent).sortOption).toBe(agentHits(agent.id).length > 0 ? 'damage' : 'critDmg')
    }
  })

  it('catches entries without a source or a real review date', () => {
    const entry = { ...genshinMetadata('Xiangling'), source: ' ', reviewed: '26-10-2026' }
    expect(metadataProblems(entry)).toEqual(['no source', 'review date "26-10-2026" isn\'t YYYY-MM-DD'])
  })

  it('names real characters, sets and main stats in the Genshin recommendations', () => {
    const sets = new Set([SET_2PC_BONUSES, COMBAT_2PC_BONUSES, SET_4PC_EFFECTS, SET_4PC_BUFFS].flatMap(Object.keys))
    const problems: string[] = []
    for (const [id, rec] of Object.entries(GENSHIN_RECOMMENDATIONS)) {
      if (!genshinIds.includes(id) && !hasTalentData(id)) problems.push(`${id}: not a character`)
      for (const [slot, mains] of [...Object.entries(rec.parts), ...Object.entries(rec.offField?.parts ?? {})]) {
        for (const main of mains ?? []) if (!MAIN_STAT_OPTIONS[slot as MainStatSlot]?.includes(main)) problems.push(`${id}: ${slot} ${main}`)
      }
      for (const option of [...rec.sets, ...(rec.offField?.sets ?? [])]) {
        if (option.length < 1 || option.length > 2) problems.push(`${id}: set option ${option.join('+')}`)
        for (const set of option) if (!sets.has(set)) problems.push(`${id}: set ${set}`)
      }
      for (const mate of rec.teammates ?? []) {
        if ((!genshinIds.includes(mate.id) && !hasTalentData(mate.id)) || mate.id === id) problems.push(`${id}: teammate ${mate.id}`)
        if (mate.fourPiece && !sets.has(mate.fourPiece)) problems.push(`${id}: teammate set ${mate.fourPiece}`)
      }
      const metadata = genshinMetadata(id)
      if (!metadata.simulation || metadata.parts !== (usuallyOnField(id) ? rec.parts : rec.offField?.parts ?? rec.parts)) {
        problems.push(`${id}: not in the metadata`)
      }
    }
    expect(problems).toEqual([])
    expect(genshinMetadata('Xiangling').simulation?.teammates.map((mate) => mate.id)).toEqual(['Bennett', 'Xingqiu', 'Sucrose'])
    // Characters without a recommendation keep any main stat and no simulation
    expect(genshinMetadata('Somnia').parts).toEqual({})
    expect(genshinMetadata('Somnia').simulation).toBeUndefined()
  })

  it('recommends Anastasya\'s sets by role, Heart of the Furnace once per team', () => {
    const anastasya: GenshinCharacter = {
      id: 'Anastasya',
      name: 'Anastasya',
      element: 'Cryo',
      level: 90,
      constellation: 0,
      artifactIds: {},
      stats: {},
      statsDate: '',
    }
    const danica: GenshinCharacter = { ...anastasya, id: 'Danica', name: 'Danica', element: 'Electro' }
    const sets = (onField: boolean, fourPiece?: string) => {
      const teammateOverrides: TeammateOverrides = fourPiece ? { Danica: { fourPiece } } : {}
      const settings = { onField, teammates: ['Danica'], teammateOverrides }
      const role = genshinRole(settings, { characters: [anastasya, danica], artifacts: [] }, 'Anastasya')
      return genshinMetadata('Anastasya', 0, role).simulation!.sets.map((option) => option.join('+'))
    }
    expect(sets(true)).toEqual(['EpochalAdvent', 'DisenchantmentInDeepShadow'])
    expect(sets(false)).toEqual(['HeartOfTheFurnace', 'EpochalAdvent', 'TenacityOfTheMillelith', 'NoblesseOblige'])
    expect(sets(false, 'HeartOfTheFurnace')).toEqual(['EpochalAdvent', 'TenacityOfTheMillelith', 'NoblesseOblige'])
    // Everyone else has one list
    expect(genshinMetadata('HuTao', 0, { onField: false, teamSets: [] }).simulation?.roles).toBeUndefined()
  })

  it('keeps the two roles of dual-role characters apart: sets, main stats and where they start', () => {
    const role = (id: string, onField: boolean, ...teamSets: string[]) => genshinMetadata(id, 0, { onField, teamSets }).simulation!
    const dual = Object.keys(GENSHIN_RECOMMENDATIONS).filter((id) => GENSHIN_RECOMMENDATIONS[id].offField)
    // Supports off the field with the same rotation in both roles, so no buttons for it
    const sameRotation = ['Illuga', 'Jean', 'Sigewinne', 'Vodyanitsa', 'Zhongli']
    expect(dual.sort()).toEqual(
      ['Anastasya', 'Danica', 'Ganyu', 'Mavuika', 'Mitya', 'Nahida', 'RaidenShogun', 'SangonomiyaKokomi', 'Venti', ...sameRotation].sort(),
    )
    // The user's ranking for Danica
    expect(role('Danica', true).sets).toEqual([['DisenchantmentInDeepShadow']])
    expect(role('Danica', false).sets).toEqual([['TenacityOfTheMillelith'], ['HeartOfTheFurnace']])
    expect(role('Danica', false, 'HeartOfTheFurnace').sets).toEqual([['TenacityOfTheMillelith']])
    expect(role('Danica', false).parts.circlet).toEqual(['atkPct'])
    expect(role('Danica', true).parts.circlet).toEqual(['critRate', 'critDmg'])
    // Venti by the user's chart (Jan 1 2027)
    expect(role('Venti', true).parts).toEqual({ sands: ['atkPct'], goblet: ['anemoDmg', 'atkPct'], circlet: ['critRate', 'critDmg'] })
    expect(role('Venti', false).parts.circlet).toEqual(['elementalMastery'])
    expect(genshinMetadata('Venti').stats).toEqual({ critRate: 0.5, critDmg: 0.5, elementalMastery: 1, energyRecharge: 0.85 })
    expect([ratedAsSupport('Venti', false), ratedAsSupport('Venti', true)]).toEqual([true, false])
    // Hyperbloom Raiden: full Elemental Mastery, and the benchmark's substats follow
    const hyperbloom = genshinMetadata('RaidenShogun', 0, { onField: false, teamSets: [], teamElements: ['Dendro', 'Hydro'] })
    expect(hyperbloom.parts.goblet).toEqual(['elementalMastery'])
    expect(hyperbloom.simulation!.substats).toContain('elementalMastery')
    expect(Object.keys(hyperbloom.stats)[0]).toBe('elementalMastery')
    expect(hyperbloom.simulation!.roles!.map((entry) => entry.active)).toEqual([false, true])
    // Only with a rotation that sets it off
    const hyperbloomTeam = { ...genshinDamageDefaults('RaidenShogun'), onField: false, teammates: ['Nahida', 'Xingqiu'] }
    const roleWith = (counts: Record<string, number>) =>
      genshinRole({ ...hyperbloomTeam, rotation: { ...hyperbloomTeam.rotation, counts } }, { characters: [], artifacts: [] }, 'RaidenShogun').teamElements
    expect(roleWith({ 'reaction:hyperbloom': 15 })).toEqual(['Dendro', 'Hydro'])
    expect(roleWith({ 'burst:1-Hit DMG': 3 })).toEqual([])
    // Off the field in any other team she's a sub DPS in her usual build
    const sub = genshinMetadata('RaidenShogun', 0, { onField: false, teamSets: [], teamElements: ['Cryo', 'Geo'] })
    expect(sub.simulation!.sets).toEqual([['EmblemOfSeveredFate']])
    expect(sub.parts).toEqual(genshinMetadata('RaidenShogun').parts)
    expect(sub.stats).toEqual(genshinMetadata('RaidenShogun').stats)
    expect(sub.simulation!.roles!.map((entry) => entry.active)).toEqual([true, false])
    // Xilonen is a support in any setup (the user), and leaves a set a teammate wears
    for (const onField of [true, false]) {
      expect(role('Xilonen', onField).roles).toBeUndefined()
      expect(role('Xilonen', onField).substats).not.toContain('critRate')
      expect(role('Xilonen', onField).parts.circlet).toEqual(['healingBonus', 'defPct'])
    }
    expect(role('Xilonen', false, 'ScrollOfTheHeroOfCinderCity').sets).toEqual([['ArchaicPetra']])
    // Dehya too, on HP
    expect(genshinMetadata('Dehya').stats).toEqual({ hpPct: 1, hp: 0.4, energyRecharge: 0.25 })
    expect(genshinMetadata('Dehya').parts).toEqual({ sands: ['hpPct'], goblet: ['hpPct'], circlet: ['hpPct'] })
    for (const id of ['Xilonen', 'Dehya']) {
      expect(genshinDamageDefaults(id).onField, id).toBe(false)
      expect(rotationModes(id, ['Geo']), id).toEqual([])
      expect(ratedAsSupport(id, true), id).toBe(true)
    }
    expect(role('RaidenShogun', true).parts.goblet[0]).toBe('electroDmg')
    // Those usually off the field start there, with that build, and their rotation buttons agree
    for (const id of dual) {
      const usual = ['Danica', 'Mitya', 'Venti', ...sameRotation].includes(id)
      expect(genshinDamageDefaults(id).onField, id).toBe(!usual)
      expect(genshinMetadata(id).simulation!.roles!.map((entry) => entry.active), id).toEqual([!usual, usual])
      const modes = rotationModes(id, ['Dendro', 'Hydro'], 6)
      if (sameRotation.includes(id)) {
        expect(modes, id).toEqual([])
        continue
      }
      expect(modes.map((mode) => mode.onField).sort(), id).toEqual([false, true])
      const keys = new Set(characterHits(id).map((hit) => hit.key))
      for (const mode of modes) {
        for (const key of Object.keys(mode.counts)) expect(key.startsWith('reaction:') || keys.has(key), `${id} ${key}`).toBe(true)
      }
    }
    expect(rotationModes('RaidenShogun', ['Pyro'])).toEqual([])
    // Modes only set toggles the character has
    for (const id of dual) {
      const ids = new Set(kitEffectsOf(id).map((effect) => effect.id))
      for (const mode of rotationModes(id)) for (const key of Object.keys(mode.combatSettings)) expect(ids.has(key), `${id} ${key}`).toBe(true)
    }
    // The default rotation is the usual role's: Ganyu's arrows on the field
    expect(genshinMetadata('Ganyu').rotation.counts['auto:Frostflake Arrow Bloom DMG']).toBe(6)
    // Constellation hits come in with their constellation, on the field only
    const fish = (constellation: number) => rotationModes('SangonomiyaKokomi', [], constellation).map((mode) => mode.counts['auto:C1: swimming fish DMG'])
    expect(fish(0)).toEqual([undefined, undefined])
    expect(fish(1)).toEqual([5, undefined])
  })

  it('counts Scroll of the Hero of Cinder City for the elements that react, more from Natlan', () => {
    const [buff] = SET_4PC_BUFFS.ScrollOfTheHeroOfCinderCity
    const value = (giver: [string, string], receiver: string) =>
      buff.value({ giver: { id: giver[0], element: giver[1] }, receiver: { element: receiver } } as unknown as BuffContext)
    expect(value(['Xilonen', 'Geo'], 'Pyro')).toBe(40)
    expect(value(['Diona', 'Cryo'], 'Pyro')).toBe(12)
    expect(value(['Xilonen', 'Geo'], 'Geo')).toBe(40)
    expect(value(['Xilonen', 'Geo'], 'Dendro')).toBe(0)
  })

  it('recommends a build for every Genshin character with talent data, on stats they want', () => {
    const problems: string[] = []
    const wanted = (id: string, main: GenshinStatKey) => {
      // The entry itself is the on-field build
      const weights = genshinMetadata(id, 0, { onField: true, teamSets: [] }).stats
      return main.endsWith('Dmg') && main !== 'critDmg' || main === 'healingBonus' || (weights[main] ?? 0) > 0
        || (GENSHIN_RECOMMENDATIONS[id].substats ?? []).includes(main)
    }
    for (const id of Object.keys(talentData.characters)) {
      const rec = GENSHIN_RECOMMENDATIONS[id]
      if (!rec) {
        problems.push(`${id}: no recommendation`)
        continue
      }
      if (rec.sets.length === 0) problems.push(`${id}: no set`)
      for (const slot of ['sands', 'goblet', 'circlet'] as const) {
        if (!rec.parts[slot]?.length) problems.push(`${id}: no ${slot}`)
        // The first pick is a stat the substat weights want too
        else if (!wanted(id, rec.parts[slot][0])) problems.push(`${id}: ${slot} ${rec.parts[slot][0]} isn't in the weights`)
      }
      if ((rec.teammates?.length ?? 0) > 3) problems.push(`${id}: more than 3 teammates`)
    }
    expect(problems).toEqual([])
  })

  it('works out WuWa main stats per cost that the cost can have', () => {
    for (const id of wuwaIds) {
      for (const [cost, mains] of Object.entries(wuwaMetadata(id).parts)) {
        for (const main of mains) expect(MAIN_STAT_MAX[Number(cost) as Cost][main as keyof (typeof MAIN_STAT_MAX)[Cost]], `${id} ${cost} ${main}`).toBeDefined()
      }
    }
    expect(wuwaMetadata('hsin').parts[4]).toEqual(['critRate', 'critDmg'])
    expect(wuwaMetadata('hsin').parts[3]).toContain('energyRegen')
    expect(wuwaMetadata('the-shorekeeper').parts).toEqual({ 4: ['healingBonus'], 3: ['energyRegen', 'hpPct'], 1: ['hpPct'] })
  })

  it('gives hand-written ZZZ presets a benchmark simulation from their sets and mains', () => {
    for (const agent of agents) {
      const simulation = zzzMetadata(agent).simulation
      if (PRESETS[agent.id]?.sets.length) {
        expect(simulation?.sets.length).toBe(PRESETS[agent.id].sets.length)
        expect(simulation?.teammates.map((mate) => mate.id)).toEqual(SQUADS[agent.id] ?? [])
      } else {
        expect(simulation).toBeUndefined()
      }
    }
  })
})
