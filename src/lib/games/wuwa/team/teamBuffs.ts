import {
  resolveTeammate,
  teammateFourPieces,
  type TeammateOverrides,
} from 'lib/games/shared/teammateOverrides'
import { resolveWuwaCombat } from 'lib/games/wuwa/damage/combatEffects'
import {
  type AmplifyKind,
  characterHits,
  defaultRotation,
  isCoordinatedAttack,
} from 'lib/games/wuwa/damage/damage'
import { SEQUENCE_TEAM_BUFFS } from 'lib/games/wuwa/damage/sequences'
import {
  NOT_TRIGGERED,
  teamSetUntriggered,
  teamWeaponUntriggered,
} from 'lib/games/wuwa/damage/setTriggers'
import { CHARACTER_INFO } from 'lib/games/wuwa/data/characters'
import {
  characterName,
  SONATA_SETS,
} from 'lib/games/wuwa/data/gameData'
import { playedForOthers } from 'lib/games/wuwa/data/statPriorities'
import { ENTERS_AFTER } from 'lib/games/wuwa/data/teams'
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
import { echoTeamBuffs } from 'lib/games/wuwa/team/echoBuffs'
import { STATUS_TEAM_BUFFS } from 'lib/games/wuwa/team/statusBuffs'
import { WEAPON_TEAM_BUFFS } from 'lib/games/wuwa/team/weaponBuffs'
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
  // The weapon it comes from
  weaponId?: string,
  // The main echo it comes from
  echoId?: string,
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

function defaultSetting(
  buff: WuwaTeamBuff,
  untriggered: boolean,
  receiverId: string,
  { charId: giverId, sequence }: CharacterState,
  team: string[],
  sequences: Record<string, number>,
): WuwaBuffSetting {
  const off = typeof buff.offByDefault === 'function' ? buff.offByDefault(receiverId, giverId, team, sequence) : buff.offByDefault
  if (off || untriggered) return buff.toggle?.kind === 'stacks' ? 0 : false
  if (buff.toggle?.kind !== 'stacks') return true
  return buff.startWith?.([...new Set([receiverId, ...team])].filter((id) => id !== giverId), giverId, sequence, sequences) ?? buff.toggle.start
    ?? buff.toggle.max
}

// The sets these echoes complete (5 different ones, or 3 / 1 for the smaller sets), those with team buffs first
export function fullSetsOf(worn: Echo[]): string[] {
  return [...setPieceCounts(worn)]
    .filter(([setId, count]) => count >= (SONATA_SETS[setId]?.fullPieces ?? 5))
    .map(([setId]) => setId)
    .sort((a, b) => Number(b in SET_TEAM_BUFFS) - Number(a in SET_TEAM_BUFFS))
}

// The part of a Resonator's default rotation each kind of hit makes up, by multipliers alone
const kindShares = new Map<string, Partial<Record<string, number>>>()
function kindShare(charId: string, kind: string): number {
  let shares = kindShares.get(charId)
  if (!shares) {
    const sums: Record<string, number> = {}
    let total = 0
    const { counts } = defaultRotation(charId)
    for (const hit of characterHits(charId)) {
      for (const [type, , values] of hit.terms) {
        const points = (counts[hit.key] ?? 0) * (values[values.length - 1] ?? 0)
        total += points
        sums[type] = (sums[type] ?? 0) + points
        if (isCoordinatedAttack(hit)) sums.coordinated = (sums.coordinated ?? 0) + points
      }
    }
    shares = Object.fromEntries(Object.entries(sums).map(([type, points]) => [type, points / Math.max(1, total)]))
    kindShares.set(charId, shares)
  }
  return shares[kind] ?? 0
}

// Roughly how much damage a buff is worth, to tell which of two Outros helps more: DMG Amplified in full, one kind's by its
// part of the rotation, the rest by what they add to on an ordinary build
function roughWorth({ buff, value }: WuwaAppliedBuff, charId: string): number {
  if (buff.stat === 'amplify:all') return value
  if (buff.stat.startsWith('amplify:')) return value * kindShare(charId, buff.stat.slice('amplify:'.length))
  return value * (buff.stat === 'critDmg' ? 0.3 : 0.5)
}

// A Resonator played for a main DPS comes in before them: the main DPS leaves last and hands their Outro to whoever opens the
// next rotation, usually the healer. So it doesn't count for them, unless the user switches it on by hand or they are the one
// who opens (data/teams.ts ENTERS_AFTER)
function withoutMainDpsOutro(applied: WuwaAppliedBuff[], settings: Record<string, WuwaBuffSetting>, charId: string) {
  if (!playedForOthers(charId)) return
  const before = applied.find((entry) => entry.giver.charId === ENTERS_AFTER[charId])?.giver.charId
  for (const entry of applied) {
    if (!entry.buff.incoming || !entry.counted || settings[entry.key]) continue
    const helps = before ? entry.giver.charId === before : playedForOthers(entry.giver.charId)
    if (helps) continue
    const setting = entry.buff.toggle?.kind === 'stacks' ? 0 : false
    Object.assign(entry, {
      setting,
      value: 0,
      counted: false,
      reason: before
        ? `Comes in after ${characterName(before)}. Switch on to change`
        : 'The main DPS leaves last, for whoever opens the next rotation. Switch on to change',
    })
  }
}

// "The incoming Resonator" is whoever comes in right after the giver, so with two teammates only the one who leaves last
// reaches this Resonator. That is the one whose buffs help more, unless the user switches the other's on by hand
function onlyLastOutro(applied: WuwaAppliedBuff[], settings: Record<string, WuwaBuffSetting>, charId: string) {
  withoutMainDpsOutro(applied, settings, charId)
  const entries = applied.filter((entry) => entry.buff.incoming && entry.counted)
  const givers = [...new Set(entries.map((entry) => entry.giver.charId))]
  if (givers.length < 2) return
  const of = (id: string) => entries.filter((entry) => entry.giver.charId === id)
  const picked = givers.filter((id) => of(id).some((entry) => settings[entry.key]))
  const worth = (id: string) => of(id).reduce((sum, entry) => sum + roughWorth(entry, charId), 0)
  const last = picked.length > 0 ? picked : [givers.reduce((best, id) => (worth(id) > worth(best) ? id : best))]
  const names = last.map(characterName).join(' and ')
  for (const entry of entries) {
    if (last.includes(entry.giver.charId)) continue
    const setting = entry.buff.toggle?.kind === 'stacks' ? 0 : false
    Object.assign(entry, { setting, value: 0, counted: false, reason: `Only the last to leave helps: ${names}. Switch on to change` })
  }
}

// A teammate's echoes as the full set picked for them on their card, so the set's own stats (2 pieces' Energy Regen) count in
// what they give and the replaced set's don't. Only the sets change, not main stats or substats
export function wearingSet(worn: Echo[], setId: string | undefined): Echo[] {
  const set = setId === undefined ? undefined : SONATA_SETS[setId]
  if (!setId || !set) return worn
  const needed = set.fullPieces ?? 5
  const wears = (echo: Echo) => echo.setId === setId
  const changed = new Set<string>()
  let count = setPieceCounts(worn).get(setId) ?? 0
  const names = new Set(worn.filter(wears).map((echo) => echo.defId))
  for (const echo of worn) {
    if (count >= needed) break
    if (wears(echo) || names.has(echo.defId)) continue
    names.add(echo.defId)
    changed.add(echo.id)
    count++
  }
  return changed.size === 0 ? worn : worn.map((echo) => (changed.has(echo.id) ? { ...echo, setId } : echo))
}

// A Resonator's stats as their team buffs read them: the overview screen's (Energy Regen 250 = 250%), plus the Energy Regen
// their own kit adds in combat (Shorekeeper's Self Gravitation, Mornye's Blueprint)
export function giverStatsOf(giver: CharacterState, worn: Echo[]): ReturnType<typeof toDisplayStats> {
  return withCombatEnergy(giver, toDisplayStats(computeWuwaStats(giver, worn).stats))
}

export function withCombatEnergy<T extends { energyRegen: number }>(giver: CharacterState, stats: T): T {
  return { ...stats, energyRegen: stats.energyRegen + (resolveWuwaCombat(giver.charId, giver.sequence, {}).bonus.energyRegen ?? 0) }
}

export function wuwaTeamBuffsFor(
  receiver: CharacterState,
  setup: WuwaTeamSetup,
  data: { characters: CharacterState[], echoes: Echo[] },
): WuwaTeamResult {
  const echoById = new Map(data.echoes.map((e) => [e.id, e]))
  const receiverElement = CHARACTER_INFO[receiver.charId]?.element
  const applied: WuwaAppliedBuff[] = []
  const sequences: Record<string, number> = { [receiver.charId]: receiver.sequence }
  for (const { charId, sequence } of data.characters) {
    if (charId !== receiver.charId && setup.teammates.includes(charId)) sequences[charId] = setup.overrides?.[charId]?.rank ?? sequence
  }
  for (const id of setup.teammates.filter((t) => t !== receiver.charId).slice(0, 2)) {
    const saved = data.characters.find((c) => c.charId === id)
    if (!saved) continue
    const shown = resolveTeammate({ rank: saved.sequence, weaponId: saved.weaponId, refinement: saved.refinement }, setup.overrides?.[id])
    const giver: CharacterState = { ...saved, sequence: shown.rank, weaponId: shown.weaponId, refinement: shown.refinement }
    const worn = giver.echoIds.flatMap((echoId) => (echoId ? echoById.get(echoId) ?? [] : []))
    const giverStats = giverStatsOf(giver, wearingSet(worn, setup.overrides?.[id]?.fourPiece))
    const setBuffs = teammateFourPieces(fullSetsOf(worn), setup.overrides?.[id])
      .flatMap((setId) => (SET_TEAM_BUFFS[setId] ?? []).map((buff) => ({ buff, setId })))
    const own = [...(RESONATOR_BUFFS[id] ?? []), ...(OUTRO_BUFFS[id] ?? []), ...(STATUS_TEAM_BUFFS[id] ?? []), ...(SEQUENCE_TEAM_BUFFS[id] ?? [])].map((
      buff,
    ) => ({ buff }))
    const { weaponId = '' } = giver
    const weaponBuffs = (WEAPON_TEAM_BUFFS[weaponId] ?? []).map((buff) => ({ buff, weaponId }))
    // The first slot is the main echo
    const echoId = worn[0]?.id === giver.echoIds[0] ? worn[0]?.defId : undefined
    const echoBuffs = echoTeamBuffs(echoId).map((buff) => ({ buff, echoId }))
    type Candidate = { buff: WuwaTeamBuff, setId?: string, weaponId?: string, echoId?: string }
    for (const { buff, setId, weaponId, echoId } of [...own, ...weaponBuffs, ...setBuffs, ...echoBuffs] as Candidate[]) {
      if (buff.onlyFor && !buff.onlyFor(receiver.charId)) continue
      const key = settingKey(buff, id)
      // A set or weapon whose effect this teammate's kit can't trigger starts off (damage/setTriggers.ts)
      const team = [receiver.charId, ...setup.teammates]
      const untriggered = (setId !== undefined && teamSetUntriggered(buff.id, id, team))
        || (weaponId !== undefined && teamWeaponUntriggered(weaponId, id, team))
      const setting = setup.settings[key] ?? defaultSetting(buff, untriggered, receiver.charId, giver, setup.teammates, sequences)
      const base = { buff, setId, weaponId, echoId, key, sourceName: characterName(id), giver, setting }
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
  onlyLastOutro(applied, setup.settings, receiver.charId)
  // Two teammates in the same set, or with the same weapon or main echo, give its effect once, the larger one
  for (const entry of applied) {
    if ((!entry.setId && !entry.weaponId && !entry.echoId) || !entry.counted) continue
    const other = applied.find((a) => a !== entry && a.counted && a.buff.id === entry.buff.id && a.value >= entry.value)
    if (other) {
      Object.assign(entry, {
        value: 0,
        counted: false,
        reason: `Same ${entry.weaponId ? 'weapon' : entry.echoId ? 'echo' : 'set'} effect as ${other.sourceName}'s`,
      })
    }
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
