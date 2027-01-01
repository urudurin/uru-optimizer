import { promotionOf } from 'lib/games/zzz/data/agentLevels'
import type { WEngineData } from 'lib/games/zzz/data/dataTypes'
import { W_ENGINES } from 'lib/games/zzz/data/wEngines'
import type { ImportedBuild } from 'lib/games/zzz/importer/zzzBuildsExportParser'

// W-Engines at their real level. W_ENGINES has them at level 60, fully modified. Enka's API docs, "W-Engine stats":
// base ATK (base DEF for Armorer's) = main x (1 + level part + 0.8922 per modification), advanced stat = secondary x (1 + 0.3 per modification).
// The level part is 9.409 at level 60 and grows evenly (genshin-optimizer's table has the same values). Passives depend
// on the refinement only

export const MAX_W_ENGINE_LEVEL = 60
const LEVEL_PART = 9.409
const MODIFICATION_PART = 0.8922
const MODIFICATION_SUB_PART = 0.3
const MAX_MODIFICATION = 5

const mainScale = (level: number, modification: number) =>
  1 + Math.round((LEVEL_PART * level / MAX_W_ENGINE_LEVEL) * 10000) / 10000 + MODIFICATION_PART * modification
const subScale = (modification: number) => 1 + MODIFICATION_SUB_PART * modification
// Rounded down, past float noise
const floorTo = (value: number, step: number) => Math.floor(value * step + 1e-6) / step

export function wEngineAtLevel(engine: WEngineData, level = MAX_W_ENGINE_LEVEL, modification?: number): WEngineData {
  const at = Math.min(MAX_W_ENGINE_LEVEL, Math.max(0, Math.floor(level)))
  if (at === MAX_W_ENGINE_LEVEL) return engine
  // Modifications raise the level cap by 10 like promotions
  const modified = promotionOf(at, modification)
  // The level 1 values are whole numbers (main) and exact tenths of the level 60 ones (secondary), so they come back exactly
  const main = (top: number) => floorTo(Math.round(top / mainScale(MAX_W_ENGINE_LEVEL, MAX_MODIFICATION)) * mainScale(at, modified), 1)
  const sub = engine.subStat.value / subScale(MAX_MODIFICATION)
  return {
    ...engine,
    baseAtk: main(engine.baseAtk),
    ...(engine.baseDef ? { baseDef: main(engine.baseDef) } : {}),
    subStat: { ...engine.subStat, value: floorTo(sub * subScale(modified), 10) },
  }
}

// Level 60 when the build doesn't say
export function buildWEngineLevel(build: Pick<ImportedBuild, 'wEngineLevel'> | undefined): number {
  return build?.wEngineLevel ?? MAX_W_ENGINE_LEVEL
}

// The build's W-Engine at its level; none without one, or without data for it
export function wEngineAtBuild(build: Pick<ImportedBuild, 'wEngineId' | 'wEngineLevel' | 'wEngineModification'>): WEngineData | undefined {
  const engine = build.wEngineId ? W_ENGINES[build.wEngineId] : undefined
  return engine && wEngineAtLevel(engine, build.wEngineLevel, build.wEngineModification)
}
