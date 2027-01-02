import { SET_FULL_EFFECTS } from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  hasSkillData,
  isCoordinatedAttack,
} from 'lib/games/wuwa/damage/damage'
import {
  NOT_TRIGGERED,
  SET_TEAM_TRIGGERS,
  SET_TRIGGERS,
  setEffectStarts,
} from 'lib/games/wuwa/damage/setTriggers'
import {
  CHARACTERS,
  fullPieces,
} from 'lib/games/wuwa/data/gameData'
import { RECOMMENDED_SETS } from 'lib/games/wuwa/data/recommendations'
import { TEAMS } from 'lib/games/wuwa/data/teams'
import {
  wuwaDamageDefaults,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { SET_TEAM_BUFFS } from 'lib/games/wuwa/team/buffs'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const resonators = Object.keys(CHARACTERS).filter(hasSkillData)

function sets(charId: string, shown: string[], teammates: string[] = [], combatSettings = {}) {
  const character = { charId, level: 90, sequence: 0, weaponId: null, refinement: 1, minorFortes: true, echoIds: [] } as unknown as CharacterState
  return wuwaDamageSetup(character, { ...wuwaDamageDefaults(charId), teammates, combatSettings }, shown, undefined, true, { characters: [], echoes: [] })
    .setEffects
}

describe('who can trigger a set', () => {
  it('names only effects that exist', () => {
    const own = new Set(Object.values(SET_FULL_EFFECTS).flat().map((effect) => effect.id))
    const team = new Set(Object.values(SET_TEAM_BUFFS).flat().map((buff) => buff.id))
    expect(Object.keys(SET_TRIGGERS).filter((id) => !own.has(id))).toEqual([])
    expect(Object.keys(SET_TEAM_TRIGGERS).filter((id) => !team.has(id))).toEqual([])
  })

  it('agrees with the skill data about Coordinated Attacks and kinds of damage', () => {
    const deals = (id: string, type: string) => characterHits(id).some((hit) => hit.terms[0][0] === type)
    for (const id of resonators) {
      // Jiyan's are two hits of his Outro, too few to keep the set's 4s up
      if (id !== 'jiyan' && characterHits(id).some(isCoordinatedAttack)) expect(SET_TEAM_TRIGGERS['set-empyrean-anthem'](id, []), id).toBe(true)
      expect(SET_TRIGGERS['set-sound-of-true-name'](id, []), id).toBe(deals(id, 'echo'))
      if (SET_TRIGGERS['set-wishes-of-quiet-snowfall-crit'](id, [])) expect(deals(id, 'liberation'), id).toBe(true)
    }
  })

  it('every recommended set does something for its Resonator', () => {
    for (const [charId, options] of Object.entries(RECOMMENDED_SETS)) {
      // Alone, or in the Default team (Anna's Thorns of Ambition needs a Concord one)
      const teams = [[], (TEAMS[charId] ?? []).map((mate) => mate.id)]
      const starts = setEffectStarts(charId, [])
      // Only the small set of a mixed option is complete, the others are 2-pieces
      for (const setId of options.flatMap((option) => option.filter((id) => option.length === 1 || fullPieces(id) < 5))) {
        const own = SET_FULL_EFFECTS[setId] ?? []
        const team = SET_TEAM_BUFFS[setId] ?? []
        const works = own.some((effect) => starts[effect.id] !== false)
          || team.some((buff) => teams.some((mates) => SET_TEAM_TRIGGERS[buff.id]?.(charId, mates) ?? true))
        expect(works, `${charId}: ${setId}`).toBe(true)
      }
    }
  })

  it('starts off for a kit that can\'t trigger it, and on by hand', () => {
    const off = sets('aalto', ['windward-pilgrimage'])
    expect(off.bonusBySet['windward-pilgrimage']).toBeUndefined()
    expect(off.applied[0]).toMatchObject({ counted: false, reason: NOT_TRIGGERED })
    expect(sets('aalto', [], [], { 'set-windward-pilgrimage': true }).bonusBySet['windward-pilgrimage']).toEqual({ critRate: 10, aeroDmg: 30 })
    expect(sets('cartethyia', []).bonusBySet['windward-pilgrimage']).toEqual({ critRate: 10, aeroDmg: 30 })
    // Stacks start at 0
    expect(sets('changli', ['crown-of-valor']).applied[0].setting).toBe(0)
    expect(sets('augusta', []).bonusBySet['crown-of-valor']).toEqual({ atkPct: 30, critDmg: 20 })
  })

  it('counts what teammates bring', () => {
    const windward = (charId: string, team: string[]) => sets(charId, [], team).bonusBySet['windward-pilgrimage'] !== undefined
    expect(windward('aalto', ['ciaccona'])).toBe(true)
    expect(windward('rover-aero', [])).toBe(false)
    expect(windward('rover-aero', ['phoebe'])).toBe(true)
    expect(windward('aalto', ['rover-aero', 'phoebe'])).toBe(true)
    expect(windward('aalto', ['rover-aero'])).toBe(false)
  })
})
