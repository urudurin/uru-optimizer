import type { GameId } from 'lib/games/games'
import {
  moveToTop,
  readPriority,
  writePriority,
} from 'lib/games/shared/characterPriority'
import { rememberedDamageScore } from 'lib/games/shared/damageScore'
import type { GearOption } from 'lib/games/shared/gear/gearKind'
import type { GearScore } from 'lib/games/shared/gearScore'
import {
  SUPPORT_SCORE_LABEL,
  type SupportScore,
} from 'lib/games/shared/supportScore'
import {
  BuildRating,
  DPS_SCORE_LABEL,
  EmptySlots,
} from 'lib/games/shared/ui/BuildRating'
import { CharacterMenu } from 'lib/games/shared/ui/CharacterMenu'
import {
  describeSavedPieces,
  useSavedBuilds,
} from 'lib/games/shared/ui/optimizer/SavedBuilds'
import { openScoringModal } from 'lib/games/shared/ui/ScoringModal'

// What the three Characters pages need to know about a game for their Character menu (after HSR's), like GearKind for
// the gear pages (shared/gear/gearKind.ts) and OptimizerKind for the optimizers. An owner is what wears gear in the
// save: a character (Genshin, WuWa) or a build (ZZZ, where an agent can have several)
export type CharacterKind<Owner, Piece extends { id: string }> = {
  game: GameId,
  // 'artifacts', 'discs', 'echoes'
  gearNoun: string,
  // The id the store's verbs take (ZZZ: the build id)
  ownerId: (owner: Owner) => string,
  // The character it belongs to, for priority, saved builds and scoring (ZZZ: the agent id)
  characterId: (owner: Owner) => string,
  // In the Switch with list
  ownerLabel: (owner: Owner) => string,
  wornBy: (owner: Owner, gearById: Map<string, Piece>) => Piece[],
  setNameOf: (piece: Piece) => string,
  // The loadout's gear score (shared/gearScore.ts scoreBuild), for the rating and Sort by effective substats, and its label
  buildScore: (owner: Owner, worn: Piece[]) => GearScore | undefined,
  buildScoreLabel: string,
  // 'weapon' or 'W-Engine'; without one there's no DPS or support score (shared/ui/BuildRating.tsx NoWeapon)
  weaponNoun: string,
  hasWeapon: (owner: Owner) => boolean,
  // Rated by their support score (the gear score without one) even when there's a DPS score
  isSupport: (owner: Owner) => boolean,
  // What a support's gear gives the team (shared/supportScore.ts); undefined when none of it depends on their stats
  supportScore: (owner: Owner, worn: Piece[]) => SupportScore | undefined,
  // The slots a DPS score still needs filled, e.g. 'slot 1' or 'goblet'. Left out where any gear gets a score (WuWa)
  emptySlots?: (owner: Owner, worn: Piece[]) => string[],
  // The Scoring weights window: the substats in the game's order, and the weights now and by default
  scoring: (owner: Owner) => { stats: GearOption[], current: Record<string, number>, defaults: Record<string, number> },
  // The store's verbs (shared/gearStore.ts) and Equip
  switchGear: (a: string, b: string) => void,
  unequipOwner: (ownerId: string) => void,
  deleteOwner: (ownerId: string) => void,
  equip: (owner: Owner, pieces: Piece[]) => void,
}

// The Character menu for one owner, wired to the game's store, saved builds, priority and scoring weights
export function CharacterKindMenu<Owner, Piece extends { id: string }>({ kind, owner, name, owners, gearById, onEdit }: {
  kind: CharacterKind<Owner, Piece>,
  owner: Owner,
  name: string,
  // Every saved owner, for Switch with and the priority actions
  owners: Owner[],
  gearById: Map<string, Piece>,
  onEdit: () => void,
}) {
  const id = kind.ownerId(owner)
  const characterId = kind.characterId(owner)
  const builds = useSavedBuilds(kind.game, characterId)
  const worn = kind.wornBy(owner, gearById)
  const scoreOf = (o: Owner) => {
    const gear = kind.wornBy(o, gearById)
    return (kind.hasWeapon(o) ? kind.supportScore(o, gear) : undefined) ?? kind.buildScore(o, gear)
  }
  const piecesOf = (pieceIds: string[]) => pieceIds.flatMap((pieceId) => gearById.get(pieceId) ?? [])

  return (
    <CharacterMenu
      name={name}
      gearNoun={kind.gearNoun}
      others={owners.filter((o) => kind.ownerId(o) !== id).map((o) => ({ value: kind.ownerId(o), label: kind.ownerLabel(o) }))}
      onEdit={onEdit}
      onSwitch={(other) => kind.switchGear(id, other)}
      onUnequip={() => kind.unequipOwner(id)}
      onDelete={() => kind.deleteOwner(id)}
      onSaveBuild={worn.length > 0 ? () => builds.save(worn.map((piece) => piece.id)) : undefined}
      onViewBuilds={() =>
        builds.view({
          name,
          describe: (b) => describeSavedPieces(piecesOf(b.pieceIds).map(kind.setNameOf), b.pieceIds.length),
          equip: (b) => kind.equip(owner, piecesOf(b.pieceIds)),
        })}
      savedCount={builds.saved.length}
      onMoveToTop={() => writePriority(kind.game, moveToTop([...new Set(owners.map(kind.characterId))], readPriority(kind.game), characterId))}
      onSortByScore={() => {
        // Each character by their first owner's loadout (ZZZ: an agent's first saved build)
        const first = new Map<string, Owner>()
        for (const o of owners) if (!first.has(kind.characterId(o))) first.set(kind.characterId(o), o)
        const scored = [...first].map(([charId, o]) => ({ id: charId, score: scoreOf(o)?.percent ?? 0 }))
        writePriority(kind.game, scored.sort((a, b) => b.score - a.score).map((s) => s.id))
      }}
      onScoring={() => openScoringModal({ game: kind.game, characterId, name, ...kind.scoring(owner) })}
    />
  )
}

// The rating under the stat list: the optimizer's DPS score for exactly these pieces when it has one (shared/damageScore.ts
// RememberDamageScore), the gear score otherwise; supports their support score first
export function CharacterBuildRating<Owner, Piece extends { id: string }>({ kind, owner, worn }: {
  kind: CharacterKind<Owner, Piece>,
  owner: Owner,
  worn: Piece[],
}) {
  const support = kind.supportScore(owner, worn)
  if (support) {
    const noWeapon = kind.hasWeapon(owner)
      ? undefined
      : { weapon: kind.weaponNoun, gear: kind.buildScore(owner, worn), gearLabel: kind.buildScoreLabel }
    return <BuildRating score={support} label={SUPPORT_SCORE_LABEL} noWeapon={noWeapon} />
  }
  const dpsScore = kind.isSupport(owner) || !kind.hasWeapon(owner)
    ? undefined
    : rememberedDamageScore(kind.game, kind.characterId(owner), worn.map((piece) => piece.id))
  // Without a piece at all the card already says so
  const empty = worn.length > 0 ? kind.emptySlots?.(owner, worn) ?? [] : []
  return (
    <>
      <BuildRating score={dpsScore ?? kind.buildScore(owner, worn)} label={dpsScore ? DPS_SCORE_LABEL : kind.buildScoreLabel} />
      {empty.length > 0 && <EmptySlots slots={empty} gearNoun={kind.gearNoun} />}
    </>
  )
}
