// Which Resonators can trigger each Sonata set's full-set effect. An effect with a condition starts on only when the
// wearer's own kit meets it, or a teammate brings what it needs (Windward Pilgrimage's Aero Erosion on the target);
// everyone else starts with it off, and can switch it on by hand. Used for the wearer's effects (damage/combatEffects.ts
// SET_FULL_EFFECTS) and for the team buffs of a teammate's set (team/buffs.ts SET_TEAM_BUFFS).
//
// Hand-written from the 4.0 datamine's skill text (reviewed 2026-12-29), checked against the skill data where it says
// (setTriggers.test.ts). Conditions any Resonator meets in an ordinary rotation (Basic Attacks, a Resonance Skill or
// Liberation, coming in) aren't listed.

const who = (...ids: string[]) => new Set(ids)

const FRAZZLE = who('rover-spectro', 'phoebe', 'ciaccona', 'zani')
// Enough of it for 10 stacks. Zani's Heliacal Ember counts for Eternal Radiance ("counted toward the Spectro Frazzle
// stacks"); it comes from teammates' Frazzle, which her default rotation assumes too
const FRAZZLE_STACKS = who('rover-spectro', 'phoebe', 'zani')
const EROSION = who('ciaccona', 'cartethyia')
const HAVOC_BANE = who('chisa', 'yangyang-xuanling')
const FUSION_BURST = who('aemeath', 'denia')
const GLACIO_CHAFE = who('lucilla', 'hiyuki', 'suisui')
const ELECTRO_FLARE = who('buling', 'rover-electro', 'hsin')
const TUNE_RUPTURE = who('lynae', 'aemeath', 'anna')
// Mornye and Lucielle only respond to Tune states, they don't inflict them
const TUNE_STRAIN = who('lynae', 'luuk-herssen', 'denia', 'qingxiao')
const HACK = who('rebecca', 'lucy')
const UNISON = who('hsin', 'suoming', 'jinhsi')
const UNISON_RESPONSE = who('hsin', 'suoming')
// Heal the team; Taoqi, Anna, Danjin and Cartethyia heal only themselves
const HEALERS = who(
  'verina',
  'baizhi',
  'the-shorekeeper',
  'mornye',
  'suisui',
  'lily',
  'lucielle',
  'youhu',
  'buling',
  'chisa',
  'brant',
  'cantarella',
  'iuno',
  'jianxin',
  'rover-aero',
  'rover-electro',
)
// Gain a Shield again and again while attacking, so the short stacks stay up
const SHIELDED = who('augusta', 'iuno', 'jingran')
// "holds up to 0 Resonance Energy"
const NO_ENERGY = who('phrolova', 'lucilla')
const ECHO_SKILL_DMG = who('galbrena', 'phrolova', 'qiuyuan', 'sigrika')
// Skills "considered as casting Echo Skill"; anyone else casts one now and then, for a few seconds of effect
const ECHO_SKILL_CASTS = who('cantarella', 'phrolova', 'qiuyuan', 'lucilla')
// How many more different Echo Skills each casts in a rotation besides their main echo: Qiuyuan's To Teach, To Save and To
// Sacrifice each count as one (Wutheringlab's Galbrena guide says so too), Lucilla's three Oblivions only in her Echo mode
const MORE_ECHO_SKILLS: Record<string, number> = { qiuyuan: 3, lucilla: 3, cantarella: 2, phrolova: 1 }
const ECHO_AND_HEAVY = who('galbrena', 'qiuyuan')
const COORDINATED = who(
  'verina',
  'baizhi',
  'mortefi',
  'yinlin',
  'yuanwu',
  'zhezhi',
  'cantarella',
  'hsin',
  'suoming',
  'lucielle',
)
const LIBERATION_DMG = who('hiyuki')
const SELF_HEAL_AND_CONCORD = who('anna')
// Heal and spend HP themselves
const HEAL_AND_SPEND_HP = who('lucielle', 'buling')

const inflictsAnyStatus = (id: string) => [FRAZZLE_STACKS, FRAZZLE, HAVOC_BANE, FUSION_BURST, GLACIO_CHAFE, ELECTRO_FLARE, EROSION].some((list) => list.has(id))

// The Resonators who pick one of two Resonance Modes, which decides what they inflict and so which sets work for them
export type ResonanceMode = 'tune-rupture' | 'fusion-burst' | 'tune-concord' | 'tune-strain' | 'unison' | 'electro-flare' | 'glacio-chafe' | 'echo'
// The mode they play with these teammates (damage/rotationModes.ts modeInUse reads it from a rotation)
const USUAL_MODE: Record<string, (others: string[]) => ResonanceMode> = {
  // Denia's Fusion Burst mode buffs who inflicts it too
  aemeath: (others) => (others.includes('denia') && !isStrainTeam(others) ? 'fusion-burst' : 'tune-rupture'),
  anna: (others) => (annaInConcord(others) ? 'tune-concord' : 'tune-rupture'),
  denia: (others) => (isStrainTeam(others) ? 'tune-strain' : 'fusion-burst'),
  hsin: (others) => (isFlareTeam(['hsin', ...others]) ? 'electro-flare' : 'unison'),
  lucilla: (others) => (others.some(dealsEchoSkillDmg) ? 'echo' : 'glacio-chafe'),
  lynae: (others) => (isStrainTeam(others) ? 'tune-strain' : 'tune-rupture'),
}
export const TWO_MODES = Object.keys(USUAL_MODE)
export const usualMode = (id: string, team: string[]): ResonanceMode | undefined => USUAL_MODE[id]?.(team.filter((other) => other !== id))
// Whether a list with one mode's Resonators in it holds for this one now: always without modes
const inMode = (list: Set<string>, wanted: ResonanceMode): Trigger => (id, team, mode = usualMode(id, team)) =>
  list.has(id) && (mode === undefined || mode === wanted)

// Rover: Aero turns the statuses teammates put on the target into Aero Erosion
const inflictsErosion = (id: string, team: string[]) => EROSION.has(id) || (id === 'rover-aero' && team.some(inflictsAnyStatus))
// Anna has two Resonance Modes. Tune Rupture for her own damage and next to someone else who inflicts it; Tune Concord for
// anyone else's team, since that Outro also amplifies their Basic Attacks
export const annaInConcord = (others: string[]) => others.some((id) => id !== 'anna') && !others.some((id) => id === 'aemeath' || id === 'lynae')
const inflictsRupture = inMode(TUNE_RUPTURE, 'tune-rupture')
const inflictsStrain = inMode(TUNE_STRAIN, 'tune-strain')
const inflictsBurst = inMode(FUSION_BURST, 'fusion-burst')
const inflictsFlare = inMode(ELECTRO_FLARE, 'electro-flare')
const inflictsTuneState: Trigger = (...args) => inflictsRupture(...args) || inflictsStrain(...args)

// team: the Resonator's teammates, without themselves. mode: the Resonance Mode they're in, the usual one for the team without it
type Trigger = (id: string, team: string[], mode?: ResonanceMode) => boolean
const oneOf = (...lists: Set<string>[]): Trigger => (id) => lists.some((list) => list.has(id))

export const SET_TRIGGERS: Record<string, Trigger> = {
  // The wearer's effects
  'set-reel-of-spliced-memories': inflictsTuneState,
  'set-rejuvenating-glow': oneOf(HEALERS),
  'set-eternal-radiance-crit': oneOf(FRAZZLE),
  'set-eternal-radiance-spectro': (id, team) => [id, ...team].some((one) => FRAZZLE_STACKS.has(one)),
  'set-gusts-of-welkin': inflictsErosion,
  'set-windward-pilgrimage': (id, team) => [id, ...team].some((one) => inflictsErosion(one, [id, ...team].filter((other) => other !== one))),
  'set-dream-of-the-lost': oneOf(NO_ENERGY),
  'set-crown-of-valor': oneOf(SHIELDED),
  'set-law-of-harmony': oneOf(ECHO_SKILL_CASTS),
  'set-flamewings-shadow': oneOf(ECHO_AND_HEAVY),
  'set-thread-of-severed-fate': oneOf(HAVOC_BANE),
  'set-trailblazing-star': (...args) => inflictsBurst(...args) || inflictsRupture(...args),
  'set-chromatic-foam': inflictsBurst,
  'set-sound-of-true-name': oneOf(ECHO_SKILL_DMG),
  'set-wishes-of-quiet-snowfall-glacio': oneOf(GLACIO_CHAFE),
  'set-wishes-of-quiet-snowfall-crit': (id) => GLACIO_CHAFE.has(id) && LIBERATION_DMG.has(id),
  'set-shadow-of-shattered-dreams': oneOf(HACK),
  'set-song-of-feathered-trace-xuanling': oneOf(HAVOC_BANE),
  'set-heart-of-evils-purge': inflictsStrain,
  'set-lamp-of-nether-road': oneOf(SHIELDED),
  'set-heart-of-sworn-vigil': oneOf(ELECTRO_FLARE, UNISON),
  'set-flash-of-electric-reflection': inflictsFlare,
  'set-flower-of-tinged-yearning': oneOf(HEALERS),
  'set-song-of-feathered-trace-chongming': oneOf(GLACIO_CHAFE),
  'set-vow-for-tomorrow': oneOf(HEAL_AND_SPEND_HP),
}

// The team buffs of a teammate's set, with that teammate as the Resonator and the rest as their team
export const SET_TEAM_TRIGGERS: Record<string, Trigger> = {
  'set-reel-of-spliced-memories': inflictsTuneState,
  'set-rejuvenating-glow': oneOf(HEALERS),
  'set-empyrean-anthem': oneOf(COORDINATED),
  'set-gusts-of-welkin': inflictsErosion,
  'set-halo-of-starry-radiance': oneOf(HEALERS),
  'set-chromatic-foam': inflictsBurst,
  'set-song-of-feathered-trace': oneOf(GLACIO_CHAFE),
  'set-wishes-of-quiet-snowfall': oneOf(GLACIO_CHAFE),
  'set-flash-of-electric-reflection': inflictsFlare,
  'set-flower-of-tinged-yearning': oneOf(HEALERS),
  'set-thorns-of-ambition': inMode(SELF_HEAL_AND_CONCORD, 'tune-concord'),
  'set-vow-for-tomorrow': oneOf(HEAL_AND_SPEND_HP),
}

// The team buffs of a teammate's weapon (team/weaponBuffs.ts), by weapon. Lullaby needs healing with a Heavy Attack, Stellar
// Symphony healing with a Resonance Skill
export const WEAPON_TEAM_TRIGGERS: Record<string, Trigger> = {
  'stellar-symphony': oneOf(who('the-shorekeeper', 'baizhi')),
  'bloodpacts-pledge': oneOf(who('rover-aero')),
  'woodland-aria': inflictsErosion,
  'kumokiri': (id, team) => inflictsAnyStatus(id) || inflictsErosion(id, team),
  'spectrum-blaster': inflictsTuneState,
  'starfield-calibrator': oneOf(HEALERS),
  'forged-dwarf-star': (id, team) => inflictsBurst(id, team) || playsTuneStrain(id, team),
  'freeze-frame': oneOf(GLACIO_CHAFE),
  'firstlights-herald': (id) => GLACIO_CHAFE.has(id) && HEALERS.has(id),
  'blooming-jadehaven': oneOf(ELECTRO_FLARE, UNISON_RESPONSE),
  'skull-thrasher': oneOf(HACK),
  'unspoken-rue': oneOf(UNISON),
  'lullaby': oneOf(who('lily')),
  'nightmares-desire': oneOf(TUNE_RUPTURE, SELF_HEAL_AND_CONCORD),
  'meow': oneOf(HEAL_AND_SPEND_HP),
}

// Wishes of Quiet Snowfall's effect goes to whichever comes first: the wearer's own Resonance Liberation DMG, or their
// Outro Skill. Who deals none of that DMG (Lucilla, Suisui) always hands it on
export const spendsSnowfall = (id: string) => LIBERATION_DMG.has(id)

// Whose damage is mostly Echo Skill DMG: Lucilla plays Resonance Mode - Echo for them, Glacio Chafe for everyone else
export const dealsEchoSkillDmg = (id: string) => ECHO_SKILL_DMG.has(id)
// How many different Echo Skills one Resonator casts in this team: their main echo's, and the ones above
export const echoSkillsOf = (id: string, team: string[]) =>
  1 + (id === 'lucilla' && !team.some((other) => other !== id && dealsEchoSkillDmg(other)) ? 0 : MORE_ECHO_SKILLS[id] ?? 0)
// The whole team's, for "echoes with the same name can only trigger this effect once"
export const differentEchoSkills = (team: string[]) => [...new Set(team)].reduce((sum, id) => sum + echoSkillsOf(id, team), 0)

// Who gains Unison themselves, and who also answers it (Unison Response): only those hold Unison Boon
export const gainsUnison = (id: string) => UNISON.has(id)
export const answersUnison = (id: string) => UNISON_RESPONSE.has(id)

// Unison Boon stacks on those who answer. Hsin and Suoming give one each; Hsin's Gleaning Simple Joys (Resonance Mode - Unison)
// adds one and raises the limit from 2 to 3, her Sequence 6 does both again
export const unisonBoonStacks = (team: string[], hsinSequence = 0) => {
  if (isFlareTeam(team)) return 2
  return (team.includes('suoming') ? 1 : 0) + (team.includes('hsin') ? 2 + (hsinSequence >= 6 ? 1 : 0) : 0)
}

// The Boon Hsin or Suoming gets from their own Unison Response: none next to the other, who gives it, or without anyone who gains
// Unison. Without teammates picked, as if the other were there
export function ownUnisonBoonStacks(id: string, teammates: string[], hsinSequence = 0): number {
  const other = id === 'hsin' ? 'suoming' : 'hsin'
  if (teammates.length === 0) return unisonBoonStacks([id, other], hsinSequence)
  if (teammates.includes(other) || !teammates.some(gainsUnison)) return 0
  return unisonBoonStacks([id, ...teammates], hsinSequence)
}

// Who gains Shields again and again on the field (Iuno's Blessing of the Wan Light)
export const gainsShields = (id: string) => SHIELDED.has(id)

// Who puts a Negative Status on enemies. Rover: Aero needs someone else's first; Zani only turns Spectro Frazzle into
// Heliacal Ember, which isn't one
export const inflictsNegativeStatus = (id: string, team: string[]) =>
  id !== 'zani' && (inflictsAnyStatus(id) || inflictsErosion(id, team.filter((other) => other !== id)))
export const inflictsHavocBane = (id: string) => HAVOC_BANE.has(id)
// "Inflicting Spectro Frazzle, Fusion Burst, Glacio Chafe, Aero Erosion, and Electro Flare", or "consuming Havoc Bane", which
// only Yangyang: Xuanling does (Suisui's Sequence 2)
export const setsOffSuisuiCrit = (id: string, team: string[]) => id === 'yangyang-xuanling' || (id !== 'chisa' && inflictsNegativeStatus(id, team))
export const inflictsFusionBurst = (id: string, team: string[] = []) => inflictsBurst(id, team.filter((other) => other !== id))
// Who inflicts each "- Shifting" themselves
export const shiftsTuneRupture = (id: string, team: string[] = []) => inflictsRupture(id, team.filter((other) => other !== id))
export const shiftsTuneStrain = (id: string) => TUNE_STRAIN.has(id)
// The two whose own kit always plays Tune Strain: in their teams Denia and Lynae pick that Resonance Mode too, and Mornye
// has something to respond to
const PLAYS_TUNE_STRAIN = who('luuk-herssen', 'qingxiao')
export const isStrainTeam = (team: string[]) => team.some((id) => PLAYS_TUNE_STRAIN.has(id))
// Who inflicts it in this team, for weapons: Denia and Lynae only in that mode (Fusion Burst and Tune Rupture otherwise)
export const playsTuneStrain = (id: string, team: string[]) => TUNE_STRAIN.has(id) && isStrainTeam([id, ...team])
// "While <Resonator> is in the team, the max stack limit of Tune Strain - Interfered on a target is increased by 1"
const ANSWERS_TUNE_STRAIN = who('lynae', 'mornye', 'luuk-herssen', 'denia', 'qingxiao')
export const strainLimit = (team: string[]) => 1 + new Set(team.filter((id) => ANSWERS_TUNE_STRAIN.has(id))).size
// Everyone's Off-Tune Buildup Rate, in percent: Mornye's Syntony Field and Lucielle's Reel-In Ready each
// give the team 50% more
export const offTuneRate = (team: string[]) => 100 + 50 * ['mornye', 'lucielle'].filter((id) => team.includes(id)).length
// Who responds to Tune Rupture or Tune Concord - Interfered next to Anna, each time for 10 of her Bloodthirst (Rupture: once
// every 8s; Concord: 2 for each of the 5 stacks)
const ANSWERS_ANNA = { rupture: who('lynae', 'aemeath', 'mornye', 'lucielle'), concord: who('lucielle') }
export const bloodthirstPerRotation = (others: string[]) => {
  const answers = annaInConcord(others) ? ANSWERS_ANNA.concord : ANSWERS_ANNA.rupture
  return 40 + 10 * (1 + others.filter((id) => answers.has(id)).length)
}
// Hsin plays Resonance Mode - Electro Flare with the others who inflict it, Unison with Suoming (or nobody)
// A Manifold Unison needs someone else's Unison, so she plays Electro Flare with teammates who never gain it as well
export const isFlareTeam = (team: string[]) => {
  const others = team.filter((id) => id !== 'hsin')
  if (!team.includes('hsin') || others.length === 0 || others.includes('suoming')) return false
  return others.some((id) => id === 'rover-electro' || id === 'buling') || !others.some(gainsUnison)
}
// Someone in it gets Unison: Hsin doesn't while she plays Electro Flare
export const isUnisonTeam = (team: string[]) => team.some((id) => gainsUnison(id) && !(id === 'hsin' && isFlareTeam(team)))
export const shiftsHack = (id: string) => HACK.has(id)

// More of the lists above, for weapons' conditions (damage/weaponEffects.ts)
export const inflictsGlacioChafe = (id: string) => GLACIO_CHAFE.has(id)
export const inflictsElectroFlare = (id: string) => ELECTRO_FLARE.has(id)
// Zani only uses up what others inflict
export const inflictsSpectroFrazzle = (id: string) => id !== 'zani' && FRAZZLE.has(id)
export const inflictsAeroErosion = (id: string, team: string[]) => inflictsErosion(id, team.filter((other) => other !== id))
export const healsTeam = (id: string) => HEALERS.has(id)
export const castsEchoSkills = (id: string) => ECHO_SKILL_CASTS.has(id)
export const dealsEchoAndHeavy = (id: string) => ECHO_AND_HEAVY.has(id)
export const hasCoordinatedAttacks = (id: string) => COORDINATED.has(id)
export const shiftsTuneConcord = (id: string) => SELF_HEAL_AND_CONCORD.has(id)
// Anna only does in the teams where she plays Tune Concord
export const isInConcord = (id: string, team: string[]) => shiftsTuneConcord(id) && annaInConcord(team)
export const answersTuneRupture = (id: string) => ANSWERS_ANNA.rupture.has(id)
// Spend Concerto Energy without leaving: Camellya's Ephemeral (70), and Suoming's Rift Cleaver with Unison (20), which makes
// her Seal Master, a state that starts off
export const spendsConcerto = (id: string, isOn: (settingId: string) => boolean) => id === 'camellya' || (id === 'suoming' && isOn('suoming-seal-master'))

export const NOT_TRIGGERED = 'This kit doesn\'t trigger it'

// The wearer's set effects that start other than their usual way: off when the kit can't trigger them, and Flower of
// Tinged Yearning at 1 for healers who never get Unison
export function setEffectStarts(charId: string, teammates: string[], mode?: ResonanceMode): Record<string, boolean | number> {
  const team = teammates.filter((id) => id !== charId)
  const starts: Record<string, boolean | number> = {}
  for (const [id, trigger] of Object.entries(SET_TRIGGERS)) if (!trigger(charId, team, mode)) starts[id] = false
  if (HEALERS.has(charId) && !UNISON.has(charId)) starts['set-flower-of-tinged-yearning'] = 1
  starts['set-halo-of-starry-radiance'] = HEALERS.has(charId) ? Math.min(125, offTuneRate([charId, ...team])) : 0
  starts['set-law-of-harmony-echo'] = Math.min(4, echoSkillsOf(charId, team))
  return starts
}

// The same for a teammate's weapon
export function teamWeaponUntriggered(weaponId: string, giverId: string, team: string[]): boolean {
  const trigger = WEAPON_TEAM_TRIGGERS[weaponId]
  return trigger !== undefined && !trigger(giverId, team.filter((id) => id !== giverId))
}

// Whether a teammate's set buff starts off because their kit can't trigger it
export function teamSetUntriggered(buffId: string, giverId: string, team: string[]): boolean {
  const trigger = SET_TEAM_TRIGGERS[buffId]
  return trigger !== undefined && !trigger(giverId, team.filter((id) => id !== giverId))
}
