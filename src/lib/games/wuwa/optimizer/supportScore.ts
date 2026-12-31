import { setsKey } from 'lib/games/shared/benchmarkVariants'
import { currentScoringSettings } from 'lib/games/shared/damageWeights'
import { substatTotals } from 'lib/games/shared/statSimulation'
import {
  amountOf,
  type SupportPart,
  type SupportScore,
  supportScore,
  type SupportScoreInput,
} from 'lib/games/shared/supportScore'
import { energyRegenNeed } from 'lib/games/wuwa/damage/energy'
import { SEQUENCE_TEAM_BUFFS } from 'lib/games/wuwa/damage/sequences'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { isSupport } from 'lib/games/wuwa/data/statPriorities'
import { SUPPORT_AMOUNTS } from 'lib/games/wuwa/data/supportAmounts'
import {
  avgRollPct,
  maxRoll,
  SUBSTAT_KEYS,
} from 'lib/games/wuwa/echoStats'
import {
  WUWA_SCORE_PARAMS,
  wuwaBenchmarkVariants,
} from 'lib/games/wuwa/optimizer/analysis'
import { wuwaScoringDefaults } from 'lib/games/wuwa/optimizer/damageSetup'
import {
  computeWuwaStats,
  toDisplayStats,
  type WuwaStats,
} from 'lib/games/wuwa/stats/computeStats'
import {
  OUTRO_BUFFS,
  RESONATOR_BUFFS,
} from 'lib/games/wuwa/team/buffs'
import { STATUS_TEAM_BUFFS } from 'lib/games/wuwa/team/statusBuffs'
import { withCombatEnergy } from 'lib/games/wuwa/team/teamBuffs'
import {
  type CharacterState,
  type Echo,
  isFullLoadout,
  statLabel,
  type SubstatKey,
} from 'lib/games/wuwa/types'

// A WuWa support's score (shared/supportScore.ts): the team buffs that grow with their stats (most grow with Energy
// Regen up to a cap) and their heal, from the echoes they wear

function supportParts(giver: CharacterState): SupportPart<WuwaStats>[] {
  const id = giver.charId
  const buffs = [RESONATOR_BUFFS, OUTRO_BUFFS, STATUS_TEAM_BUFFS, SEQUENCE_TEAM_BUFFS]
    .flatMap((table) => table[id] ?? [])
    .filter((buff) => (buff.minSequence ?? 0) <= giver.sequence && !buff.onlyFor)
  const receivers = Object.keys(CHARACTER_INFO).filter((other) => other !== id).map((charId) => ({ ...giver, charId, sequence: 0 }))
  return [
    ...buffs.map((buff): SupportPart<WuwaStats> => {
      // On, whatever the team: some start off without the teammate they need
      const setting = buff.toggle?.kind === 'stacks' ? buff.toggle.start ?? buff.toggle.max : true
      // Whoever it helps: some only reach a few Resonators
      const plenty = { ...toDisplayStats(computeWuwaStats(giver, []).stats), energyRegen: 300 }
      const receiver = receivers.find((r) => buff.value({ giver, giverStats: plenty, receiver: r, setting }) > 0) ?? receivers[0]
      return { kind: 'buff', label: buff.label, value: (stats) => buff.value({ giver, giverStats: withCombatEnergy(giver, stats), receiver, setting }) }
    }),
    ...(SUPPORT_AMOUNTS[id] ?? []).map((amount): SupportPart<WuwaStats> => ({
      kind: amount.kind,
      label: amount.kind === 'heal' ? 'Healing' : 'Shield',
      value: (stats) => amountOf(amount, stats[amount.stat], stats.healingBonus),
    })),
  ]
}

export function wuwaSupportScore(character: CharacterState, worn: Echo[]): SupportScore | undefined {
  const input = wuwaSupportInput(character, worn)
  return input && supportScore(input)
}

// What the score is worked out from, undefined for anyone but a support with full gear
export function wuwaSupportInput(character: CharacterState, worn: Echo[]): SupportScoreInput<Echo, WuwaStats> | undefined {
  if (!isSupport(character.charId) || !isFullLoadout(worn)) return undefined
  const { rotation, teammates } = currentScoringSettings('wuwa', character.charId, wuwaScoringDefaults(character.charId))
  const need = energyRegenNeed(character.charId, rotation, teammates)
  return {
    parts: supportParts(character),
    pieces: worn,
    variants: wuwaBenchmarkVariants(worn, wuwaMetadata(character.charId), false),
    params: WUWA_SCORE_PARAMS,
    stats: SUBSTAT_KEYS,
    roll: (stat, kind) => maxRoll(stat as SubstatKey) * (kind === 'max' ? 1 : avgRollPct(stat as SubstatKey)),
    actual: substatTotals(worn.flatMap((echo) => echo.substats)),
    mainOf: (echo) => echo.mainStat,
    setsOf: setsKey,
    statsWith: (echoes, extra) => computeWuwaStats(character, echoes, extra).stats,
    energy: need ? { stat: 'energyRegen', label: statLabel('energyRegen'), need, of: (stats) => stats.energyRegen } : undefined,
  }
}
