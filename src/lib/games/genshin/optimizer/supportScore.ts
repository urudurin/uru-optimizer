import { moonsignLevel } from 'lib/games/genshin/damage/damage'
import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import {
  energyRechargeNeed,
  type PartyMember,
  partyWeapons,
} from 'lib/games/genshin/damage/energy'
import stats from 'lib/games/genshin/data/generated/stats.json'
import {
  genshinMetadata,
  ratedAsSupport,
} from 'lib/games/genshin/data/metadata'
import { EQUAL_CIRCLETS } from 'lib/games/genshin/data/recommendations'
import { SUPPORT_AMOUNTS } from 'lib/games/genshin/data/supportAmounts'
import {
  averageRoll,
  maxRoll,
  SUBSTAT_STATS,
} from 'lib/games/genshin/goodKeys'
import {
  GENSHIN_SCORE_PARAMS,
  genshinBenchmarkVariants,
} from 'lib/games/genshin/optimizer/analysis'
import {
  type GenshinDamageSettings,
  genshinScoringDefaults,
} from 'lib/games/genshin/optimizer/damageSetup'
import { hasFavonius } from 'lib/games/genshin/stats/artifactScore'
import {
  computeGenshinStats,
  prepareCharacter,
} from 'lib/games/genshin/stats/computeStats'
import {
  ANY_MEMBER_BUFFS,
  type BuffContext,
  CHARACTER_BUFFS,
  type TeamBuff,
} from 'lib/games/genshin/team/buffs'
import { defaultSetting } from 'lib/games/genshin/team/teamBuffs'
import { WEAPON_BUFFS } from 'lib/games/genshin/team/weaponBuffs'
import {
  type Artifact,
  type Element,
  type GenshinCharacter,
  type GenshinStatKey,
  statLabel,
} from 'lib/games/genshin/types'
import { setsKey } from 'lib/games/shared/benchmarkVariants'
import { currentScoringSettings } from 'lib/games/shared/buildWeights'
import { substatTotals } from 'lib/games/shared/statSimulation'
import {
  amountOf,
  type SupportPart,
  type SupportScore,
  supportScore,
  type SupportScoreInput,
} from 'lib/games/shared/supportScore'

// A Genshin support's score (shared/supportScore.ts): the kit's and weapon's team buffs that grow with their stats, and
// their heal or shield, from the artifacts they wear

type Stats = Partial<Record<GenshinStatKey, number>>

const LUNAR_AND_STELLAR = ['lunarcharged', 'lunarbloom', 'lunarcrystallize', 'stellarconduct', 'stellarswirl'] as const

// The buff on whoever it helps most, in a team that meets its conditions (Nilou only helps Hydro and Dendro teams)
function buffPart(buff: TeamBuff, giver: GenshinCharacter, ownStats: Stats): SupportPart<Stats> {
  const base = prepareCharacter(giver)
  const contextFor = (receiver: GenshinCharacter, moonsign: number): Omit<BuffContext, 'giverStats'> => ({
    giver,
    giverBaseAtk: base?.baseAtk ?? 0,
    giverBaseHp: base?.baseHp ?? 0,
    giverBaseDef: base?.baseDef ?? 0,
    receiver,
    // On, whatever the team: some start off since they need certain teammates
    setting: buff.toggle?.kind === 'switch' ? true : defaultSetting(buff, giver, receiver),
    elements: [giver, receiver, receiver, giver].flatMap((c): Element[] => (c.element ? [c.element] : [])),
    teamMaxElementalMastery: 0,
    hexerei: 2,
    moonsign,
    reactions: [...LUNAR_AND_STELLAR],
  })
  const valueWith = (context: Omit<BuffContext, 'giverStats'>, giverStats: Stats) => {
    const full = { ...context, giverStats, teamMaxElementalMastery: giverStats.elementalMastery ?? 0 }
    const stat = typeof buff.stat === 'function' ? buff.stat(full) : buff.stat
    return !stat ? 0 : buff.value(full)
  }
  let best: { context: Omit<BuffContext, 'giverStats'>, value: number } | undefined
  for (const id of Object.keys(stats.characters)) {
    if (id === giver.id) continue
    const context = contextFor({ ...giver, id, name: id, element: elementOfCharacter(id), constellation: 0 }, Math.max(1, moonsignLevel([giver.id, id])))
    const value = valueWith(context, ownStats)
    if (!best || value > best.value) best = { context, value }
  }
  return { kind: 'buff', label: buff.label, value: (giverStats) => (best ? valueWith(best.context, giverStats) : 0) }
}

function supportParts(giver: GenshinCharacter, ownStats: Stats): SupportPart<Stats>[] {
  const buffs = [...(CHARACTER_BUFFS[giver.id] ?? []), ...(WEAPON_BUFFS[giver.weapon?.id ?? ''] ?? [])]
    // What any member gives a Lunar team isn't why a support is played
    .filter((buff) => !ANY_MEMBER_BUFFS.includes(buff))
  return [
    ...buffs.map((buff) => buffPart(buff, giver, ownStats)),
    ...(SUPPORT_AMOUNTS[giver.id] ?? []).map((amount): SupportPart<Stats> => ({
      kind: amount.kind,
      label: amount.kind === 'heal' ? 'Healing' : 'Shield',
      value: (given) => amountOf(amount, given[amount.stat] ?? 0, given.healingBonus ?? 0),
    })),
  ]
}

// The worn circlet's main stat, when it's as good a choice as the character's others (data/recommendations.ts EQUAL_CIRCLETS)
export function wornEqualCirclet(character: GenshinCharacter, worn: Artifact[]): string | undefined {
  const equal = EQUAL_CIRCLETS[character.id]
  const main = worn.find((artifact) => artifact.slot === 'circlet')?.main.stat
  return equal && main && [...equal.any, ...(hasFavonius(character) ? equal.favonius : [])].includes(main) ? main : undefined
}

// The metadata their support score is judged by: only the worn circlet when it's one of several good ones
export function supportMetadata(character: GenshinCharacter, worn: Artifact[]) {
  const metadata = genshinMetadata(character.id)
  const circlet = wornEqualCirclet(character, worn)
  if (!circlet) return metadata
  const { simulation } = metadata
  return {
    ...metadata,
    parts: { ...metadata.parts, circlet: [circlet] },
    ...(simulation ? { simulation: { ...simulation, parts: { ...simulation.parts, circlet: [circlet] } } } : {}),
  }
}

// The setup that says what energy they need and whether they're off the field
type SupportSettings = Pick<GenshinDamageSettings, 'rotation' | 'teammates' | 'onField'>

// settings: the Characters page's without it. mates: the teammates with the weapons they hold (teamResult.members)
export function genshinSupportScore(
  character: GenshinCharacter,
  worn: Artifact[],
  settings?: SupportSettings,
  mates?: PartyMember[],
): SupportScore | undefined {
  const input = genshinSupportInput(character, worn, settings, mates)
  return input && supportScore(input)
}

// What the score is worked out from, undefined for anyone but a support with full gear
export function genshinSupportInput(
  character: GenshinCharacter,
  worn: Artifact[],
  settings?: SupportSettings,
  mates?: PartyMember[],
): SupportScoreInput<Artifact, Stats> | undefined {
  if (worn.length < 5) return undefined
  const { rotation, teammates, onField } = settings ?? currentScoringSettings(
    'genshin',
    character.id,
    genshinScoringDefaults(character.id, character.constellation),
  )
  if (!ratedAsSupport(character.id, onField)) return undefined
  const need = energyRechargeNeed(character.id, rotation, teammates, onField, partyWeapons(character, mates))
  const statsWith = (artifacts: Artifact[], extra: Record<string, number>): Stats => computeGenshinStats(character, artifacts, extra).stats
  return {
    parts: supportParts(character, statsWith(worn, {})),
    pieces: worn,
    variants: genshinBenchmarkVariants(worn, supportMetadata(character, worn), false),
    params: GENSHIN_SCORE_PARAMS,
    stats: SUBSTAT_STATS,
    roll: (stat, kind) => (kind === 'max' ? maxRoll : averageRoll)(stat as GenshinStatKey),
    actual: substatTotals(worn.flatMap((artifact) => artifact.substats)),
    mainOf: (artifact) => artifact.main.stat,
    setsOf: setsKey,
    statsWith,
    energy: need ? { stat: 'energyRecharge', label: statLabel('energyRecharge'), need, of: (given) => given.energyRecharge ?? 100 } : undefined,
  }
}
