import {
  CHARACTERS,
  ECHO_DEFINITIONS,
  SONATA_SETS,
  WEAPONS,
} from 'lib/games/wuwa/data/gameData'
import {
  loadUserArt,
  type ResonatorArt,
} from 'lib/games/wuwa/data/userArt'
import {
  useEffect,
  useState,
} from 'react'

// Resonator, weapon, echo and Sonata set images from encore.moe, a community WuWa database with a public API
// (https://api-v2.encore.moe/_docs/scalar), like zzz/data/images.ts does with Enka, which doesn't cover WuWa. Its lists
// are loaded when a page is viewed and the images straight from its server; nothing is copied into this repo.
// Images the user saved (userArt.ts) come first. When encore.moe can't be reached, pages show names and initials.
// Personal, non-commercial use; the art belongs to Kuro Games.

const API = 'https://api-v2.encore.moe/api/en'
const IMAGE_ADDRESS = /^https:\/\/api-v2\.encore\.moe\/[\w./-]+$/

type EncoreImages = {
  // The Resonator's face icon, and their id on encore.moe (for the full art, see loadPortrait)
  characters: Record<string, { icon: string, encoreId: number }>,
  weapons: Record<string, string>,
  echoes: Record<string, string>,
  sets: Record<string, string>,
}

export type WuwaImages = {
  characters: Record<string, ResonatorArt>,
  weapons: Record<string, string>,
  echoes: Record<string, string>,
  sets: Record<string, string>,
}

type Row = Record<string, unknown>

const rowsOf = (file: unknown, key: string): Row[] => {
  const rows = (file as Row | null | undefined)?.[key]
  return Array.isArray(rows) ? rows.filter((row): row is Row => typeof row === 'object' && row !== null) : []
}

const imageOf = (value: unknown) => (typeof value === 'string' && IMAGE_ADDRESS.test(value) ? value : undefined)

// 'Jué' -> 'jue': their lists and ours are matched by English name
const nameKey = (name: unknown) => typeof name === 'string' ? name.normalize('NFD').replace(/[^a-zA-Z0-9]/g, '').toLowerCase() : ''

// Our id -> the first row with its name
function matchByName<T>(ours: Record<string, { name: string }>, rows: Row[], read: (row: Row) => T | undefined): Record<string, T> {
  const byName = new Map<string, T>()
  for (const row of rows) {
    const key = nameKey(row.Name)
    const value = read(row)
    if (key && value !== undefined && !byName.has(key)) byName.set(key, value)
  }
  return Object.fromEntries(
    Object.entries(ours).flatMap(([id, { name }]) => {
      const value = byName.get(nameKey(name))
      return value === undefined ? [] : [[id, value]]
    }),
  )
}

export function buildEncoreImages([characters, weapons, echoes]: unknown[]): EncoreImages {
  // Each Rover is listed twice, once per body; sorting by icon gives all of them the same one
  const roles = rowsOf(characters, 'roleList').toSorted((a, b) => String(a.RoleHeadIcon).localeCompare(String(b.RoleHeadIcon)))
  // Some names are listed again for later variants, with another creature's icon; the lowest id is the echo itself
  const echoRows = rowsOf(echoes, 'Echo').toSorted((a, b) => Number(a.Id) - Number(b.Id))
  return {
    characters: matchByName(CHARACTERS, roles, (row) => {
      const icon = imageOf(row.RoleHeadIcon)
      return icon && typeof row.Id === 'number' ? { icon, encoreId: row.Id } : undefined
    }),
    weapons: matchByName(WEAPONS, rowsOf(weapons, 'weapons'), (row) => imageOf(row.Icon)),
    echoes: matchByName(ECHO_DEFINITIONS, echoRows, (row) => imageOf(row.IconMiddle) ?? imageOf(row.Icon)),
    // Sets are only listed on the echoes that drop in them
    sets: matchByName(SONATA_SETS, echoRows.flatMap((row) => rowsOf(row, 'FetterGroups')), (row) => imageOf(row.Icon)),
  }
}

async function fetchJson(path: string): Promise<unknown> {
  const response = await fetch(`${API}/${path}`)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.json()
}

let pending: Promise<EncoreImages | undefined> | undefined

// Once per page visit; undefined when encore.moe can't be reached (the next page tries again)
export function loadEncoreImages(): Promise<EncoreImages | undefined> {
  pending ??= Promise.all(
    // One list failing still leaves the others
    ['character', 'weapon', 'echo'].map((path) => fetchJson(path).catch(() => undefined)),
  ).then((files) => {
    if (files.some((file) => file === undefined)) pending = undefined
    return files.every((file) => file === undefined) ? undefined : buildEncoreImages(files)
  })
  return pending
}

const portraits = new Map<string, Promise<string | undefined>>()

// Full art is only named in each Resonator's own record, so it's looked up for the one on screen
export function loadPortrait(charId: string): Promise<string | undefined> {
  let portrait = portraits.get(charId)
  if (!portrait) {
    portrait = loadEncoreImages()
      .then((images) => images?.characters[charId])
      .then((entry) => entry && fetchJson(`character/${entry.encoreId}`))
      .then((record) => imageOf((record as Row | undefined)?.FormationRoleCard))
      .catch(() => undefined)
    portraits.set(charId, portrait)
    void portrait.then((found) => {
      if (!found) portraits.delete(charId)
    })
  }
  return portrait
}

// The user's own images over encore.moe's
export function mergeImages(userArt: Record<string, ResonatorArt>, encore: EncoreImages | undefined): WuwaImages {
  const characters: Record<string, ResonatorArt> = { ...userArt }
  for (const [id, { icon }] of Object.entries(encore?.characters ?? {})) {
    characters[id] = { portrait: userArt[id]?.portrait, icon: userArt[id]?.icon ?? icon }
  }
  return { characters, weapons: encore?.weapons ?? {}, echoes: encore?.echoes ?? {}, sets: encore?.sets ?? {} }
}

const EMPTY: WuwaImages = { characters: {}, weapons: {}, echoes: {}, sets: {} }

export function useWuwaImages(): WuwaImages {
  const [images, setImages] = useState<WuwaImages>(EMPTY)
  useEffect(() => {
    let live = true
    const show = (next: WuwaImages) => {
      if (live) setImages(next)
    }
    const userArt = loadUserArt()
    // The user's images don't wait for encore.moe
    void userArt.then((art) => {
      if (live) setImages((shown) => (shown === EMPTY ? mergeImages(art, undefined) : shown))
    })
    void Promise.all([userArt, loadEncoreImages()]).then(([art, encore]) => show(mergeImages(art, encore)))
    return () => {
      live = false
    }
  }, [])
  return images
}

// The full art for the Resonator on screen: the user's own, else encore.moe's
export function useResonatorPortrait(charId: string | undefined): string | undefined {
  const [found, setFound] = useState<{ charId: string, portrait?: string }>()
  useEffect(() => {
    if (!charId) return
    let live = true
    void loadUserArt()
      .then((art) => art[charId]?.portrait ?? loadPortrait(charId))
      .then((portrait) => {
        if (live) setFound({ charId, portrait })
      })
    return () => {
      live = false
    }
  }, [charId])
  return found?.charId === charId ? found?.portrait : undefined
}
