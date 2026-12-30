import {
  buildEncoreImages,
  mergeImages,
} from 'lib/games/wuwa/data/images'
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

const image = (name: string) => `https://api-v2.encore.moe/resource/Data/${name}.webp`

// Small copies of encore.moe's lists, just the fields the image map reads
const CHARACTERS = {
  roleList: [
    { Id: 1311, Name: 'Hsin', RoleHeadIcon: image('head_75') },
    { Id: 1604, Name: 'Rover: Havoc', RoleHeadIcon: image('head_5') },
    { Id: 1605, Name: 'Rover: Havoc', RoleHeadIcon: image('head_4') },
  ],
}
const WEAPONS = { weapons: [{ Id: 1, Name: 'Abyss Surges', Icon: image('weapon') }] }
const ECHOES = {
  Echo: [
    { Id: 6020067, Name: 'Jué', IconMiddle: image('other') },
    { Id: 6000059, Name: 'Jué', IconMiddle: image('jue'), FetterGroups: [{ Id: 5, Name: 'Celestial Light', Icon: image('light') }] },
  ],
}

describe('WuWa images from encore.moe', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('matches Resonators, weapons, echoes and sets to our ids by name', () => {
    const images = buildEncoreImages([CHARACTERS, WEAPONS, ECHOES])
    expect(images.characters.hsin).toEqual({ icon: image('head_75'), encoreId: 1311 })
    expect(images.weapons['abyss-surges']).toBe(image('weapon'))
    expect(images.sets['celestial-light']).toBe(image('light'))
  })

  it('picks one icon for a Rover, and the lowest id for a repeated echo name', () => {
    const images = buildEncoreImages([CHARACTERS, WEAPONS, ECHOES])
    expect(images.characters['rover-havoc'].encoreId).toBe(1605)
    expect(Object.values(images.echoes)).toEqual([image('jue')])
  })

  it('skips bad data and images from anywhere else', () => {
    const bad = { roleList: [null, 5, { Name: 'Hsin' }, { Id: 1311, Name: 'Hsin', RoleHeadIcon: 'https://example.com/a.webp' }] }
    expect(buildEncoreImages([bad, undefined, 'x'])).toEqual({ characters: {}, weapons: {}, echoes: {}, sets: {} })
  })

  it('puts the user\'s own images first', () => {
    const encore = buildEncoreImages([CHARACTERS, WEAPONS, ECHOES])
    const merged = mergeImages({ 'hsin': { portrait: 'mine.png' }, 'rover-havoc': { portrait: 'r.png', icon: 'r-icon.png' } }, encore)
    expect(merged.characters.hsin).toEqual({ portrait: 'mine.png', icon: image('head_75') })
    expect(merged.characters['rover-havoc']).toEqual({ portrait: 'r.png', icon: 'r-icon.png' })
    expect(mergeImages({ hsin: { portrait: 'mine.png' } }, undefined).characters.hsin).toEqual({ portrait: 'mine.png' })
  })

  it('keeps the lists that load, and finds full art in the Resonator\'s own record', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/character/1311')) return new Response(JSON.stringify({ FormationRoleCard: image('pile') }))
        if (url.endsWith('/character')) return new Response(JSON.stringify(CHARACTERS))
        return new Response('', { status: 503 })
      }),
    )
    const { loadEncoreImages, loadPortrait } = await import('lib/games/wuwa/data/images')
    expect((await loadEncoreImages())?.characters.hsin.icon).toBe(image('head_75'))
    expect(await loadPortrait('hsin')).toBe(image('pile'))
    expect(await loadPortrait('nobody')).toBeUndefined()
  })

  it('leaves the images out when encore.moe can\'t be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('offline'))))
    const { loadEncoreImages, loadPortrait } = await import('lib/games/wuwa/data/images')
    expect(await loadEncoreImages()).toBeUndefined()
    expect(await loadPortrait('hsin')).toBeUndefined()
  })
})
