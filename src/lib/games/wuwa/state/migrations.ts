import { renameSavedRotationLines } from 'lib/games/shared/savedRotationKeys'
import { migrateRotationCounts } from 'lib/games/wuwa/damage/damage'

// Saved rotations name hit lines by their label. Lines renamed or split since then get today's names wherever a rotation is saved,
// each time the game opens and after a restored backup
export const renameOldWuwaLines = () => renameSavedRotationLines('wuwa', migrateRotationCounts)
