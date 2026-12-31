import { characterHits } from 'lib/games/genshin/damage/damage'
import hitPaths from 'lib/games/genshin/data/generated/hitPaths.json'
import {
  importMember,
  parseStellarRotation,
  type StellarRotation,
} from 'lib/games/genshin/importer/stellarRotation'
import {
  describe,
  expect,
  it,
} from 'vitest'

function parse(attacks: Record<string, unknown[]>, extra: Record<string, unknown> = {}): StellarRotation {
  const parsed = parseStellarRotation(JSON.stringify({ type: 'StellarOptimizer.TeamRotation', version: 1, attacks, ...extra }))
  if ('error' in parsed) throw new Error(parsed.error)
  return parsed.rotation
}
const attack = (path: string, hits: number, extra: Record<string, unknown> = {}) => ({ path: path.split('.'), hits, hitMode: 'avgHit', ...extra })
const only = (id: string, attacks: unknown[], element?: Parameters<typeof importMember>[1]) => importMember(parse({ [id]: attacks }).members[0], element)

describe('Stellar Optimizer rotation import', () => {
  it('refuses text that is not a team rotation', () => {
    expect(parseStellarRotation('{"type":')).toHaveProperty('error')
    expect(parseStellarRotation('{"format":"GOOD","attacks":{}}')).toHaveProperty('error')
    expect(parseStellarRotation('{"type":"StellarOptimizer.TeamRotation","attacks":{}}')).toHaveProperty('error')
  })

  it('reads members and rotation time, dropping broken attacks', () => {
    const rotation = parse({ HuTao: [attack('skill.dmg', 2), { hits: 1 }, attack('burst.dmg', -1)], Xingqiu: [] }, { rotationTime: 21 })
    expect(rotation.rotationTime).toBe(21)
    expect(rotation.members.map((member) => [member.id, member.attacks.length])).toEqual([['HuTao', 1]])
  })

  it('counts hits by our keys, adding up groups of the same hit', () => {
    const result = only('RaidenShogun', [attack('skill.coorDmg', 10), attack('skill.coorDmg', 5.5), attack('burst.dmg', 1), attack('burst.hit1', 3)])
    expect(result.rotation?.counts).toEqual({ 'skill:Coordinated ATK DMG': 15.5, 'burst:Musou no Hitotachi Base DMG': 1, 'burst:1-Hit DMG': 3 })
    expect(result.matched).toBe(19.5)
    expect(result.leftOut).toEqual([])
  })

  it('turns single hits into lines that land several times, and shares hits between twin lines', () => {
    // Ayaka's 4th normal lands 3 times and is one line here; Xiangling's 3rd is two lines with the same multiplier
    expect(only('KamisatoAyaka', [attack('normal.3', 6)]).rotation?.counts).toEqual({ 'auto:4-Hit DMG ×3': 2 })
    expect(only('Xiangling', [attack('normal.2', 4)]).rotation?.counts).toEqual({ 'auto:3-Hit DMG (1)': 2, 'auto:3-Hit DMG (2)': 2 })
  })

  it('lists what our data has no line for', () => {
    const result = only('Xiangling', [attack('burst.dmgNado', 12), attack('constellation2.dmg', 3), attack('TheCatch.dmg', 1)])
    expect(result.rotation?.counts).toEqual({ 'burst:Pyronado DMG': 12 })
    expect(result.leftOut).toEqual([{ path: 'constellation2.dmg', hits: 3 }, { path: 'TheCatch.dmg', hits: 1 }])
    expect(only('Nobody', [attack('skill.dmg', 1)]).rotation).toBeUndefined()
  })

  it('maps reactions, and leaves out ones the character cannot trigger', () => {
    const swirls = [attack('reaction.pyroSwirl', 4), attack('reaction.stellarswirl_vortex1', 2), attack('reaction.overloaded', 1)]
    const result = only('KaedeharaKazuha', swirls, 'Anemo')
    expect(result.rotation?.counts).toEqual({ 'reaction:swirl:Pyro': 4, 'reaction:stellarvortex1': 2 })
    expect(result.leftOut).toEqual([{ path: 'reaction.overloaded', hits: 1 }])
    expect(only('KaedeharaKazuha', [attack('reaction.lunarcrystallize', 1)], 'Anemo').leftOut).toHaveLength(1)
    expect(only('Zibai', [attack('reaction.lunarcrystallize', 3)], 'Geo').rotation?.counts).toEqual({ 'reaction:lunarcrystallize': 3 })
    expect(only('KaedeharaKazuha', [attack('reaction.notone', 1)]).leftOut).toHaveLength(1)
  })

  it('keeps an absorbed element out of the character\'s own reaction', () => {
    // As in a real export: Kazuha's Burst absorbs Hydro and vaporizes
    const result = only('KaedeharaKazuha', [
      attack('skill.press', 1, { element: 'anemo' }),
      attack('burst.dot', 5, { element: 'anemo' }),
      attack('burst.absorb', 1, { element: 'hydro', reaction: 'vaporize' }),
      attack('reaction.hydroSwirl', 9, { element: 'hydro' }),
      attack('reaction.burgeon', 1),
    ])
    expect(result.rotation).toMatchObject({ reaction: 'none', reactionShare: 100 })
    expect(result.leftOut).toEqual([{ path: 'reaction.burgeon', hits: 1 }])
  })

  it('sets the infusion and the share of damage that vaporizes', () => {
    const result = only('HuTao', [
      attack('charged.dmg', 3, { element: 'pyro', reaction: 'vaporize' }),
      attack('charged.dmg', 3, { element: 'pyro' }),
      attack('normal.0', 1, { element: 'pyro' }),
    ])
    expect(result.rotation).toMatchObject({ infusion: true, reaction: 'vaporize' })
    // By multiplier: 3 charged attacks of 6 and a weak normal, so a bit under half
    expect(result.rotation?.reactionShare).toBeGreaterThan(40)
    expect(result.rotation?.reactionShare).toBeLessThan(50)
  })

  it('counts Aggravate by hits and says when a second reaction is dropped', () => {
    const result = only('RaidenShogun', [
      attack('skill.coorDmg', 3, { element: 'electro', reaction: 'aggravate' }),
      attack('burst.dmg', 1, { element: 'electro' }),
    ])
    expect(result.rotation).toMatchObject({ infusion: false, reaction: 'aggravate', reactionShare: 75 })
    const both = only('HuTao', [attack('burst.dmg', 1, { reaction: 'vaporize' }), attack('skill.dmg', 1, { reaction: 'melt' })])
    expect(both.rotation?.reaction).toBe('vaporize')
    expect(both.notes.join()).toContain('melt')
  })

  it('has a path table that only names hits we have', () => {
    for (const [id, paths] of Object.entries(hitPaths.characters)) {
      const keys = new Set(characterHits(id).map((hit) => hit.key))
      for (const key of Object.values(paths).flat()) expect(keys.has(key), `${id} ${key}`).toBe(true)
    }
  })
})

describe('talent data', () => {
  // Labels that number the parameters differently from the stats once gave stamina costs and energy as multipliers
  it('has the right columns for Ayaka, Clorinde, Diona and Sigewinne', () => {
    const at = (id: string, label: string) => characterHits(id).find((hit) => hit.label === label)?.terms[0][1][0]
    expect(at('KamisatoAyaka', '5-Hit DMG')).toBeCloseTo(78.18, 1)
    expect(at('KamisatoAyaka', 'High Plunge DMG')).toBeCloseTo(159.68, 1)
    expect(at('Clorinde', '5-Hit DMG')).toBeCloseTo(90.01, 1)
    expect(at('Diona', 'Fully-Charged Aimed Shot')).toBeCloseTo(124, 1)
    expect(at('Sigewinne', 'Surging Blade DMG')).toBeCloseTo(0.684, 2)
  })
})
