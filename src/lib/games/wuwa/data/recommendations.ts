// Our own recommended Sonata sets per Resonator (data/metadata.ts reads them): what the Recommended build card shows and
// what the DPS score's benchmark may wear. Each option is a list of set ids worn together, best first: one id is the
// whole loadout, two are 2 + a small set's 3 pieces, and Shadow of Shattered Dreams takes one echo (its 4-cost, so it is
// named first) next to 2 + 2 (data/gameData.ts setOptionPieces).
//
// Hand-written from the game's own set and skill text (4.0 datamine), never copied from a guide site; guide builds belong
// in the user's imported presets file, which wins over these. A set is listed only when the Resonator's own kit meets its
// condition (inflicts the status, gains the Shield, heals, deals that kind of hit). Damage sets were ordered by the app's own
// rotation damage. Resonators who are mostly on the team for its main DPS have a list per role (ROLE_SETS), whose team sets
// were ordered by both Resonators' rotation damage together, with the main DPS their buffs suit best. Every entry is
// unverified until the user reviews it.

export const SETS_REVIEWED = '2026-12-30'

export type SetRole = {
  label: string,
  sets: string[][],
  // Worn for what the set gives the others: the DPS score then compares with builds in that same set
  team?: boolean,
}

const support = (...sets: string[][]): SetRole => ({ label: 'Support', sets, team: true })
const ownDamage = (...sets: string[][]): SetRole => ({ label: 'Own damage', sets })

// The usual role first
export const ROLE_SETS: Record<string, SetRole[]> = {
  // No Resonance Liberation DMG, so Snowfall always becomes the next Resonator's Glacio DMG +25%; Moonlit Clouds for a main
  // DPS of another element. Holds 0 Resonance Energy, so Dream of the Lost is always on: in Echo mode that is worth more than
  // Law of Harmony with most Echo Skill main DPS, though each Oblivion there counts as a different Echo Skill for its stacks
  lucilla: [
    { label: 'Glacio Chafe support', sets: [['wishes-of-quiet-snowfall'], ['moonlit-clouds']], team: true },
    { label: 'Echo', sets: [['freezing-frost', 'dream-of-the-lost']] },
    { label: 'Echo support', sets: [['freezing-frost', 'law-of-harmony']], team: true },
    ownDamage(['freezing-frost']),
  ],
  // Midnight Veil for a Havoc main DPS (Camellya)
  sanhua: [support(['moonlit-clouds'], ['midnight-veil']), ownDamage(['freezing-frost'], ['frosty-resolve'])],
  // Inklit Spirits are Coordinated Attacks
  zhezhi: [support(['empyrean-anthem'], ['moonlit-clouds']), ownDamage(['freezing-frost'])],
  // Marcato are Coordinated Attacks; Flaming Clawprint for a Fusion main DPS
  mortefi: [support(['empyrean-anthem'], ['flaming-clawprint'], ['moonlit-clouds']), ownDamage(['molten-rift'])],
  // Chromatic Foam only pays off next to a Fusion main DPS who deals far more than she does
  denia: [ownDamage(['trailblazing-star'], ['molten-rift']), support(['chromatic-foam'])],
  lumi: [support(['moonlit-clouds']), ownDamage(['void-thunder'])],
  // The user's own words (Dec 30 2026): Heart of Sworn Vigil, about equal to Moonlit Clouds at S0R1; Moonlit Clouds with low
  // investment (no Sequences, no signature weapon) or poor Heart of Sworn Vigil echoes. No other set
  suoming: [ownDamage(['heart-of-sworn-vigil']), { label: 'Unison support, low investment', sets: [['moonlit-clouds']], team: true }],
  // Judgment Strike is a Coordinated Attack
  yinlin: [support(['empyrean-anthem'], ['moonlit-clouds']), ownDamage(['void-thunder'])],
  // Thunder Wedge is a Coordinated Attack
  yuanwu: [support(['moonlit-clouds'], ['empyrean-anthem']), ownDamage(['void-thunder'])],
  aalto: [support(['moonlit-clouds']), ownDamage(['sierra-gale'])],
  // Heals the team too
  jianxin: [support(['moonlit-clouds'], ['rejuvenating-glow']), ownDamage(['sierra-gale'])],
  yangyang: [support(['moonlit-clouds']), ownDamage(['sierra-gale'])],
  // Inflicts Aero Erosion: the team's Aero DMG, or more of her own
  ciaccona: [support(['gusts-of-welkin']), ownDamage(['windward-pilgrimage'])],
  // The user's own words (Dec 30 2026): Rejuvenating Glow in general, for Echo and Unison teams alike; Flower of Tinged
  // Yearning with Hsin and Suoming, who get 25% ATK from it
  lily: [
    { label: 'Any team', sets: [['rejuvenating-glow']], team: true },
    { label: 'Unison team (Hsin, Suoming)', sets: [['flower-of-tinged-yearning']], team: true },
  ],
  // Her own damage is worth more than either ATK set; Pact of Neonlight Leap for a main DPS with Tune Break Boost
  lynae: [ownDamage(['rite-of-gilded-revelation'], ['celestial-light']), support(['pact-of-neonlight-leap'])],
  // Dreamweavers are Coordinated Attacks. Midnight Veil for a Havoc main DPS
  cantarella: [support(['midnight-veil'], ['empyrean-anthem']), ownDamage(['havoc-eclipse'])],
  roccia: [support(['midnight-veil'], ['moonlit-clouds']), ownDamage(['havoc-eclipse'])],
  danjin: [ownDamage(['havoc-eclipse']), support(['midnight-veil'])],
}

// Resonators with roles of their own are on the team for its main DPS: a sub DPS on the card (shared/ui/CombatStats.tsx) unless
// they're rated as a support. Danjin is a main DPS, and Lucilla, Lynae and Ciaccona are sub DPS (the user, Jan 1 2027)
export const isSubDps = (charId: string) => charId !== 'danjin' && ROLE_SETS[charId] !== undefined

export const RECOMMENDED_SETS: Record<string, string[][]> = {
  ...Object.fromEntries(Object.entries(ROLE_SETS).map(([id, roles]) => [id, roles.flatMap((role) => role.sets)])),
  // Glacio
  'carlotta': [['frosty-resolve'], ['freezing-frost']],
  'hiyuki': [['wishes-of-quiet-snowfall'], ['freezing-frost']],
  'lingyang': [['freezing-frost'], ['frosty-resolve']],
  // Healers. Glacio Chafe and up to 250% Energy Regen: Song of Feathered Trace's team ATK. No Resonance Liberation DMG, so
  // Wishes of Quiet Snowfall gives a Glacio main DPS its 25%
  'suisui': [['song-of-feathered-trace'], ['wishes-of-quiet-snowfall'], ['rejuvenating-glow']],
  'baizhi': [['rejuvenating-glow'], ['moonlit-clouds']],
  'youhu': [['rejuvenating-glow'], ['moonlit-clouds'], ['frosty-resolve']],

  // Fusion
  'aemeath': [['trailblazing-star'], ['molten-rift']],
  // Tune Concord and self-healing meet Thorns of Ambition, for a team's main DPS
  'anna': [['trailblazing-star'], ['molten-rift'], ['thorns-of-ambition']],
  // ATK from Energy Regen, and 30% DMG at 250% (a switch, off by default)
  'brant': [['tidebreaking-courage'], ['molten-rift']],
  'changli': [['molten-rift'], ['flaming-clawprint']],
  'chixia': [['molten-rift'], ['flaming-clawprint']],
  'encore': [['molten-rift'], ['flaming-clawprint']],
  // Heavy Attack and Echo Skill DMG
  'galbrena': [['molten-rift', 'flamewings-shadow'], ['molten-rift']],
  // A Shield every time he deals damage
  'jingran': [['lamp-of-nether-road'], ['molten-rift', 'crown-of-valor']],
  'lupa': [['flaming-clawprint'], ['molten-rift']],
  // Heals, and raises the team's Off-Tune Buildup Rate
  'mornye': [['halo-of-starry-radiance'], ['rejuvenating-glow']],

  // Electro
  // A Shield twice a second while dealing damage
  'augusta': [['void-thunder', 'crown-of-valor'], ['void-thunder']],
  // Inflicts Electro Flare, and heals
  'buling': [['rejuvenating-glow'], ['flash-of-electric-reflection'], ['heart-of-sworn-vigil']],
  'calcharo': [['void-thunder'], ['lingering-tunes']],
  'hsin': [['heart-of-sworn-vigil'], ['void-thunder']],
  // Hack - Shifting
  'rebecca': [['shadow-of-shattered-dreams', 'void-thunder', 'lingering-tunes'], ['void-thunder']],
  'rover-electro': [['heart-of-sworn-vigil'], ['void-thunder']],
  'xiangli-yao': [['void-thunder'], ['lingering-tunes']],

  // Aero
  'cartethyia': [['windward-pilgrimage'], ['gusts-of-welkin']],
  // A Shield from nearly every attack
  'iuno': [['sierra-gale', 'crown-of-valor'], ['sierra-gale']],
  'jiyan': [['sierra-gale']],
  // Inflicts Tune Strain
  'qingxiao': [['heart-of-evils-purge'], ['sierra-gale']],
  // Heavy Attack and Echo Skill DMG, and casts Echo Skills; Law of Harmony also raises the team's Echo Skill DMG
  'qiuyuan': [['sound-of-true-name'], ['sierra-gale', 'law-of-harmony'], ['sierra-gale']],
  // A healer (the user's own words, Dec 30 2026): the Liberation and Cloudburst Dance heal the team
  'rover-aero': [['rejuvenating-glow'], ['moonlit-clouds']],
  'sigrika': [['sound-of-true-name'], ['sierra-gale']],

  // Spectro
  'jinhsi': [['celestial-light']],
  // Hack - Shifting
  'lucy': [['shadow-of-shattered-dreams', 'celestial-light', 'lingering-tunes'], ['celestial-light']],
  'luuk-herssen': [['rite-of-gilded-revelation'], ['celestial-light']],
  'phoebe': [['eternal-radiance'], ['celestial-light']],
  'rover-spectro': [['eternal-radiance'], ['celestial-light']],
  // Heliacal Ember, from a teammate's Spectro Frazzle, counts for Eternal Radiance
  'zani': [['eternal-radiance'], ['celestial-light']],
  // Heals and spends her own HP, with up to 260% Energy Regen
  'lucielle': [['vow-for-tomorrow'], ['rejuvenating-glow']],
  'the-shorekeeper': [['rejuvenating-glow'], ['moonlit-clouds']],
  'verina': [['rejuvenating-glow'], ['moonlit-clouds']],

  // Havoc
  'camellya': [['havoc-eclipse'], ['lingering-tunes']],
  // Inflicts Havoc Bane; most damage is Resonance Liberation DMG
  'chisa': [['havoc-eclipse', 'thread-of-severed-fate'], ['havoc-eclipse'], ['rejuvenating-glow']],
  // Max Resonance Energy is 0, so Dream of the Lost is always on
  'phrolova': [['havoc-eclipse', 'dream-of-the-lost'], ['havoc-eclipse']],
  'rover-havoc': [['havoc-eclipse'], ['lingering-tunes']],
  // Shields and heals only the wearer: buffs whoever comes in next
  'taoqi': [['moonlit-clouds'], ['midnight-veil']],
  // Inflicts Havoc Bane; most damage is Heavy Attack DMG
  'yangyang-xuanling': [['song-of-feathered-trace'], ['havoc-eclipse']],
}
