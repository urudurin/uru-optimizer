import {
  resolveTeammate,
  teammateFourPieces,
  type TeammateOverrides,
} from 'lib/games/shared/teammateOverrides'
import type { AmplifyKind } from 'lib/games/wuwa/damage/damage'
import { SEQUENCE_TEAM_BUFFS } from 'lib/games/wuwa/damage/sequences'
import {
  NOT_TRIGGERED,
  teamSetUntriggered,
} from 'lib/games/wuwa/damage/setTriggers'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import {
  characterName,
  SONATA_SETS,
} from 'lib/games/wuwa/data/gameData'
import {
  type Bonus,
  computeWuwaStats,
  setPieceCounts,
  toDisplayStats,
} from 'lib/games/wuwa/stats/computeStats'
import {
  OUTRO_BUFFS,
  RESONATOR_BUFFS,
  SET_TEAM_BUFFS,
  type WuwaBuffSetting,
  type WuwaTeamBuff,
} from 'lib/games/wuwa/team/buffs'
import { STATUS_TEAM_BUFFS } from 'lib/games/wuwa/team/statusBuffs'
import type {
  CharacterState,
  Echo,
} from 'lib/games/wuwa/types'

// What two teammates give one Resonator (team/buffs.ts), from each teammate's own overview screen with the echoes they
// wear in the save. The result is a stat bonus for the calculator and the optimizer (computeWuwaStats' extra stats,
// EchoRequest.teamBonus).

export type WuwaTeamSetup = {
  // Character ids, at most two
  teammates: string[],
  settings: Record<string, WuwaBuffSetting>,
  // Sequence, weapon and full-set changes per teammate (shared/teammateOverrides.ts)
  overrides?: TeammateOverrides,
}

export type WuwaAppliedBuff = {
  buff: WuwaTeamBuff,
  key: string,
  sourceName: string,
  giver: CharacterState,
  setting: WuwaBuffSetting,
  // The Sonata set it comes from
  setId?: string,
  value: number,
  counted: boolean,
  reason?: string,
}

export type WuwaTeamResult = {
  bonus: Bonus,
  // DMG Amplified (for every hit or one kind), DEF ignore and RES shred, in percent, for rotation damage
  amplify: Partial<Record<AmplifyKind, number>>,
  // Echo Skill DMG Bonus, in percent, for rotation damage
  echoDmg: number,
  // Echo Skill Crit DMG, in percent, for rotation damage
  echoCritDmg: number,
  defIgnore: number,
  resShred: number,
  tuneBreakBoost: number,
  // Stats the receiver already gets from a teammate's set, by set: left out of their own full-set bonus for that set
  sharedSets: Record<string, Bonus>,
  applied: WuwaAppliedBuff[],
}

export const NO_WUWA_TEAM: WuwaTeamResult = {
  bonus: {},
  amplify: {},
  echoDmg: 0,
  echoCritDmg: 0,
  defIgnore: 0,
  resShred: 0,
  tuneBreakBoost: 0,
  sharedSets: {},
  applied: [],
}

export function settingKey(buff: WuwaTeamBuff, giverId: string): string {
  return `${giverId}:${buff.id}`
}

const DAMAGE_STATS = ['echoDmg', 'echoCritDmg', 'defIgnore', 'resShred', 'tuneBreakBoost'] as const
const isDamageStat = (stat: string): stat is (typeof DAMAGE_STATS)[number] => (DAMAGE_STATS as readonly string[]).includes(stat)

function defaultSetting(buff: WuwaTeamBuff, untriggered: boolean, receiverId: string, giverId: string, team: string[]): WuwaBuffSetting {
  const off = typeof buff.offByDefault === 'function' ? buff.offByDefault(receiverId, giverId, team) : buff.offByDefault
  if (off || untriggered) return buff.toggle?.kind === 'stacks' ? 0 : false
  if (buff.toggle?.kind !== 'stacks') return true
  return buff.startWith?.([...new Set([receiverId, ...team])].filter((id) => id !== giverId)) ?? buff.toggle.start ?? buff.toggle.max
}

// The sets these echoes complete (5 different ones, or 3 / 1 for the smaller sets), those with team buffs first
export function fullSetsOf(worn: Echo[]): string[] {
  return [...setPieceCounts(worn)]
    .filter(([setId, count]) => count >= (SONATA_SETS[setId]?.fullPieces ?? 5))
    .map(([setId]) => setId)
    .sort((a, b) => Number(b in SET_TEAM_BUFFS) - Number(a in SET_TEAM_BUFFS))
}

export function wuwaTeamBuffsFor(
  receiver: CharacterState,
  setup: WuwaTeamSetup,
  data: { characters: CharacterState[], echoes: Echo[] },
): WuwaTeamResult {
  const echoById = new Map(data.echoes.map((e) => [e.id, e]))
  const receiverElement = CHARACTER_INFO[receiver.charId]?.element
  const applied: WuwaAppliedBuff[] = []
  for (const id of setup.teammates.filter((t) => t !== receiver.charId).slice(0, 2)) {
    const saved = data.characters.find((c) => c.charId === id)
    if (!saved) continue
    const shown = resolveTeammate({ rank: saved.sequence, weaponId: saved.weaponId, refinement: saved.refinement }, setup.overrides?.[id])
    const giver: CharacterState = { ...saved, sequence: shown.rank, weaponId: shown.weaponId, refinement: shown.refinement }
    const worn = giver.echoIds.flatMap((echoId) => (echoId ? echoById.get(echoId) ?? [] : []))
    // As the overview screen shows them (Energy Regen 250 = 250%)
    const giverStats = toDisplayStats(computeWuwaStats(giver, worn).stats)
    const setBuffs = teammateFourPieces(fullSetsOf(worn), setup.overrides?.[id])
      .flatMap((setId) => (SET_TEAM_BUFFS[setId] ?? []).map((buff) => ({ buff, setId })))
    const own = [...(RESONATOR_BUFFS[id] ?? []), ...(OUTRO_BUFFS[id] ?? []), ...(STATUS_TEAM_BUFFS[id] ?? []), ...(SEQUENCE_TEAM_BUFFS[id] ?? [])].map((
      buff,
    ) => ({ buff, setId: undefined }))
    for (const { buff, setId } of [...own, ...setBuffs]) {
      const key = settingKey(buff, id)
      // A set whose effect this teammate's kit can't trigger starts off (damage/setTriggers.ts)
      const untriggered = setId !== undefined && teamSetUntriggered(buff.id, id, [receiver.charId, ...setup.teammates])
      const setting = setup.settings[key] ?? defaultSetting(buff, untriggered, receiver.charId, id, setup.teammates)
      const base = { buff, setId, key, sourceName: characterName(id), giver, setting }
      if ((buff.minSequence ?? 0) > giver.sequence) {
        applied.push({ ...base, value: 0, counted: false, reason: `Needs Sequence ${buff.minSequence}` })
        continue
      }
      const offByKit = untriggered && setup.settings[key] === undefined
      if (setting === false || offByKit) {
        applied.push({ ...base, value: 0, counted: false, reason: offByKit ? NOT_TRIGGERED : 'Turned off' })
        continue
      }
      if (buff.element && buff.element !== receiverElement) {
        applied.push({ ...base, value: 0, counted: false, reason: `Doesn't help a non-${buff.element.replace('Dmg', '')} Resonator` })
        continue
      }
      const value = buff.value({ giver, giverStats, receiver, setting })
      applied.push(value > 0 ? { ...base, value, counted: true } : { ...base, value: 0, counted: false, reason: 'Doesn\'t apply' })
    }
  }
  // Two teammates in the same set give its effect once, the larger one
  for (const entry of applied) {
    if (!entry.setId || !entry.counted) continue
    const other = applied.find((a) => a !== entry && a.counted && a.buff.id === entry.buff.id && a.value >= entry.value)
    if (other) Object.assign(entry, { value: 0, counted: false, reason: `Same set effect as ${other.sourceName}'s` })
  }
  const result: WuwaTeamResult = { ...NO_WUWA_TEAM, bonus: {}, amplify: {}, sharedSets: {}, applied }
  for (const { buff, setId, value, counted } of applied) {
    if (!counted) continue
    const shared = buff.stat === 'elementDmg' ? receiverElement : buff.stat as keyof Bonus
    if (setId && buff.wearerToo && shared) {
      const stats = result.sharedSets[setId] ??= {}
      stats[shared] = (stats[shared] ?? 0) + value
    }
    if (isDamageStat(buff.stat)) result[buff.stat] += value
    else if (buff.stat === 'elementDmg') {
      if (receiverElement) result.bonus[receiverElement] = (result.bonus[receiverElement] ?? 0) + value
    } else if (buff.stat.startsWith('amplify:')) {
      const kind = buff.stat.slice('amplify:'.length) as AmplifyKind
      result.amplify[kind] = (result.amplify[kind] ?? 0) + value
    } else {
      const stat = buff.stat as keyof Bonus
      result.bonus[stat] = (result.bonus[stat] ?? 0) + value
    }
  }
  return result
}
