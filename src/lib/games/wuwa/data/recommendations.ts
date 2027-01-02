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
// unverified until the user reviews it. Reviewed and fine as they are (Jan 1 2027): Augusta, Brant, Buling, Cartethyia, Chisa, Iuno,
// Lucielle, Lupa, Qiuyuan and Rover (Electro).

import {
  gainsUnison,
  isUnisonTeam,
  type ResonanceMode,
} from 'lib/games/wuwa/damage/setTriggers'

export const SETS_REVIEWED = '2027-01-01'

// setOf: the full set a teammate wears, '' for none, undefined when it isn't known (they then wear what the team calls for)
export type SetContext = { teammates: string[], setOf?: (id: string) => string | undefined }

export type SetRole = {
  label: string,
  sets: string[][],
  // Worn for what the set gives the others: the DPS score then compares with builds in that same set
  team?: boolean,
  // The Resonance Mode these sets are for: they come first while the Resonator is in it
  mode?: ResonanceMode,
  // The teams these sets are for, before any mode's
  when?: (context: SetContext) => boolean,
}

const support = (...sets: string[][]): SetRole => ({ label: 'Support', sets, team: true })
// The user's own words (Jan 1 2027): with Aemeath, and Lupa on Moonlit Clouds, Denia's best set is Flaming Clawprint
const withAemeathAndLupa = ({ teammates, setOf }: SetContext) =>
  teammates.includes('aemeath') && teammates.includes('lupa') && (setOf?.('lupa') ?? 'moonlit-clouds') === 'moonlit-clouds'

const ownDamage = (...sets: string[][]): SetRole => ({ label: 'Own damage', sets })

// The usual role first
export const ROLE_SETS: Record<string, SetRole[]> = {
  // The user's own words (Jan 1 2027): Thorns of Ambition when focused on Concord mode, Pact of Neonlight Leap in Rupture mode
  anna: [
    { label: 'Tune Concord', sets: [['thorns-of-ambition']], team: true, mode: 'tune-concord' },
    { label: 'Tune Rupture', sets: [['pact-of-neonlight-leap']], team: true, mode: 'tune-rupture' },
  ],
  // No Resonance Liberation DMG, so Snowfall always becomes the next Resonator's Glacio DMG +25%; Moonlit Clouds for a main
  // DPS of another element. Holds 0 Resonance Energy, so Dream of the Lost is always on: in Echo mode that is worth more than
  // Law of Harmony with most Echo Skill main DPS, though each Oblivion there counts as a different Echo Skill for its stacks
  // The user's own words (Jan 1 2027): Wishes of Quiet Snowfall in Glacio Chafe mode, sometimes Moonlit Clouds
  lucilla: [
    { label: 'Glacio Chafe support', sets: [['wishes-of-quiet-snowfall'], ['moonlit-clouds']], team: true, mode: 'glacio-chafe' },
    { label: 'Echo', sets: [['freezing-frost', 'dream-of-the-lost']], mode: 'echo' },
    { label: 'Echo support', sets: [['freezing-frost', 'law-of-harmony']], team: true, mode: 'echo' },
  ],
  // Midnight Veil for a Havoc main DPS (Camellya)
  sanhua: [support(['moonlit-clouds'], ['midnight-veil']), ownDamage(['freezing-frost'], ['frosty-resolve'])],
  // Inklit Spirits are Coordinated Attacks
  zhezhi: [support(['empyrean-anthem'], ['moonlit-clouds']), ownDamage(['freezing-frost'])],
  // Marcato are Coordinated Attacks; Flaming Clawprint for a Fusion main DPS
  mortefi: [support(['empyrean-anthem'], ['flaming-clawprint'], ['moonlit-clouds']), ownDamage(['molten-rift'])],
  // The user's own words (Jan 1 2027): Chromatic Foam in Fusion Burst mode, Reel of Spliced Memories in Tune Strain mode
  denia: [
    { label: 'Fusion Burst', sets: [['chromatic-foam']], team: true, mode: 'fusion-burst' },
    { label: 'Tune Strain', sets: [['reel-of-spliced-memories']], team: true, mode: 'tune-strain' },
    { label: 'Aemeath and Lupa (on Moonlit Clouds)', sets: [['flaming-clawprint']], team: true, when: withAemeathAndLupa },
  ],
  lumi: [support(['moonlit-clouds']), ownDamage(['void-thunder'])],
  // The user's own words (Dec 30 2026): Heart of Sworn Vigil, about equal to Moonlit Clouds at S0R1; Moonlit Clouds with low
  // investment (no Sequences, no signature weapon) or poor Heart of Sworn Vigil echoes. No other set
  // Jan 1 2027: Heart of Sworn Vigil in a Unison team. Moonlit Clouds first in the others is our reading of both
  suoming: [
    ownDamage(['heart-of-sworn-vigil']),
    {
      label: 'Low investment, or no Unison team',
      sets: [['moonlit-clouds']],
      team: true,
      // With her, Hsin always plays Unison
      when: ({ teammates }) => teammates.length > 0 && !teammates.some(gainsUnison),
    },
  ],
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
  // The user's own words (Jan 1 2027): Flower of Tinged Yearning in Unison teams, Rejuvenating Glow in Echo teams (and, by us,
  // in the rest: only Unison adds to Flower)
  lily: [
    { label: 'Echo team', sets: [['rejuvenating-glow']], team: true, when: ({ teammates }) => !isUnisonTeam(teammates) },
    { label: 'Unison team', sets: [['flower-of-tinged-yearning']], team: true, when: ({ teammates }) => isUnisonTeam(teammates) },
  ],
  // Only one good set each, in the user's own words (Jan 1 2027), both for the next Resonator's ATK
  lynae: [support(['pact-of-neonlight-leap'])],
  rebecca: [support(['moonlit-clouds'])],
  // Dreamweavers are Coordinated Attacks. Midnight Veil for a Havoc main DPS
  cantarella: [support(['midnight-veil'], ['empyrean-anthem']), ownDamage(['havoc-eclipse'])],
  roccia: [support(['midnight-veil'], ['moonlit-clouds']), ownDamage(['havoc-eclipse'])],
  danjin: [ownDamage(['havoc-eclipse']), support(['midnight-veil'])],
}

// The roles with the ones for this team or Resonance Mode (damage/rotationModes.ts modeInUse) first, as the active ones
export function rolesFor(charId: string, mode: ResonanceMode | undefined, context: SetContext): (SetRole & { active: boolean })[] | undefined {
  const rank = (role: SetRole) => (role.when ? (role.when(context) ? 2 : -1) : mode !== undefined && role.mode === mode ? 1 : 0)
  const roles = ROLE_SETS[charId]?.toSorted((a, b) => rank(b) - rank(a))
  return roles?.map((role) => ({ ...role, active: rank(role) > 0 && rank(role) === rank(roles[0]) }))
}

// Sets for one team, before the usual ones, for Resonators without roles
export const TEAM_SETS: Record<string, { sets: string[][], when: (context: SetContext) => boolean }> = {
  // So that Denia can wear Flaming Clawprint there
  lupa: { sets: [['moonlit-clouds']], when: ({ teammates }) => teammates.includes('aemeath') && teammates.includes('denia') },
}

// Resonators with roles of their own are on the team for its main DPS: a sub DPS on the card (shared/ui/CombatStats.tsx) unless
// they're rated as a support. Danjin is a main DPS, and Lucilla, Lynae and Ciaccona are sub DPS (the user, Jan 1 2027)
export const isSubDps = (charId: string) => charId !== 'danjin' && ROLE_SETS[charId] !== undefined

export const RECOMMENDED_SETS: Record<string, string[][]> = {
  ...Object.fromEntries(Object.entries(ROLE_SETS).map(([id, roles]) => [id, roles.flatMap((role) => role.sets)])),
  // Glacio
  'carlotta': [['frosty-resolve'], ['freezing-frost']],
  // Only one good set (the user, Jan 1 2027), like Galbrena, Jingran and Hsin below
  'hiyuki': [['wishes-of-quiet-snowfall']],
  'lingyang': [['freezing-frost'], ['frosty-resolve']],
  // Healers. Suisui inflicts Glacio Chafe and has up to 250% Energy Regen: Song of Feathered Trace's team ATK, then Rejuvenating
  // Glow (the user, Jan 1 2027)
  'suisui': [['song-of-feathered-trace'], ['rejuvenating-glow']],
  'baizhi': [['rejuvenating-glow'], ['moonlit-clouds']],
  'youhu': [['rejuvenating-glow'], ['moonlit-clouds'], ['frosty-resolve']],

  // Fusion
  // Only one good set (the user, Jan 1 2027), in both modes
  'aemeath': [['trailblazing-star']],
  // ATK from Energy Regen, and 30% DMG once the build has 250%
  'brant': [['tidebreaking-courage'], ['molten-rift']],
  'changli': [['molten-rift'], ['flaming-clawprint']],
  'chixia': [['molten-rift'], ['flaming-clawprint']],
  'encore': [['molten-rift'], ['flaming-clawprint']],
  // Heavy Attack and Echo Skill DMG
  'galbrena': [['molten-rift', 'flamewings-shadow']],
  // A Shield every time he deals damage
  'jingran': [['lamp-of-nether-road']],
  'lupa': [['flaming-clawprint'], ['molten-rift']],
  // Heals, and raises the team's Off-Tune Buildup Rate. In this order (the user, Jan 1 2027)
  'mornye': [['halo-of-starry-radiance'], ['rejuvenating-glow']],

  // Electro
  // A Shield twice a second while dealing damage
  'augusta': [['void-thunder', 'crown-of-valor'], ['void-thunder']],
  // Inflicts Electro Flare, and heals
  'buling': [['rejuvenating-glow'], ['flash-of-electric-reflection'], ['heart-of-sworn-vigil']],
  'calcharo': [['void-thunder'], ['lingering-tunes']],
  // In both modes
  'hsin': [['heart-of-sworn-vigil']],
  'rover-electro': [['heart-of-sworn-vigil'], ['void-thunder']],
  'xiangli-yao': [['void-thunder'], ['lingering-tunes']],

  // Aero
  'cartethyia': [['windward-pilgrimage'], ['gusts-of-welkin']],
  // A Shield from nearly every attack
  'iuno': [['sierra-gale', 'crown-of-valor'], ['sierra-gale']],
  'jiyan': [['sierra-gale']],
  // Inflicts Tune Strain
  'qingxiao': [['heart-of-evils-purge']],
  // Heavy Attack and Echo Skill DMG, and casts Echo Skills; Law of Harmony also raises the team's Echo Skill DMG
  'qiuyuan': [['sound-of-true-name'], ['sierra-gale', 'law-of-harmony'], ['sierra-gale']],
  // A healer (the user's own words, Dec 30 2026): the Liberation and Cloudburst Dance heal the team
  'rover-aero': [['rejuvenating-glow'], ['moonlit-clouds']],
  // Only one good set each (the user, Jan 1 2027), like Qingxiao, Luuk Herssen and Yangyang (Xuanling)
  'sigrika': [['sound-of-true-name']],

  // Spectro
  'jinhsi': [['celestial-light']],
  // Hack - Shifting. From the user (Jan 1 2027): always Shadow of Shattered Dreams, with two different 2-pieces: Spectro DMG (any of
  // the four sets) first, else ATK or Energy Regen
  'lucy': [
    ['shadow-of-shattered-dreams', 'rite-of-gilded-revelation', 'pact-of-neonlight-leap'],
    ['shadow-of-shattered-dreams', 'celestial-light', 'eternal-radiance'],
    ['shadow-of-shattered-dreams', 'rite-of-gilded-revelation', 'lingering-tunes'],
    ['shadow-of-shattered-dreams', 'rite-of-gilded-revelation', 'moonlit-clouds'],
  ],
  'luuk-herssen': [['rite-of-gilded-revelation']],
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
  'yangyang-xuanling': [['song-of-feathered-trace']],
}
