import type {
  CombatContext,
  CombatEffect,
} from 'lib/games/genshin/damage/combatEffects'
import type {
  SpecialKind,
  TalentLevels,
} from 'lib/games/genshin/damage/damage'
import type { ScreenStats } from 'lib/games/genshin/data/screenPassives'
import type {
  BuffContext,
  TeamBuff,
} from 'lib/games/genshin/team/buffs'
import { MORE_BUFFS } from 'lib/games/genshin/team/moreBuffs'
import { WEAPON_BUFFS } from 'lib/games/genshin/team/weaponBuffs'
import type {
  Element,
  GenshinCharacter,
  GenshinStatKey,
} from 'lib/games/genshin/types'

// Many team buffs reach the giver too, but team/teamBuffs.ts only looks at teammates. This turns the ones marked `own`
// into the giver's own kit effects, with the giver as the receiver, so each is written once

// Every constellation and ascension, for the most stacks a buff can have
const MAXED = { constellation: 6, ascension: 6, level: 90 } as GenshinCharacter

export function ownShare(buff: TeamBuff): CombatEffect {
  const toggle = buff.toggle
  const resolve = (context: CombatContext, stats: Partial<ScreenStats> = {}) => {
    const { character, party } = context
    const setting = toggle?.kind === 'stacks' && typeof context.setting === 'number'
      ? Math.min(context.setting, toggle.max(character))
      : context.setting
    const buffContext: BuffContext = {
      giver: character,
      giverStats: stats,
      giverBaseAtk: stats.baseAtk ?? 0,
      receiver: character,
      setting,
      elements: party.elements,
      teamMaxElementalMastery: 0,
      hexerei: context.hexerei,
      moonsign: party.moonsign,
      reactions: party.reactions,
    }
    const stat = typeof buff.stat === 'function' ? buff.stat(buffContext) : buff.stat
    // A buff for whoever is on the field reaches the giver only there
    const reached = stat && (buff.target !== 'active' || context.onField)
    return { stat: stat ?? '', value: reached ? buff.value(buffContext) : 0 }
  }
  // The part of the effect behind a stat prefix ('resShred:Pyro' -> { Pyro: value })
  const after = <K extends string>(context: CombatContext, prefix: string): Partial<Record<K, number>> => {
    const { stat, value } = resolve(context)
    return value > 0 && stat.startsWith(prefix) ? { [stat.slice(prefix.length)]: value } as Partial<Record<K, number>> : {}
  }
  const keyed = (context: CombatContext, name: string) => {
    const { stat, value } = resolve(context)
    return stat === name && value > 0 ? Object.fromEntries((buff.reactionKeys ?? []).map((key) => [key, value])) : {}
  }
  const startWith = toggle?.kind === 'stacks' ? toggle.startWith : undefined
  const group = buff.nonStacking
  const effect: CombatEffect = {
    id: `${buff.id}-own`,
    // Counts once with a teammate's copy of it
    ...(group
      ? { shared: (key: string) => (typeof buff.stat !== 'string' || GROUPED_BY_KEYS.has(buff.stat) || buff.stat.endsWith(key) ? group : undefined) }
      : {}),
    label: buff.label,
    confidence: buff.confidence,
    ...(toggle?.kind === 'switch' ? { toggle } : {}),
    ...(toggle?.kind === 'stacks'
      ? {
        toggle: {
          kind: 'stacks',
          label: toggle.label,
          max: toggle.max(MAXED),
          ...(startWith
            ? { start: (character, party) => party && startWith(party, character) }
            : toggle.start
            ? { start: toggle.start }
            : {}),
        },
      }
      : {}),
    ...(!toggle && buff.target === 'active' ? { toggle: { kind: 'switch', label: 'On the field' } } : {}),
  }
  // Grows with the giver's stats, so it is worked out per build
  if (buff.own === 'final') {
    return {
      ...effect,
      final: (stats, context) => {
        const { stat, value } = resolve(context, stats)
        return value > 0 ? { [stat as GenshinStatKey]: value } : {}
      },
    }
  }
  return {
    ...effect,
    premod: (context) => {
      const { stat, value } = resolve(context)
      return value > 0 && !stat.includes(':') && !NOT_A_STAT.has(stat) ? { [stat as GenshinStatKey]: value } : {}
    },
    reactions: (context) => ({ ...after<SpecialKind>(context, 'special:'), ...keyed(context, 'reactionBonus') }),
    reactionCrit: (context) => keyed(context, 'reactionCrit'),
    elevation: (context) => after<SpecialKind>(context, 'specialElevation:'),
    reactionExtra: (context) => after<SpecialKind>(context, 'specialExtra:'),
    talentBoost: (context) => after<keyof TalentLevels>(context, 'talentLevel:'),
    specialCrit: (context) => ({
      ...Object.fromEntries(Object.entries(after(context, 'specialCritRate:')).map(([kind, rate]) => [kind, { rate }])),
      ...Object.fromEntries(Object.entries(after(context, 'specialCritDmg:')).map(([kind, dmg]) => [kind, { dmg }])),
    }),
    debuffs: (context) => {
      const { stat, value } = resolve(context)
      if (stat === 'defShred') return { defShred: value }
      if (stat === 'defIgnore') return { defIgnore: value }
      return { resShred: after<Element | 'Physical' | 'all'>(context, 'resShred:') }
    },
    hits: (context) => {
      const { stat, value } = resolve(context)
      return stat === 'hitBuff' && value > 0 && buff.hitBuffOf ? [buff.hitBuffOf(value)] : []
    },
  }
}

const GROUPED_BY_KEYS = new Set<string>(['reactionBonus'])

const NOT_A_STAT = new Set([
  'defShred',
  'defIgnore',
  'lunarBonus',
  'stellarSwirlBase',
  'bloomBonus',
  'vaporizeBonus',
  'hitFlat',
  'extraHit',
  'reactionBonus',
  'reactionCrit',
  'reactionFlat',
  'hitBuff',
  '',
])

// One effect written as several buffs (a DMG Bonus for each Lunar kind) is one row with one control
function together(effects: CombatEffect[]): CombatEffect {
  const [first, ...rest] = effects
  if (rest.length === 0) return first
  const merged = <T extends object>(read: (effect: CombatEffect) => T | undefined): T => Object.assign({}, ...effects.map((effect) => read(effect) ?? {})) as T
  return {
    ...first,
    shared: (key) => effects.map((effect) => effect.shared?.(key)).find((group) => group !== undefined),
    talentBoost: (context) => merged((effect) => effect.talentBoost?.(context)),
    ...(first.final ? { final: (stats, context) => merged((effect) => effect.final?.(stats, context)) } : {}),
    premod: (context) => merged((effect) => effect.premod?.(context)),
    reactions: (context) => merged((effect) => effect.reactions?.(context)),
    reactionCrit: (context) => merged((effect) => effect.reactionCrit?.(context)),
    elevation: (context) => merged((effect) => effect.elevation?.(context)),
    specialCrit: (context) => merged((effect) => effect.specialCrit?.(context)),
    debuffs: (context) => ({
      ...merged((effect) => effect.debuffs?.(context)),
      resShred: merged((effect) => effect.debuffs?.(context).resShred),
    }),
    hits: (context) => effects.flatMap((effect) => effect.hits?.(context) ?? []),
  }
}

function sharesOf(buffs: TeamBuff[]): CombatEffect[] {
  const byLabel = new Map<string, CombatEffect[]>()
  for (const buff of buffs.filter((candidate) => candidate.own)) byLabel.set(buff.label, [...(byLabel.get(buff.label) ?? []), ownShare(buff)])
  return [...byLabel.values()].map(together)
}

const cache = new Map<string, CombatEffect[]>()
// The wearer's share of what their weapon gives the party
export const ownWeaponShares = (weaponId: string) => cached(`weapon:${weaponId}`, () => WEAPON_BUFFS[weaponId])
export const ownShares = (characterId: string) => cached(characterId, () => MORE_BUFFS[characterId])

function cached(key: string, buffs: () => TeamBuff[] | undefined): CombatEffect[] {
  const own = cache.get(key) ?? sharesOf(buffs() ?? [])
  cache.set(key, own)
  return own
}
