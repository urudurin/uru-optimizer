// @vitest-environment jsdom
import {
  damageScore,
  type DamageScoreInput,
} from 'lib/games/shared/damageScore'
import {
  scoresLater,
  useEachLater,
  useScoresLater,
} from 'lib/games/shared/scoreQueue'
import { supportScore } from 'lib/games/shared/supportScore'
import {
  act,
  type ReactNode,
} from 'react'
import { createRoot } from 'react-dom/client'
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const params = {
  benchmark: { goal: 24, free: 2, maxPerSub: 18, deductionPerMain: 3, pieceSubstats: 4 },
  perfect: { goal: 30, free: 0, maxPerSub: 24, deductionPerMain: 4, pieceSubstats: 4 },
}

// base makes every test's build its own, so none finds another's score in the memo
const build = (base: number, spy: () => void = () => {}): DamageScoreInput => ({
  stats: ['atk', 'cr', 'cd', 'hp', 'def'],
  roll: (_, kind) => (kind === 'max' ? 1.2 : 1),
  actual: { atk: 3, cr: 4 },
  mains: ['hp', 'atk', 'cr', 'atk', 'cd'],
  sets: '',
  score: (extra) => {
    spy()
    return (base + 3 + (extra.atk ?? 0)) * (1 + (4 + (extra.cr ?? 0)) / 50 * (1 + (extra.cd ?? 0) / 20))
  },
})
const variants = (base: number) => [build(base), { ...build(base), mains: ['hp', 'atk', 'cd', 'atk', 'cr'], sets: 'x' }]

const settled = async (ready: () => boolean) => vi.waitFor(() => expect(ready()).toBe(true), { timeout: 5000, interval: 2 })
const known = (work: () => unknown) => () => !scoresLater(work).waiting

describe('scoresLater', () => {
  it('puts a new score off, then gives the one worked out at once', async () => {
    const work = () => damageScore(build(101), params, variants(101))
    expect(scoresLater(work)).toEqual({ value: undefined, waiting: true })
    await settled(known(work))
    const later = scoresLater(work).value
    // A build that scores the same under another energy label isn't in the memo yet
    const { energy: _, ...atOnce } = damageScore(
      { ...build(101), energy: { stat: 'er', label: 'other', need: 1, have: 1 } },
      params,
      variants(101),
    )!
    expect(later).toEqual(atOnce)
  })

  it('works scores out at once outside it', () => {
    expect(damageScore(build(102), params)?.percent).toBeGreaterThan(0)
    expect(scoresLater(() => damageScore(build(102), params)).waiting).toBe(false)
  })

  it('queues a score once however often it is asked for', async () => {
    let calls = 0
    const work = () => damageScore(build(103, () => calls++), params)
    scoresLater(work)
    const asking = calls
    scoresLater(work)
    scoresLater(work)
    expect(calls).toBe(asking * 3)
    await settled(known(work))
    calls = 0
    damageScore(build(1103, () => calls++), params)
    expect(calls).toBeGreaterThan(asking * 3)
  })

  it('tells the caller outside too when an inner part is waiting', () => {
    expect(scoresLater(() => scoresLater(() => damageScore(build(104), params)).value).waiting).toBe(true)
  })

  it('works a score that failed out at once, so its error is seen', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    let calls = 0
    // The probes for the memo key pass; placing the rolls fails
    const input = build(105)
    const work = () => {
      calls = 0
      return damageScore({
        ...input,
        score: (extra) => {
          if (++calls > 12) throw new Error('broken')
          return input.score(extra)
        },
      }, params)
    }
    expect(scoresLater(work).waiting).toBe(true)
    await settled(() => logged.mock.calls.length > 0)
    expect(() => scoresLater(work)).toThrow('broken')
    logged.mockRestore()
  })

  it('keeps no support score while its parts are waiting', async () => {
    type Stats = { atk: number }
    const work = () =>
      supportScore<{ main: string }, Stats>({
        parts: [{ kind: 'buff', label: 'ATK', value: ({ atk }) => Math.min(atk, 400) }],
        pieces: [{ main: 'hp' }, { main: 'atk' }, { main: 'cr' }, { main: 'atk' }, { main: 'cd' }],
        variants: [],
        params,
        stats: ['atk', 'cr', 'cd', 'hp', 'def'],
        roll: () => 5,
        actual: { atk: 10 },
        mainOf: (piece) => piece.main,
        setsOf: () => '',
        statsWith: (_, extra) => ({ atk: 106 + (extra.atk ?? 0) }),
      })
    const first = scoresLater(work)
    // Variants are empty: the build itself is the benchmark's only option
    expect(first).toEqual({ value: undefined, waiting: true })
    await settled(known(work))
    expect(scoresLater(work).value?.measures).toBe('buffs')
  })
})

describe('the hooks', () => {
  let root: ReturnType<typeof createRoot> | undefined
  const host = document.createElement('div')
  const show = (node: ReactNode) =>
    act(async () => {
      root ??= createRoot(host)
      root.render(node)
    })
  afterEach(async () => {
    await act(async () => root?.unmount())
    root = undefined
  })

  function Score({ who, base }: { who: string, base: number }) {
    const later = useScoresLater()
    const { value, waiting } = later(who, () => damageScore(build(base), params, variants(base)))
    return <>{`${value?.percent ?? 'none'}${waiting ? ' waiting' : ''}`}</>
  }
  const until = (text: (shown: string) => boolean) =>
    act(async () => {
      await settled(() => text(host.textContent))
    })

  it('shows the last score of the same character while the next is worked out, never another one\'s', async () => {
    await show(<Score who='a' base={201} />)
    await until((shown) => !shown.includes('waiting'))
    const first = host.textContent
    expect(first).toBe(String(damageScore(build(201), params, variants(201))!.percent))

    const seen: string[] = []
    const watch = new MutationObserver(() => seen.push(host.textContent))
    watch.observe(host, { childList: true, characterData: true, subtree: true })
    await show(<Score who='a' base={40} />)
    await until((shown) => !shown.includes('waiting'))
    expect(seen[0]).toBe(`${first} waiting`)
    seen.length = 0
    await show(<Score who='b' base={41} />)
    await until((shown) => !shown.includes('waiting'))
    expect(seen[0]).toBe('none waiting')
    watch.disconnect()
  })

  it('gives a list only once every entry is there', async () => {
    const seen: (string | undefined)[] = []
    function List({ add }: { add: number }) {
      const all = useEachLater(() => ['1', '2', '3'], (id) => Number(id) + add, [add])
      const text = all && [...all.values()].join()
      seen.push(text)
      return <>{text ?? 'none'}</>
    }
    await show(<List add={0} />)
    await until((shown) => shown === '1,2,3')
    await show(<List add={10} />)
    await until((shown) => shown === '11,12,13')
    expect([...new Set(seen)]).toEqual([undefined, '1,2,3', '11,12,13'])
  })
})
