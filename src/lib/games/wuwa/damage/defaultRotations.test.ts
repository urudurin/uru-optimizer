import {
  characterHits,
  defaultRotation,
  findHit,
  hitMultiplier,
} from 'lib/games/wuwa/damage/damage'
import { DEFAULT_ROTATIONS } from 'lib/games/wuwa/damage/defaultRotations'
import skills from 'lib/games/wuwa/data/generated/skills.json'
import { wuwaMetadata } from 'lib/games/wuwa/data/metadata'
import {
  describe,
  expect,
  it,
} from 'vitest'

const IDS = Object.keys(skills.characters)

// Lines where using one means not using the other
const EXCLUSIVE: [string, string, string][] = [
  ['anna', 'normal:Basic Attack - Crescent Moon Waltz Stage 4 DMG', 'normal:Basic Attack - Crescent Moon Waltz: Finale DMG'],
  ['buling', 'liberation:Flashing Thunder Spell DMG', 'forte:Flashing Thunder Spell - Harmony DMG'],
  ['chisa', 'forte:Sawring - Blitz Stage 2 DMG', 'forte:Sawring - Blitz Stage 2 Hold DMG'],
  ['chisa', 'forte:Sawring - Blitz Stage 3 DMG', 'forte:Sawring - Blitz Stage 3 Hold DMG'],
  ['lily', 'forte:Heavy Attack - Woven Fairytale DMG', 'forte:Heavy Attack - Woven Phantasm DMG'],
  ['lucy', 'liberation:Resonance Liberation - Netrunner: Override DMG', 'liberation:Resonance Liberation - Old Net Deep Dive: Override DMG'],
  ['phoebe', 'forte:Absolution Litany DMG', 'forte:Utter Confession DMG'],
  ['zani', 'skill:Targeted Action DMG', 'skill:Forcible Riposte DMG'],
  ['zhezhi', 'skill:Press DMG', 'skill:Hold DMG'],
]

describe('default rotations', () => {
  it('are written for every Resonator with skill data', () => {
    expect(IDS.filter((id) => !DEFAULT_ROTATIONS[id])).toEqual([])
    expect(Object.keys(DEFAULT_ROTATIONS).filter((id) => !IDS.includes(id))).toEqual([])
  })

  it('only name lines the Resonator has, each once', () => {
    const problems: string[] = []
    for (const [id, spec] of Object.entries(DEFAULT_ROTATIONS)) {
      const hits = characterHits(id)
      const keys = new Set<string>()
      for (const [section, lines] of Object.entries(spec)) {
        for (const [name, count] of Object.entries(lines)) {
          const hit = findHit(hits, section, name)
          if (!hit) problems.push(`${id}: no ${section}:${name}`)
          else if (keys.has(hit.key)) problems.push(`${id}: ${hit.key} twice`)
          else keys.add(hit.key)
          if (!(Number.isInteger(count) && count > 0)) problems.push(`${id}: ${name} counted ${count} times`)
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('leave out Dodge Counters and Tune Concord Responses, count one Tune Rupture or Hack Response for those with one, and one Intro Skill', () => {
    for (const id of IDS) {
      const { counts } = defaultRotation(id)
      const keys = Object.keys(counts)
      expect(keys.filter((key) => /Dodge Counter|Tune Concord|Cripple Movement|tune:break/.test(key)), id).toEqual([])
      const response = characterHits(id).find((hit) => /^(Tune Rupture|Hack) Response/.test(hit.label))
      if (response) expect(counts[response.key], id).toBe(1)
      const intros = keys.filter((key) => key.startsWith('intro:')).reduce((sum, key) => sum + counts[key], 0)
      // Calcharo's Intro Skill after his Liberation is one of the Liberation's lines
      expect(intros, id).toBe(id === 'calcharo' ? 0 : 1)
    }
  })

  it('never count two lines that exclude each other', () => {
    for (const [id, a, b] of EXCLUSIVE) {
      const keys = characterHits(id).map((hit) => hit.key)
      expect(keys, id).toEqual(expect.arrayContaining([a, b]))
      const { counts } = defaultRotation(id)
      expect([a, b].filter((key) => counts[key]).length, `${id}: ${a} / ${b}`).toBeLessThan(2)
    }
  })

  it('count the Forte finishers, and no line outweighs what one field rotation can do', () => {
    expect(defaultRotation('anna').counts['forte:Resonance Skill - Voracity: Eclipse DMG']).toBe(1)
    expect(defaultRotation('jingran').counts['forte:Heavy Attack - Soul Raid DMG']).toBe(2)
    // This line is already all 21 Dreamweavers
    expect(defaultRotation('cantarella').counts['liberation:Diffusion DMG']).toBe(1)
    for (const id of IDS) {
      const { counts, skillLevel } = defaultRotation(id)
      for (const hit of characterHits(id)) expect((counts[hit.key] ?? 0) * hitMultiplier(hit, skillLevel), `${id} ${hit.key}`).toBeLessThan(3000)
    }
  })

  it('reach the optimizer defaults and the DPS score', () => {
    expect(wuwaMetadata('anna').rotation).toEqual(defaultRotation('anna'))
  })
})
