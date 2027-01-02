import type { DamageLine } from 'lib/games/shared/damageBreakdown'
import { DEFAULT_ROTATIONS } from 'lib/games/zzz/damage/defaultRotations'
import skillData from 'lib/games/zzz/data/generated/skills.json'
import {
  SKILL_CATEGORIES,
  type SkillCategory,
  type SkillLevels,
  TOP_SKILL_LEVELS,
} from 'lib/games/zzz/data/skillLevels'
import type { FinalStats } from 'lib/games/zzz/stats/computeStats'

// ZZZ damage, after genshin-optimizer's ZZZ formula (libs/zzz/formula/src/data/common/dmg.ts, MIT, Copyright (c) 2020
// frzyc): one hit is
//   ATK x multiplier x DMG Bonus x CRIT x DEF x RES x DMG taken x Stun
// with the DEF multiplier levelFactor / (levelFactor + max(0, DEF x (1 - DEF shred) x (1 - PEN Ratio) - PEN)) and the
// agent's level factor from the same file (794 at level 60). A rotation is a count of each skill hit; every hit goes
// through the same multipliers here, so its damage is the sum of the hits' multipliers times one 100% hit.
// Skill multipliers come from data/generated/skills.json (src/scripts/zzz/extractSkills.mjs).
//
// Attribute Anomaly damage (Assault, Burn, Shatter, Shock, Corruption, Disorder) follows genshin-optimizer's prep.ts:
//   ATK x anomaly multiplier x DMG Bonus x DEF x RES x DMG taken x Stun x Anomaly Proficiency / 100
//   x (1 + (agent level - 1) / 59)
// with no CRIT, and the anomaly multipliers from GO's data/char/util.ts (anomalyMultipliers, Disorder's base and time
// multipliers). Burn, Shock and Corruption count their ticks over the standard 10 seconds. Checked against the
// community wiki's damage page (pasted by the user): the multipliers match, and like the wiki the level multiplier is
// truncated to 4 decimals and Disorder's time bonus counts whole ticks left (floored).
//
// Kit buffs to some hits only (Ultimate DMG +60%, damage/combatEffects.ts) go in as DamageSetup.bonusMultiplier: the
// sum over the rotation of count x hit multiplier x its extra DMG Bonus, so a hit's DMG Bonus is (1 + Element DMG + its
// own bonus) while the rest of the formula stays shared.
// Rupture agents deal Sheer damage with their skills, as genshin-optimizer has it (prep.ts sheerDmg): Sheer Force x
// multiplier x DMG Bonus x CRIT x RES x DMG taken x Stun, with no DEF multiplier. Their anomalies stay ATK-based.
// Armorer agents (Claret) deal Sharp damage (prep.ts sharpDmg): DEF x multiplier x DMG Bonus x DEF multiplier x RES x
// DMG taken x Stun x the Laceration multiplier, which takes CRIT's place: (1 + min(CRIT Rate, 100%) x Laceration DMG) x
// (1 + max(CRIT Rate - 100%, 0) x Laceration DMG), with 150% Laceration DMG to start (genshin-optimizer util.ts).
// Aftershock hits (genshin-optimizer's damageType2 'aftershock', listed below by agent) are skill hits like any other, but
// some kits buff only them: an Aftershock DMG Bonus goes in bonusMultiplier, and CRIT DMG or DEF ignore that only
// Aftershock gets puts those hits in their own group (DamageSetup.aftershock), with their own CRIT and DEF multipliers.
// Anomaly-specific bonuses follow GO's dmg.ts: a DMG Bonus of the anomaly's own (Shock DMG +18%) adds to DMG Bonus, a
// "buff" (Vivian's Corruption DMG +12%) is a multiplier of its own, extra Disorder multiplier (Yanagi's +250%) adds to
// Disorder's and Vortex's, and Jane's Assault can CRIT (anomaly CRIT Rate and CRIT DMG of its own).
// Wind (GO's util.ts): the anomaly is 1250% of ATK and its Disorder 100%. Vortex, which a Wind anomaly sets off on an
// enemy with another anomaly, is GO's vortex(): a base by attribute plus the anomaly's time multiplier x seconds left of
// a 30-second window. Windswept (an enemy hit by a Wind anomaly) gives direct DMG +10% and Frostbite CRIT DMG +10% when
// the squad has a Wind or Ice agent (GO's common/anomaly.ts); direct DMG here means skill hits, not anomalies.
// Not yet: Sheer and Sharp DMG Bonus stats, Alice's time-based Disorder bonus, Abloom, Polarity Disorder and hits of
// another attribute than the agent's. Personal, non-commercial use.

// genshin-optimizer's defLevelFactor, by agent level
const LEVEL_FACTOR = [
  -1,
  50,
  54,
  58,
  62,
  66,
  71,
  76,
  82,
  88,
  94,
  100,
  107,
  114,
  121,
  129,
  137,
  145,
  153,
  162,
  172,
  181,
  191,
  201,
  211,
  222,
  233,
  245,
  256,
  268,
  281,
  293,
  306,
  319,
  333,
  347,
  361,
  375,
  390,
  405,
  421,
  436,
  452,
  469,
  485,
  502,
  519,
  537,
  555,
  573,
  592,
  610,
  629,
  649,
  669,
  689,
  709,
  730,
  751,
  772,
  794,
]

export function levelFactor(level: number): number {
  return LEVEL_FACTOR[Math.max(1, Math.min(60, Math.round(level)))]
}

export type EnemySettings = {
  def: number,
  // Against the agent's attribute, in percent (20 = 20% RES, negative for a weakness)
  res: number,
  stunned: boolean,
  // The Stun DMG multiplier while stunned, in percent (150 for most enemies)
  stunMultiplier: number,
  // For the stun buildup only (damage/daze.ts): the Daze that stuns it, and a Daze bonus typed in on top of the counted ones, in percent
  dazeToStun?: number,
  dazeBonus?: number,
  // Enemy states that need a Wind or Ice agent in the squad: Windswept (direct DMG +10%), Frostbite (CRIT DMG +10%)
  windswept?: boolean,
  frostbite?: boolean,
}

// DEF 953 is what most endgame bosses have (952.8; a few 476.4), no RES, 150% when stunned. Set your own enemy's numbers
export const DEFAULT_ENEMY: EnemySettings = { def: 953, res: 0, stunned: false, stunMultiplier: 150 }

// What the team does to the enemy (team/teamBuffs.ts), in percent
// stunBonus: points on the enemy's stun multiplier (Nangong Yu's Misstep: 150% -> 180%). stunAlways: the same, but on an enemy that isn't
// stunned too (Trigger)
// directDmg: points on direct DMG (skill hits, not anomalies), added to Windswept's 10% (Roxy)
export type EnemyDebuffs = { defShred: number, resShred: number, dmgTaken: number, stunBonus: number, directDmg?: number, stunAlways?: number }

export const NO_DEBUFFS: EnemyDebuffs = { defShred: 0, resShred: 0, dmgTaken: 0, stunBonus: 0 }

export type DamageSetup = {
  // Sum over the rotation of count x hit multiplier, in percent of ATK
  multiplier: number,
  // Sum over the rotation of count x anomaly multiplier, in percent of ATK (0 without anomalies)
  anomalyMultiplier?: number,
  // Sum over the rotation of count x hit multiplier x the hit's own extra DMG Bonus (a fraction), in percent of ATK
  bonusMultiplier?: number,
  // What skill hits scale on: ATK, Sheer Force for Rupture agents (Sheer damage, which ignores DEF), or DEF for Armorer
  // agents (Sharp damage, with Laceration instead of CRIT)
  scaling?: 'atk' | 'sheer' | 'sharp',
  // Sharp damage: Laceration DMG in percent (150 to start)
  lacerationDmg?: number,
  // Sheer or Sharp DMG Bonus in percent: a multiplier of its own on Sheer (Rupture) or Sharp (Armorer) skill hits (GO's
  // sheer_mult_ / sharp_mult_)
  sheerDmg?: number,
  sharpDmg?: number,
  // Aftershock hits, when kits give them CRIT DMG (a fraction of the agent's CRIT DMG) or DEF ignore (percent) of their
  // own; these hits are left out of multiplier and bonusMultiplier then
  aftershock?: { multiplier: number, bonusMultiplier: number, critDmgFromCritDmg: number, defIgnore: number, critDmg?: number },
  // Hits with DEF ignore (Ye Shunguang's Mindscape 2: EX Special and Ultimate), CRIT DMG (Pyrois' Mirage: Ultimate) or
  // CRIT Rate (Harumasa: Ultimate) of their own, in percent, one group per set of values; these hits are left out of
  // multiplier and bonusMultiplier too
  hitGroups?: {
    multiplier: number,
    bonusMultiplier: number,
    defIgnore: number,
    critDmg: number,
    critRate: number,
    resIgnore: number,
    penRatio?: number,
    sheerDmg?: number,
    bonusFromStat?: BonusFromStat,
    // Percent on the multiplier once CRIT Rate reaches critScaleAt (Evelyn: 25 at 80%)
    critScale?: number,
    // What multiplier is a percent of instead of the agent's scaling stat: their DEF (Big Cylinder), damage worked out already
    // (Dialyn's, from a squadmate's stats), more ATK that only these hits get (AtkShare), or the others in HitBase
    base?: HitBase,
  }[],
  critScaleAt?: number,
  // DEF ignore that grows with a stat, for every hit, in percent (Cissia's from Energy Regen): scale x (base + per x (stat - above)), the
  // bracket at most max
  defIgnoreFromStat?: DefIgnoreFromStat,
  // Flat additional DMG from HP on some hits (Lucia's Harmony, Zhao's charged hits): sum of count x percent of HP, added
  // to the hits' base before DMG Bonus, CRIT and DEF (GO flat_dmg)
  flatHp?: number,
  // Ether Veil vulnerability (Ye Shunguang), in percent: the stun multiplier applies whether or not the enemy is stunned,
  // up to 100% + this (GO dmg.ts stunned_mult_ with veilVulnerabilityCap_)
  veilVulnerabilityCap?: number,
  // Anomaly-specific bonuses: count x multiplier x the anomaly's own extra DMG Bonus (a fraction), and the anomalies
  // that can CRIT, as extra damage on top of anomalyMultiplier (CRIT Rate in percent, plus per point of Anomaly
  // Proficiency; CRIT DMG in percent)
  anomalyBonusMultiplier?: number,
  anomalyCrits?: AnomalyCrit[],
  // Anomaly damage that grows with Anomaly Proficiency, per point of it: atk in percent of ATK (Vivian's Abloom), flat as
  // damage (Yanagi's Polarity Disorder); the Bonus parts are their anomaly-only DMG Bonus like anomalyBonusMultiplier
  anomalyPerAp?: { atk: number, atkBonus: number, flat: number, flatBonus: number },
  // Anomaly damage that grows with Anomaly Mastery instead (Aria's Abloom), in percent of ATK per point of it
  anomalyPerAm?: { atk: number, atkBonus: number, above?: number, upTo?: number },
  // The same anomalies with the bonus a build gets from this much Anomaly Proficiency (Timeweaver), counted instead of the fields above
  anomalyAtAp?: { from: number, part: AnomalyPart },
  // Anomalies with DEF ignore, RES ignore or a stun multiplier of their own (Kafka's Disorder, Promeia's Abloom), in percent, one group
  // per set of values; these are left out of the anomaly fields above. stun: the points Disorder gets on an enemy that isn't stunned,
  // and at least 100% + this on one that is
  anomalyGroups?: (AnomalyPart & { defIgnore: number, resIgnore: number, stun: number })[],
  // Remielle's Luminize, from her squadmates' anomalies
  luminize?: Luminize,
  // The hits that land while the enemy is stunned (Rotation.stunned), as a setup of their own: the rest of this one leaves
  // them out. elementDmg: DMG Bonus in percent the build only has against a stunned enemy
  stunnedHits?: { setup: DamageSetup, elementDmg: number },
  agentLevel: number,
  enemy: EnemySettings,
  debuffs: EnemyDebuffs,
}

// Remielle's Luminize (in-game text, genshin-optimizer's locale files and stat data): each skill that sets it off deals its
// multiplier once per stored Voidflare, and a Voidflare holds the strength of the squadmate's anomaly it came from: their
// ATK, DMG Bonus, PEN and Anomaly Proficiency. She adds a share of her initial ATK to theirs, her Refringe Coefficient and
// her Anomaly Proficiency on the multiplier. Nothing in it CRITs
export type Luminize = {
  // Sum over the rotation of count x multiplier x Voidflares, in percent of ATK
  multiplier: number,
  // Each squadmate's part of the Voidflares (adding up to 1), their ATK without her share, and every other multiplier of
  // their anomalies (DMG Bonus, DEF, RES, DMG taken, stun, Anomaly Proficiency and level)
  squad: { atk: number, factor: number, weight: number }[],
  // What she gives them of her initial ATK (a fraction, up to max)
  atkShare: number,
  atkShareMax: number,
  // Refringe Coefficient: a fixed part and a part per point of her Anomaly Proficiency
  refringe: number,
  refringePerAp: number,
  // More on Luminize's multiplier: fixed (Mindscape 4) and per point of her Anomaly Proficiency (Core Skill)
  bonus: number,
  bonusPerAp: number,
}

export type AnomalyPart = Pick<DamageSetup, 'anomalyMultiplier' | 'anomalyBonusMultiplier' | 'anomalyCrits' | 'anomalyPerAp' | 'anomalyPerAm' | 'anomalyAtAp'>

// A hit's own DMG Bonus in percent, per point of a stat (Burnice's Afterburn from Anomaly Proficiency)
export type BonusFromStat = { stat: keyof FinalStats, per: number, max: number }

export type DefIgnoreFromStat = { stat: keyof FinalStats, base: number, above: number, per: number, max: number, scale: number }

// critRatePerAm: CRIT Rate per point of Anomaly Mastery above critRateAmAbove (Phoenix's Sear)
export type AnomalyCrit = {
  multiplier: number,
  bonusMultiplier: number,
  critRate: number,
  critRatePerAp: number,
  critRatePerAm: number,
  critRateAmAbove: number,
  critDmg: number,
}

// DEF multiplier, with DEF ignore of some hits added to the team's shred (GO: DEF x (1 - DEF shred - DEF ignore))
export function defMultiplier(stats: FinalStats, setup: Omit<DamageSetup, 'multiplier'>, defIgnore = 0, penRatio = 0): number {
  const factor = levelFactor(setup.agentLevel)
  const from = setup.defIgnoreFromStat
  const fromStat = from ? from.scale * Math.min(from.max, from.base + from.per * Math.max(0, stats[from.stat] - from.above)) : 0
  const shred = Math.min(100, setup.debuffs.defShred + defIgnore + fromStat) / 100
  const effectiveDef = Math.max(0, setup.enemy.def * (1 - shred) * (1 - Math.min(100, stats.penRatio + penRatio) / 100) - stats.pen)
  return factor / (factor + effectiveDef)
}

// The enemy's stun multiplier with the squad's bonus to it, as a fraction
function stunMultiplier(setup: Omit<DamageSetup, 'multiplier'>): number {
  return (setup.enemy.stunMultiplier + (setup.debuffs.stunBonus ?? 0) + (setup.debuffs.stunAlways ?? 0)) / 100
}

// Each multiplier, for showing where the damage comes from
export function damageFactors(stats: FinalStats, setup: Omit<DamageSetup, 'multiplier'>) {
  const critRate = Math.min(100, Math.max(0, stats.critRate)) / 100
  const critDmg = (stats.critDmg + (setup.enemy.frostbite ? 10 : 0)) / 100
  return {
    dmgBonus: 1 + stats.elementDmg / 100,
    critRate,
    critDmg,
    crit: 1 + critRate * critDmg,
    def: defMultiplier(stats, setup),
    // Windswept: direct DMG (skill hits) +10%
    direct: 1 + ((setup.enemy.windswept ? 10 : 0) + (setup.debuffs.directDmg ?? 0)) / 100,
    res: 1 - setup.enemy.res / 100 + setup.debuffs.resShred / 100,
    dmgTaken: 1 + setup.debuffs.dmgTaken / 100,
    stun: setup.veilVulnerabilityCap
      ? Math.min(1 + setup.veilVulnerabilityCap / 100, stunMultiplier(setup))
      : setup.enemy.stunned
      ? stunMultiplier(setup)
      : 1 + (setup.debuffs.stunAlways ?? 0) / 100,
  }
}

// Anomaly Level Multiplier: 1 + (level - 1) / 59, truncated to 4 decimals; 2 at level 60
export function anomalyLevelMultiplier(level: number): number {
  return Math.floor((1 + (level - 1) / 59) * 10000) / 10000
}

type Factors = ReturnType<typeof damageFactors>

// ATK an agent gives herself from her initial ATK: share x initial ATK + flat, at most max
export type AtkShare = { share: number, flat: number, max: number }

// ATK times a percentage that grows with Impact (Lighter's Blazing Impact): percent + per x (Impact - above), the growth at most max
export type AtkByImpact = { percent: number, per: number, above: number, max: number }

// What a hit group is a percent of, when it isn't the agent's scaling stat
export type HitBase = 'def' | 'anomalyProficiency' | number | AtkShare | AtkByImpact

function hitBase(stats: FinalStats, base: HitBase): number {
  if (typeof base === 'number') return base
  if (typeof base === 'string') return stats[base]
  if ('share' in base) return sharedAtk(stats, base)
  return stats.atk * (base.percent + Math.min(base.max, base.per * Math.max(0, stats.impact - base.above))) / 100
}

// stats.atk already has it once, so the initial ATK is what's left without it
function sharedAtk(stats: FinalStats, { share, flat, max }: AtkShare): number {
  return Math.min(max, share * Math.max(0, stats.atk - flat) / (1 + share) + flat)
}

// Hits that get the agent's ATK share a second time (Lucy's guard boars): the ATK they have more of, as a hit group
export function atkShareGroup(
  agentId: string,
  rotation: Rotation,
  kindBonus: KindBonus,
  skillBonus: Record<string, number>,
  { skills, ...base }: AtkShare & { skills: string[] },
): NonNullable<DamageSetup['hitGroups']>[number] {
  const only: HitFilter = (hit) => skills.includes(hit.skill)
  return {
    multiplier: rotationMultiplier(agentId, rotation, only, {}, {}),
    bonusMultiplier: rotationBonusMultiplier(agentId, rotation, kindBonus, skillBonus, only, {}, {}),
    defIgnore: 0,
    critDmg: 0,
    critRate: 0,
    resIgnore: 0,
    base,
  }
}

// Skill hits of a summed multiplier: ATK, Sheer Force or DEF (Sharp) x DMG Bonus x CRIT (or Laceration) x DEF, with
// CRIT DMG and DEF ignore that only these hits get
function skillDamage(
  stats: FinalStats,
  setup: DamageSetup,
  f: Factors,
  multiplier: number,
  bonusMultiplier: number,
  critDmgFromCritDmg = 0,
  defIgnore = 0,
  // Flat CRIT DMG and CRIT Rate for these hits only, in percent
  critDmg = 0,
  critRate = 0,
  // PEN Ratio and Sheer DMG Bonus for these hits only, in percent
  penRatio = 0,
  sheerDmg = 0,
  base?: HitBase,
): number {
  if (multiplier === 0 && bonusMultiplier === 0) return 0
  const hits = (multiplier * f.dmgBonus + bonusMultiplier) / 100
  const rate = critRate ? Math.min(100, Math.max(0, stats.critRate + critRate)) / 100 : f.critRate
  const crit = 1 + rate * (f.critDmg + (critDmgFromCritDmg * stats.critDmg + critDmg) / 100)
  const def = defIgnore || penRatio ? defMultiplier(stats, setup, defIgnore, penRatio) : f.def
  if (base !== undefined) return hitBase(stats, base) * def * hits * crit
  // Rupture agents' skill hits are Sheer damage: Sheer Force instead of ATK, and no DEF multiplier
  if (setup.scaling === 'sheer') return stats.sheerForce * hits * crit * (1 + ((setup.sheerDmg ?? 0) + sheerDmg) / 100)
  if (setup.scaling === 'sharp') {
    const critRate = Math.max(0, stats.critRate) / 100
    const laceration = (setup.lacerationDmg ?? 150) / 100
    return stats.def * def * hits * (1 + Math.min(critRate, 1) * laceration) * (1 + Math.max(critRate - 1, 0) * laceration)
      * (1 + (setup.sharpDmg ?? 0) / 100)
  }
  return stats.atk * def * hits * crit
}

// The anomalies of one part of the rotation, before RES, DMG taken and Stun
function anomalyDamage(stats: FinalStats, setup: DamageSetup, f: Factors, given: AnomalyPart, def: number): number {
  const atAp = given.anomalyAtAp
  const part = atAp && stats.anomalyProficiency >= atAp.from ? atAp.part : given
  let hits = (part.anomalyMultiplier ?? 0) * f.dmgBonus + (part.anomalyBonusMultiplier ?? 0)
  for (const crit of part.anomalyCrits ?? []) {
    const fromAm = crit.critRatePerAm * Math.max(0, stats.anomalyMastery - crit.critRateAmAbove)
    const rate = Math.min(1, Math.max(0, crit.critRate + crit.critRatePerAp * stats.anomalyProficiency + fromAm) / 100)
    hits += (crit.multiplier * f.dmgBonus + crit.bonusMultiplier) * rate * crit.critDmg / 100
  }
  const ap = stats.anomalyProficiency
  const perAp = part.anomalyPerAp
  if (perAp) hits += (perAp.atk * f.dmgBonus + perAp.atkBonus) * ap
  const perAm = part.anomalyPerAm
  if (perAm) hits += (perAm.atk * f.dmgBonus + perAm.atkBonus) * Math.min(perAm.upTo ?? Infinity, Math.max(0, stats.anomalyMastery - (perAm.above ?? 0)))
  const flat = perAp ? (perAp.flat * f.dmgBonus + perAp.flatBonus) * ap : 0
  if (hits === 0 && flat === 0) return 0
  return (stats.atk * hits / 100 + flat) * def * (ap / 100) * anomalyLevelMultiplier(setup.agentLevel)
}

// What a group's DMG Bonus from a stat adds to its bonusMultiplier
function ownBonus(stats: FinalStats, { multiplier, bonusFromStat: from }: NonNullable<DamageSetup['hitGroups']>[number]): number {
  return from ? multiplier * Math.min(from.max, from.per * stats[from.stat]) / 100 : 0
}

// stats.atk already has the share she gives herself, so her initial ATK is what's left without it
export function luminizeDamage(stats: FinalStats, luminize: Luminize): number {
  const { atkShare, atkShareMax } = luminize
  const shared = Math.min(atkShareMax, stats.atk * atkShare / (1 + atkShare))
  const strength = luminize.squad.reduce((sum, mate) => sum + mate.weight * (mate.atk + shared) * mate.factor, 0)
  const ap = stats.anomalyProficiency
  return luminize.multiplier / 100 * strength * (1 + luminize.refringe + luminize.refringePerAp * ap) * (1 + luminize.bonus + luminize.bonusPerAp * ap)
}

// Average damage of the whole rotation (crits counted at their rate; anomalies crit only with a kit that says so)
export function rotationDamage(stats: FinalStats, setup: DamageSetup): number {
  const { stunnedHits } = setup
  return damageOfHits(stats, setup)
    + (stunnedHits ? damageOfHits({ ...stats, elementDmg: stats.elementDmg + stunnedHits.elementDmg }, stunnedHits.setup) : 0)
}

function damageOfHits(stats: FinalStats, setup: DamageSetup): number {
  const f = damageFactors(stats, setup)
  const shared = f.res * f.dmgTaken * f.stun
  const aftershock = setup.aftershock
  const standard = skillDamage(stats, setup, f, setup.multiplier, setup.bonusMultiplier ?? 0)
    + (aftershock
      ? skillDamage(stats, setup, f, aftershock.multiplier, aftershock.bonusMultiplier, aftershock.critDmgFromCritDmg, aftershock.defIgnore, aftershock.critDmg)
      : 0)
    + (setup.hitGroups ?? []).reduce(
      (sum, group) =>
        sum
        + skillDamage(
            stats,
            setup,
            f,
            group.multiplier,
            group.bonusMultiplier + ownBonus(stats, group),
            0,
            group.defIgnore,
            group.critDmg,
            group.critRate,
            group.penRatio,
            group.sheerDmg,
            group.base,
          )
          // RES ignore of these hits only, on top of the shared RES multiplier
          * (group.resIgnore && f.res > 0 ? (f.res + group.resIgnore / 100) / f.res : 1)
          * (group.critScale && stats.critRate >= (setup.critScaleAt ?? 0) ? 1 + group.critScale / 100 : 1),
      0,
    )
    + (setup.flatHp ? stats.hp * setup.flatHp / 100 * f.dmgBonus * f.crit * f.def : 0)
  const anomaly = anomalyDamage(stats, setup, f, setup, f.def)
  const special = (setup.anomalyGroups ?? []).reduce((sum, group) => {
    const def = group.defIgnore ? defMultiplier(stats, setup, group.defIgnore) : f.def
    const stun = group.stun ? Math.max(f.stun, 1 + group.stun / 100) : f.stun
    return sum + anomalyDamage(stats, setup, f, group, def) * (f.res + group.resIgnore / 100) * f.dmgTaken * stun
  }, 0)
  return shared * (standard * f.direct + anomaly) + special + (setup.luminize ? luminizeDamage(stats, setup.luminize) : 0)
}

// Attribute Anomaly

export type AnomalyKind = 'assault' | 'burn' | 'shatter' | 'shock' | 'corruption' | 'wind' | 'disorder' | 'vortex' | 'abloom' | 'polarity' | 'luminize'
type AttributeAnomaly = Exclude<AnomalyKind, 'disorder' | 'vortex' | 'abloom' | 'polarity' | 'luminize'>

// What the agent's attribute triggers
const ATTRIBUTE_ANOMALY: Record<string, AttributeAnomaly> = {
  Physical: 'assault',
  Fire: 'burn',
  Ice: 'shatter',
  Electric: 'shock',
  Ether: 'corruption',
  Wind: 'wind',
}

// genshin-optimizer's anomalyMultipliers (per tick for the ones that tick), and the ticks in 10 seconds
const ANOMALY_HIT: Record<AttributeAnomaly, { label: string, perHit: number, ticks: number }> = {
  assault: { label: 'Assault', perHit: 713, ticks: 1 },
  burn: { label: 'Burn (10s, 20 ticks of 50%)', perHit: 50, ticks: 20 },
  shatter: { label: 'Shatter', perHit: 500, ticks: 1 },
  shock: { label: 'Shock (10s, 10 ticks of 125%)', perHit: 125, ticks: 10 },
  corruption: { label: 'Corruption (10s, 20 ticks of 62.5%)', perHit: 62.5, ticks: 20 },
  wind: { label: 'Windswept', perHit: 1250, ticks: 1 },
}

// Disorder: base + per tick x whole ticks left of the anomaly it ends, floor((duration - time passed) x ticks per
// second). Burn and Corruption tick twice a second, the rest once. Miyabi's Frost (20 seconds, 600% + floor(t) x 75%)
// is genshin-optimizer's, and matches zerozoneshop.com's damage formula guide (read once by hand, user's link). Wind's
// Disorder is 100% with no time part (GO)
const DISORDER: Record<string, { base: number, perTick: number, ticksPerSecond: number, duration: number }> = {
  Physical: { base: 450, perTick: 7.5, ticksPerSecond: 1, duration: 10 },
  Fire: { base: 450, perTick: 50, ticksPerSecond: 2, duration: 10 },
  Ice: { base: 450, perTick: 7.5, ticksPerSecond: 1, duration: 10 },
  Electric: { base: 450, perTick: 125, ticksPerSecond: 1, duration: 10 },
  Ether: { base: 450, perTick: 62.5, ticksPerSecond: 2, duration: 10 },
  Frost: { base: 600, perTick: 75, ticksPerSecond: 1, duration: 20 },
  Wind: { base: 100, perTick: 0, ticksPerSecond: 1, duration: 10 },
}

// Vortex (GO's vortexMultipliers and disorderTimeMultipliers): base + per second x seconds left of 30, not floored
const VORTEX: Record<string, { base: number, perSecond: number }> = {
  Physical: { base: 800, perSecond: 7.5 },
  Fire: { base: 900, perSecond: 100 },
  Ice: { base: 1300, perSecond: 7.5 },
  Electric: { base: 650, perSecond: 125 },
  Ether: { base: 650, perSecond: 125 },
  Frost: { base: 0, perSecond: 75 },
}
const VORTEX_SECONDS = 30

export const MIYABI_ID = '1091'
const VIVIAN_ID = '1331'
const YANAGI_ID = '1221'
const ARIA_ID = '1501'
const VELINA_ID = '1561'
const PHOENIX_ID = '1641'
const GRACE_ID = '1181'
const BURNICE_ID = '1171'
const PROMEIA_ID = '1541'
const KAFKA_ID = '1651'
export const REMIELLE_ID = '1581'

// An anomaly's single-hit multiplier in percent of ATK (GO's anomalyMultipliers), for an Abloom worth a share of it
const ANOMALY_PER_HIT: Record<string, number> = { Physical: 713, Fire: 50, Ice: 500, Electric: 125, Ether: 62.5, Wind: 1250 }

// Vivian's Abloom, in percent of ATK per 10 Anomaly Proficiency by Core Skill level: fixed multipliers since ZZZ 3.4 (Dec 18 2026),
// as zzz_calculator (MIT) has them from the official wiki. It used to be a share of the anomaly's own hit, worth nearly the same. Its
// multiplier grows with Anomaly Proficiency, so the rotation keeps it per point of AP (DamageSetup.anomalyPerAp)
const VIVIAN_ABLOOM = [2, 2.34, 2.68, 3, 3.32, 3.65, 4]
const VIVIAN_ABLOOM_PHYSICAL_ICE = [2.7, 3.15, 3.65, 4.14, 4.65, 5, 5.4]

// Aria's, per 10 Anomaly Mastery, the same for every attribute (same source); +50% (a multiplier of its own) on a stunned enemy, which
// her kit effect adds from the Enemy card
const ARIA_ABLOOM = [9, 10.5, 12, 13.8, 15, 16.5, 18]

// Whether an agent's Abloom grows with Anomaly Mastery (Aria) rather than Anomaly Proficiency (Vivian)
export function abloomScalesWithMastery(agentId: string): boolean {
  return agentId === ARIA_ID
}

// Aria's Abloom multiplier in percent of ATK per point of Anomaly Mastery
export function ariaAbloomPerAm(core = TOP_SKILL_LEVELS.core): number {
  return ARIA_ABLOOM[core] / 10
}

// Vivian's Abloom multiplier in percent of ATK per point of Anomaly Proficiency
export function abloomPerAp(attribute: string, core = TOP_SKILL_LEVELS.core): number {
  return (attribute === 'Physical' || attribute === 'Ice' ? VIVIAN_ABLOOM_PHYSICAL_ICE : VIVIAN_ABLOOM)[core] / 10
}

// Polarity Disorder, a share of the agent's own Disorder. Yanagi's (GO's Yanagi sheet): 15% (anom_base_ -85%) plus (500% +
// 225% per level of the skill that sets it off) of Anomaly Proficiency as flat damage, which also gets the Anomaly
// Proficiency and level multipliers (GO prep.ts anom_flat_dmg), taken at the rotation's skill level, before Mindscape 2.
// Nangong Yu's (her Additional Ability, in-game text, the user's screenshot): 25% of the Disorder, nothing flat
const NANGONG_YU_ID = '1511'
const POLARITY: Record<string, { share: number, flat: boolean }> = {
  [YANAGI_ID]: { share: 0.15, flat: true },
  [NANGONG_YU_ID]: { share: 0.25, flat: false },
}

export function polarityShare(agentId: string): number {
  return POLARITY[agentId]?.share ?? 0
}

export function polarityHasFlat(agentId: string): boolean {
  return POLARITY[agentId]?.flat ?? false
}

export function polarityFlatPerAp(skillLevel: number): number {
  return 5 + 2.25 * skillLevel
}

// attribute: the anomaly a Vortex comes from
// share: an Abloom worth a share of the attribute's anomaly (Nangong Yu's), or a Polarity Disorder's share of Disorder (Kafka's)
// fixed: an Abloom with a multiplier of its own, in percent of ATK, whatever the anomaly (Promeia's, Velina's, Phoenix's)
// flat: a Polarity Disorder's flat damage per point of Anomaly Proficiency, [at skill level 0, growth per level]
// category: the skill whose level flat and byLevel go by (Special Attack when left out)
// byCore: what share, fixed or flat's first number is at each Core Skill level (what's written is at F); byLevel: what a
// skill level adds to share or fixed (written at 12)
export type AnomalyHit = {
  key: string,
  kind: AnomalyKind,
  label: string,
  attribute?: string,
  share?: number,
  fixed?: number,
  flat?: [number, number],
  byCore?: number[],
  byLevel?: number,
  category?: SkillCategory,
}

// Kafka's special Disorders (in-game text at Core Skill level 7): shares of her Shock's Disorder plus Anomaly Proficiency, the
// same shape as Yanagi's. Lightning Surge counts as Disorder DMG; its bounces to other enemies aren't counted
const KAFKA_DISORDER: AnomalyHit[] = [
  { key: 'anomaly:polarity:echo', kind: 'polarity', label: 'Polarity Disorder (Discordant Echo, 25%)', share: 0.25, flat: [14.2, 1.15], category: 'basic' },
  { key: 'anomaly:polarity:ultimate', kind: 'polarity', label: 'Polarity Disorder (Ultimate, 25%)', share: 0.25, flat: [14.2, 1.15], category: 'chain' },
  { key: 'anomaly:surge:recitative', kind: 'polarity', label: 'Lightning Surge (Recitative, 15%)', share: 0.15, flat: [10.4, 0.8] },
  { key: 'anomaly:surge:torture', kind: 'polarity', label: 'Lightning Surge (Torture 4th hit, 1%)', share: 0.01, flat: [1.1, 0.1], category: 'basic' },
  {
    key: 'anomaly:surge:core',
    kind: 'polarity',
    label: 'Lightning Surge (Core Skill, 3%, once per 10s)',
    share: 0.03,
    flat: [4.6, 0],
    byCore: [2.32, 2.7, 3.08, 3.46, 3.84, 4.22, 4.6],
  },
  { key: 'anomaly:surge:chain', kind: 'polarity', label: 'Lightning Surge (Mindscape 4, 60%, once per Stun)', share: 0.6, flat: [0, 0] },
]

// Promeia's Abloom (in-game text at Core Skill level 7): fixed multipliers that replace the anomaly's own, so they are the same on
// every attribute's anomaly, a teammate's too (zzz_calculator's fixedAnomalyMultiplier and zenless-optimizer-0delay, both MIT).
// Taken with her own stats, Ice DMG and the enemy's RES to her attribute whichever anomaly is on the enemy
const PROMEIA_ABLOOM: AnomalyHit[] = [
  { key: 'anomaly:abloom:trial', kind: 'abloom', label: 'Abloom (Merciless Judgment)', fixed: 635, byCore: [330, 385, 435, 485, 535, 585, 635] },
  { key: 'anomaly:abloom:chain', kind: 'abloom', label: 'Abloom (Chain Attack, 100%)', fixed: 100 },
  { key: 'anomaly:abloom:ultimate', kind: 'abloom', label: 'Abloom (Ultimate, 250%)', fixed: 250 },
  { key: 'anomaly:abloom:special', kind: 'abloom', label: 'Abloom (Mindscape 6, 200%, once per 15s)', fixed: 200 },
]

// Velina's Abloom (in-game text at Core Skill level 7, the user's screenshots): fixed multipliers of ATK like Promeia's, as in
// zzz_calculator, not shares of a Windswept's 1250%. Condensed and Sweeping Cyclone explosions on an enemy with Windswept (Core Skill), and her Ultimate's heavy
// attack (Additional Ability, with an Anomaly or Wind agent in the squad). Per the tooltips (user's screenshots): a Condensed Cyclone comes with each Vortex, a Sweeping Cyclone
// with the Windbite Vortex (every third) and with EX Special Attack: Wind Shear - Eye of the Storm (fuelled by Windbloom), so
// count the lines to match the rotation. Chromatic Tint turns a Sweeping Cyclone into another attribute's; not modelled
const VELINA_ABLOOM: AnomalyHit[] = [
  {
    key: 'anomaly:abloom:condensed',
    kind: 'abloom',
    label: 'Abloom (Condensed Cyclone)',
    fixed: 145,
    byCore: [85, 95, 105, 115, 125, 135, 145],
  },
  {
    key: 'anomaly:abloom:sweeping',
    kind: 'abloom',
    label: 'Abloom (Sweeping Cyclone)',
    fixed: 255,
    byCore: [135, 155, 175, 195, 215, 235, 255],
  },
  { key: 'anomaly:abloom:ultimate', kind: 'abloom', label: 'Abloom (Ultimate heavy attack, 680%)', fixed: 680 },
]

// Nangong Yu's Vibrato Abloom (her Core Skill at level 7, the user's screenshots): when 4 Vibrato are cleared from a
// stunned enemy with an attribute anomaly, a share of that anomaly's single hit, 450% of ATK for every attribute; each
// Vibrato stack adds 25% to the ratio (her kit effect)
const NANGONG_ABLOOM: AnomalyHit[] = (
  [['Physical', 0.63], ['Fire', 9], ['Ice', 0.9], ['Electric', 3.6], ['Ether', 7.2], ['Wind', 0.36]] as const
).map(([attribute, share]) => ({ key: `anomaly:abloom:vibrato:${attribute}`, kind: 'abloom', label: `Abloom (Vibrato, ${attribute})`, attribute, share }))
// Her Mindscape 6's, when the enemy gets stunned: 500% of ATK for every attribute
const NANGONG_MODIFIED: AnomalyHit = { key: 'anomaly:abloom:modified', kind: 'abloom', label: 'Abloom (Vibrato: Modified, Mindscape 6)', fixed: 500 }

// Burnice's Mindscape 6: 1,800% of a Burn's single hit (50% of ATK)
const BURNICE_BURN: AnomalyHit = { key: 'anomaly:burn:blast', kind: 'burn', label: 'Burn (Mindscape 6, 1,800% of a tick, once per 20s)', fixed: 900 }

// Burnice's Abloom (Tossing Method's heavy attack) and Grace's (her Pulse Grenade, from Awakened Potential 1): fixed since ZZZ 3.4, as
// zzz_calculator has them. Their kit effects count one for each of those hits
const BURNICE_ABLOOM: AnomalyHit = { key: 'anomaly:abloom:toss', kind: 'abloom', label: 'Abloom (Tossing Method, 300%)', fixed: 300 }
const GRACE_ABLOOM: AnomalyHit = { key: 'anomaly:abloom:pulse', kind: 'abloom', label: 'Abloom (Pulse Grenade, 357%)', fixed: 357 }

// Phoenix's Abloom: 225% + 20% per Basic Attack level and 300% + 27% per Chain level (in-game text). Fixed multipliers like Promeia's:
// the text gives one for every attribute's anomaly, and zzz_calculator has them so. genshin-optimizer's sheet takes them as a share of
// a Burn's single hit (50% of ATK) instead, which would be half as much
const PHOENIX_ABLOOM: AnomalyHit[] = [
  { key: 'anomaly:abloom:phoenix-m4', kind: 'abloom', label: 'Abloom (Mindscape 4, 600%)', fixed: 600 },
  { key: 'anomaly:abloom:phoenix-basic', kind: 'abloom', label: 'Abloom (Basic Attack)', fixed: 445, byLevel: 20, category: 'basic' },
  { key: 'anomaly:abloom:phoenix-ult', kind: 'abloom', label: 'Abloom (Ultimate)', fixed: 597, byLevel: 27, category: 'chain' },
]

// The skills that set off Remielle's Luminize, percent of a squadmate's ATK for each stored Voidflare at skill level 12, counted
// with three of them. Rainbow's End and Fleeting Grace use the Voidflares up, the other two don't
const VOIDFLARES = 3
const LUMINIZE: AnomalyHit[] = [
  { key: 'anomaly:luminize:feather', kind: 'luminize', label: 'Luminize (Flower & Feather Dance, 3 Voidflares)', fixed: 320, byLevel: 10, category: 'assist' },
  { key: 'anomaly:luminize:ultimate', kind: 'luminize', label: 'Luminize (Ultimate, 3 Voidflares)', fixed: 336, byLevel: 10.5, category: 'chain' },
  { key: 'anomaly:luminize:fleeting', kind: 'luminize', label: 'Luminize (Fleeting Grace, 3 Voidflares)', fixed: 320, byLevel: 10, category: 'basic' },
  { key: 'anomaly:luminize:rainbow', kind: 'luminize', label: 'Luminize (Rainbow\'s End, 3 Voidflares)', fixed: 160, byLevel: 5, category: 'basic' },
]

// Luminize over the rotation, for DamageSetup.luminize. Mindscape 6: her Basic Attacks set it off twice
export function luminizeMultiplier(rotation: Rotation, mindscape: number): number {
  return VOIDFLARES * LUMINIZE.reduce((sum, line) => {
    const twice = mindscape >= 6 && line.category === 'basic' ? 2 : 1
    return sum + (rotation.counts[line.key] ?? 0) * twice * (anomalyHitAt(line, rotation).fixed ?? 0)
  }, 0)
}

// An anomaly line at the rotation's skill levels: its share, fixed multiplier and flat damage as they count then
export function anomalyHitAt(hit: AnomalyHit, rotation: Pick<Rotation, 'skillLevel' | 'levels'>): AnomalyHit {
  const atCore = hit.byCore?.[coreOf(rotation)]
  if (atCore !== undefined) {
    return hit.flat ? { ...hit, flat: [atCore, hit.flat[1]] } : hit.fixed !== undefined ? { ...hit, fixed: atCore } : { ...hit, share: atCore }
  }
  if (!hit.byLevel) return hit
  const grown = hit.byLevel * (skillLevelOf(rotation, hit.category ?? 'special') - TOP_SKILL_LEVELS.special)
  if (hit.fixed !== undefined) return { ...hit, fixed: hit.fixed + grown }
  return hit.share === undefined ? hit : { ...hit, share: hit.share + grown }
}

// A fixed Abloom's multiplier in percent of ATK: its own, or the share times that attribute's single-hit anomaly multiplier
export function abloomShareMultiplier(hit: AnomalyHit): number {
  return hit.fixed ?? (hit.share ?? 0) * (ANOMALY_PER_HIT[hit.attribute ?? 'Wind'] ?? 0)
}

// The anomalies an agent of this attribute triggers, as rotation lines. A Wind agent can set off Vortex from every other
// anomaly; others only their own, and only with a Wind agent in the squad
export function anomalyHits(agentId: string, element: string, teamElements: string[] = []): AnomalyHit[] {
  if (agentId === REMIELLE_ID) return LUMINIZE
  const kind = ATTRIBUTE_ANOMALY[element]
  if (!kind) return []
  const own = agentId === MIYABI_ID ? 'Frost' : element
  const vortex = element === 'Wind'
    ? ['Physical', 'Fire', 'Ice', 'Electric', 'Ether', 'Frost']
    : teamElements.includes('Wind')
    ? [own]
    : []
  return [
    { key: `anomaly:${kind}`, kind, label: ANOMALY_HIT[kind].label },
    { key: 'anomaly:disorder', kind: 'disorder', label: agentId === MIYABI_ID ? 'Disorder (Frostbite)' : 'Disorder' },
    ...(POLARITY[agentId] ? [{ key: 'anomaly:polarity', kind: 'polarity', label: 'Polarity Disorder' } satisfies AnomalyHit] : []),
    ...(agentId === BURNICE_ID ? [BURNICE_BURN, BURNICE_ABLOOM] : []),
    ...(agentId === GRACE_ID ? [GRACE_ABLOOM] : []),
    ...(agentId === NANGONG_YU_ID ? [...NANGONG_ABLOOM, NANGONG_MODIFIED] : []),
    ...vortex.map((attribute): AnomalyHit => ({ key: `anomaly:vortex:${attribute}`, kind: 'vortex', label: `Vortex (${attribute})`, attribute })),
    ...(agentId === VELINA_ID ? VELINA_ABLOOM : []),
    ...(agentId === PHOENIX_ID ? PHOENIX_ABLOOM : []),
    ...(agentId === PROMEIA_ID ? PROMEIA_ABLOOM : []),
    ...(agentId === KAFKA_ID ? KAFKA_DISORDER : []),
    ...(agentId === VIVIAN_ID || agentId === ARIA_ID
      ? Object.keys(ANOMALY_PER_HIT).map((attribute): AnomalyHit => ({
        key: `anomaly:abloom:${attribute}`,
        kind: 'abloom',
        label: `Abloom (${attribute})`,
        attribute,
      }))
      : []),
  ]
}

// One anomaly's multiplier in percent of ATK; Disorder and Vortex with the seconds that had passed of the anomaly they end
export function anomalyMultiplier(agentId: string, element: string, kind: AnomalyKind, disorderAfter = 0, attribute?: string): number {
  // Abloom's grows with Anomaly Proficiency (abloomPerAp); Polarity Disorder's ATK part is a share of Disorder's
  if (kind === 'abloom' || kind === 'luminize') return 0
  if (kind === 'polarity') return polarityShare(agentId) * anomalyMultiplier(agentId, element, 'disorder', disorderAfter)
  if (kind === 'vortex') {
    const vortex = VORTEX[attribute ?? element]
    return vortex ? vortex.base + vortex.perSecond * Math.max(0, VORTEX_SECONDS - disorderAfter) : 0
  }
  if (kind !== 'disorder') return ANOMALY_HIT[kind].perHit * ANOMALY_HIT[kind].ticks
  const disorder = DISORDER[agentId === MIYABI_ID ? 'Frost' : element]
  if (!disorder) return 0
  return disorder.base + disorder.perTick * Math.floor(Math.max(0, disorder.duration - disorderAfter) * disorder.ticksPerSecond)
}

// Bonuses to some anomalies only, in percent: dmg adds to DMG Bonus, buff is a multiplier of its own (1 + buff), add
// goes on the multiplier (Disorder's, which Vortex gets too), and an anomaly that can CRIT has a CRIT Rate (plus per
// point of Anomaly Proficiency) and CRIT DMG. addPerSecondLeft adds to Disorder's multiplier per second the anomaly
// had left, up to 10 (Alice; secondsLonger: what Jane adds to how long it lasts). 'anomaly' is every attribute anomaly and Abloom (not Disorder, Polarity Disorder or Vortex)
// buffPerAm / buffAmAbove: a buff per point of Anomaly Mastery above a value (Promeia). defIgnore, resIgnore and stun
// (DamageSetup.anomalyGroups) are in percent. A bonus can also go by a line's own key ('anomaly:surge:recitative')
export type AnomalyBonus = {
  dmg?: number,
  buff?: number,
  // A buff a build only has from this much Anomaly Proficiency (Timeweaver)
  buffAtAp?: number,
  buffApFrom?: number,
  buffPerAm?: number,
  buffAmAbove?: number,
  // The most buffPerAm gives (Yuzuha)
  buffAmMax?: number,
  defIgnore?: number,
  resIgnore?: number,
  stun?: number,
  add?: number,
  addPerSecondLeft?: number,
  // Points on a Polarity Disorder's share of Disorder, as a fraction (Yanagi's Mindscape 2)
  share?: number,
  secondsLonger?: number,
  critRate?: number,
  critRatePerAp?: number,
  critRatePerAm?: number,
  critRateAmAbove?: number,
  critDmg?: number,
}
export type AnomalyBonuses = Partial<Record<AnomalyKind | 'anomaly' | `anomaly:${string}`, AnomalyBonus>>

export function addAnomalyBonuses(into: AnomalyBonuses, from: AnomalyBonuses): AnomalyBonuses {
  for (const [key, bonus] of Object.entries(from) as [keyof AnomalyBonuses, AnomalyBonus][]) {
    const current: Record<string, number> = { ...into[key] }
    for (const [field, value] of Object.entries(bonus)) current[field] = (current[field] ?? 0) + value
    into[key] = current
  }
  return into
}

function bonusFor(hit: AnomalyHit, bonuses: AnomalyBonuses): AnomalyBonus {
  // Polarity Disorder is a Disorder
  const kind = hit.kind === 'polarity' ? 'disorder' : hit.kind
  const parts = [bonuses[kind], kind === 'disorder' || kind === 'vortex' ? undefined : bonuses.anomaly, bonuses[hit.key as `anomaly:${string}`]]
  const total: AnomalyBonus = {}
  for (const part of parts) {
    for (const [field, value] of Object.entries(part ?? {}) as [keyof AnomalyBonus, number][]) total[field] = (total[field] ?? 0) + value
  }
  // Extra Disorder multiplier counts for Vortex too
  if (kind === 'vortex') total.add = (total.add ?? 0) + (bonuses.disorder?.add ?? 0)
  return total
}

// The rotation's anomalies for DamageSetup: summed multipliers, the part from anomaly-only DMG Bonus, and the anomalies
// that can CRIT
export function rotationAnomaly(
  agentId: string,
  element: string,
  rotation: Rotation,
  teamElements: string[] = [],
  bonuses: AnomalyBonuses = {},
): AnomalyPart & Pick<DamageSetup, 'anomalyGroups'> {
  const groups = new Map<string, { bonus: AnomalyBonus, hits: { hit: AnomalyHit, bonus: AnomalyBonus }[] }>([['0|0|0', { bonus: {}, hits: [] }]])
  for (const line of anomalyHits(agentId, element, teamElements)) {
    // Luminize goes by the squadmates' stats (DamageSetup.luminize)
    if (!rotation.counts[line.key] || line.kind === 'luminize') continue
    const hit = anomalyHitAt(line, rotation)
    const bonus = bonusFor(hit, bonuses)
    const key = `${bonus.defIgnore ?? 0}|${bonus.resIgnore ?? 0}|${bonus.stun ?? 0}`
    const group = groups.get(key)
    if (group) group.hits.push({ hit, bonus })
    else groups.set(key, { bonus, hits: [{ hit, bonus }] })
  }
  const [plain, ...special] = [...groups.values()]
  return {
    ...anomalyPart(agentId, element, rotation, plain.hits),
    ...(special.length > 0
      ? {
        anomalyGroups: special.map(({ bonus, hits }) => ({
          ...anomalyPart(agentId, element, rotation, hits),
          defIgnore: bonus.defIgnore ?? 0,
          resIgnore: bonus.resIgnore ?? 0,
          stun: bonus.stun ?? 0,
        })),
      }
      : {}),
  }
}

// A Polarity Disorder's flat damage per point of Anomaly Proficiency at a skill level
export function polarityFlat(agentId: string, hit: AnomalyHit, skillLevel: number): number {
  if (hit.flat) return hit.flat[0] + hit.flat[1] * skillLevel
  return polarityHasFlat(agentId) ? polarityFlatPerAp(skillLevel) : 0
}

// A Polarity Disorder's share of the agent's Disorder
export function polarityShareOf(agentId: string, hit: AnomalyHit): number {
  return hit.share ?? polarityShare(agentId)
}

function anomalyPart(agentId: string, element: string, rotation: Rotation, hits: { hit: AnomalyHit, bonus: AnomalyBonus }[]): AnomalyPart {
  const from = Math.max(0, ...hits.map(({ bonus }) => (bonus.buffAtAp ? bonus.buffApFrom ?? 0 : 0)))
  const plain = anomalySums(agentId, element, rotation, hits)
  if (!from) return plain
  const raised = hits.map(({ hit, bonus }) => ({ hit, bonus: { ...bonus, buff: (bonus.buff ?? 0) + (bonus.buffAtAp ?? 0) } }))
  return { ...plain, anomalyAtAp: { from, part: anomalySums(agentId, element, rotation, raised) } }
}

function anomalySums(agentId: string, element: string, rotation: Rotation, hits: { hit: AnomalyHit, bonus: AnomalyBonus }[]): AnomalyPart {
  let multiplier = 0
  let bonusMultiplier = 0
  const crits: AnomalyCrit[] = []
  const perAp = { atk: 0, atkBonus: 0, flat: 0, flatBonus: 0 }
  const perAm: { atk: number, atkBonus: number, above?: number, upTo?: number } = { atk: 0, atkBonus: 0 }
  for (const { hit, bonus } of hits) {
    const count = rotation.counts[hit.key] ?? 0
    const buff = 1 + (bonus.buff ?? 0) / 100
    const secondsLeft = Math.min(10, Math.max(0, 10 + (bonus.secondsLonger ?? 0) - (rotation.disorderAfter ?? 0)))
    const add = (bonus.add ?? 0) + (hit.kind === 'disorder' || hit.kind === 'polarity' ? (bonus.addPerSecondLeft ?? 0) * secondsLeft : 0)
    if (hit.kind === 'abloom' && agentId === ARIA_ID && !hit.share && !hit.fixed) {
      const perPoint = count * ariaAbloomPerAm(coreOf(rotation)) * buff
      perAm.atk += perPoint
      perAm.atkBonus += perPoint * (bonus.dmg ?? 0) / 100
      continue
    }
    if (hit.kind === 'abloom' && !hit.share && !hit.fixed) {
      perAp.atk += count * abloomPerAp(hit.attribute ?? element, coreOf(rotation)) * buff
      perAp.atkBonus += count * abloomPerAp(hit.attribute ?? element, coreOf(rotation)) * buff * (bonus.dmg ?? 0) / 100
      continue
    }
    if (hit.kind === 'polarity') {
      const flat = count * polarityFlat(agentId, hit, skillLevelOf(rotation, hit.category ?? 'special')) * buff
      perAp.flat += flat
      perAp.flatBonus += flat * (bonus.dmg ?? 0) / 100
    }
    const share = hit.kind === 'polarity' ? polarityShareOf(agentId, hit) + (bonus.share ?? 0) : 1
    const base = hit.kind === 'polarity'
      ? share * anomalyMultiplier(agentId, element, 'disorder', rotation.disorderAfter)
      : hit.share || hit.fixed
      ? abloomShareMultiplier(hit)
      : anomalyMultiplier(agentId, element, hit.kind, rotation.disorderAfter, hit.attribute)
    // Burnice's longer Burn doesn't lengthen her Mindscape 6's single hit
    const unbuffed = count * (base + (hit.kind === 'burn' && hit.fixed ? 0 : share * add))
    const total = unbuffed * buff
    if (bonus.buffPerAm) {
      perAm.atk += unbuffed * bonus.buffPerAm / 100
      perAm.atkBonus += unbuffed * bonus.buffPerAm / 100 * (bonus.dmg ?? 0) / 100
      perAm.above = bonus.buffAmAbove ?? 0
      if (bonus.buffAmMax) perAm.upTo = bonus.buffAmMax / bonus.buffPerAm
    }
    multiplier += total
    bonusMultiplier += total * (bonus.dmg ?? 0) / 100
    if (bonus.critDmg) {
      crits.push({
        multiplier: total,
        bonusMultiplier: total * (bonus.dmg ?? 0) / 100,
        critRate: bonus.critRate ?? 0,
        critRatePerAp: bonus.critRatePerAp ?? 0,
        critRatePerAm: bonus.critRatePerAm ?? 0,
        critRateAmAbove: bonus.critRateAmAbove ?? 0,
        critDmg: bonus.critDmg,
      })
    }
  }
  const anyPerAp = perAp.atk !== 0 || perAp.flat !== 0
  return {
    anomalyMultiplier: multiplier,
    anomalyBonusMultiplier: bonusMultiplier,
    anomalyCrits: crits,
    ...(anyPerAp ? { anomalyPerAp: perAp } : {}),
    ...(perAm.atk !== 0 ? { anomalyPerAm: perAm } : {}),
  }
}

export function rotationAnomalyMultiplier(agentId: string, element: string, rotation: Rotation, teamElements: string[] = []): number {
  return rotationAnomaly(agentId, element, rotation, teamElements).anomalyMultiplier ?? 0
}

// Skills

// What a hit counts as, for kit DMG Bonuses: from the skill's name, or its category when the name doesn't say
// other: additional DMG from a Core Skill that counts as no kind of attack (Nekomata's Super Mean Pawprint)
export type HitKind = 'basic' | 'dash' | 'dodgeCounter' | 'special' | 'exSpecial' | 'chain' | 'ult' | 'quickAssist' | 'assist' | 'assistFollowUp' | 'other'

const KIND_PREFIXES: [string, HitKind][] = [
  ['BasicAttack', 'basic'],
  ['DashAttack', 'dash'],
  ['DodgeCounter', 'dodgeCounter'],
  ['EXSpecialAttack', 'exSpecial'],
  ['SpecialAttack', 'special'],
  ['ChainAttack', 'chain'],
  ['Ultimate', 'ult'],
  ['QuickAssist', 'quickAssist'],
  ['AssistFollowUp', 'assistFollowUp'],
  ['DefensiveAssist', 'assist'],
  ['EvasiveAssist', 'assist'],
]
const CATEGORY_KINDS: Record<string, HitKind> = { basic: 'basic', dodge: 'dash', special: 'special', chain: 'chain', assist: 'assistFollowUp', core: 'other' }

export function hitKind(skill: string, category: string): HitKind {
  return KIND_PREFIXES.find(([prefix]) => skill.startsWith(prefix))?.[1] ?? CATEGORY_KINDS[category] ?? 'basic'
}

export type SkillHit = {
  skill: string,
  category: string,
  kind: HitKind,
  // An Aftershock hit, for Aftershock DMG Bonuses
  aftershock: boolean,
  index: number,
  label: string,
  base: number,
  growth: number,
  // A Core Skill hit's multiplier at each Core Skill level, instead
  byCore?: number[],
}

// Aftershock hits by agent id, as hit keys: genshin-optimizer's sheets mark them damageType2 'aftershock'. Soldier 0 -
// Anby's Chain Attack and Ultimate are Aftershock with a Stun or Support agent in the squad (her Additional Ability)
export const AFTERSHOCK_HITS: Record<string, string[]> = {
  // Orphie & Magus
  '1301': [
    'BasicAttackHighPressureFlamethrower:5',
    'SpecialAttackCorrosiveFlash:0',
    'EXSpecialAttackWatchYourStep:0',
    'EXSpecialAttackCrimsonVortex:0',
    'EXSpecialAttackHeatCharge:0',
    'EXSpecialAttackFieryEruption:0',
    'ChainAttackOverheatedBarrel:0',
    'UltimateDanceWithFire:0',
    'EXSpecialAttackLaserExtraHit:0',
  ],
  // Pulchra
  '1351': ['SpecialAttackRendingClawNightmareShadow:0'],
  // Trigger
  '1361': ['BasicAttackHarmonizingShot:0', 'BasicAttackHarmonizingShotTartarus:1'],
  // Soldier 0 - Anby
  // White Thunder's extra hit is one by its text (genshin-optimizer doesn't mark it)
  '1381': ['ChainAttackLeapingThunderstrike:0', 'UltimateVoidstrike:0', 'SpecialAttackAzureFlash:0', 'ElectromagneticVortex:0'],
  // Ju Fufu
  '1391': ['ChainAttackSuppressingTigerCauldron:0'],
  // Yuzuha
  '1411': ['BasicAttackHardCandyShot:0'],
  // Lucia
  '1451': ['SpecialAttackSymphonyOfTheReaperStorm:2'],
  // Robin
  '1661': ['SpecialAttackSongsInHarmony:0', 'EXSpecialAttackSeismicChorus:0', 'AssistFollowUpPerfectRhythm:0'],
}

// kind: what the hit counts as, when neither the name nor the category says
type SkillEntry = { key: string, category: string, hits: number[][], label?: string, kind?: HitKind, byCore?: number[] }
// hits: [multiplier at level 1, growth per level]
const AGENT_SKILLS = (skillData as { agents: Record<string, { name: string, skills: SkillEntry[] }> }).agents

// Additional DMG that isn't in genshin-optimizer's skill data, from the in-game text at Core Skill level 7 (the user's
// screenshots); these grow with the Core Skill (byCore) or not at all, and are only in the default rotation where defaultRotations.ts counts them
function mindscapeHit(key: string, mindscape: number, label: string, percent: number, kind?: HitKind): SkillEntry {
  return { key, category: 'core', hits: [[percent, 0]], label: `Mindscape ${mindscape}: ${label}`, ...(kind ? { kind } : {}) }
}

const EXTRA_SKILLS: Record<string, SkillEntry[]> = {
  // Core Skill hits (Dec 30 2026, in-game text and genshin-optimizer's sheets, at Core Skill F, sourced)
  // Nekomata: at most one a second for 40s after Fluffy Piercing Claw
  // Yixuan's Additional Ability: "a lightning strike attack, dealing DMG equal to 225% of her Sheer Force". Her kit effect
  // says how many (ZzzCombatEffect.extraHits)
  '1371': [
    {
      key: 'PerfectAssistLightning',
      category: 'core',
      hits: [[225, 0]],
      label: 'Additional Ability: lightning strike (switched out by a Perfect Assist)',
    },
    mindscapeHit('EXSpecialAttackEndlessTalismanSuppressionBreak', 2, 'Endless Talisman Suppression - Break', 1200, 'exSpecial'),
  ],
  // Hits only a Mindscape adds (in-game text; its kit effect in mindscapes.ts says how many). 'other' where the text names no kind
  '1101': [mindscapeHit('ExtraExplosion', 6, 'extra explosion DMG', 360)],
  '1151': [mindscapeHit('GuardBoarsExplosion', 6, 'guard boar explosion', 300)],
  // Counter Assists the stat data got after skills.json was extracted (genshin-optimizer's allStat_gen.json, Dec 2026)
  '1071': [{ key: 'CounterAssistBastionSuppression', category: 'assist', hits: [[926.2, 84.2]], label: 'Counter Assist: Bastion Suppression' }],
  '1271': [
    { key: 'CounterAssistThunderclapSuppressor', category: 'assist', hits: [[842, 76.6]], label: 'Counter Assist: Thunderclap Suppressor' },
    mindscapeHit('ElectrifiedExtraHit', 6, 'extra hit of Electrified\'s Finishing Move', 500),
  ],
  '1411': [mindscapeHit('PowerfulShell', 6, 'powerful shell', 300)],
  '1241': [mindscapeHit('EtherBuckshot', 6, 'extra Ether Buckshot bullet', 220)],
  '1301': [mindscapeHit('EXSpecialAttackLaserExtraHit', 6, 'laser extra hit', 250, 'exSpecial')],
  '1321': [mindscapeHit('LunaluxGarroteFollowUp', 6, 'Lunalux Garrote follow-up', 375, 'chain')],
  '1381': [mindscapeHit('ElectromagneticVortex', 6, 'electromagnetic vortex', 1000)],
  '1361': [
    mindscapeHit('Disconnect', 4, 'Disconnect', 200),
    mindscapeHit('ArmorBreakRound', 6, 'Armor Break Round', 1200),
  ],
  '1571': [mindscapeHit('MissileBombardment', 6, 'missile', 200, 'ult')],
  '1201': [mindscapeHit('ElectromagneticExplosion', 6, 'electromagnetic explosion', 1500)],
  '1461': [mindscapeHit('SlaughterLaser', 6, 'laser beam', 165)],
  '1391': [mindscapeHit('Popcorn', 6, 'popcorn', 160, 'chain')],
  '1021': [{ key: 'SuperMeanPawprint', category: 'core', hits: [[30, 0]], label: 'Core Skill: Super Mean Pawprint' }],
  // Miyabi: with each Frostbite on an enemy with Icefire. Not a direct hit in genshin-optimizer either, it can CRIT
  '1091': [{
    key: 'FrostburnBreak',
    category: 'core',
    hits: [[1500, 0]],
    byCore: [750, 875, 1000, 1125, 1250, 1375, 1500],
    label: 'Core Skill: Frostburn - Break',
  }],
  // Burnice: when a squadmate hits a Scorched enemy, at most one per 1.5s, 8 Heat each
  '1171': [
    {
      key: 'Afterburn',
      category: 'core',
      hits: [[350, 0]],
      byCore: [175, 205, 235, 262, 290, 320, 350],
      label: 'Core Skill: Afterburn',
      kind: 'assist',
    },
    mindscapeHit('SpecialAfterburn', 6, 'special Afterburn', 60, 'assist'),
  ],
  // Vivian: every 0.55s while the enemy has an anomaly. Awakened Potential 1's two EX Specials (20 Energy each, after a Violet
  // Requiem) aren't in genshin-optimizer's data yet: numbers from ZztIsolation/zzz_calculator (MIT), whose data matches Nanoka's
  // 3.4 and the official wiki; the English names are ours
  '1331': [
    {
      key: 'EXSpecialAttackFlutteringFrockPlunge',
      category: 'special',
      hits: [[528.4, 48.1]],
      label: 'EX Special Attack: Fluttering Frock - Plunge (Awakened Potential)',
    },
    {
      key: 'EXSpecialAttackNoblewomanTwirl',
      category: 'special',
      hits: [[220, 20]],
      label: 'EX Special Attack: Noblewoman - Twirl (Awakened Potential)',
    },
    { key: 'ViviansProphecy', category: 'core', hits: [[55, 0]], label: 'Core Skill: Vivian\'s Prophecy' },
  ],
  // Dialyn's Mindscape 6; its kit effect says how many (ZzzCombatEffect.extraHits)
  '1481': [{ key: 'Aftertone', category: 'core', hits: [[480, 0]], label: 'Mindscape 6: Aftertone', kind: 'exSpecial' }],
  // Sunna's Cat's Gaze when she triggers it herself (Mindscape 6); what other agents trigger is in team/buffs.ts
  '1491': [{
    key: 'CatsGaze',
    category: 'special',
    hits: [[300, 0]],
    byCore: [150, 175, 200, 225, 250, 275, 300],
    label: 'Cat\'s Gaze (triggered by Sunna, Mindscape 6)',
  }],
  // Sigrid's Mindscape 1; its kit effect says how many (ZzzCombatEffect.extraHits)
  '1591': [{ key: 'ConvergingSpearExtra', category: 'basic', hits: [[100, 0]], label: 'Converging Spear extra hit (Mindscape 1)' }],
  // Pyrois' Core Skill: Unbound Swordstorm's heavy attack on a Contaminated enemy, Eternal Imprisonment's Totalize on a
  // Stunned one
  '1551': [
    {
      key: 'UltimateUnboundSwordstormContaminated',
      category: 'chain',
      hits: [[900, 0]],
      byCore: [450, 525, 600, 675, 750, 825, 900],
      label: 'Unbound Swordstorm: on a Contaminated enemy',
    },
    {
      key: 'UltimateEternalImprisonmentTotalize',
      category: 'chain',
      hits: [[2250, 0]],
      byCore: [1125, 1312, 1499, 1686, 1873, 2060, 2250],
      label: 'Eternal Imprisonment: Totalize',
    },
  ],
  // Phoenix's Core Skill: Sear's additional DMG, 50% of ATK as EX Special Attack DMG (genshin-optimizer's Phoenix sheet,
  // core_dmg at Core Skill F)
  '1641': [{ key: 'CoreSkillSear', category: 'special', hits: [[50, 0]], byCore: [25, 29, 33, 38, 42, 46, 50], label: 'Core Skill: Sear', kind: 'exSpecial' }],
}
// Agents missing from data/generated/skills.json. Unlike EXTRA_SKILLS these count as the agent's own skills
const SCREENSHOT_SKILLS: Record<string, SkillEntry[]> = {
  // Kafka (Dec 29 2026): from the same pull request as Robin; pingwinekZ/zenless-optimizer-0delay (MIT) has the same numbers
  '1651': [
    {
      key: 'BasicAttackTorture',
      category: 'basic',
      hits: [[70.1, 6.4], [86.8, 7.9], [156.9, 14.3], [408.3, 37.2]],
    },
    { key: 'BasicAttackDiscordantEcho', category: 'basic', hits: [[1073.4, 97.6]], label: 'Basic Attack: Discordant Echo' },
    { key: 'DashAttackPlunder', category: 'dodge', hits: [[100.4, 9.2]], label: 'Dash Attack: Plunder' },
    { key: 'DodgeCounterEphemeral', category: 'dodge', hits: [[325.1, 29.6]], label: 'Dodge Counter: Ephemeral' },
    { key: 'SpecialAttackNocturneHunt', category: 'special', hits: [[32.7, 3]], label: 'Special Attack: Nocturne Hunt' },
    { key: 'SpecialAttackNocturneHuntDelirium', category: 'special', hits: [[102.7, 9.4]], label: 'Special Attack: Nocturne Hunt - Delirium' },
    // 1: a round, 2: the final round
    { key: 'EXSpecialAttackNocturneHuntRecitative', category: 'special', hits: [[419, 38.1], [142.9, 13]] },
    { key: 'EXSpecialAttackNocturneHuntAria', category: 'special', hits: [[238.1, 21.7], [139.4, 12.7]] },
    { key: 'ChainAttackMoonlightConcerto', category: 'chain', hits: [[1069.5, 97.3]], label: 'Chain Attack: Moonlight Concerto' },
    { key: 'UltimateRequiemForYesterday', category: 'chain', hits: [[1995.1, 181.4]], label: 'Ultimate: Requiem for Yesterday' },
    { key: 'QuickAssistCaress', category: 'assist', hits: [[71.2, 6.5]], label: 'Quick Assist: Caress' },
    { key: 'AssistFollowUpMonologue', category: 'assist', hits: [[433.2, 39.4]], label: 'Assist Follow-Up: Monologue' },
  ],
  // Robin (Dec 29 2026): [level 1, growth per level] from genshin-optimizer's 3.4 update (pull request 3366, MIT, not merged
  // yet); extractSkills.mjs brings her in once it is, then drop these
  '1661': [
    { key: 'BasicAttackGentleNotes', category: 'basic', hits: [[37.5, 3.5], [44, 4], [115.2, 10.5]], label: 'Basic Attack: Gentle Notes' },
    { key: 'DashAttackMusicalFeatherstep', category: 'dodge', hits: [[126.1, 11.5]], label: 'Dash Attack: Musical Featherstep' },
    { key: 'DodgeCounterTwinklingRhythm', category: 'dodge', hits: [[331.2, 30.2]], label: 'Dodge Counter: Twinkling Rhythm' },
    { key: 'SpecialAttackAllVoicesSingWithMe', category: 'special', hits: [[169.2, 15.4]], label: 'Special Attack: All Voices Sing With Me' },
    { key: 'SpecialAttackSongsInHarmony', category: 'special', hits: [[140, 12.8]], label: 'Special Attack: Songs in Harmony' },
    { key: 'EXSpecialAttackSeismicChorus', category: 'special', hits: [[518, 47.1]], label: 'EX Special Attack: Seismic Chorus' },
    { key: 'ChainAttackBoomingBeat', category: 'chain', hits: [[689.3, 62.7]], label: 'Chain Attack: Booming Beat' },
    { key: 'UltimateStellarConcerto', category: 'chain', hits: [[2282.1, 207.5]], label: 'Ultimate: Stellar Concerto' },
    { key: 'EntrySkillMomentOfStarglow', category: 'assist', hits: [[1484, 135]], label: 'Entry Skill: Moment of Starglow' },
    { key: 'QuickAssistLastMinuteEntrance', category: 'assist', hits: [[37.4, 3.4]], label: 'Quick Assist: Last-Minute Entrance' },
    { key: 'AssistFollowUpShiningAid', category: 'assist', hits: [[459.3, 41.8]], label: 'Assist Follow-Up: Shining Aid' },
    { key: 'CounterAssistNeverendingHarmony', category: 'assist', hits: [[1211.7, 110.2]], label: 'Counter Assist: Neverending Harmony' },
    { key: 'AssistFollowUpPerfectRhythm', category: 'assist', hits: [[159, 14.5]], label: 'Assist Follow-Up: Perfect Rhythm' },
  ],
  // Sunbringer (Dec 12 2026): the in-game Stats pages at skill level 12 (the user's screenshots); the growth per
  // level from genshin-optimizer's 3.4 update (pull request 3366, MIT), which gives the same numbers at 12. DEFAULT_COUNTS gives the default rotation. Maim: per Gash stack a heavy attack consumes (up to 3); its kind is Basic Attack
  '1601': [
    { key: 'BasicAttackThornbreak', category: 'basic', hits: [[83.1, 7.6], [95, 8.7], [170.2, 15.5], [310.6, 28.3]], label: 'Basic Attack: Thornbreak' },
    { key: 'BasicAttackFlagbearer', category: 'basic', hits: [[53.5, 4.9], [97, 8.9], [124.7, 11.4], [162.3, 14.8]], label: 'Basic Attack: Flagbearer' },
    { key: 'BasicAttackFlagbearerGatheringBlades', category: 'basic', hits: [[980.6, 89.2]], label: 'Basic Attack: Flagbearer - Gathering Blades' },
    { key: 'BasicAttackHurledLight', category: 'basic', hits: [[82.5, 7.5]], label: 'Basic Attack: Hurled Light' },
    { key: 'Maim', category: 'basic', hits: [[80.5, 7.4]], label: 'Maim (per Gash stack)' },
    { key: 'DashAttackVoidCleave', category: 'dodge', hits: [[34.5, 3.2]], label: 'Dash Attack: Void Cleave' },
    { key: 'DashAttackRealityReversal', category: 'dodge', hits: [[36.5, 3.4]], label: 'Dash Attack: Reality Reversal' },
    { key: 'DashAttackExpeditionShadowrealmAssault', category: 'dodge', hits: [[130.3, 11.9]], label: 'Dash Attack: Expedition - Shadowrealm Assault' },
    { key: 'DodgeCounterRisingEmbers', category: 'dodge', hits: [[371.7, 33.8]], label: 'Dodge Counter: Rising Embers' },
    { key: 'DodgeCounterFrostflameEdge', category: 'dodge', hits: [[339.3, 30.9]], label: 'Dodge Counter: Frostflame Edge' },
    { key: 'SpecialAttackNightburn', category: 'special', hits: [[54.7, 5]], label: 'Special Attack: Nightburn' },
    { key: 'EXSpecialAttackNightburnDawnrise', category: 'special', hits: [[701.9, 63.9]], label: 'EX Special Attack: Nightburn - Dawnrise' },
    {
      key: 'EXSpecialAttackNightburnDawnriseModified',
      category: 'special',
      hits: [[762.3, 69.3]],
      label: 'EX Special Attack: Nightburn - Dawnrise (Modified)',
    },
    {
      key: 'EXSpecialAttackNightburnEternalDarknessDemise',
      category: 'special',
      hits: [[961.5, 87.5]],
      label: 'EX Special Attack: Nightburn - Eternal Darkness\'s Demise',
    },
    { key: 'SpecialAttackKindledLight', category: 'special', hits: [[55.6, 5.1]], label: 'Special Attack: Kindled Light' },
    {
      key: 'EXSpecialAttackKindledLightFadingDarkness',
      category: 'special',
      hits: [[691.1, 62.9]],
      label: 'EX Special Attack: Kindled Light - Fading Darkness',
    },
    {
      key: 'EXSpecialAttackKindledLightFadingDarknessModified',
      category: 'special',
      hits: [[711.6, 64.7]],
      label: 'EX Special Attack: Kindled Light - Fading Darkness (Modified)',
    },
    {
      key: 'EXSpecialAttackKindledLightTorchOfEternalDay',
      category: 'special',
      hits: [[841.5, 76.5]],
      label: 'EX Special Attack: Kindled Light - Torch of Eternal Day',
    },
    { key: 'ChainAttackADreamForAll', category: 'chain', hits: [[895.5, 81.5]], label: 'Chain Attack: "A Dream for All"' },
    { key: 'ChainAttackInTheNameOfSunbringer', category: 'chain', hits: [[895.5, 81.5]], label: 'Chain Attack: "In the Name of Sunbringer"' },
    { key: 'UltimateFaceTheRoadAheadTogether', category: 'chain', hits: [[1417.4, 128.9]], label: 'Ultimate: "Face the Road Ahead, Together"' },
    { key: 'UltimateThisWishShallReshapeTheWorld', category: 'chain', hits: [[1153.7, 104.9]], label: 'Ultimate: "This Wish, Shall Reshape the World"' },
    { key: 'QuickAssistFearlessAid', category: 'assist', hits: [[98.8, 9]], label: 'Quick Assist: Fearless Aid' },
    { key: 'QuickAssistBladesPath', category: 'assist', hits: [[86.3, 7.9]], label: 'Quick Assist: Blade\'s Path' },
    { key: 'AssistFollowUpUnfalteringZeal', category: 'assist', hits: [[527.6, 48]], label: 'Assist Follow-Up: Unfaltering Zeal' },
    { key: 'AssistFollowUpUnwaveringDevotion', category: 'assist', hits: [[482, 43.9]], label: 'Assist Follow-Up: Unwavering Devotion' },
    { key: 'CounterAssistBastionOfHope', category: 'assist', hits: [[842.1, 76.6]], label: 'Counter Assist: Bastion of Hope' },
    { key: 'AssistFollowUpLighthouseInTheSky', category: 'assist', hits: [[169, 15.4]], label: 'Assist Follow-Up: Lighthouse in the Sky' },
  ],
}
export const SCREENSHOT_SKILL_KEYS: Record<string, string[]> = Object.fromEntries(
  Object.entries(SCREENSHOT_SKILLS).map(([agentId, entries]) => [agentId, entries.map((skill) => skill.key)]),
)

// Default rotations for agents whose skills don't follow the usual pattern, as hit keys
const DEFAULT_COUNTS: Record<string, Record<string, number>> = {
  // Kafka, Sigrid, Cissia and Starlight Billy: skill counts after ZztIsolation/zzz_calculator's default targets (MIT); Kafka's Chain
  // Attack and Ultimate, Cissia's Basic Attacks and Promeia are our own estimates
  // Kafka: one Hunter's Overture of three Recitatives into Discordant Echo, then a Chain Attack and the Ultimate
  '1651': {
    'SpecialAttackNocturneHuntDelirium:0': 1,
    'EXSpecialAttackNocturneHuntRecitative:0': 2,
    'EXSpecialAttackNocturneHuntRecitative:1': 1,
    'BasicAttackDiscordantEcho:0': 1,
    'ChainAttackMoonlightConcerto:0': 1,
    'UltimateRequiemForYesterday:0': 1,
    'anomaly:surge:recitative': 3,
    'anomaly:polarity:echo': 1,
    'anomaly:polarity:ultimate': 1,
  },
  // Sigrid: two full Converging Spear strings and one more 3rd stage
  '1591': {
    'BasicAttackConvergingSpear1stStage:0': 2,
    'BasicAttackConvergingSpear2ndStage:0': 2,
    'BasicAttackConvergingSpear3rdStage:0': 3,
    'EXSpecialAttackShatteredJade:0': 2,
    'ChainAttackEncroachingIce:0': 2,
    'UltimateFrozenHeavens:0': 1,
  },
  // Cissia: 12 Corrode Bones from the Venom of two Venomous Bites (3 extra strikes), a Tongue Flick string, a Chain and an Ultimate.
  // A bite is 3 of its first hit and 1 of its second in the game's own formula (zzz_calculator's source data), an extra strike 1 of the first
  '1521': {
    'BasicAttackTongueFlick:0': 1,
    'BasicAttackTongueFlick:1': 1,
    'BasicAttackTongueFlick:2': 1,
    'BasicAttackTongueFlick:3': 1,
    'BasicAttackSerpentsKiss:0': 2,
    'CorrodeBone:0': 12,
    'EXSpecialAttackVenomousBite:0': 2 * 3 + 3,
    'EXSpecialAttackVenomousBite:1': 2,
    'ChainAttackGangOperation:0': 1,
    'UltimateOphidiophobia:0': 1,
  },
  // Promeia: the two Trials by Cold she enters with, on an enemy with an anomaly on it
  '1541': {
    'EXSpecialAttackExecutionGlacialDeath:0': 1,
    'SpecialAttackExecutionLayeredFrost:0': 1,
    'SpecialAttackExecutionLayeredFrost:1': 1,
    'EXSpecialAttackExecutionMercilessJudgment:0': 2,
    'ChainAttackHangingJudgment:0': 1,
    'UltimateGlaciatingImpalement:0': 1,
    'anomaly:shatter': 1,
    'anomaly:abloom:trial': 2,
    'anomaly:abloom:chain': 1,
    'anomaly:abloom:ultimate': 1,
  },
  // Starlight Billy: Full-Throttle Starlight before and during the stun
  '1531': {
    'BasicAttackFullThrottleStarlight:0': 2,
    'SpecialAttackDriveSuppression:0': 1,
    'EXSpecialAttackCoolWheelie:0': 1,
    'EXSpecialAttackRockingFootwork:0': 1,
    'ChainAttackKnightsSwagger:0': 2,
    'UltimateStarlightKnightFlyingKick:0': 1,
  },
  // Sunbringer: one Wishfire loop. Both Basic Attack strings, Gathering Blades (120 Wishfire = 3 Gash, so 3 Maim), its
  // Chain Teeth and Flag Order EX Specials, both Modified EX Specials, a Chain Attack and both Ultimates
  '1601': {
    'BasicAttackThornbreak:0': 1,
    'BasicAttackThornbreak:1': 1,
    'BasicAttackThornbreak:2': 1,
    'BasicAttackThornbreak:3': 1,
    'BasicAttackFlagbearer:0': 1,
    'BasicAttackFlagbearer:1': 1,
    'BasicAttackFlagbearer:2': 1,
    'BasicAttackFlagbearer:3': 1,
    'BasicAttackFlagbearerGatheringBlades:0': 1,
    'Maim:0': 3,
    'EXSpecialAttackNightburnDawnriseModified:0': 1,
    'EXSpecialAttackKindledLightFadingDarknessModified:0': 1,
    'EXSpecialAttackNightburnEternalDarknessDemise:0': 1,
    'EXSpecialAttackKindledLightTorchOfEternalDay:0': 1,
    'ChainAttackInTheNameOfSunbringer:0': 1,
    'UltimateFaceTheRoadAheadTogether:0': 1,
    'UltimateThisWishShallReshapeTheWorld:0': 1,
  },
}
const EXTRA_KEYS = new Set(Object.values(EXTRA_SKILLS).flat().map((skill) => skill.key))

// "EXSpecialAttackHisetsu" -> "EX Special Attack Hisetsu"
function readable(key: string): string {
  return key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
}

// Names for hits that land a set number of times each use, where the skill's numbers alone would mislead (the game's own formulas)
const HIT_LABELS: Record<string, Record<string, string>> = {
  '1521': {
    'EXSpecialAttackVenomousBite:0': 'EX Special Attack Venomous Bite (3 each time, 1 for each extra strike)',
    'EXSpecialAttackVenomousBite:1': 'EX Special Attack Venomous Bite, last hit (1 each time)',
  },
}

// Every damaging hit of an agent's skills, in the game's order
export function agentHits(agentId: string): SkillHit[] {
  return [...(AGENT_SKILLS[agentId]?.skills ?? []), ...(SCREENSHOT_SKILLS[agentId] ?? []), ...(EXTRA_SKILLS[agentId] ?? [])].flatMap((skill) =>
    skill.hits.map(([base, growth], index) => ({
      skill: skill.key,
      category: skill.category,
      kind: skill.kind ?? hitKind(skill.key, skill.category),
      aftershock: AFTERSHOCK_HITS[agentId]?.includes(`${skill.key}:${index}`) ?? false,
      index,
      label: HIT_LABELS[agentId]?.[`${skill.key}:${index}`] ?? skill.label
        ?? (skill.hits.length > 1 ? `${readable(skill.key)} ${index + 1}` : readable(skill.key)),
      base,
      growth,
      ...(skill.byCore ? { byCore: skill.byCore } : {}),
    }))
  )
}

export function hitKey(hit: { skill: string, index: number }): string {
  return `${hit.skill}:${hit.index}`
}

// A skill's multiplier at a skill level (1-16; 12 is the most without Mindscape 3 or 5)
export function hitMultiplier(hit: SkillHit, skillLevel: number, core = TOP_SKILL_LEVELS.core): number {
  return hit.byCore ? hit.byCore[core] : hit.base + hit.growth * (skillLevel - 1)
}

// The same at the rotation's levels
export function hitMultiplierIn(hit: SkillHit, rotation: Pick<Rotation, 'skillLevel' | 'levels'>): number {
  return hitMultiplier(hit, skillLevelOf(rotation, hit.category), coreOf(rotation))
}

export type Rotation = {
  // How many times each hit lands, by hitKey, and each anomaly by its AnomalyHit key
  counts: Record<string, number>,
  // One level for every skill, from before each had its own: anything but 12 was picked by hand and still counts
  skillLevel: number,
  // Levels picked by hand, by skill. The rest are the agent's own: optimizer/damageSetup.ts fills them in (rotationAtLevels)
  levels?: Partial<SkillLevels>,
  // How many of them land while the enemy is stunned, by the same keys (at most the count); none when missing. Without effect
  // while the Enemy card has it stunned for the whole rotation
  stunned?: Record<string, number>,
  // Seconds of the anomaly that had passed when Disorder ends it (0: right away, the most damage)
  disorderAfter?: number,
  // Only this line, for the damage breakdown (singleLineRotation): keeps the squad's hits (TeamHit) out of the other lines
  only?: string,
}

// How many of a line's hits land on a stunned enemy
export function stunnedCount(rotation: Pick<Rotation, 'counts' | 'stunned'>, key: string): number {
  return Math.min(rotation.counts[key] ?? 0, rotation.stunned?.[key] ?? 0)
}

// The rotation in two: the hits on a stunned enemy and the rest
export function splitStunned(rotation: Rotation): { rest: Rotation, stunned: Rotation, any: boolean } {
  const { stunned: _, ...shared } = rotation
  const rest: Record<string, number> = {}
  const stunned: Record<string, number> = {}
  for (const [key, count] of Object.entries(rotation.counts)) {
    const hits = stunnedCount(rotation, key)
    if (hits > 0) stunned[key] = hits
    if (count > hits) rest[key] = count - hits
  }
  return { rest: { ...shared, counts: rest }, stunned: { ...shared, counts: stunned }, any: Object.keys(stunned).length > 0 }
}

// A starting point for Rotation.stunned: every Chain Attack and Ultimate, since a stun is what sets off Chain Attacks and
// Ultimates are usually kept for it
export function usualStunnedHits(agentId: string, counts: Rotation['counts']): Record<string, number> {
  return Object.fromEntries(
    agentHits(agentId).filter((hit) => (hit.kind === 'chain' || hit.kind === 'ult') && counts[hitKey(hit)] > 0).map((
      hit,
    ) => [hitKey(hit), counts[hitKey(hit)]]),
  )
}

export const DEFAULT_SKILL_LEVEL = 12

export function skillLevelOf(rotation: Pick<Rotation, 'skillLevel' | 'levels'>, category: string): number {
  return rotation.levels?.[category as SkillCategory] ?? rotation.skillLevel
}

export function coreOf(rotation: Pick<Rotation, 'levels'>): number {
  return rotation.levels?.core ?? TOP_SKILL_LEVELS.core
}

// The rotation with every level filled in: those picked by hand, the agent's own (data/skillLevels.ts) otherwise
export function rotationAtLevels(rotation: Rotation, own: SkillLevels): Rotation {
  const picked = rotation.skillLevel === DEFAULT_SKILL_LEVEL
    ? {}
    : Object.fromEntries(SKILL_CATEGORIES.map((category) => [category, rotation.skillLevel]))
  return { ...rotation, levels: { ...own, ...picked, ...rotation.levels } }
}

// A starting point: the agent's own, else every hit of the Ultimate, Chain Attack and EX Special once
// With a Wind squadmate the agent's Disorders are Vortexes of their own attribute instead (Phoenix with Velina)
export function defaultRotation(agentId: string, element?: string, squadElements: string[] = []): Rotation {
  const rotation = agentRotation(agentId)
  const { 'anomaly:disorder': disorders, ...counts } = rotation.counts
  if (!disorders || !element || element === 'Wind' || !squadElements.includes('Wind')) return rotation
  const vortex = `anomaly:vortex:${element}`
  return { ...rotation, counts: { ...counts, [vortex]: (counts[vortex] ?? 0) + disorders } }
}

// Whether the default rotation is written for this agent (else every EX Special and Chain line once)
export const hasOwnRotation = (agentId: string): boolean => agentId in DEFAULT_COUNTS || agentId in DEFAULT_ROTATIONS

function agentRotation(agentId: string): Rotation {
  const preset = DEFAULT_COUNTS[agentId]
  if (preset) return { counts: { ...preset }, skillLevel: DEFAULT_SKILL_LEVEL }
  const counts: Record<string, number> = {}
  const own = DEFAULT_ROTATIONS[agentId]
  if (own) {
    for (const hit of agentHits(agentId)) {
      const count = own[hitKey(hit)] ?? own[hit.skill]
      if (count) counts[hitKey(hit)] = count
    }
    for (const [key, count] of Object.entries(own)) if (key.startsWith('anomaly:')) counts[key] = count
    return { counts, skillLevel: DEFAULT_SKILL_LEVEL }
  }
  for (const hit of agentHits(agentId)) {
    if ((hit.category === 'chain' || hit.skill.startsWith('EXSpecial')) && !EXTRA_KEYS.has(hit.skill)) counts[hitKey(hit)] = 1
  }
  return { counts, skillLevel: DEFAULT_SKILL_LEVEL }
}

// DMG Bonus by kind of hit; 'aftershock' goes on top of the hit's own kind
export type KindBonus = Partial<Record<HitKind | 'aftershock', number>>

// Values for some hits only, keyed by hit kind ('ult'), skill key ('DashAttackArcticAmbush') or hit key
// ('BasicAttackFullFirepower:2'); a hit gets the sum of the three
export type HitScoped = Record<string, number>

export function scopedValue(values: HitScoped, hit: SkillHit): number {
  return (values[hit.kind] ?? 0) + (values[hit.skill] ?? 0) + (values[hitKey(hit)] ?? 0)
}

// A hit's multiplier times its scale (GO mv_mult_: Hugo's Totalize, Ellen's Mindscape 6), 1 when it has none
// add: points on its multiplier (Cissia's Corrode Bone, Sigrid's Mindscape 6), scaled too
function scaledMultiplier(hit: SkillHit, rotation: Rotation, scale: HitScoped, add: HitScoped): number {
  return (hitMultiplierIn(hit, rotation) + scopedValue(add, hit)) * (scopedValue(scale, hit) || 1)
}

// The hits' scales with the squad's final DMG by kind of hit (percent, a multiplier of its own), by hit key
export function withFinalDmg(agentId: string, scale: HitScoped, final: HitScoped): HitScoped {
  if (!Object.values(final).some(Boolean)) return scale
  return Object.fromEntries(agentHits(agentId).map((hit) => [hitKey(hit), (scopedValue(scale, hit) || 1) * (1 + scopedValue(final, hit) / 100)]))
}

// Sum of count x percent of HP over the rotation, for DamageSetup.flatHp
export function rotationFlatHp(agentId: string, rotation: Rotation, flatHp: HitScoped): number {
  return agentHits(agentId).reduce((sum, hit) => sum + (rotation.counts[hitKey(hit)] ?? 0) * scopedValue(flatHp, hit), 0)
}

type HitFilter = (hit: SkillHit) => boolean

// Sum of count x hit multiplier x the hit's extra DMG Bonus (kind and skill or hit key bonuses, in percent), for DamageSetup
export function rotationBonusMultiplier(
  agentId: string,
  rotation: Rotation,
  kindBonus: KindBonus,
  skillBonus: Record<string, number>,
  only: HitFilter = () => true,
  scale: HitScoped = {},
  add: HitScoped = {},
): number {
  return agentHits(agentId).filter(only).reduce((sum, hit) => {
    const bonus = (kindBonus[hit.kind] ?? 0) + (hit.aftershock ? kindBonus.aftershock ?? 0 : 0) + (skillBonus[hit.skill] ?? 0)
      + (skillBonus[hitKey(hit)] ?? 0)
    return sum + (rotation.counts[hitKey(hit)] ?? 0) * scaledMultiplier(hit, rotation, scale, add) * bonus / 100
  }, 0)
}

export function rotationMultiplier(agentId: string, rotation: Rotation, only: HitFilter = () => true, scale: HitScoped = {}, add: HitScoped = {}): number {
  return agentHits(agentId).filter(only).reduce(
    (sum, hit) => sum + (rotation.counts[hitKey(hit)] ?? 0) * scaledMultiplier(hit, rotation, scale, add),
    0,
  )
}

// The rotation's skill hits for DamageSetup; Aftershock hits get their own group when a kit gives them CRIT DMG or DEF
// ignore of their own, and so do hits with DEF ignore, CRIT DMG or CRIT Rate of their own (HitScoped)
export function rotationSkills(
  agentId: string,
  rotation: Rotation,
  kindBonus: KindBonus,
  skillBonus: Record<string, number>,
  // critDmg: from the squad (Soldier 0 - Anby), so these hits don't need a group of their own for it
  aftershock: { critDmgFromCritDmg: number, defIgnore: number, critDmg?: number } = { critDmgFromCritDmg: 0, defIgnore: 0 },
  // DEF ignore (Ye Shunguang's Mindscape 2), CRIT DMG (Pyrois' Mirage) and CRIT Rate for some hits only, in percent
  // and RES ignore and multiplier scale (GO mv_mult_) for some hits only
  // penRatio, sheerDmg: PEN Ratio and Sheer DMG Bonus for some hits only; add: points on their multiplier
  scoped: {
    defIgnore?: HitScoped,
    critDmg?: HitScoped,
    critRate?: HitScoped,
    resIgnore?: HitScoped,
    penRatio?: HitScoped,
    sheerDmg?: HitScoped,
    scale?: HitScoped,
    add?: HitScoped,
    // Percent on the multiplier past a CRIT Rate (DamageSetup.critScaleAt)
    critScale?: HitScoped,
    // By skill key
    bonusFromStat?: Record<string, BonusFromStat>,
  } = {},
): Pick<DamageSetup, 'multiplier' | 'bonusMultiplier' | 'aftershock' | 'hitGroups'> {
  const ownAftershock = !!aftershock.critDmgFromCritDmg || !!aftershock.defIgnore
  const inAftershock: HitFilter = (hit) => ownAftershock && hit.aftershock
  // Hits in the Aftershock group keep its values; the rest go by their kind's
  const groupOf = (hit: SkillHit) =>
    inAftershock(hit)
      ? { defIgnore: 0, critDmg: 0, critRate: 0, resIgnore: 0, penRatio: 0, sheerDmg: 0, critScale: 0 }
      : {
        defIgnore: scopedValue(scoped.defIgnore ?? {}, hit),
        critDmg: scopedValue(scoped.critDmg ?? {}, hit) + (hit.aftershock ? aftershock.critDmg ?? 0 : 0),
        critRate: scopedValue(scoped.critRate ?? {}, hit),
        resIgnore: scopedValue(scoped.resIgnore ?? {}, hit),
        penRatio: scopedValue(scoped.penRatio ?? {}, hit),
        sheerDmg: scopedValue(scoped.sheerDmg ?? {}, hit),
        critScale: scopedValue(scoped.critScale ?? {}, hit),
      }
  const groupKey = (hit: SkillHit) => {
    const values = Object.values(groupOf(hit))
    const from = scoped.bonusFromStat?.[hit.skill] ? hit.skill : ''
    return from || values.some((value) => value > 0) ? [...values, from].join('|') : ''
  }
  const groupValues = (hit: SkillHit) => {
    const { penRatio, sheerDmg, critScale, ...values } = groupOf(hit)
    const from = scoped.bonusFromStat?.[hit.skill]
    return {
      ...values,
      ...(penRatio ? { penRatio } : {}),
      ...(sheerDmg ? { sheerDmg } : {}),
      ...(critScale ? { critScale } : {}),
      ...(from ? { bonusFromStat: from } : {}),
    }
  }
  const add = scoped.add ?? {}
  const scale = scoped.scale ?? {}
  const groups = [...new Map(agentHits(agentId).filter((hit) => groupKey(hit) !== '').map((hit) => [groupKey(hit), hit])).entries()]
  const plain: HitFilter = (hit) => !inAftershock(hit) && groupKey(hit) === ''
  return {
    multiplier: rotationMultiplier(agentId, rotation, plain, scale, add),
    bonusMultiplier: rotationBonusMultiplier(agentId, rotation, kindBonus, skillBonus, plain, scale, add),
    ...(ownAftershock
      ? {
        aftershock: {
          multiplier: rotationMultiplier(agentId, rotation, inAftershock, scale, add),
          bonusMultiplier: rotationBonusMultiplier(agentId, rotation, kindBonus, skillBonus, inAftershock, scale, add),
          ...aftershock,
        },
      }
      : {}),
    ...(groups.length > 0
      ? {
        hitGroups: groups.map(([key, first]) => {
          const inGroup: HitFilter = (hit) => groupKey(hit) === key
          return {
            multiplier: rotationMultiplier(agentId, rotation, inGroup, scale, add),
            bonusMultiplier: rotationBonusMultiplier(agentId, rotation, kindBonus, skillBonus, inGroup, scale, add),
            ...groupValues(first),
          }
        }),
      }
      : {}),
  }
}

// Additional DMG which isn't in the rotation's counts, from a teammate's kit (Sunna's Cat's Gaze) or the agent's own kit or gear
// (OwnHit): total percent of ATK (or base) over the rotation, with its own CRIT Rate, CRIT DMG and DMG Bonus in percent
export type TeamHit = {
  key: string,
  label: string,
  count: number,
  multiplier: number,
  critRate: number,
  critDmg: number,
  dmgBonus?: number,
  base?: HitBase,
  // The share of it on a stunned enemy (Rotation.stunned), 0 to 1. The squad's hits count as landing on one that isn't
  stunnedShare?: number,
  // Where it's from in the damage breakdown, the squad when it doesn't say
  group?: string,
}

// Additional DMG from the agent's own kit or gear that goes by another stat than their skills
export type OwnHit = {
  key: string,
  label: string,
  group: string,
  // How often it lands: a number, or once for each of these hits in the rotation
  count: number | string[],
  // Percent of the agent's DEF or Anomaly Proficiency, of their ATK by Impact, or of a squadmate's ATK (Attack agents) or Sheer Force
  // (Rupture agents)
  percent: { def: number } | { anomalyProficiency: number } | { byImpact: AtkByImpact } | { attack: number, rupture: number },
  // The kind of attack it counts as, for DMG Bonuses; none when it doesn't say
  kind?: HitKind,
  critRate?: number,
}

// The squad's hits as hit groups for DamageSetup, none for another line's breakdown
// part: only their share on a stunned enemy, or on one that isn't
export function teamHitGroups(hits: TeamHit[], rotation: Rotation, part: 'all' | 'stunned' | 'rest' = 'all'): NonNullable<DamageSetup['hitGroups']> {
  const shareOf = ({ stunnedShare = 0 }: TeamHit) => (part === 'all' ? 1 : part === 'stunned' ? stunnedShare : 1 - stunnedShare)
  return hits
    .filter((hit) => (!rotation.only || rotation.only === hit.key) && shareOf(hit) > 0)
    .map((hit) => ({ ...hit, multiplier: hit.multiplier * shareOf(hit) }))
    .map(({ multiplier, critRate, critDmg, dmgBonus = 0, base }) => ({
      multiplier,
      bonusMultiplier: multiplier * dmgBonus / 100,
      defIgnore: 0,
      critDmg,
      critRate,
      resIgnore: 0,
      ...(base !== undefined ? { base } : {}),
    }))
}

// What a hit's skill category is called, for the Rotation card and the damage breakdown
export const HIT_CATEGORY_LABELS: Record<string, string> = {
  basic: 'Basic Attack',
  dodge: 'Dodge',
  special: 'Special Attack',
  chain: 'Chain Attack & Ultimate',
  assist: 'Assist',
  core: 'Core Skill',
}

// The rotation's counted lines, for the damage breakdown (shared/damageBreakdown.ts)
export function rotationLines(agentId: string, element: string, rotation: Rotation, teamElements: string[] = [], teamHits: TeamHit[] = []): DamageLine[] {
  return [
    ...teamHits.map(({ key, label, count, group = 'Squad' }) => ({ key, label, group, count })),
    ...agentHits(agentId).map((hit) => ({
      key: hitKey(hit),
      label: hit.label,
      group: HIT_CATEGORY_LABELS[hit.category] ?? hit.category,
      count: rotation.counts[hitKey(hit)] ?? 0,
    })),
    ...anomalyHits(agentId, element, teamElements).map((hit) => ({
      key: hit.key,
      label: hit.label,
      group: 'Attribute Anomaly',
      count: rotation.counts[hit.key] ?? 0,
    })),
  ]
}

// The rotation with only one line in it
export function singleLineRotation(rotation: Rotation, line: DamageLine): Rotation {
  return { ...rotation, counts: { [line.key]: line.count }, only: line.key }
}
