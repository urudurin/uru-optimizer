import type { TeammateOverrides } from 'lib/games/shared/teammateOverrides'
import { AGENTS } from 'lib/games/zzz/data/agents'
import type { AgentData } from 'lib/games/zzz/data/dataTypes'
import { zzzMetadata } from 'lib/games/zzz/data/metadata'
import { SETS } from 'lib/games/zzz/data/sets'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'
import { SET_4PC_BUFFS } from 'lib/games/zzz/team/buffs'
import {
  type Disc,
  type DiscSlot,
  type MainStatSlot,
  ZzzStats,
  type ZzzStatsValues,
} from 'lib/games/zzz/types'
import { sMainValue } from 'lib/games/zzz/ui/discKind'

// The build the DPS score's Default gives each squadmate, whatever the user has, like Genshin's (genshin/team/
// standardTeammates.ts) after HSR's default teams: level 60, Mindscape 0, Core Skill F, the W-Engine below at level 60 R1 and
// six S-rank discs at +15. What a squad names (the user's presets) still wins, as a teammate override.

type StandardBuild = {
  wEngineId: string,
  // Main stats and wanted substats where the agent's metadata only has their specialty's usual ones
  mains?: Partial<Record<MainStatSlot, ZzzStatsValues>>,
  substats?: ZzzStatsValues[],
}

const HP: Pick<StandardBuild, 'mains' | 'substats'> = {
  mains: { 4: ZzzStats.HP_P, 5: ZzzStats.HP_P, 6: ZzzStats.HP_P },
  substats: [ZzzStats.HP_P, ZzzStats.HP],
}
const ATK: Pick<StandardBuild, 'mains' | 'substats'> = {
  mains: { 4: ZzzStats.ATK_P, 5: ZzzStats.ATK_P, 6: ZzzStats.ATK_P },
  substats: [ZzzStats.ATK_P, ZzzStats.ATK],
}

// Their signature W-Engine, or one they're commonly given. Our own picks from general game knowledge, unverified
// (Dec 30 2026). An agent who isn't listed keeps their saved W-Engine
export const STANDARD_BUILDS: Record<string, StandardBuild> = {
  // Anby: Demara Battery Mark II
  '1011': { wEngineId: '13101' },
  // Nicole: The Vault
  '1031': { wEngineId: '13103' },
  // Caesar: Tusks of Fury; her shield grows with Impact
  '1071': { wEngineId: '14107', mains: { 6: ZzzStats.IMPACT } },
  // Miyabi: Hailstorm Shrine
  '1091': { wEngineId: '14109' },
  // Soukaku: Bashful Demon
  '1131': { wEngineId: '13113', ...ATK },
  // Lycaon: The Restrained
  '1141': { wEngineId: '14114' },
  // Lucy: Kaboom the Cannon
  '1151': { wEngineId: '13115', ...ATK },
  // Lighter: Blazing Laurel
  '1161': { wEngineId: '14116' },
  // Burnice: Flamemaker Shaker
  '1171': { wEngineId: '14117' },
  // Rina: Weeping Cradle; she shares her PEN Ratio
  '1211': { wEngineId: '14121', mains: { 5: ZzzStats.PEN_RATIO } },
  // Grace: Fusion Compiler
  '1181': { wEngineId: '14118' },
  // Ellen: Deep Sea Visitor
  '1191': { wEngineId: '14119' },
  // Yanagi: Timeweaver
  '1221': { wEngineId: '14122' },
  // Qingyi: Ice-Jade Teapot
  '1251': { wEngineId: '14125' },
  // Jane: Sharpened Stinger
  '1261': { wEngineId: '14126' },
  // Orphie & Magus: Bellicose Blaze
  '1301': { wEngineId: '14130' },
  // Astra Yao: Elegant Vanity; she shares her ATK
  '1311': { wEngineId: '14131', ...ATK },
  // Evelyn: Heartstring Nocturne
  '1321': { wEngineId: '14132' },
  // Vivian: Flight of Fancy
  '1331': { wEngineId: '14133' },
  // Zhao: Half-Sugar Bunny; her DMG Bonus grows with HP
  '1341': { wEngineId: '14134', ...HP },
  // Trigger: Spectral Gaze
  '1361': { wEngineId: '14136' },
  // Soldier 0 - Anby: Severed Innocence
  '1381': { wEngineId: '14138' },
  // Ju Fufu: Roaring Fur-nace; her CRIT DMG buff grows with ATK
  '1391': { wEngineId: '14139', mains: { 5: ZzzStats.ATK_P, 6: ZzzStats.ATK_P } },
  // Yuzuha: Metanukimorphosis; she shares her ATK, and her anomaly buff grows with Anomaly Mastery
  '1411': { wEngineId: '14141', mains: { 4: ZzzStats.ATK_P, 5: ZzzStats.ATK_P, 6: ZzzStats.ANOMALY_MASTERY }, substats: ATK.substats },
  // Pan Yinhu: Tremor Trigram Vessel; he shares his ATK as Sheer Force
  '1421': { wEngineId: '13142', ...ATK },
  // Ye Shunguang: Cloudcleave Radiance
  '1431': { wEngineId: '14143' },
  // Lucia: Dreamlit Hearth; her Sheer Force buff grows with HP
  '1451': { wEngineId: '14145', ...HP },
  // Seed: Cordis Germina
  '1461': { wEngineId: '14146' },
  // Dialyn: Yesterday Calls
  '1481': { wEngineId: '14148' },
  // Sunna: Thoughtbop
  '1491': { wEngineId: '14149' },
  // Nangong Yu: Neon Fantasies
  '1511': { wEngineId: '14151' },
  // Cissia: Serpentine Seeker
  '1521': { wEngineId: '14152' },
  // Starlight - Billy: Starlight Rider Faceplate
  '1531': { wEngineId: '14153' },
  // Promeia: Frostfall Sickle
  '1541': { wEngineId: '14154' },
  // Velina: Joyau Dore
  '1561': { wEngineId: '14156' },
  // Norma: Chief Sidekick
  '1571': { wEngineId: '14157' },
  // Remielle: Ode of Resurrected Wings; she shares her ATK, and her anomaly buff grows with Anomaly Proficiency
  '1581': {
    wEngineId: '14158',
    mains: { 4: ZzzStats.ANOMALY_PROFICIENCY, 5: ZzzStats.ATK_P, 6: ZzzStats.ATK_P },
    substats: [ZzzStats.ATK_P, ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.ATK],
  },
  // Sunbringer: Dragonfire Mirage
  '1601': { wEngineId: '14160' },
  // Roxy: Crimson Moon Casket
  '1621': { wEngineId: '14162' },
  // Phoenix: Plume of Rebirth; her Sear's CRIT Rate grows with Anomaly Mastery
  '1641': { wEngineId: '14164', mains: { 6: ZzzStats.ANOMALY_MASTERY } },
  // Robin: Iridescent Starsong
  '1661': { wEngineId: '14166' },
}

const SLOTS: DiscSlot[] = [1, 2, 3, 4, 5, 6]
const FIXED_MAIN: Partial<Record<DiscSlot, ZzzStatsValues>> = { 1: ZzzStats.HP, 2: ZzzStats.ATK, 3: ZzzStats.DEF }
// What fills a disc's four substats once the wanted ones are on it
const FILLERS: ZzzStatsValues[] = [ZzzStats.DEF, ZzzStats.PEN, ZzzStats.DEF_P, ZzzStats.HP, ZzzStats.ANOMALY_PROFICIENCY, ZzzStats.HP_P, ZzzStats.ATK]
// Two rolls on each: 48 rolls in all, like the DPS score's benchmark (optimizer/analysis.ts ZZZ_SCORE_PARAMS)
const ROLLS = 2

function standardBuild(saved: ImportedBuild, agent: AgentData, taken: Set<string>): { build: ImportedBuild, discs: Disc[] } {
  const metadata = zzzMetadata(agent)
  const listed = STANDARD_BUILDS[agent.id]
  // Two squadmates in one squad set would waste a buff, so the second wears their next choice. A set that only helps its wearer can
  // be on both
  const options = metadata.simulation?.sets ?? []
  const sets = options.find(([fourPiece]) => !taken.has(fourPiece)) ?? options[0] ?? []
  if (SET_4PC_BUFFS[sets[0]]) taken.add(sets[0])
  const wanted = listed?.substats ?? metadata.preset.substatPriority
  const discs = SLOTS.map((slot, i): Disc => {
    const setId = (i < 4 ? sets[0] : sets[1] ?? sets[0]) ?? ''
    const main = FIXED_MAIN[slot] ?? listed?.mains?.[slot as MainStatSlot] ?? (metadata.parts[slot]?.[0] as ZzzStatsValues | undefined) ?? ZzzStats.ATK_P
    return {
      id: `standard-${agent.id}-${slot}`,
      slot,
      setId,
      setName: SETS[setId]?.name ?? '',
      rarity: 'S',
      level: 15,
      main: { stat: main, value: sMainValue(main, 15) ?? 0 },
      substats: [...new Set([...wanted, ...FILLERS])].filter((stat) => stat !== main).slice(0, 4).map((stat) => ({ stat, rolls: ROLLS })),
      locked: false,
    }
  })
  return {
    build: {
      id: saved.id,
      agentId: agent.id,
      name: saved.name,
      element: agent.element,
      specialty: agent.specialty,
      level: 60,
      mindscapeLevel: 0,
      // A saved W-Engine keeps its own level
      ...(listed
        ? { wEngineId: listed.wEngineId }
        : { wEngineId: saved.wEngineId, wEngineLevel: saved.wEngineLevel, wEngineModification: saved.wEngineModification }),
      wEngineRefinement: 1,
      discIds: Object.fromEntries(discs.map((disc) => [disc.slot, disc.id])),
    },
    discs,
  }
}

type SquadSettings = { teammates: string[], teammateOverrides: TeammateOverrides, standardTeam: boolean }

// The roster with a standard build on every squadmate when the settings ask for one, else as it is
export function withStandardSquad<T extends { builds: ImportedBuild[], discs: Disc[] }>(settings: SquadSettings, roster: T): T {
  const { teammates, teammateOverrides, standardTeam } = settings
  if (!standardTeam || teammates.length === 0) return roster
  const taken = new Set(teammates.flatMap((id) => teammateOverrides[id]?.fourPiece ?? []).filter((setId) => SET_4PC_BUFFS[setId]))
  const standard = new Map<string, ReturnType<typeof standardBuild>>()
  for (const id of teammates) {
    const saved = roster.builds.find((build) => build.agentId === id)
    if (saved && AGENTS[id]) standard.set(id, standardBuild(saved, AGENTS[id], taken))
  }
  return {
    ...roster,
    builds: roster.builds.map((build) => standard.get(build.agentId)?.build ?? build),
    discs: [...roster.discs, ...[...standard.values()].flatMap(({ discs }) => discs)],
  }
}
