import { create } from 'zustand'

// What went wrong with saving in this browser, for the lasting warnings above every page (shared/ui/SaveWarnings.tsx)

// A save this version couldn't read, copied to `key` before anything could write over it (shared/gearStore.ts)
export type KeptSave = { game: string, key: string }

type SaveHealth = {
  // Storage keys whose last write failed: storage is full or blocked. A later write that works clears its key
  failed: string[],
  kept: KeptSave[],
}

export const useSaveHealth = create<SaveHealth>()(() => ({ failed: [], kept: [] }))

export function reportWrite(key: string, ok: boolean) {
  const { failed } = useSaveHealth.getState()
  if (failed.includes(key) !== ok) return
  useSaveHealth.setState({ failed: ok ? failed.filter((other) => other !== key) : [...failed, key] })
}

export function reportKeptSave(save: KeptSave) {
  const { kept } = useSaveHealth.getState()
  if (!kept.some((other) => other.key === save.key)) useSaveHealth.setState({ kept: [...kept, save] })
}

export function forgetKeptSave(key: string) {
  useSaveHealth.setState((state) => ({ kept: state.kept.filter((save) => save.key !== key) }))
}
