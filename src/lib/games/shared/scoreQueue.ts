import {
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react'

// Scores worked out between frames instead of while a page draws, as HSR defers its score to after the first render
// (lib/scoring/scoringService.ts). Finding a benchmark build is the one slow step (up to ~0.2 s); it runs here in slices of
// a few milliseconds and its result lands in the memo of whoever queued it (shared/damageScore.ts). Everything else a
// score needs takes a few milliseconds and stays where it is, so scores are the same either way. Not a web worker: scores
// are made of functions, and a worker has neither the saved settings nor the game data they read.
//
// Only work inside scoresLater is put off. Anything else (sorting by score, tests, the weights) still gets its score at
// once.

// A slice ends once it took this long, so scrolling and typing stay smooth
const SLICE_MS = 6

type Job = { steps: Iterator<void>, done: () => void }

const jobs = new Map<string, Job>()
// Keys whose steps threw: worked out at once next time, so the error shows up where the score is used
const failed = new Set<string>()

let collecting: { waiting: number } | undefined

// Runs work with its slow steps put off. waiting: something was, so the result isn't complete yet
export function scoresLater<T>(work: () => T): { value: T, waiting: boolean } {
  const outer = collecting
  const own = { waiting: 0 }
  collecting = own
  try {
    return { value: work(), waiting: own.waiting > 0 }
  } finally {
    collecting = outer
    if (outer) outer.waiting += own.waiting
  }
}

// How many steps were put off so far, for results built on ones that may be missing
export const waitingCount = () => collecting?.waiting ?? 0

// Puts the steps off when inside scoresLater (true: there is no result yet), otherwise the caller works them out itself.
// The steps must end by keeping their result under the same key, or they are queued again
export function putOff(key: string, steps: () => Iterator<void>): boolean {
  if (!collecting || failed.has(key)) return false
  collecting.waiting++
  if (!jobs.has(key)) add(key, { steps: steps(), done: notify })
  return true
}

function add(key: string, job: Job) {
  jobs.set(key, job)
  schedule()
}

const now = () => performance.now()

// Up to SLICE_MS of the newest job: what was asked for last is what's on screen
function runSlice() {
  scheduled = false
  const end = now() + SLICE_MS
  while (jobs.size > 0 && now() < end) {
    const [key, job] = [...jobs].at(-1)!
    let finished: boolean | undefined = true
    try {
      while (!(finished = job.steps.next().done) && now() < end);
    } catch (error) {
      console.error('A score could not be worked out', error)
      failed.add(key)
      finished = true
    }
    if (finished) {
      jobs.delete(key)
      job.done()
    }
  }
  if (jobs.size > 0) schedule()
}

// A message rather than a timer: the browser still draws and handles input in between, but it doesn't wait 4 ms each time,
// or a whole second in a background tab
let scheduled = false
let channel: MessageChannel | undefined

function schedule() {
  if (scheduled) return
  scheduled = true
  if (typeof MessageChannel === 'undefined') {
    setTimeout(runSlice, 0)
    return
  }
  if (!channel) {
    channel = new MessageChannel()
    channel.port1.onmessage = runSlice
  }
  channel.port2.postMessage(undefined)
}

// Changes whenever a put-off score is ready
let version = 0
const listeners = new Set<() => void>()

function notify() {
  version++
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const currentVersion = () => version

// Renders again when a put-off score is ready
export const useScoresVersion = () => useSyncExternalStore(subscribe, currentVersion, currentVersion)

// value: the finished result, or while waiting the last finished one for the same `who`; now: this render's, which may
// still lack its scores
export type Later<T> = { value?: T, now: T, waiting: boolean }

// Keeps the last finished result per `who`
function createLater() {
  const last = new Map<string, unknown>()
  return <T>(who: string, work: () => T): Later<T> => {
    const { value, waiting } = scoresLater(work)
    if (!waiting) last.set(who, value)
    return { value: last.get(who) as T | undefined, now: value, waiting }
  }
}

// Scores while rendering, without holding the page up: later(who, work) runs work with its slow steps put off, and the
// component renders again once they're done. `who` is whose score it is (the character), so an old one is never shown for
// somebody else. later isn't a hook itself: it can be called after an early return
export function useScoresLater() {
  useScoresVersion()
  const [later] = useState(createLater)
  return later
}

function createMemoLater() {
  const later = createLater()
  let known: unknown[] | undefined
  let result: Later<unknown> | undefined
  return <T>(who: string, work: () => T, deps: unknown[]): Later<T> => {
    if (!result || known?.length !== deps.length || deps.some((dep, index) => !Object.is(dep, known?.[index]))) {
      result = later(who, work)
      known = deps
    }
    return result as Later<T>
  }
}

// The same for work worth keeping between renders, like useMemo
export function useMemoLater<T>(who: string, work: () => T, deps: unknown[]): Later<T> {
  const ready = useScoresVersion()
  const [memo] = useState(createMemoLater)
  return memo(who, work, [who, ...deps, ready])
}

let nextList = 0

// One result per id, a slice at a time (the gear pages want every character's substat weights). Undefined until the first
// list is complete; when the inputs change the old list stays until the new one is
export function useEachLater<T>(ids: () => string[], workOut: (id: string) => T, deps: unknown[]): Map<string, T> | undefined {
  const [results, setResults] = useState<Map<string, T>>()
  useEffect(() => {
    const found = new Map<string, T>()
    const key = `list-${nextList++}`
    function* steps() {
      for (const id of ids()) {
        found.set(id, workOut(id))
        yield
      }
    }
    add(key, { steps: steps(), done: () => setResults(found) })
    return () => {
      jobs.delete(key)
    }
  }, deps)
  return results
}
