import {
  isSubDps,
  usuallyOnField,
} from 'lib/games/genshin/data/metadata'
import { genshinScoringDefaults } from 'lib/games/genshin/optimizer/damageSetup'
import type { SupportScore } from 'lib/games/shared/supportScore'
import {
  combatRole,
  CombatStats,
} from 'lib/games/shared/ui/CombatStats'
import {
  isSubDps as isWuwaSubDps,
  ROLE_SETS,
} from 'lib/games/wuwa/data/recommendations'
import { isSupport } from 'lib/games/wuwa/data/statPriorities'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  describe,
  expect,
  it,
  vi,
} from 'vitest'

// Only the title uses it, and it needs Mantine's provider
vi.mock('@mantine/core', () => ({ Text: ({ children }: { children: string }) => <p>{children}</p> }))

const row = (key: string, value: string, highlight = true) => ({ key, icon: null, label: key, value, highlight })

describe('Combat Stats', () => {
  it('shows the wanted stats, with an arrow on those the buffs change and the role in the title', () => {
    const html = renderToStaticMarkup(
      <CombatStats
        role='Sub DPS'
        basic={[row('HP', '100'), row('CRIT Rate', '50%'), row('DEF', '1', false)]}
        combat={[row('HP', '150'), row('CRIT Rate', '50%'), row('DEF', '2', false)]}
      />,
    )
    expect(html).toContain('Combat Stats (Sub DPS)')
    expect(html).toContain('150')
    expect(html.match(/<svg/g)).toHaveLength(1)
    expect(html).not.toContain('DEF')
    expect(renderToStaticMarkup(<CombatStats role='' basic={[]} combat={[row('HP', '1')]} />)).toContain('>Combat Stats<')
  })

  it('marks an energy stat below its goal, wanted or not', () => {
    const energy = (have: number) => ({ stat: 'er', label: 'Energy Recharge', have, need: 150 })
    const show = (have: number) =>
      renderToStaticMarkup(
        <CombatStats role='' basic={[]} combat={[row('ATK', '1'), row('Energy Recharge', `${have}%`, false)]} energy={energy(have)} />,
      )
    expect(show(120)).toMatch(/data-short="true"[^>]*about 150%/)
    expect(show(150)).not.toContain('Energy Recharge')
  })

  it('names supports by what they give, when it is one thing', () => {
    const giving = (...kinds: string[]) => ({ parts: kinds.map((kind) => ({ kind, names: [], ofBenchmark: 1 })) }) as unknown as SupportScore
    expect(combatRole({ support: true, supportScore: giving('heal'), subDps: true })).toBe('Heal')
    expect(combatRole({ support: true, supportScore: giving('buff', 'heal'), subDps: false })).toBe('Support')
    expect(combatRole({ support: true, subDps: false })).toBe('Support')
    expect(combatRole({ support: false, subDps: true })).toBe('Sub DPS')
    expect(combatRole({ support: false, subDps: false })).toBe('')
  })

  it('Genshin: Furina is a sub DPS (the user) until put on the field', () => {
    for (const id of ['Furina', 'Fischl', 'YaeMiko', 'Xiangling', 'Yelan']) expect(isSubDps(id, usuallyOnField(id)), id).toBe(true)
    for (const id of ['HuTao', 'Neuvillette', 'Sandrone', 'RaidenShogun']) expect(isSubDps(id, usuallyOnField(id)), id).toBe(false)
    expect(isSubDps('Furina', true)).toBe(false)
    // Raiden is either (the user)
    expect(isSubDps('RaidenShogun', false)).toBe(true)
  })

  it('Genshin: Odette is a sub DPS next to a main DPS (the user), and the main DPS without one', () => {
    const odette = (...teammates: string[]) => isSubDps('Odette', true, teammates)
    for (const main of ['Sandrone', 'Vesna', 'Anastasya', 'TravelerCryo']) expect(odette(main, 'YaeMiko', 'Qiqi'), main).toBe(true)
    expect(odette('YaeMiko', 'Mitya', 'Qiqi')).toBe(false)
    expect(odette()).toBe(false)
    // Her recommended team has Sandrone
    expect(odette(...genshinScoringDefaults('Odette').teammates)).toBe(true)
    expect(isSubDps('Sandrone', true, ['Odette', 'YaeMiko', 'Qiqi'])).toBe(false)
  })

  it('WuWa: the sub DPS are those with roles who are not rated as supports, but for Danjin (the user)', () => {
    expect(Object.keys(ROLE_SETS).filter((id) => isWuwaSubDps(id) && !isSupport(id)).toSorted().join(' ')).toMatchInlineSnapshot(
      `"aalto anna cantarella ciaccona denia jianxin lucilla lumi lynae mortefi rebecca roccia sanhua suoming yangyang yinlin yuanwu zhezhi"`,
    )
  })
})
