import { isSupport as isGenshinSupport } from 'lib/games/genshin/data/statPriorities'
import { isSupport as isWuwaSupport } from 'lib/games/wuwa/data/statPriorities'
import {
  MIYABI,
  YIXUAN,
} from 'lib/games/zzz/data/agents'
import { isSupportAgent } from 'lib/games/zzz/optimizer/discWeights'
import {
  describe,
  expect,
  it,
} from 'vitest'

// Supports are rated by their support score (supportScore.test.ts) or gear score, everyone else by their DPS score
describe('support ratings', () => {
  it('knows the supports in each game', () => {
    expect(['lily', 'verina', 'the-shorekeeper', 'youhu', 'mornye'].filter((id) => !isWuwaSupport(id))).toEqual([])
    expect(['hsin', 'jinhsi', 'someone-new'].filter(isWuwaSupport)).toEqual([])
    expect(['Bennett', 'KaedeharaKazuha', 'Diona'].filter((id) => !isGenshinSupport(id))).toEqual([])
    expect(['HuTao', 'Xiangling', 'SomeoneNew'].filter(isGenshinSupport)).toEqual([])
    expect([MIYABI, YIXUAN].filter(isSupportAgent)).toEqual([])
    expect(isSupportAgent({ ...MIYABI, id: 'x', specialty: 'Support' })).toBe(true)
    expect(isSupportAgent({ ...MIYABI, id: 'x', specialty: 'Defense' })).toBe(true)
    // Robin: a buffer
    expect(isSupportAgent({ ...MIYABI, id: '1661' })).toBe(true)
  })
})
