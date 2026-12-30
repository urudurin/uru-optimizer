// Our own recommended Sonata sets per Resonator (data/metadata.ts reads them): what the Recommended build card shows and
// what the DPS score's benchmark may wear. Each option is a list of set ids worn together, best first: one id is the
// whole loadout, two are 2 + a small set's 3 pieces, and Shadow of Shattered Dreams takes one echo (its 4-cost, so it is
// named first) next to 2 + 2 (data/gameData.ts setOptionPieces).
//
// Hand-written from the game's own set and skill text (4.0 datamine), never copied from a guide site; guide builds belong
// in the user's imported presets file, which wins over these. A set is listed only when the Resonator's own kit meets its
// condition (inflicts the status, gains the Shield, heals, deals that kind of hit), and the damage sets were ordered by the
// app's own rotation damage. Every entry is unverified until the user reviews it.

export const SETS_REVIEWED = '2026-12-29'

export const RECOMMENDED_SETS: Record<string, string[][]> = {
  // Glacio
  'carlotta': [['frosty-resolve'], ['freezing-frost']],
  'hiyuki': [['wishes-of-quiet-snowfall'], ['freezing-frost']],
  'lingyang': [['freezing-frost'], ['frosty-resolve']],
  // Holds 0 Resonance Energy, so Dream of the Lost is always on; no Resonance Liberation DMG for Snowfall's Crit Rate
  'lucilla': [['freezing-frost', 'dream-of-the-lost'], ['freezing-frost'], ['wishes-of-quiet-snowfall']],
  'sanhua': [['freezing-frost'], ['frosty-resolve'], ['moonlit-clouds']],
  // Inklit Spirits are Coordinated Attacks
  'zhezhi': [['freezing-frost'], ['empyrean-anthem'], ['moonlit-clouds']],
  // Healers. Glacio Chafe and up to 250% Energy Regen: Song of Feathered Trace's team ATK
  'suisui': [['song-of-feathered-trace'], ['rejuvenating-glow']],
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
  'denia': [['trailblazing-star'], ['molten-rift'], ['chromatic-foam']],
  'encore': [['molten-rift'], ['flaming-clawprint']],
  // Heavy Attack and Echo Skill DMG
  'galbrena': [['molten-rift', 'flamewings-shadow'], ['molten-rift']],
  // A Shield every time he deals damage
  'jingran': [['lamp-of-nether-road'], ['molten-rift', 'crown-of-valor']],
  'lupa': [['flaming-clawprint'], ['molten-rift']],
  // Marcato are Coordinated Attacks
  'mortefi': [['empyrean-anthem'], ['molten-rift'], ['moonlit-clouds']],
  // Heals, and raises the team's Off-Tune Buildup Rate
  'mornye': [['halo-of-starry-radiance'], ['rejuvenating-glow']],

  // Electro
  // A Shield twice a second while dealing damage
  'augusta': [['void-thunder', 'crown-of-valor'], ['void-thunder']],
  // Inflicts Electro Flare, and heals
  'buling': [['rejuvenating-glow'], ['flash-of-electric-reflection'], ['heart-of-sworn-vigil']],
  'calcharo': [['void-thunder'], ['lingering-tunes']],
  'hsin': [['heart-of-sworn-vigil'], ['void-thunder']],
  'lumi': [['void-thunder'], ['moonlit-clouds']],
  // Hack - Shifting
  'rebecca': [['shadow-of-shattered-dreams', 'void-thunder', 'lingering-tunes'], ['void-thunder']],
  'rover-electro': [['heart-of-sworn-vigil'], ['void-thunder']],
  'suoming': [['heart-of-sworn-vigil'], ['void-thunder']],
  'xiangli-yao': [['void-thunder'], ['lingering-tunes']],
  // Judgment Strike is a Coordinated Attack
  'yinlin': [['void-thunder'], ['empyrean-anthem'], ['moonlit-clouds']],
  // Thunder Wedge is a Coordinated Attack
  'yuanwu': [['void-thunder'], ['empyrean-anthem'], ['moonlit-clouds']],

  // Aero
  'aalto': [['sierra-gale'], ['moonlit-clouds']],
  'cartethyia': [['windward-pilgrimage'], ['gusts-of-welkin']],
  // Inflicts Aero Erosion: the team's Aero DMG, or more of her own
  'ciaccona': [['gusts-of-welkin'], ['windward-pilgrimage']],
  // A Shield from nearly every attack
  'iuno': [['sierra-gale', 'crown-of-valor'], ['sierra-gale']],
  'jianxin': [['sierra-gale'], ['moonlit-clouds']],
  'jiyan': [['sierra-gale']],
  // Inflicts Tune Strain
  'qingxiao': [['heart-of-evils-purge'], ['sierra-gale']],
  // Heavy Attack and Echo Skill DMG, and casts Echo Skills; Law of Harmony also raises the team's Echo Skill DMG
  'qiuyuan': [['sound-of-true-name'], ['sierra-gale', 'law-of-harmony'], ['sierra-gale']],
  // Aero Erosion only in place of a teammate's statuses, so not Windward Pilgrimage; heals with the Liberation
  'rover-aero': [['sierra-gale'], ['rejuvenating-glow']],
  'sigrika': [['sound-of-true-name'], ['sierra-gale']],
  'yangyang': [['sierra-gale'], ['moonlit-clouds']],

  // Spectro
  'jinhsi': [['celestial-light']],
  // Hack - Shifting
  'lucy': [['shadow-of-shattered-dreams', 'celestial-light', 'lingering-tunes'], ['celestial-light']],
  'luuk-herssen': [['rite-of-gilded-revelation'], ['celestial-light']],
  // Pact of Neonlight Leap: ATK for the Resonator who comes in next
  'lynae': [['rite-of-gilded-revelation'], ['pact-of-neonlight-leap'], ['celestial-light']],
  'phoebe': [['eternal-radiance'], ['celestial-light']],
  'rover-spectro': [['eternal-radiance'], ['celestial-light']],
  // Heliacal Ember, from a teammate's Spectro Frazzle, counts for Eternal Radiance
  'zani': [['eternal-radiance'], ['celestial-light']],
  // Her ATK buff is for Unison teams, who get 25% ATK from Flower of Tinged Yearning; Rejuvenating Glow for the rest
  'lily': [['flower-of-tinged-yearning'], ['rejuvenating-glow']],
  // Heals and spends her own HP, with up to 260% Energy Regen
  'lucielle': [['vow-for-tomorrow'], ['rejuvenating-glow']],
  'the-shorekeeper': [['rejuvenating-glow'], ['moonlit-clouds']],
  'verina': [['rejuvenating-glow'], ['moonlit-clouds']],

  // Havoc
  'camellya': [['havoc-eclipse'], ['lingering-tunes']],
  // Dreamweavers are Coordinated Attacks
  'cantarella': [['havoc-eclipse'], ['empyrean-anthem'], ['midnight-veil']],
  // Inflicts Havoc Bane; most damage is Resonance Liberation DMG
  'chisa': [['havoc-eclipse', 'thread-of-severed-fate'], ['havoc-eclipse'], ['rejuvenating-glow']],
  'danjin': [['havoc-eclipse'], ['midnight-veil']],
  // Max Resonance Energy is 0, so Dream of the Lost is always on
  'phrolova': [['havoc-eclipse', 'dream-of-the-lost'], ['havoc-eclipse']],
  'roccia': [['havoc-eclipse'], ['midnight-veil'], ['moonlit-clouds']],
  'rover-havoc': [['havoc-eclipse'], ['lingering-tunes']],
  // Shields and heals only the wearer: buffs whoever comes in next
  'taoqi': [['moonlit-clouds'], ['midnight-veil']],
  // Inflicts Havoc Bane; most damage is Heavy Attack DMG
  'yangyang-xuanling': [['song-of-feathered-trace'], ['havoc-eclipse']],
}
