import {
  characterHits,
  hasTalentData,
  type Reaction,
  type Rotation,
  type ScalingStat,
  transformativeLines,
} from 'lib/games/genshin/damage/damage'
import hitPathData from 'lib/games/genshin/data/generated/hitPaths.json'
import { nameFromGoodKey } from 'lib/games/genshin/goodKeys'
import type { Element } from 'lib/games/genshin/types'

// Reads a team rotation the user copied out of Stellar Optimizer (stellaroptimizer.com, Team Optimize) and turns each
// member's attacks into our hit counts. Only its public JSON format is used: { type: 'StellarOptimizer.TeamRotation',
// attacks: { HuTao: [{ path: ['charged', 'dmg'], hits: 9, reaction: 'vaporize' }] }, rotationTime }. Nothing here fetches
// from the site or ships its rotations or code (it is AGPL, this project MIT).
//
// Its paths are genshin-optimizer's, matched to our hits by data/generated/hitPaths.json. Per-attack buffs, stat
// snapshots and timing don't carry over: our damage uses one set of buffs for the whole rotation.

const TYPE = 'StellarOptimizer.TeamRotation'

const HIT_PATHS = (hitPathData as { characters: Record<string, Record<string, string[]>> }).characters

type Attack = {
  path: string,
  hits: number,
  reaction?: string,
  element?: string,
}

export type StellarMember = { id: string, name: string, attacks: Attack[] }

export type StellarRotation = { members: StellarMember[], rotationTime?: number }

export type MemberImport = {
  id: string,
  name: string,
  // Missing when nothing matched
  rotation?: Rotation,
  // Hits that went into the rotation, reactions included
  matched: number,
  // What our data has no line for, by its path in the file
  leftOut: { path: string, hits: number }[],
  notes: string[],
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0

// Counts are averages over simulated runs, so they can be long fractions
const roundCount = (value: number) => Math.round(value * 100) / 100

function parseAttack(raw: unknown): Attack[] {
  if (!isRecord(raw) || !Array.isArray(raw.path) || !raw.path.every((part) => typeof part === 'string') || !isCount(raw.hits)) return []
  // Some attacks deal a multiple of the talent's own multiplier: worth that many hits
  const scale = isCount(raw.talentMultiplier) ? raw.talentMultiplier : 1
  return [{
    path: raw.path.join('.'),
    hits: raw.hits * scale,
    ...(typeof raw.reaction === 'string' ? { reaction: raw.reaction } : {}),
    ...(typeof raw.element === 'string' ? { element: raw.element } : typeof raw.infusionAura === 'string' ? { element: raw.infusionAura } : {}),
  }]
}

export function parseStellarRotation(text: string): { rotation: StellarRotation } | { error: string } {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { error: 'This isn\'t complete JSON. Copy the whole rotation and paste it again.' }
  }
  if (!isRecord(json) || json.type !== TYPE || !isRecord(json.attacks)) {
    return { error: 'This isn\'t a Stellar Optimizer team rotation. Copy the rotation itself, not the team or the database.' }
  }
  const members = Object.entries(json.attacks)
    .map(([id, list]) => ({ id, name: nameFromGoodKey(id), attacks: Array.isArray(list) ? list.flatMap(parseAttack) : [] }))
    .filter((member) => member.attacks.length > 0)
  if (members.length === 0) return { error: 'This rotation has no attacks in it.' }
  return { rotation: { members, ...(isCount(json.rotationTime) ? { rotationTime: json.rotationTime } : {}) } }
}

// 'reaction.pyroSwirl' -> 'reaction:swirl:Pyro', the Rotation card's line
function reactionLine(path: string): string | undefined {
  const node = /^reaction\.(\w+)$/.exec(path)?.[1]
  if (!node) return undefined
  const swirl = /^(pyro|hydro|electro|cryo)Swirl$/.exec(node)?.[1]
  if (swirl) return `reaction:swirl:${swirl.charAt(0).toUpperCase()}${swirl.slice(1)}`
  const vortex = /^stellarswirl_(vortex[12])$/.exec(node)?.[1]
  return `reaction:${vortex ? `stellar${vortex}` : node}`
}

const HIT_REACTIONS: Reaction[] = ['vaporize', 'melt', 'aggravate', 'spread']

// Roughly what one percent of each stat is worth next to ATK, only to weigh hits against each other
const STAT_WEIGHT: Record<ScalingStat, number> = { atk: 1, def: 1, hp: 15, elementalMastery: 0.3 }

const ELEMENTS: Element[] = ['Pyro', 'Hydro', 'Electro', 'Cryo', 'Anemo', 'Geo', 'Dendro']

// The element most of a member's own hits deal. Anemo characters' absorbed hits deal another one, but fewer
function elementOf(member: StellarMember): Element | undefined {
  const hits = new Map<string, number>()
  for (const { path, element, hits: count } of member.attacks) {
    if (element && !path.startsWith('reaction.')) hits.set(element, (hits.get(element) ?? 0) + count)
  }
  return ELEMENTS.filter((element) => hits.has(element.toLowerCase()))
    .sort((a, b) => (hits.get(b.toLowerCase()) ?? 0) - (hits.get(a.toLowerCase()) ?? 0))[0]
}

// One member's rotation. The character's element, worked out from the hits when it isn't given, decides which reactions
// our damage counts for them
export function importMember(member: StellarMember, element: Element | undefined = elementOf(member)): MemberImport {
  const result: MemberImport = { id: member.id, name: member.name, matched: 0, leftOut: [], notes: [] }
  if (!hasTalentData(member.id)) {
    result.notes.push('Not in our talent data yet.')
    return result
  }
  const hits = new Map(characterHits(member.id).map((hit) => [hit.key, hit]))
  const paths = HIT_PATHS[member.id] ?? {}
  const lines = element && new Set(transformativeLines(element).map((line) => line.key))
  const counts: Record<string, number> = {}
  const left = new Map<string, number>()
  // Normal, charged and plunging hits that are Physical without an infusion, and how many the file has as elemental
  let weaponHits = 0
  let infusedHits = 0
  const talentHits: { hits: number, damage: number, physical: boolean, reaction?: string }[] = []

  for (const attack of member.attacks) {
    const line = reactionLine(attack.path)
    if (line) {
      if (lines ? !lines.has(line) : !KNOWN_REACTIONS.has(line)) left.set(attack.path, (left.get(attack.path) ?? 0) + attack.hits)
      else {
        counts[line] = (counts[line] ?? 0) + attack.hits
        result.matched += attack.hits
      }
      continue
    }
    const found = (paths[attack.path] ?? []).flatMap((key) => hits.get(key) ?? [])
    if (found.length === 0) {
      left.set(attack.path, (left.get(attack.path) ?? 0) + attack.hits)
      continue
    }
    // A path can stand for several of our lines with the same multiplier ("4-Hit DMG (1)" and "(2)"): share it out. A
    // line that lands several times ("×3") counts them all at once
    for (const hit of found) counts[hit.key] = (counts[hit.key] ?? 0) + attack.hits / found.length / hit.times
    result.matched += attack.hits

    const [hit] = found
    if (hit.physical) {
      weaponHits += attack.hits
      if (attack.element && attack.element !== 'physical') infusedHits += attack.hits
    }
    // Direct Lunar and Stellar hits can't vaporize, melt or be aggravated
    if (!hit.special) {
      const multiplier = hit.terms.reduce((sum, [stat, values]) => sum + (values[8] ?? 0) * STAT_WEIGHT[stat], 0) / hit.times
      // An absorbed element's reaction isn't the character's: our damage counts that hit as their own element
      const own = !attack.element || !element || attack.element === element.toLowerCase()
      talentHits.push({ hits: attack.hits, damage: attack.hits * multiplier, physical: hit.physical, reaction: own ? attack.reaction : undefined })
    }
  }

  result.leftOut = [...left].map(([path, count]) => ({ path, hits: roundCount(count) })).sort((a, b) => b.hits - a.hits)
  if (result.matched === 0) return result
  result.matched = roundCount(result.matched)

  const infusion = infusedHits > weaponHits / 2
  if (infusedHits > 0 && infusedHits < weaponHits) {
    result.notes.push(
      `Only some weapon attacks are infused (${roundCount(infusedHits)} of ${roundCount(weaponHits)}); all count as ${infusion ? 'elemental' : 'Physical'}.`,
    )
  }

  // The share of elemental hits that react. Vaporize and Melt multiply a hit, so hits weigh by their multiplier;
  // Aggravate and Spread add the same to each, so every hit weighs the same
  const elemental = talentHits.filter((hit) => !hit.physical || infusion)
  const total = (field: 'hits' | 'damage', reaction?: Reaction) =>
    elemental.reduce((sum, hit) => sum + (!reaction || hit.reaction === reaction ? hit[field] : 0), 0)
  const used = HIT_REACTIONS.filter((reaction) => total('hits', reaction) > 0).sort((a, b) => total('damage', b) - total('damage', a))
  const reaction = used[0] ?? 'none'
  const field = reaction === 'vaporize' || reaction === 'melt' ? 'damage' : 'hits'
  const reactionShare = reaction === 'none' ? 100 : Math.round(total(field, reaction) / total(field) * 100)
  if (used.length > 1) result.notes.push(`Also uses ${used.slice(1).join(' and ')}: a rotation here has one reaction, so only ${reaction} counts.`)

  result.rotation = {
    counts: Object.fromEntries(Object.entries(counts).map(([key, count]) => [key, roundCount(count)] as const).filter(([, count]) => count > 0)),
    infusion,
    reaction,
    reactionShare,
  }
  return result
}

const KNOWN_REACTIONS = new Set(ELEMENTS.flatMap((element) => transformativeLines(element).map((line) => line.key)))
