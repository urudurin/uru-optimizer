import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import { teamSetUntriggered } from 'lib/games/wuwa/damage/setTriggers'
import {
  setOptionPieces,
  WEAPONS,
} from 'lib/games/wuwa/data/gameData'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import { playedForOthers } from 'lib/games/wuwa/data/statPriorities'
import {
  avgRollPct,
  maxRoll,
} from 'lib/games/wuwa/echoStats'
import { standardSubstats } from 'lib/games/wuwa/stats/echoScore'
import { SET_TEAM_BUFFS } from 'lib/games/wuwa/team/buffs'
import { SUPPORT_MAIN_ECHO } from 'lib/games/wuwa/team/echoBuffs'
import {
  type CharacterState,
  type Cost,
  type Echo,
  MAX_ECHO_LEVEL,
  type StatKey,
} from 'lib/games/wuwa/types'

// The build the DPS score's Default gives each teammate, whatever the user has, like Genshin's (genshin/team/
// standardTeammates.ts) after HSR's default teams: level 90, Sequence 0, the weapon below at level 90 R1, and five +25 echoes
// (4-3-3-1-1) with the substats of our WuWa standard build (stats/echoScore.ts). What a team names (a set, a Sequence, a
// weapon: data/teams.ts or the user's presets) still wins, as a teammate override.

// Their signature, or a weapon they're commonly given. Our own picks from general game knowledge, unverified; the newest
// Resonators' signatures looked up by web search (Dec 30 2026). A teammate who isn't listed keeps their saved weapon
export const STANDARD_WEAPONS: Record<string, string> = {
  'aemeath': 'everbright-polestar',
  'anna': 'nightmares-desire',
  'augusta': 'thunderflare-dominion',
  'brant': 'unflickering-valor',
  'cantarella': 'whispers-of-sirens',
  'cartethyia': 'defiers-thorn',
  'changli': 'blazing-brilliance',
  'chisa': 'kumokiri',
  'ciaccona': 'woodland-aria',
  'denia': 'forged-dwarf-star',
  'hsin': 'blooming-jadehaven',
  'iuno': 'moongazers-sigil',
  'lily': 'lullaby',
  'lucilla': 'freeze-frame',
  'lucy': 'spectral-trigger',
  'lupa': 'wildfire-mark',
  'lynae': 'spectrum-blaster',
  'mornye': 'starfield-calibrator',
  'mortefi': 'static-mist',
  'phoebe': 'luminous-hymn',
  'qingxiao': 'glint-of-clouds',
  'qiuyuan': 'emerald-sentence',
  'rebecca': 'skull-thrasher',
  'roccia': 'tragicomedy',
  'rover-aero': 'bloodpacts-pledge',
  'rover-spectro': 'emerald-of-genesis',
  'sanhua': 'emerald-of-genesis',
  'sigrika': 'solsworn-ciphers',
  'suisui': 'firstlights-herald',
  'suoming': 'unspoken-rue',
  'the-shorekeeper': 'stellar-symphony',
  'yangyang-xuanling': 'azure-oath',
  'yinlin': 'stringmaster',
  'zhezhi': 'rime-draped-sprouts',
  // Main damage dealers' signatures, for the team of who is played with them (Dec 31 2026)
  'camellya': 'red-spring',
  'carlotta': 'last-dance',
  'hiyuki': 'frostburn',
  'jinhsi': 'ages-of-harvest',
  'jiyan': 'verdant-summit',
  'phrolova': 'lethean-elegy',
  'xiangli-yao': 'veritys-handle',
}

const COSTS: Cost[] = [4, 3, 3, 1, 1]

function standardBuild(
  saved: CharacterState,
  taken: Set<string>,
  others: string[],
  setOf: (id: string) => string | undefined,
): { character: CharacterState, echoes: Echo[] } {
  const { charId } = saved
  const { parts, stats, simulation } = wuwaMetadata(charId, undefined, { teammates: others, setOf })
  // Two teammates in one team set would waste its buff, so the second wears their next choice. A set that only helps its wearer can
  // be on both
  const options = simulation?.sets ?? []
  const option = options.find((sets) => !sets.some((setId) => taken.has(setId))) ?? options[0] ?? ['']
  // Not one their kit gets no team buff from: Suisui can wear Song of Feathered Trace next to Xuanling, whose copy is for herself
  const team = [charId, ...others]
  for (const setId of option) if (SET_TEAM_BUFFS[setId]?.some((buff) => !teamSetUntriggered(buff.id, charId, team))) taken.add(setId)
  const sets = setOptionPieces(option, COSTS.length).flatMap((count, i) => Array.from({ length: count }, () => option[i]))
  const substats = standardSubstats(stats)
  const mainEcho = playedForOthers(charId) ? SUPPORT_MAIN_ECHO[option[0]] : undefined
  const echoes = COSTS.map((cost, i): Echo => ({
    // Five different echoes, so the set counts every one
    id: `standard-${charId}-${i}`,
    defId: (i === 0 && mainEcho) || `standard-${i}`,
    cost,
    setId: sets[i] ?? '',
    mainStat: (parts[cost]?.[0] ?? 'atkPct') as StatKey,
    level: MAX_ECHO_LEVEL,
    substats: [...substats[i]].map((stat) => ({ stat, value: maxRoll(stat) * avgRollPct(stat) })),
  }))
  const weaponId = STANDARD_WEAPONS[charId]
  return {
    character: {
      charId,
      level: 90,
      sequence: 0,
      ...(WEAPONS[weaponId] ? { weaponId, weaponLevel: 90 } : { weaponId: saved.weaponId, weaponLevel: saved.weaponLevel }),
      refinement: 1,
      minorFortes: true,
      echoIds: echoes.map((echo) => echo.id),
    },
    echoes,
  }
}

type TeamSettings = { teammates: string[], teammateOverrides: TeammateOverrides, standardTeam: boolean }

// The roster with a standard build on every teammate when the settings ask for one, else as it is. charId: whose team it is
export function withStandardTeam<T extends { characters: CharacterState[], echoes: Echo[] }>(settings: TeamSettings, roster: T, charId?: string): T {
  const { teammates, teammateOverrides, standardTeam } = settings
  if (!standardTeam || teammates.length === 0) return roster
  const taken = new Set(teammates.flatMap((id) => teammateOverrides[id]?.fourPiece ?? []).filter((setId) => SET_TEAM_BUFFS[setId]))
  const builds = new Map<string, ReturnType<typeof standardBuild>>()
  for (const id of teammates) {
    const saved = roster.characters.find((c) => c.charId === id)
    if (saved) {
      builds.set(
        id,
        standardBuild(
          saved,
          taken,
          [...(charId ? [charId] : []), ...teammates].filter((other) => other !== id),
          (other) => teammateOverrides[other]?.fourPiece,
        ),
      )
    }
  }
  return {
    ...roster,
    characters: roster.characters.map((c) => builds.get(c.charId)?.character ?? c),
    echoes: [...roster.echoes, ...[...builds.values()].flatMap((build) => build.echoes)],
  }
}
