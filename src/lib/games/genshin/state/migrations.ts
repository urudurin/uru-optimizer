import { migrateRotationCounts } from 'lib/games/genshin/damage/damage'
import { renameSavedRotationLines } from 'lib/games/shared/savedRotationKeys'

// Saved rotations name hit lines by their label. Lines renamed or split since then get today's names wherever a rotation is saved,
// each time the game opens and after a restored backup
export const renameOldGenshinLines = () => renameSavedRotationLines('genshin', migrateRotationCounts)
