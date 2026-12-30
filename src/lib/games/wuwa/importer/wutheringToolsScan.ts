import {
  keepSavedIds,
  listNames,
  nameIndex,
  nameKey,
} from 'lib/games/shared/scanImport'
import type { ImportMode } from 'lib/games/shared/storage'
import {
  characterName,
  CHARACTERS,
  ECHO_DEFINITIONS,
  SONATA_SETS,
} from 'lib/games/wuwa/data/gameData'
import {
  type ParsedWuwaData,
  parseWuwaUserData,
  USER_DATA_VERSION,
} from 'lib/games/wuwa/importer/userDataParser'
import type { WuwaData } from 'lib/games/wuwa/state/wuwaState'
import {
  type CharacterState,
  type Echo,
  MAX_LOADOUT_ECHOES,
  type StatKey,
  statLabel,
} from 'lib/games/wuwa/types'

// Reads an echo scan from WaveScan (wavescan.app) or the WutheringTools scanner, which share one format
// ('WutheringToolsScan', version 1; schema/scan.v1.json in the wavescan repo): { format, version, meta, echoes: [{ scanId, echo, echoSet,
// cost, rank, level, stat, substats: [{ type, value }], equippedBy, lowConfidence? }] }. Echoes only: Resonators are known by
// what they wear, without weapon, level or Sequence, so saved ones keep theirs. Turned into the user-data format, whose
// parser (userDataParser.ts) skips echoes that break a game rule, which is what a misread number usually does. Checked on
// the user's own scan (Dec 29 2026: 269 echoes). Only the file format is read, none of the tool's code. Never throws.

const STATS: Record<string, StatKey> = {
  HP: 'hpPct',
  HP_FLAT: 'hpFlat',
  ATK: 'atkPct',
  ATK_FLAT: 'atkFlat',
  DEF: 'defPct',
  DEF_FLAT: 'defFlat',
  CritRate: 'critRate',
  CritDMG: 'critDmg',
  EnergyRegen: 'energyRegen',
  HealingBonus: 'healingBonus',
  BasicAttackDMGBonus: 'basicDmg',
  HeavyAttackDMGBonus: 'heavyDmg',
  ResonanceSkillDMGBonus: 'skillDmg',
  ResonanceLiberationDMGBonus: 'libDmg',
  Glacio: 'glacioDmg',
  Fusion: 'fusionDmg',
  Electro: 'electroDmg',
  Aero: 'aeroDmg',
  Spectro: 'spectroDmg',
  Havoc: 'havocDmg',
}

// Echoes the scanners key by another name than the game's, as nameKey -> our id
const ECHO_ALIASES: Record<string, string> = { youngroseshroom: 'baby-roseshroom' }

type RawEcho = Record<string, unknown>

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')

export function isWutheringToolsScan(input: unknown): input is Record<string, unknown> {
  return isRecord(input) && input.format === 'WutheringToolsScan'
}

function echoContent(echo: Pick<Echo, 'defId' | 'setId' | 'mainStat' | 'level' | 'substats'>): string {
  const subs = echo.substats.map((s) => `${s.stat}:${s.value}`).sort()
  return [echo.defId, echo.setId, echo.mainStat, echo.level, ...subs].join('|')
}

// Scans number echoes by their place in the bag, which changes, so ids come from the contents (djb2)
function contentId(content: string): string {
  let hash = 5381
  for (const char of content) hash = ((hash * 33) ^ char.charCodeAt(0)) >>> 0
  return `scan-${hash.toString(36)}`
}

// Which Rover a scan's "Rover" is, since it doesn't say the element: the one of their echoes' only element DMG main stat,
// otherwise the only one in the save
function roverId(worn: Echo[], saved: CharacterState[]): string | undefined {
  const rovers = Object.values(CHARACTERS).filter((c) => c.id.startsWith('rover-'))
  const byMain = rovers.filter((rover) => worn.some((echo) => echo.mainStat === rover.element))
  if (byMain.length === 1) return byMain[0].id
  const known = saved.filter((c) => c.charId.startsWith('rover-'))
  return known.length === 1 ? known[0].charId : undefined
}

export function parseWutheringToolsScan(input: unknown, saved: WuwaData, mode: ImportMode): ParsedWuwaData {
  const nothing = { echoes: [], characters: [], teams: [], priority: [] }
  if (!isWutheringToolsScan(input) || !Array.isArray(input.echoes)) return { ...nothing, warnings: ['This isn\'t a WaveScan or WutheringTools echo scan'] }
  if (input.version !== 1) return { ...nothing, warnings: [`Expected scan version 1, found ${JSON.stringify(input.version)}`] }

  const echoIds = nameIndex(ECHO_DEFINITIONS)
  const setIds = nameIndex(SONATA_SETS)
  const charIds = nameIndex(CHARACTERS)
  const unknownSets = new Set<string>()
  const unsure: string[] = []
  let lowRarity = 0
  let unread = 0

  const raws = new Map<string, RawEcho>()
  const entries: [string, unknown][] = []
  const copies = new Map<string, number>()
  input.echoes.forEach((raw: unknown, index) => {
    if (!isRecord(raw)) return
    const scanId = text(raw.scanId) || `#${index + 1}`
    // The app's main stat values are for 5-star echoes only
    if (typeof raw.rank === 'number' && raw.rank < 5) {
      lowRarity++
      return
    }
    // The scanners write null for what they couldn't read
    if ([raw.echoSet, raw.stat, raw.level].includes(null)) {
      unread++
      return
    }
    const setId = setIds.get(nameKey(text(raw.echoSet)))
    if (!setId) {
      unknownSets.add(text(raw.echoSet) || '(no name)')
      return
    }
    const name = nameKey(text(raw.echo))
    const substats = (Array.isArray(raw.substats) ? raw.substats : []).filter(isRecord).map((s) => ({ stat: STATS[text(s.type)], value: s.value }))
    const echo = {
      // A Phantom the game data doesn't list counts as the ordinary echo it's a skin of
      defId: ECHO_ALIASES[name] ?? echoIds.get(name) ?? echoIds.get(name.replace(/^phantom/, '')) ?? text(raw.echo),
      setId,
      cost: raw.cost,
      level: raw.level,
      mainStat: STATS[text(raw.stat)],
      substats,
    }
    // Two echoes with the same contents get ids of their own
    const base = contentId(echoContent(echo as Echo))
    const copy = copies.get(base) ?? 0
    copies.set(base, copy + 1)
    const id = copy === 0 ? base : `${base}-${copy + 1}`
    raws.set(id, raw)
    entries.push([scanId, { ...echo, id }])
  })

  const parsed = parseWuwaUserData({ version: USER_DATA_VERSION, echoes: Object.fromEntries(entries) })
  const warnings: string[] = []
  if (lowRarity > 0) warnings.push(`Skipped ${lowRarity} echo${lowRarity === 1 ? '' : 'es'} below 5 stars, which this app doesn't use`)
  if (unread > 0) {
    warnings.push(
      `Skipped ${unread} echo${unread === 1 ? '' : 'es'} whose set, main stat or level the scanner couldn't read. Fill them in there and import again`,
    )
  }
  // Nothing readable: don't touch the saved Resonators either
  if (parsed.echoes.length === 0) return { ...nothing, warnings: ['No echoes in this scan could be read', ...warnings, ...parsed.warnings] }

  // Worn echoes by the name in the scan, in scan order
  const ids = keepSavedIds(parsed.echoes, saved.echoes, echoContent)
  const wornBy = new Map<string, Echo[]>()
  ids.forEach((echo, i) => {
    const raw = raws.get(parsed.echoes[i].id)
    if (Array.isArray(raw?.lowConfidence)) unsure.push(describeUnsure(echo, raw))
    const owner = text(raw?.equippedBy)
    if (owner) wornBy.set(owner, [...(wornBy.get(owner) ?? []), echo])
  })

  const imported: CharacterState[] = []
  for (const [owner, worn] of wornBy) {
    const isRover = nameKey(owner) === 'rover'
    const charId = isRover ? roverId(worn, saved.characters) : charIds.get(nameKey(owner))
    if (!charId) {
      warnings.push(
        isRover
          ? 'The scan doesn\'t say which Rover wears their echoes: add your Rover on the Resonators page and import again, or equip them by hand'
          : `This app doesn't know "${owner}" yet, their echoes were added without a wearer`,
      )
      continue
    }
    if (isRover) warnings.push(`Rover's echoes went to ${characterName(charId)}, going by their main stats or your saved Rover`)
    const before = saved.characters.find((c) => c.charId === charId)
    // The main echo comes first: the saved one while it's still worn, otherwise the costliest
    const mainId = before?.echoIds[0]
    const order = [...worn].sort((a, b) => Number(b.id === mainId) - Number(a.id === mainId) || b.cost - a.cost).slice(0, MAX_LOADOUT_ECHOES)
    imported.push({
      ...(before ?? { charId, level: 90, sequence: 0, weaponLevel: 90, refinement: 1, minorFortes: true }),
      echoIds: Array.from({ length: MAX_LOADOUT_ECHOES }, (_, i) => order[i]?.id ?? null),
    })
  }

  // Saved Resonators the scan has nothing on stay, without echoes it found elsewhere (or any, when replacing)
  const scanned = new Set(ids.map((echo) => echo.id))
  const present = new Set(imported.map((c) => c.charId))
  const others = saved.characters.filter((c) => !present.has(c.charId))
    .map((c) => ({ ...c, echoIds: c.echoIds.map((id) => (id && mode === 'merge' && !scanned.has(id) ? id : null)) }))

  const unarmed = imported.filter((c) => !c.weaponId)
  if (unarmed.length > 0) {
    warnings.push(
      `The scan has no weapons, levels or Sequences. Set them on the Quick setup page for: ${listNames(unarmed.map((c) => characterName(c.charId)))}`,
    )
  }
  if (unsure.length > 0) {
    warnings.push(`The scanner wasn't sure about ${unsure.length} echo${unsure.length === 1 ? '' : 'es'}, check them in game: ${unsure.join('; ')}`)
  }
  if (unknownSets.size > 0) warnings.push(`Sonata sets this app doesn't know yet, their echoes are skipped: ${listNames(unknownSets)}`)

  // A scan has no teams or priority, so a replacing import keeps the saved ones
  return { echoes: ids, characters: [...imported, ...others], teams: saved.teams, priority: saved.priority, warnings: [...warnings, ...parsed.warnings] }
}

// "Dreamless (cost 4, Havoc Eclipse): ATK 30"; lowConfidence holds paths like substats.3.value or equippedBy
function describeUnsure(echo: Echo, raw: RawEcho): string {
  const parts = (raw.lowConfidence as unknown[]).map((path) => {
    const sub = /^substats\.(\d+)/.exec(text(path))
    const stat = sub ? echo.substats[Number(sub[1])] : undefined
    if (stat) return `${statLabel(stat.stat)} ${stat.value}`
    return path === 'equippedBy' ? `worn by ${text(raw.equippedBy) || 'nobody'}` : text(path)
  })
  return `${ECHO_DEFINITIONS[echo.defId]?.name ?? echo.defId} (cost ${echo.cost}, ${SONATA_SETS[echo.setId].name}): ${[...new Set(parts)].join(', ')}`
}
