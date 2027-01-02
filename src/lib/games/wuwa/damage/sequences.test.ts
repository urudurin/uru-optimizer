import { splitDamage } from 'lib/games/shared/damageBreakdown'
import {
  KIT_EFFECTS,
  resolveWuwaCombat,
} from 'lib/games/wuwa/damage/combatEffects'
import {
  characterHits,
  type DamageSetup,
  DEFAULT_ENEMY,
  defaultRotation,
  type ExtraHit,
  lineReaches,
  rotationDamage,
  rotationLines,
  singleLineRotation,
} from 'lib/games/wuwa/damage/damage'
import {
  SEQUENCE_EFFECTS,
  SEQUENCE_TEAM_BUFFS,
} from 'lib/games/wuwa/damage/sequences'
import { CHARACTERS } from 'lib/games/wuwa/data/gameData'
import type { WuwaStats } from 'lib/games/wuwa/stats/computeStats'
import { wuwaTeamBuffsFor } from 'lib/games/wuwa/team/teamBuffs'
import type { CharacterState } from 'lib/games/wuwa/types'
import {
  describe,
  expect,
  it,
} from 'vitest'

const stats: WuwaStats = {
  hp: 40000,
  atk: 2000,
  def: 1000,
  critRate: 50,
  critDmg: 200,
  energyRegen: 100,
  healingBonus: 0,
  elementDmg: 0,
  basicDmg: 0,
  heavyDmg: 0,
  skillDmg: 0,
  libDmg: 0,
}

type Settings = Record<string, boolean | number>

function setupFor(charId: string, sequence: number, counts = defaultRotation(charId).counts, settings: Settings = {}): DamageSetup {
  const { lineBuffs, lineScale, statsFromStats, extraHits, extraCasts } = resolveWuwaCombat(charId, sequence, settings)
  return {
    charId,
    characterLevel: 90,
    rotation: { counts, skillLevel: 10 },
    enemy: DEFAULT_ENEMY,
    baseAtk: 1000,
    lineBuffs,
    lineScale,
    statsFromStats,
    extraHits,
    extraCasts,
  }
}

// One line's damage at a Sequence against Sequence 0, stat bonuses for the whole build aside
function gain(charId: string, label: string, sequence: number, settings: Settings = {}, at = stats) {
  const counts = { [characterHits(charId).find((h) => h.label.replace(/ (DMG|Damage)$/, '') === label)!.key]: 1 }
  const without = { ...setupFor(charId, sequence, counts, settings), extraHits: [] }
  return rotationDamage(at, without) / rotationDamage(at, setupFor(charId, 0, counts, settings))
}

const character = (charId: string, sequence: number) =>
  ({ charId, level: 90, sequence, weaponId: null, weaponLevel: 90, refinement: 1, echoIds: [], skillTree: [] }) as unknown as CharacterState

const maxed = (charId: string): Settings =>
  Object.fromEntries((SEQUENCE_EFFECTS[charId] ?? []).map(({ id, toggle }) => [id, toggle?.kind === 'stacks' ? toggle.max : true]))

describe('WuWa Sequences', () => {
  it('covers every Resonator, with ids used once and labels that name their Sequence', () => {
    expect(Object.keys(CHARACTERS).filter((id) => !SEQUENCE_EFFECTS[id])).toEqual([])
    expect(Object.keys(SEQUENCE_EFFECTS).filter((id) => !CHARACTERS[id])).toEqual([])
    const ids = [...Object.values(KIT_EFFECTS), ...Object.values(SEQUENCE_EFFECTS)].flat().map((effect) => effect.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
    for (const { label, minSequence, toggle } of Object.values(SEQUENCE_EFFECTS).flat()) {
      expect(label.startsWith(`S${minSequence}: `), label).toBe(true)
      if (toggle?.kind === 'stacks' && toggle.start !== undefined) expect(toggle.start).toBeLessThanOrEqual(toggle.max)
    }
  })

  it('names only lines that exist', () => {
    const problems: string[] = []
    for (const charId of Object.keys(SEQUENCE_EFFECTS)) {
      const { lineBuffs, lineScale, extraCasts, extraHits } = resolveWuwaCombat(charId, 6, maxed(charId))
      const lines = [
        ...characterHits(charId),
        ...extraHits.map((hit: ExtraHit) => ({ key: hit.key, label: hit.label, section: 'sequence' as const, terms: [] })),
      ]
      for (const scope of [...lineBuffs, ...lineScale, ...extraCasts]) {
        // Every name in a list has to land by itself
        const starts = Array.isArray(scope.labelStart) ? scope.labelStart : [scope.labelStart]
        for (const labelStart of starts) {
          if (!lines.some((hit) => lineReaches({ section: scope.section, labelStart }, hit))) {
            problems.push(`${charId}: ${scope.section ?? ''} ${labelStart ?? ''}`)
          }
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('counts nothing at Sequence 0, and never lowers the rotation\'s damage from one Sequence to the next', () => {
    for (const charId of Object.keys(SEQUENCE_EFFECTS)) {
      const at0 = resolveWuwaCombat(charId, 0, {})
      const sequenceIds = new Set(SEQUENCE_EFFECTS[charId].map((effect) => effect.id))
      for (const { effect, counted, reason } of at0.applied) {
        if (!sequenceIds.has(effect.id)) continue
        expect(counted).toBe(false)
        expect(reason).toBe(`Needs Sequence ${effect.minSequence}`)
      }
      let last = 0
      for (let sequence = 0; sequence <= 6; sequence++) {
        const damage = rotationDamage(stats, setupFor(charId, sequence))
        expect(damage, `${charId} S${sequence}`).toBeGreaterThanOrEqual(last * (1 - 1e-9))
        last = damage
      }
    }
  })

  it('splits the damage at Sequence 6 into lines that add up, extra hits included', () => {
    for (const charId of Object.keys(SEQUENCE_EFFECTS)) {
      const setup = setupFor(charId, 6)
      const parts = splitDamage(
        rotationLines(charId, setup.rotation, setup.extraHits),
        (line) => rotationDamage(stats, { ...setup, rotation: singleLineRotation(setup.rotation, line) }),
      )
      const total = parts.reduce((sum, part) => sum + part.damage, 0)
      const whole = rotationDamage(stats, setup)
      expect(total / whole, charId).toBeCloseTo(1, 6)
    }
  })

  it('raises multipliers, DMG Bonus and damage taken as the text says', () => {
    // Camellya S2: Ephemeral +120%, S6: one more
    expect(gain('camellya', 'Ephemeral', 2)).toBeCloseTo(2.2, 6)
    expect(gain('camellya', 'Ephemeral', 6)).toBeCloseTo(4.4, 6)
    // Yinlin S1: 70% more; Changli S5: x1.5, and +50% next to her S1's 10%
    expect(gain('yinlin', 'Magnetic Roar', 1)).toBeCloseTo(1.7, 6)
    expect(gain('changli', 'Flaming Sacrifice', 5)).toBeCloseTo(1.5 * 1.6, 6)
    // Lynae S6: Visual Impact +90% and 3 x 30% taken
    expect(gain('lynae', 'Basic Attack - Visual Impact', 6)).toBeCloseTo(1.9 * 1.9, 6)
    // Chixia S1: 50% Crit Rate to 100% at 200% Crit DMG
    expect(gain('chixia', 'Boom Boom', 1)).toBeCloseTo(2 / 1.5, 6)
    // Chisa S3: +120% next to her Liberation's +120%, on the line and on Ring of Chainsaw's points
    expect(gain('chisa', 'Sawring - Eradication', 3)).toBeCloseTo(3.4 / 2.2, 6)
  })

  it('ignores DEF for single lines on top of the enemy card\'s', () => {
    // Level 90 against the default enemy: DEF multiplier 1520 / (1520 + DEF x (1 - ignore))
    const def = 8 * DEFAULT_ENEMY.level + 792
    const expected = ((1520 + def) / (1520 + def * 0.6)) * 1.8
    expect(gain('changli', 'Skill', 6)).toBeCloseTo(expected, 6)
    expect(gain('changli', 'Basic Attack 1', 6)).toBeCloseTo(1, 6)
  })

  it('adds the hits the skill data has no line for', () => {
    const at5 = rotationDamage(stats, setupFor('yinlin', 5))
    const at6 = rotationDamage(stats, setupFor('yinlin', 6))
    const enemyDef = 8 * DEFAULT_ENEMY.level + 792
    const oneHundredPercent = 2000 * 1.5 * (1520 / (1520 + enemyDef)) * (1 - DEFAULT_ENEMY.res / 100)
    expect((at6 - at5) / oneHundredPercent).toBeCloseTo(4 * 4.1959, 4)
  })

  it('turns Augusta\'s Crit Rate past 100% into Crit DMG', () => {
    const over = { ...stats, critRate: 130 }
    const settings = { 'augusta-s1': 0 }
    // 200% Crit DMG + 2 x 30
    expect(gain('augusta', 'Stage 1', 2, settings, over)).toBeCloseTo(2.6 / 2, 6)
    // At 180%: +100 at S2, +50 more at S6
    expect(gain('augusta', 'Stage 1', 6, settings, { ...stats, critRate: 180 })).toBeCloseTo(3.5 / 2, 6)
  })

  it('replaces the kit entries a Sequence rewrites', () => {
    expect(resolveWuwaCombat('lupa', 3, { 'lupa-glory': 1 }).resShred).toBe(15)
    expect(resolveWuwaCombat('lupa', 2, { 'lupa-glory': 1 }).resShred).toBe(6)
    expect(resolveWuwaCombat('galbrena', 2, {}).bonus.atkPct).toBe(90)
    expect(resolveWuwaCombat('aemeath', 3, { 'aemeath-between-the-stars': 3 }).bonus.critDmg).toBe(60)
    // Phoebe in Absolution: +480% instead of +255%
    expect(gain('phoebe', 'Skill', 1)).toBeGreaterThanOrEqual(1)
    expect(resolveWuwaCombat('phoebe', 1, {}).lineScale.filter(({ section }) => section === 'liberation').reduce((sum, { scale }) => sum + scale, 0))
      .toBeCloseTo(4.8, 6)
  })

  it('gives the team its share only from the Sequence that unlocks it', () => {
    const receiver = character('camellya', 0)
    const buffs = (giver: string, sequence: number, settings = {}) =>
      wuwaTeamBuffsFor(receiver, { teammates: [giver], settings }, { characters: [receiver, character(giver, sequence)], echoes: [] })
    for (const [giver, own] of Object.entries(SEQUENCE_TEAM_BUFFS)) {
      const ids = new Set(own.map((buff) => buff.id))
      for (const { buff, counted } of buffs(giver, 0).applied) if (ids.has(buff.id)) expect(counted).toBe(false)
    }
    const s2 = buffs('the-shorekeeper', 2).bonus.atkPct ?? 0
    expect(s2 - (buffs('the-shorekeeper', 1).bonus.atkPct ?? 0)).toBe(40)
    expect(buffs('roccia', 2).bonus.havocDmg).toBe(40)
    expect(buffs('jinhsi', 4).bonus.havocDmg).toBe(20)
    // Spectro only
    expect(buffs('phoebe', 4).resShred).toBe(0)
    expect(buffs('lynae', 2).amplify.all).toBe(25 + (buffs('lynae', 1).amplify.all ?? 0))
  })

  it('leaves the giver out of buffs for the incoming Resonator', () => {
    expect((resolveWuwaCombat('lynae', 2, {}).amplify.all ?? 0) - (resolveWuwaCombat('lynae', 1, {}).amplify.all ?? 0)).toBe(25)
    expect(resolveWuwaCombat('suoming', 2, {}).bonus.critDmg).toBe(40)
    expect(resolveWuwaCombat('jinhsi', 4, {}).bonus.spectroDmg).toBe(40)
  })
})
