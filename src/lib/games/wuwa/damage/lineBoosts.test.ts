import {
  KIT_EFFECTS,
  resolveWuwaCombat,
} from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  type DamageSetup,
  DEFAULT_ENEMY,
  defaultRotation,
  findHit,
  hitMultiplier,
  lineReaches,
  rotationDamage,
} from 'lib/games/wuwa/damage/damage'
import {
  ECHO_DEFINITIONS,
  SONATA_SETS,
} from 'lib/games/wuwa/data/gameData'
import {
  wuwaDamageDefaults,
  wuwaDamageSetup,
} from 'lib/games/wuwa/optimizer/damageSetup'
import { optimizeEchoes } from 'lib/games/wuwa/optimizer/echoOptimizer'
import {
  computeWuwaStats,
  type WuwaStats,
} from 'lib/games/wuwa/stats/computeStats'
import type {
  CharacterState,
  Echo,
  StatKey,
  SubstatKey,
} from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Boosts a kit gives single lines (multiplier, DMG Amplified, ATK), with numbers worked out by hand from the skill text

const stats: WuwaStats = {
  hp: 40000,
  atk: 1000,
  def: 1000,
  critRate: 0,
  critDmg: 150,
  energyRegen: 100,
  healingBonus: 0,
  elementDmg: 0,
  basicDmg: 0,
  heavyDmg: 0,
  skillDmg: 0,
  libDmg: 0,
}

const hitOf = (charId: string, section: string, name: string) => findHit(characterHits(charId), section, name)!

// One line's damage with the kit's line boosts against the same line without them
function gain(charId: string, section: string, name: string, settings: Record<string, boolean | number> = {}, extra: Partial<DamageSetup> = {}) {
  const plain: DamageSetup = {
    charId,
    characterLevel: 90,
    rotation: { counts: { [hitOf(charId, section, name).key]: 2 }, skillLevel: 10 },
    enemy: DEFAULT_ENEMY,
  }
  const { lineBuffs, lineScale } = resolveWuwaCombat(charId, 0, settings)
  return rotationDamage(stats, { ...plain, lineBuffs, lineScale, ...extra }) / rotationDamage(stats, plain)
}
const points = (charId: string, section: string, name: string) => hitMultiplier(hitOf(charId, section, name), 10)

describe('line boosts', () => {
  it('land on a real line in every kit, and every effect id is used once', () => {
    const problems: string[] = []
    const ids = Object.values(KIT_EFFECTS).flat().map((effect) => effect.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
    for (const [charId, effects] of Object.entries(KIT_EFFECTS)) {
      const on = Object.fromEntries(effects.map((effect) => [effect.id, effect.toggle?.kind === 'stacks' ? effect.toggle.max : true]))
      const { lineBuffs, lineScale } = resolveWuwaCombat(charId, 0, on)
      for (const scope of [...lineBuffs, ...lineScale]) {
        const lands = characterHits(charId).some((hit) => lineReaches(scope, hit))
        if (!lands) problems.push(`${charId}: ${scope.section ?? ''} ${scope.labelStart ?? ''}`)
      }
      for (const { toggle } of effects) if (toggle?.kind === 'stacks' && toggle.start !== undefined) expect(toggle.start).toBeLessThanOrEqual(toggle.max)
    }
    expect(problems).toEqual([])
  })

  it('add multiplier points per stack', () => {
    const glamor = points('jinhsi', 'forte', 'Illuminous Epiphany: Stella Glamor')
    expect(gain('jinhsi', 'forte', 'Illuminous Epiphany: Stella Glamor')).toBeCloseTo((glamor + 50 * 44.54) / glamor, 6)
    expect(gain('jinhsi', 'forte', 'Illuminous Epiphany: Stella Glamor', { 'jinhsi-incandescence': 10 })).toBeCloseTo((glamor + 445.4) / glamor, 6)
    expect(gain('jinhsi', 'forte', 'Illuminous Epiphany: Solar Flare')).toBeCloseTo(1, 6)
    const nightfall = points('zani', 'forte', 'Heavy Slash - Nightfall')
    expect(gain('zani', 'forte', 'Heavy Slash - Nightfall')).toBeCloseTo((nightfall + 40 * 9.95) / nightfall, 6)
    const coda = points('phrolova', 'normal', 'Scarlet Coda')
    expect(gain('phrolova', 'normal', 'Scarlet Coda')).toBeCloseTo((coda + 24 * 82.55) / coda, 6)
    // Chisa: (258 + 259) x 2.2, the Ring of Chainsaw's points growing by 120% as well
    const eradication = points('chisa', 'forte', 'Sawring - Eradication')
    expect(gain('chisa', 'forte', 'Sawring - Eradication')).toBeCloseTo((eradication + 259) * 2.2 / eradication, 6)
    expect(gain('chisa', 'forte', 'Sawring - Blitz Stage 2 Hold')).toBeCloseTo(2.2, 6)
  })

  it('raise multipliers by a fraction, on the named lines only', () => {
    expect(gain('camellya', 'skill', 'Vining Waltz 4')).toBeCloseTo(2, 6)
    expect(gain('camellya', 'skill', 'Vining Waltz 4', { 'camellya-crimson-buds': 0 })).toBeCloseTo(1.5, 6)
    expect(gain('camellya', 'forte', 'Ephemeral')).toBeCloseTo(1, 6)
    expect(gain('phoebe', 'liberation', 'Skill')).toBeCloseTo(3.55, 6)
    expect(gain('lucy', 'normal', 'Heavy Attack - Multithreading')).toBeCloseTo(3.7 * 1.05, 6)
    // Cyberware Malfunction: 5% more taken
    expect(gain('lucy', 'normal', 'Heavy Attack - Dual Threading')).toBeCloseTo(1.05, 6)
    expect(gain('denia', 'skill', 'Banish - Breakdown Form Stage 2')).toBeCloseTo(5.5, 6)
    expect(gain('denia', 'skill', 'Banish - Breakdown Form Stage 1')).toBeCloseTo(1, 6)
    expect(gain('denia', 'normal', 'Basic Attack - Breakdown Form Stage 4')).toBeCloseTo(1.5, 6)
    expect(gain('denia', 'normal', 'Basic Attack - Stagecraft Form Stage 4')).toBeCloseTo(1, 6)
    expect(gain('luuk-herssen', 'skill', 'Aureole of Execution: Glare')).toBeCloseTo(2.1, 6)
    expect(gain('luuk-herssen', 'liberation', 'Skill')).toBeCloseTo(1.75, 6)
    expect(gain('lupa', 'skill', 'Feral Fang')).toBeCloseTo(1.5, 6)
    // +85% multiplier and 24 Afterflame (+36% DMG), 20% Amplified by Fated End; the basic DMG type takes no other bonus here
    expect(gain('galbrena', 'forte', 'Basic Attack - Seraphic Execution Stage 3')).toBeCloseTo(1.85 * 1.36 * 1.2, 6)
    expect(gain('galbrena', 'forte', 'Resonance Skill - Ravage')).toBeCloseTo(1.36 * 1.2, 6)
    expect(gain('galbrena', 'normal', 'Basic Attack Stage 3')).toBeCloseTo(1.2, 6)
  })

  it('amplify the named lines, added to the DMG Amplified of the rest', () => {
    expect(gain('phoebe', 'forte', 'Heavy Attack: Starflash')).toBeCloseTo(3.56, 6)
    expect(gain('phoebe', 'forte', 'Heavy Attack: Starflash', {}, { amplify: { all: 20 } })).toBeCloseTo(3.76, 6)
    // 3 Aero Erosion stacks to remove alone, 5 of the 6 Rover (Aero) allows
    expect(gain('cartethyia', 'liberation', 'Blade of Howling Squall')).toBeCloseTo(1.6, 6)
    expect(gain('cartethyia', 'liberation', 'Blade of Howling Squall', { 'cartethyia-howling-squall': 5 })).toBeCloseTo(2, 6)
    expect(gain('aemeath', 'skill', 'Heavy Attack - Mech Charged II')).toBeCloseTo(3, 6)
    expect(gain('aemeath', 'liberation', 'Heavenfall Edict: Finale')).toBeCloseTo(1, 6)
    expect(gain('aemeath', 'liberation', 'Heavenfall Edict: Finale', { 'aemeath-between-the-stars': 3 })).toBeCloseTo(1.25, 6)
    // Echo Skill DMG +48% from her Blessing of Runes, +50% from 150% Energy Regen
    const echo = (energyRegen: number) => 1.48 + 0.02 * Math.min(25, Math.max(0, energyRegen - 125))
    expect(gain('sigrika', 'forte', 'Forte Circuit - Learn My True Name')).toBeCloseTo(1.6 * echo(stats.energyRegen), 6)
    expect(gain('sigrika', 'forte', 'Runic Outburst')).toBeCloseTo(1.5 * 1.15 * echo(stats.energyRegen), 6)
  })

  it('count Qingxiao\'s Mindlock on the lines it names: 7% a stack up to 7, 2% after, as Amplify and as DMG Bonus', () => {
    expect(resolveWuwaCombat('qingxiao', 0, {}).amplify).toEqual({})
    expect(gain('qingxiao', 'liberation', 'Skill')).toBeCloseTo(1.49 ** 2, 6)
    expect(gain('qingxiao', 'liberation', 'Skill', { 'qingxiao-to-know-to-banish': 15 })).toBeCloseTo(1.65 ** 2, 6)
    expect(gain('qingxiao', 'normal', 'Basic Attack - Stringblade Stage 1')).toBeCloseTo(1, 6)
    expect(gain('qingxiao', 'forte', 'Heaven\'s Reckoning: Ephemeral Transcendence')).toBeCloseTo(2 * 1.49 ** 2, 6)
  })

  it('give Hecate 120% of the base ATK', () => {
    expect(gain('phrolova', 'liberation', 'Enhanced Attack - Hecate: Winds', {}, { baseAtk: 500 })).toBeCloseTo(1.6, 6)
    expect(gain('phrolova', 'liberation', 'Curtain Call', {}, { baseAtk: 500 })).toBeCloseTo(1, 6)
    expect(gain('phrolova', 'liberation', 'Enhanced Attack - Hecate: Winds', { 'phrolova-maestro': false }, { baseAtk: 500 })).toBeCloseTo(1, 6)
  })

  it('reach the optimizer\'s setup, whose best loadout is the one brute force finds', () => {
    const mains: StatKey[] = ['atkPct', 'critRate', 'critDmg']
    const subs: [SubstatKey, number][] = [['atkPct', 11.6], ['critDmg', 21], ['critRate', 10.5], ['atkFlat', 60], ['energyRegen', 12.4]]
    const defs = Object.entries(ECHO_DEFINITIONS)
    const echoes = [4, 4, 3, 3, 3, 1, 1, 1].map((cost, i): Echo => {
      const [defId, def] = defs.filter(([, d]) => d.cost === cost && d.setIds.some((set) => SONATA_SETS[set]))[i]
      return {
        id: `e${i}`,
        defId,
        setId: def.setIds[0],
        cost: def.cost,
        level: 25,
        mainStat: { stat: mains[i % 3], value: 15 + 3 * i },
        substats: [0, 1, 2].map((n) => ({ stat: subs[(i + 2 * n) % 5][0], value: subs[(i + 2 * n) % 5][1] })),
      } as unknown as Echo
    })
    for (const charId of ['phrolova', 'phoebe', 'qingxiao']) {
      const character = { charId, level: 90, sequence: 0, weaponLevel: 90, refinement: 1, minorFortes: [], echoIds: [] } as unknown as CharacterState
      const { damageSetup } = wuwaDamageSetup(character, wuwaDamageDefaults(charId), [], undefined, true, { characters: [character], echoes })
      expect(damageSetup.baseAtk).toBeGreaterThan(0)
      expect(damageSetup.rotation).toEqual(defaultRotation(charId))
      let best = 0
      for (let mask = 1; mask < 1 << echoes.length; mask++) {
        const worn = echoes.filter((_, i) => mask & 1 << i)
        if (worn.length > 5 || worn.reduce((sum, echo) => sum + echo.cost, 0) > 12) continue
        best = Math.max(best, rotationDamage(computeWuwaStats(character, worn).stats, damageSetup))
      }
      const outcome = optimizeEchoes(
        {
          character,
          characters: [character],
          echoes,
          filters: { fullSet: undefined, twoPieceSets: [], mainStats: {}, excludeEquippedByOthers: false },
          target: { kind: 'damage', setup: damageSetup },
          minStats: {},
          limit: 3,
        } as unknown as Parameters<typeof optimizeEchoes>[0],
      )
      expect(best).toBeGreaterThan(0)
      expect(outcome.ok && outcome.builds[0].score / best, charId).toBeCloseTo(1, 8)
    }
  })
})
