import {
  gainsUnison,
  inflictsFusionBurst,
  inflictsNegativeStatus,
  playsTuneStrain,
} from 'lib/games/wuwa/damage/setTriggers'
import type {
  WuwaBuffContext,
  WuwaTeamBuff,
} from 'lib/games/wuwa/team/buffs'

// Weapon passives that help the rest of the team, counted while a teammate holds the weapon, at its Rank. From the community
// datamine (Arikatsu/WutheringWaves_Data, branch 4.0: BinData/weapon/weaponconf.json Desc + DescParams, text from
// Textmaps/en/multi_text/MultiText.json); each entry quotes it. Personal, non-commercial use.
//
// Who can set each one off is in damage/setTriggers.ts (WEAPON_TEAM_TRIGGERS). "Effects of the same name cannot be
// stacked": two teammates with one weapon give it once. The wielder's own part is in damage/weaponEffects.ts, which
// uses the ids here to count an effect once.

const on = (context: WuwaBuffContext) => context.setting !== false

// From Rank 1's amount and what each Rank adds
const ranked = (base: number, step: number) => (c: WuwaBuffContext) => (on(c) ? base + step * (c.giver.refinement - 1) : 0)

type WeaponBuff = Omit<WuwaTeamBuff, 'id' | 'value' | 'toggle' | 'confidence'> & { when: string, base: number, step: number }

const weapon = (id: string, { when, base, step, ...buff }: WeaponBuff, part = ''): WuwaTeamBuff => ({
  ...buff,
  id: `weapon-${id}${part}`,
  toggle: { kind: 'switch', label: when },
  value: ranked(base, step),
  confidence: 'sourced',
})

export const WEAPON_TEAM_BUFFS: Record<string, WuwaTeamBuff[]> = {
  // "Incoming Resonator's ATK is increased by 10% for 14s ... after the wielder casts Outro Skill"
  'static-mist': [weapon('static-mist', {
    label: 'Static Mist: ATK for the incoming Resonator',
    stat: 'atkPct',
    incoming: true,
    when: 'After their Outro',
    base: 10,
    step: 2.5,
  })],
  // "When casting Resonance Skill that heals, increase nearby party members' ATK by 14% for 30s"
  'stellar-symphony': [weapon('stellar-symphony', {
    label: 'Stellar Symphony: ATK for the team after a Resonance Skill that heals',
    stat: 'atkPct',
    when: 'After a healing Resonance Skill',
    base: 14,
    step: 3.5,
  })],
  // "Casting Outro Skill Amplifies the Spectro Frazzle DMG on targets around the active Resonator by 30% for 30s"
  'luminous-hymn': [weapon('luminous-hymn', {
    label: 'Luminous Hymn: Spectro Frazzle DMG Amplified',
    stat: 'amplify:frazzle',
    when: 'After their Outro',
    base: 30,
    step: 7.5,
  })],
  // "When Rover: Aero casts Resonance Skill Unbound Flow, Aero DMG dealt by nearby Resonators on the field is Amplified by 10% for 30s"
  'bloodpacts-pledge': [weapon('bloodpacts-pledge', {
    label: 'Bloodpact\'s Pledge: Aero DMG Amplified after Rover: Aero\'s Unbound Flow',
    stat: 'amplify:all',
    element: 'aeroDmg',
    when: 'After Unbound Flow',
    base: 10,
    step: 4,
  })],
  // "Hitting targets with Aero Erosion reduces their Aero RES by 10% for 20s"
  'woodland-aria': [weapon('woodland-aria', {
    label: 'Woodland Aria: Aero RES of targets with Aero Erosion',
    stat: 'resShred',
    element: 'aeroDmg',
    when: 'After hitting a target with Aero Erosion',
    base: 10,
    step: 1.5,
  })],
  // "If the target has at least 1 stack of Aero Erosion, the DMG taken by the target is Amplified by 20%": the text doesn't
  // say whether that reaches teammates' damage, so it starts off
  'defiers-thorn': [{
    ...weapon('defiers-thorn', {
      label: 'Defier\'s Thorn: DMG taken Amplified with Aero Erosion (unclear whether it helps the team)',
      stat: 'amplify:all',
      offByDefault: true,
      when: 'The target has Aero Erosion',
      base: 20,
      step: 5,
    }),
    confidence: 'unverified',
  }],
  // "Dealing Heavy Attack DMG extends this effect ... Each successful extension gives 24% Fusion DMG Bonus to all Resonators in the team for 30s"
  'wildfire-mark': [weapon('wildfire-mark', {
    label: 'Wildfire Mark: Fusion DMG for the team',
    stat: 'fusionDmg',
    element: 'fusionDmg',
    when: 'After their Heavy Attack DMG',
    base: 24,
    step: 6,
  })],
  // "Casting Intro Skill grants 20% Echo Skill DMG Bonus to all Resonators in the team for 30s"
  'emerald-sentence': [weapon('emerald-sentence', {
    label: 'Emerald Sentence: Echo Skill DMG for the team',
    stat: 'echoDmg',
    when: 'After their Intro Skill',
    base: 20,
    step: 5,
  })],
  // "At max stacks, when Resonators in the team inflict Negative Statuses, they gain 24% All-Attribute DMG Bonus for 15s"
  'kumokiri': [weapon('kumokiri', {
    label: 'Kumokiri: DMG Bonus for Resonators who inflict Negative Statuses',
    stat: 'elementDmg',
    offByDefault: (receiver, _giver, team) => !inflictsNegativeStatus(receiver, [receiver, ...team]),
    when: 'This Resonator inflicts Negative Statuses',
    base: 24,
    step: 6,
  })],
  // "Each time the wielder inflicts Tune Rupture - Shifting or Tune Strain - Shifting during Basic Attacks, all DMG dealt by
  // Resonators in the team is increased by 8% for 30s, up to 3 stacks"
  'spectrum-blaster': [{
    id: 'weapon-spectrum-blaster',
    label: 'Spectrum Blaster: DMG Bonus for the team, per stack',
    stat: 'elementDmg',
    toggle: { kind: 'stacks', label: 'Tune Rupture or Tune Strain inflicted (0-3)', max: 3 },
    value: (c) => (typeof c.setting === 'number' ? Math.min(3, c.setting) : 0) * (8 + 2 * (c.giver.refinement - 1)),
    confidence: 'sourced',
  }],
  // "When the wielder heals Resonators, increases Crit. DMG of all nearby Resonators in the team by 20% for 4s"
  'starfield-calibrator': [weapon('starfield-calibrator', {
    label: 'Starfield Calibrator: Crit DMG for the team while they heal',
    stat: 'critDmg',
    when: 'They keep healing',
    base: 20,
    step: 5,
  })],
  // "after Resonators in the team inflict Fusion Burst or Tune Strain - Shifting, their ATK is increased by 24% for 15s"
  'forged-dwarf-star': [weapon('forged-dwarf-star', {
    label: 'Forged Dwarf Star: ATK for Resonators who inflict Fusion Burst or Tune Strain',
    stat: 'atkPct',
    offByDefault: (receiver, _, team) => !inflictsFusionBurst(receiver, team) && !playsTuneStrain(receiver, team),
    when: 'This Resonator inflicts Fusion Burst or Tune Strain',
    base: 24,
    step: 6,
  })],
  // "After inflicting Glacio Chafe on the target, ... all Resonators in the team gain 24% ATK increase for 30s"
  'freeze-frame': [weapon('freeze-frame', {
    label: 'Freeze Frame: ATK for the team after Glacio Chafe',
    stat: 'atkPct',
    when: 'After Glacio Chafe',
    base: 24,
    step: 6,
  })],
  // "When the wielder has both Snow Taint and Ripples, the ATK of all nearby Resonators in the team is increased by 20%"
  'firstlights-herald': [weapon('firstlights-herald', {
    label: 'Firstlight\'s Herald: ATK for the team after Glacio Chafe and healing',
    stat: 'atkPct',
    when: 'Snow Taint and Ripples',
    base: 20,
    step: 5,
  })],
  // "If the wielder is the active Resonator in the team, Glacio Chafe DMG dealt to all targets within a certain range is
  // Amplified by 20% for 6s": starts off, the wielder has just left when a teammate deals damage
  'frostburn': [weapon('frostburn', {
    label: 'Frostburn: Glacio Chafe DMG Amplified for 6s from the wielder on the field',
    stat: 'amplify:chafe',
    offByDefault: true,
    when: 'Within 6s of their time on the field',
    base: 20,
    step: 5,
  })],
  // "While the wielder is the active Resonator, Electro Flare DMG taken by targets within a certain range is Amplified by 30% for 30s"
  'blooming-jadehaven': [weapon('blooming-jadehaven', {
    label: 'Blooming Jadehaven: Electro Flare DMG Amplified',
    stat: 'amplify:flare',
    when: 'After their time on the field',
    base: 30,
    step: 7.5,
  })],
  // "Inflicting Hack - Shifting ... increases the ATK of Resonators in the team by 24% for 30s"
  'skull-thrasher': [weapon('skull-thrasher', {
    label: 'Skull Thrasher: ATK for the team after Hack - Shifting',
    stat: 'atkPct',
    when: 'After Hack - Shifting',
    base: 24,
    step: 6,
  })],
  // "When the wielder gains Unison while not already having it, they ... grant all Resonators in the team the Binding Mind
  // effect, granting 24% Electro DMG Bonus for 30s"
  'unspoken-rue': [weapon('unspoken-rue', {
    label: 'Unspoken Rue: Electro DMG for the team (Binding Mind)',
    stat: 'electroDmg',
    element: 'electroDmg',
    when: 'After gaining Unison',
    base: 24,
    step: 6,
  })],
  // "All Resonators in the team gain Soothed Soul for 30s when the wielder provides healing with Heavy Attack. When Soothed
  // Soul is active, if a Resonator in the team gains Unison or triggers Unison Response, that Resonator gains 16% ATK ...
  // the active Resonator also gains 24% Echo Skill DMG Bonus for 30s"
  'lullaby': [
    weapon('lullaby', {
      label: 'Lullaby: ATK for Resonators who gain Unison (Soothed Soul)',
      stat: 'atkPct',
      offByDefault: (receiver) => !gainsUnison(receiver),
      when: 'This Resonator gains Unison',
      base: 16,
      step: 4,
    }, '-unison'),
    weapon('lullaby', {
      label: 'Lullaby: Echo Skill DMG for the active Resonator',
      stat: 'echoDmg',
      when: 'After a healing Heavy Attack',
      base: 24,
      step: 6,
    }, '-echo'),
  ],
  // "After the wielder inflicts Tune Concord - Shifting or Tune Rupture - Shifting on a target, ... Resonators in the team deal 24% more DMG ... for 30s"
  'nightmares-desire': [weapon('nightmares-desire', {
    label: 'Nightmare\'s Desire: DMG Bonus for the team after Tune Concord or Tune Rupture',
    stat: 'elementDmg',
    when: 'After Tune Concord or Tune Rupture - Shifting',
    base: 24,
    step: 6,
  })],
  // "At 3 stacks of Final Blaze, consume all stacks ... to increase the ATK of all nearby Resonators in the team by 20% for 30s"
  'meow': [weapon('meow', {
    label: 'Meow: ATK for the team after they spend their own HP',
    stat: 'atkPct',
    when: '3 stacks of Final Blaze',
    base: 20,
    step: 5,
  })],
}
