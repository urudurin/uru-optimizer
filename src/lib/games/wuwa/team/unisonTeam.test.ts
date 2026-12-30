import { WEAPONS } from 'lib/games/wuwa/data/gameData'
import { wuwaScoringDefaults } from 'lib/games/wuwa/optimizer/damageSetup'
import { wuwaScoreAnalysis } from 'lib/games/wuwa/optimizer/scoreAnalysis'
import { wuwaTeamBuffsFor } from 'lib/games/wuwa/team/teamBuffs'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'
import { wuwaOverrideMembers } from 'lib/games/wuwa/ui/teammateOverrideMembers'
import {
  describe,
  expect,
  it,
} from 'vitest'

const COSTS = [4, 3, 3, 1, 1] as const
const wearing = (id: string, setId: string): Echo[] =>
  COSTS.map((cost, i) => ({
    id: `${id}-${i}`,
    defId: `${id}-def-${i}`,
    cost,
    setId,
    mainStat: cost === 4 ? 'critRate' : cost === 3 ? 'electroDmg' : 'atkPct',
    level: 25,
    substats: [{ stat: 'critDmg', value: 15 }, { stat: 'atkPct', value: 7.9 }],
  }))
const weaponId = Object.keys(WEAPONS)[0]
const resonator = (charId: string, weapon: string | undefined = weaponId): CharacterState => ({
  charId,
  level: 90,
  sequence: 0,
  weaponId: weapon,
  weaponLevel: 90,
  refinement: 1,
  minorFortes: true,
  echoIds: COSTS.map((_, i) => `${charId}-${i}`),
})

function upgrades(sets: { suoming: string, lily: string }, suomingWeapon = true) {
  const hsin = resonator('hsin')
  const worn = wearing('hsin', 'heart-of-sworn-vigil')
  const suoming = resonator('suoming')
  const roster = {
    characters: [hsin, suomingWeapon ? suoming : { ...suoming, weaponId: undefined }, resonator('lily')],
    echoes: [...worn, ...wearing('suoming', sets.suoming), ...wearing('lily', sets.lily)],
  }
  return wuwaScoreAnalysis(hsin, worn, { ...wuwaScoringDefaults('hsin'), standardTeam: false, teammates: ['suoming', 'lily'], teammateOverrides: {} }, roster)
    ?.teammates
}

const defaults = (receiver: string, teammates: string[]) =>
  Object.fromEntries(
    wuwaTeamBuffsFor(resonator(receiver), { teammates, settings: {} }, { characters: [receiver, ...teammates].map((id) => resonator(id)), echoes: [] })
      .applied.map((entry) => [entry.key, entry.setting]),
  )

describe('Hsin, Suoming and Lily', () => {
  it('only offers the sets a teammate wears', () => {
    const members = wuwaOverrideMembers('hsin', ['suoming', 'lily'], [resonator('suoming'), resonator('lily')], [])
    expect(members.map((member) => member.recommended)).toEqual([
      ['heart-of-sworn-vigil', 'moonlit-clouds'],
      ['rejuvenating-glow', 'flower-of-tinged-yearning'],
    ])
  })

  it('has nothing better for Lily than Flower of Tinged Yearning, and moves her to it', () => {
    const best = upgrades({ suoming: 'heart-of-sworn-vigil', lily: 'flower-of-tinged-yearning' })
    expect((best?.swaps ?? []).filter((row) => row.teammateId === 'lily')).toEqual([])
    const general = upgrades({ suoming: 'heart-of-sworn-vigil', lily: 'rejuvenating-glow' })
    expect(general?.swaps.filter((row) => row.teammateId === 'lily').map((row) => row.to)).toEqual(['flower-of-tinged-yearning'])
  })

  it('takes off what Suoming loses by leaving Heart of Sworn Vigil, when she has a weapon', () => {
    const rows = [
      ...upgrades({ suoming: 'heart-of-sworn-vigil', lily: 'flower-of-tinged-yearning' })?.swaps ?? [],
      ...upgrades({ suoming: 'moonlit-clouds', lily: 'flower-of-tinged-yearning' })?.swaps ?? [],
    ].filter((row) => row.teammateId === 'suoming')
    // One of the two is better for the team, never both
    expect(rows.length).toBe(1)
    expect(Math.sign(rows[0].delta)).toBe(-Math.sign(rows[0].own!))
    const unknown = upgrades({ suoming: 'heart-of-sworn-vigil', lily: 'flower-of-tinged-yearning' }, false)
    expect(unknown?.swaps.map((row) => [row.to, row.own])).toEqual([['moonlit-clouds', undefined]])
  })

  it('gives Unison Boon and Shared Light only to Resonators who can have them', () => {
    expect(defaults('hsin', ['suoming', 'lily'])).toMatchObject({ 'suoming:aligned-seals': 2, 'suoming:outro-skill': true, 'lily:silvered-dream': 2 })
    // Lily's needs a second Resonator with Unison
    expect(defaults('hsin', ['lily'])).toMatchObject({ 'lily:silvered-dream': 0 })
    expect(defaults('calcharo', ['suoming', 'hsin'])).toMatchObject({ 'suoming:aligned-seals': 0, 'suoming:outro-skill': false, 'hsin:outro-all': false })
    expect(defaults('suoming', ['hsin'])).toMatchObject({ 'hsin:outro-all': true })
  })
})
