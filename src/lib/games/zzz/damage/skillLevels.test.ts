import { resolveZzzCombat } from 'lib/games/zzz/damage/combatEffects'
import {
  agentHits,
  anomalyHitAt,
  anomalyHits,
  DEFAULT_ENEMY,
  defaultRotation,
  hitKey,
  hitMultiplier,
  hitMultiplierIn,
  rotationAtLevels,
  rotationMultiplier,
  skillLevelOf,
} from 'lib/games/zzz/damage/damage'
import { AGENTS } from 'lib/games/zzz/data/agents'
import {
  buildSkillLevels,
  TOP_SKILL_LEVELS,
} from 'lib/games/zzz/data/skillLevels'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import {
  zzzDamageDefaults,
  zzzDamageSetup,
} from 'lib/games/zzz/optimizer/damageSetup'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'
import { AGENT_BUFFS } from 'lib/games/zzz/team/buffs'
import { squadMember } from 'lib/games/zzz/team/teamBuffs'
import {
  describe,
  expect,
  it,
} from 'vitest'

const MIYABI = '1091'
const LOW = { basic: 3, dodge: 3, assist: 4, special: 7, chain: 5, core: 0 }

describe('ZZZ skill levels', () => {
  it('adds the Mindscapes\' levels and counts missing ones as 12 and Core Skill F', () => {
    expect(buildSkillLevels(undefined)).toEqual(TOP_SKILL_LEVELS)
    expect(buildSkillLevels({ mindscapeLevel: 2, skillLevels: { basic: 3 }, coreSkillLevel: 4 })).toEqual({ ...TOP_SKILL_LEVELS, basic: 3, core: 4 })
    expect(buildSkillLevels({ mindscapeLevel: 3, skillLevels: { basic: 3 } })).toMatchObject({ basic: 5, chain: 14, core: 6 })
    expect(buildSkillLevels({ mindscapeLevel: 6 })).toMatchObject({ basic: 16, core: 6 })
  })

  it('takes each hit at its own skill\'s level, and Core Skill hits at the Core Skill\'s', () => {
    const rotation = rotationAtLevels(defaultRotation(MIYABI), LOW)
    const total = agentHits(MIYABI).reduce(
      (sum, hit) => sum + (rotation.counts[hitKey(hit)] ?? 0) * hitMultiplier(hit, LOW[hit.category as keyof typeof LOW], 0),
      0,
    )
    expect(rotationMultiplier(MIYABI, rotation)).toBeCloseTo(total, 6)
    const frostburn = agentHits(MIYABI).find((hit) => hit.skill === 'FrostburnBreak')!
    expect(hitMultiplierIn(frostburn, rotation)).toBe(750)
    expect(hitMultiplierIn(frostburn, rotationAtLevels(rotation, TOP_SKILL_LEVELS))).toBe(750)
    expect(hitMultiplierIn(frostburn, defaultRotation(MIYABI))).toBe(1500)
  })

  it('keeps levels picked by hand over the agent\'s own, in older saved rotations too', () => {
    const plain = { counts: {}, skillLevel: 12 }
    expect(skillLevelOf(rotationAtLevels(plain, LOW), 'chain')).toBe(5)
    expect(rotationAtLevels({ ...plain, levels: { chain: 9 } }, LOW).levels).toEqual({ ...LOW, chain: 9 })
    expect(rotationAtLevels({ ...plain, skillLevel: 14 }, LOW).levels).toEqual({ basic: 14, dodge: 14, assist: 14, special: 14, chain: 14, core: 0 })
  })

  it('scales the kit\'s Core Skill effects', () => {
    const at = (core: number) => resolveZzzCombat('1321', 0, {}, undefined, false, [], { ...TOP_SKILL_LEVELS, core })
    const crit = (core: number) => at(core).statEffects.find((effect) => effect.source.includes('Binding Seal'))?.value
    expect(crit(0)).toBe(12.5)
    expect(crit(6)).toBe(25)
    // 20% of her CRIT DMG not enhanced, 35% at F: 5% of it at every level
    const anby = (core: number) => resolveZzzCombat('1381', 0, {}, undefined, false, [], { ...TOP_SKILL_LEVELS, core }).aftershockCritDmg
    expect(anby(0)).toBeCloseTo(0.2, 6)
    expect(anby(6)).toBeCloseTo(0.35, 6)
  })

  it('scales Ablooms by the skill that sets them off', () => {
    const line = (agentId: string, element: string, key: string, levels = LOW) =>
      anomalyHitAt(anomalyHits(agentId, element).find((hit) => hit.key === key)!, rotationAtLevels({ counts: {}, skillLevel: 12 }, levels))
    // Phoenix: 225% + 20% per Basic Attack level past the first
    expect(line('1641', 'Fire', 'anomaly:abloom:phoenix-basic').share).toBeCloseTo(2.65, 6)
    expect(line('1541', 'Ice', 'anomaly:abloom:trial').fixed).toBe(330)
    expect(line('1541', 'Ice', 'anomaly:abloom:trial', TOP_SKILL_LEVELS).fixed).toBe(635)
  })

  it('takes squad buffs at the giver\'s levels', () => {
    // The Core Skill's part needs the giver's stats, the DMG Bonus only their Special Attack level (8% + 1% per level)
    const value = (id: string, special: number, core: number) => {
      const giver = { ...squadMember(MIYABI, 0, { ...TOP_SKILL_LEVELS, special, core })!, agentId: '1311' }
      const receiver = squadMember(MIYABI, 0)!
      const giverStats = { atk: 3000 } as FinalStats
      return AGENT_BUFFS['1311'].find((buff) => buff.id === id)!.value({ giver, giverStats, receiver, squad: [giver, receiver], refinement: 1, setting: true })
    }
    expect(value('idyllic-dmg', 12, 6)).toBe(20)
    expect(value('idyllic-dmg', 5, 6)).toBe(13)
    expect(value('idyllic-atk', 12, 6)).toBeCloseTo(1050, 6)
    expect(value('idyllic-atk', 12, 0)).toBeCloseTo(660, 6)
  })

  it('uses the saved build\'s levels in the damage setup', () => {
    const build = (changes: Partial<ImportedBuild>): ImportedBuild => ({
      id: 'b',
      agentId: MIYABI,
      name: 'Miyabi',
      element: 'Ice',
      specialty: 'Anomaly',
      level: 60,
      mindscapeLevel: 0,
      wEngineRefinement: 1,
      discIds: {},
      ...changes,
    })
    const setup = (changes: Partial<ImportedBuild>) =>
      zzzDamageSetup(AGENTS[MIYABI], { ...zzzDamageDefaults(MIYABI), enemy: DEFAULT_ENEMY }, { wEngineId: '', refinement: 1 }, true, {
        builds: [build(changes)],
        discs: [],
      })
    const { core, ...skillLevels } = LOW
    const low = setup({ skillLevels, coreSkillLevel: core })
    expect(low.levels).toEqual(LOW)
    expect(low.damageSetup.multiplier).toBeLessThan(setup({}).damageSetup.multiplier)
    expect(setup({ mindscapeLevel: 5 }).levels.chain).toBe(16)
  })
})
