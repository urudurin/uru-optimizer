import { elementOfCharacter } from 'lib/games/genshin/damage/defaultRotations'
import {
  MAIN_STAT_SLOTS,
  MAX_MAIN_VALUE,
} from 'lib/games/genshin/data/mainStatOptions'
import {
  genshinMetadata,
  type GenshinRole,
  usuallyOnField,
} from 'lib/games/genshin/data/metadata'
import {
  averageRoll,
  nameFromGoodKey,
} from 'lib/games/genshin/goodKeys'
import { kqmsRolls } from 'lib/games/genshin/stats/artifactScore'
import { SET_4PC_BUFFS } from 'lib/games/genshin/team/buffs'
import {
  type Artifact,
  ARTIFACT_SLOTS,
  type GenshinCharacter,
  type GenshinStatKey,
  type GenshinWeapon,
} from 'lib/games/genshin/types'
import {
  NO_SET,
  type TeammateOverrides,
} from 'lib/games/shared/teammateOverrides'

// The build the DPS score's Default gives each teammate, after HSR's default teams (every teammate E0 with their own
// light cone at S1, whatever the user has): level 90, C0, the weapon below at level 90 R1, and KQM Standards artifacts
// (40 average rolls) with their recommended main stats and first recommended 4-piece that isn't a team set a
// teammate already wears. What a team names (a set, a constellation, a weapon: data/recommendations.ts or the user's
// presets) still wins, as a teammate override.

// Their signature, or a weapon they're commonly given. Our own picks from general game knowledge, unverified
// (Dec 30 2026). [GOOD weapon key, rarity]. A teammate who isn't listed keeps their saved weapon
export const STANDARD_WEAPONS: Record<string, [string, number]> = {
  Aino: ['FlameForgedInsight', 4],
  Albedo: ['CinnabarSpindle', 4],
  Alyosha: ['FavoniusLance', 4],
  Anastasya: ['Silverdawn', 5],
  AratakiItto: ['RedhornStonethresher', 5],
  Baizhu: ['JadefallsSplendor', 5],
  Bennett: ['SkywardBlade', 5],
  Chevreuse: ['BlackTassel', 3],
  Citlali: ['StarcallersWatch', 5],
  // For energy
  Collei: ['FavoniusWarbow', 4],
  Columbina: ['NocturnesCurtainCall', 5],
  Danica: ['TorrentsOfSpring', 5],
  Durin: ['AthameArtis', 5],
  Emilie: ['LumidouceElegy', 5],
  Escoffier: ['SymphonistOfScents', 5],
  Faruzan: ['FavoniusWarbow', 4],
  Fischl: ['TheStringless', 4],
  Furina: ['SplendorOfTranquilWaters', 5],
  Gorou: ['FavoniusWarbow', 4],
  Illuga: ['DragonsBane', 4],
  Iansan: ['EngulfingLightning', 5],
  Ineffa: ['FracturedHalo', 5],
  KaedeharaKazuha: ['FreedomSworn', 5],
  KujouSara: ['SkywardHarp', 5],
  KukiShinobu: ['XiphosMoonlight', 4],
  Lauma: ['NightweaversLookingGlass', 5],
  Linnea: ['GoldenFrostboundOath', 5],
  Mavuika: ['AThousandBlazingSuns', 5],
  Nahida: ['AThousandFloatingDreams', 5],
  Nicole: ['AngelosHeptades', 5],
  Odette: ['WhitelakeFrostfeather', 5],
  Ororon: ['FavoniusWarbow', 4],
  Prune: ['FavoniusCodex', 4],
  Qiqi: ['FavoniusSword', 4],
  RaidenShogun: ['EngulfingLightning', 5],
  Rosaria: ['FavoniusLance', 4],
  Sandrone: ['ATeaspoonOfTranscendence', 5],
  SangonomiyaKokomi: ['EverlastingMoonglow', 5],
  Shenhe: ['CalamityQueller', 5],
  Sucrose: ['SacrificialFragments', 4],
  TravelerCryo: ['FavoniusSword', 4],
  Venti: ['ElegyForTheEnd', 5],
  Vodyanitsa: ['HymnOfTheMaelstrom', 5],
  Xiangling: ['TheCatch', 4],
  Xianyun: ['CranesEchoingCall', 5],
  Xilonen: ['PeakPatrolSong', 5],
  Xingqiu: ['SacrificialSword', 4],
  YaeMiko: ['KagurasVerity', 5],
  Yelan: ['AquaSimulacra', 5],
  YunJin: ['FavoniusLance', 4],
  Zhongli: ['FavoniusLance', 4],
  // Main damage dealers, for the team of who is played with them (Dec 31 2026)
  Beidou: ['SerpentSpine', 4],
  Chasca: ['AstralVulturesCrimsonPlumage', 5],
  Clorinde: ['Absolution', 5],
  Diona: ['FavoniusWarbow', 4],
  Eula: ['SongOfBrokenPines', 5],
  Flins: ['BloodsoakedRuins', 5],
  HuTao: ['StaffOfHoma', 5],
  Jean: ['FavoniusSword', 4],
  KamisatoAyaka: ['MistsplitterReforged', 5],
  Keqing: ['MistsplitterReforged', 5],
  Kinich: ['FangOfTheMountainKing', 5],
  Lohen: ['DisasterAndRemorse', 5],
  Mitya: ['StarsealedEdict', 5],
  Mualani: ['SurfsUp', 5],
  Neuvillette: ['TomeOfTheEternalFlow', 5],
  Skirk: ['Azurelight', 5],
  Tartaglia: ['PolarStar', 5],
  TravelerDendro: ['FavoniusSword', 4],
  Vesna: ['BeyondTheChrysalis', 5],
  YumemizukiMizuki: ['SunnyMorningSleepIn', 5],
  Zibai: ['LightbearingMoonshard', 5],
}

export type StandardTeamSettings = {
  teammates: string[],
  teammateOverrides: TeammateOverrides,
  onField: boolean,
  standardTeam?: boolean,
}

type Roster = { characters: GenshinCharacter[], artifacts: Artifact[] }

function standardBuild(saved: GenshinCharacter, role: GenshinRole, named?: string): { character: GenshinCharacter, artifacts: Artifact[] } {
  const { teamSets } = role
  const metadata = genshinMetadata(saved.id, 0, role)
  // Two teammates in one team set would waste its buff, so the second wears their next choice. A set that only helps its wearer can be
  // on both
  const options = (metadata.simulation?.sets ?? []).flatMap((option) => option.length === 1 ? option : [])
  const setId = named ?? options.find((id) => !teamSets.includes(id) || !SET_4PC_BUFFS[id]) ?? options[0] ?? ''
  const mains: GenshinStatKey[] = ['hp', 'atk', ...MAIN_STAT_SLOTS.map((slot) => (metadata.parts[slot]?.[0] ?? 'atkPct') as GenshinStatKey)]
  const artifacts = kqmsRolls(metadata.stats, mains).map(({ main, rolls }, i): Artifact => ({
    id: `standard-${saved.id}-${ARTIFACT_SLOTS[i]}`,
    slot: ARTIFACT_SLOTS[i],
    setId,
    setName: nameFromGoodKey(setId),
    rarity: 5,
    level: 20,
    main: { stat: main, value: MAX_MAIN_VALUE[main] ?? 0 },
    substats: Object.entries(rolls).map(([stat, count]) => ({
      stat: stat as GenshinStatKey,
      value: count * averageRoll(stat as GenshinStatKey),
      rolls: count,
    })),
  }))
  const listed = STANDARD_WEAPONS[saved.id]
  const weapon: GenshinWeapon | undefined = listed
    ? { id: listed[0], name: nameFromGoodKey(listed[0]), rarity: listed[1], level: 90, refinement: 1 }
    : saved.weapon
  return {
    character: {
      id: saved.id,
      name: saved.name,
      element: saved.element,
      level: 90,
      constellation: 0,
      weapon,
      artifactIds: Object.fromEntries(artifacts.map((artifact) => [artifact.slot, artifact.id])),
      stats: {},
      statsDate: '',
    },
    artifacts,
  }
}

// The roster with a standard build on every teammate when the settings ask for one, else as it is. characterId: who it's the
// team of
export function withStandardTeam<T extends Roster>(settings: StandardTeamSettings, roster: T, characterId: string): T {
  const { teammates, teammateOverrides, onField, standardTeam } = settings
  if (!standardTeam || teammates.length === 0) return roster
  // The sets the team names, then each teammate's as they get one
  const teamSets = teammates.flatMap((id) => teammateOverrides[id]?.fourPiece ?? [])
  // One character is on the field: teammates are off it while the scored character is on
  const builds = new Map<string, ReturnType<typeof standardBuild>>()
  for (const id of teammates) {
    const saved = roster.characters.find((c) => c.id === id)
    if (!saved) continue
    const named = teammateOverrides[id]?.fourPiece
    const teamElements = [characterId, ...teammates].filter((other) => other !== id).flatMap((other) => elementOfCharacter(other) ?? [])
    const role = { onField: onField ? false : usuallyOnField(id), teamSets, teamElements }
    const build = standardBuild(saved, role, named === NO_SET ? undefined : named)
    builds.set(id, build)
    if (!named) teamSets.push(build.artifacts[0].setId)
  }
  return {
    ...roster,
    characters: roster.characters.map((c) => builds.get(c.id)?.character ?? c),
    artifacts: [...roster.artifacts, ...[...builds.values()].flatMap((build) => build.artifacts)],
  }
}
