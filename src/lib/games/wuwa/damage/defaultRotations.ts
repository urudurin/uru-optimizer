// The rotation a Resonator starts with (and the Rotation card's Default), as counts by line.
// Our own estimates, unverified, reviewed 2026-12-29: about 20-25 seconds of one Resonator's time on the field against one
// enemy, or a support's usual hits, including one Intro Skill and one Outro Skill. Costs, cooldowns and how states follow each other come from
// the datamine's skill text; how many strings fit in between is our guess.
//
// Lines that exclude each other (press or hold, two forms of one attack, two modes) are never counted together, and Dodge
// Counters are left out. A Resonator who responds to Tune Rupture or Hack counts one Response, for one
// Tune Break by the team in that time; Tune Concord Responses and Tune Break itself are left for you to add. Negative Status
// lines are in statusDamage.ts DEFAULT_STATUS_LINES. Some lines already hold every
// hit of a skill (Cantarella's Diffusion is all 21 Dreamweavers), so those count once.

type Counts = Record<string, number>

// Counts by section and line label, without the ' DMG' or ' Damage' at the label's end
export type DefaultRotationSpec = Partial<Record<'normal' | 'skill' | 'liberation' | 'intro' | 'forte' | 'outro', Counts>>

// The stages of one string, 'Stage 1' to 'Stage 4', each counted n times
function stages(prefix: string, from: number, to: number, n = 1): Counts {
  const counts: Counts = {}
  for (let stage = from; stage <= to; stage++) counts[`${prefix} ${stage}`] = n
  return counts
}

const INTRO: Counts = { Skill: 1 }

export const DEFAULT_ROTATIONS: Record<string, DefaultRotationSpec> = {
  // Aero
  // Six Mist Bullets from the avatar, six more from Mist Drops
  'aalto': { normal: stages('Stage', 1, 5, 2), skill: { 'Mist Bullet': 6 }, liberation: { Skill: 1 }, intro: INTRO, forte: { 'Mist Bullet': 6 } },
  // Tonics keep coming off the field for as long as the Recital lasts
  'ciaccona': {
    normal: stages('Stage', 1, 4, 2),
    skill: { Skill: 2 },
    liberation: { 'Improvised Symphonic Poem Skill': 1, 'Symphonic Poem: Tonic': 10 },
    intro: INTRO,
    forte: { 'Quadruple Downbeat': 1 },
  },
  // Cartethyia's own strings first, then Fleurdelys (12s) up to Blade of Howling Squall
  'cartethyia': {
    normal: { ...stages('Stage', 1, 4), 'Heavy Attack': 1, 'Mid-air Attack 3 Sword Shadows Recalled': 1 },
    skill: { Skill: 1 },
    liberation: { 'Blade of Howling Squall': 1 },
    intro: { 'Sword to Mark Tide\'s Trace': 1 },
    forte: {
      ...stages('Basic Attack Stage', 1, 5, 2),
      ...stages('Mid-air Attack', 1, 2),
      'Heavy Attack': 1,
      'Enhanced Heavy Attack': 1,
      'Sword to Answer Waves\' Call': 1,
      'May Tempest Break the Tides': 1,
    },
  },
  // Both phases of the Lunar Cycle; the Moonbow attacks spend Sentience, so they are the enhanced ones
  'iuno': {
    normal: stages('Moonring - Basic Attack', 1, 3),
    skill: { 'Pulse of Origins': 1, 'Closing Refrain': 1, 'Unfinished Refrain': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: {
      'Flux - Moonbow': 2,
      'Flux - Moonring': 1,
      ...stages('Enhanced Moonbow - Basic Attack', 1, 3, 2),
      'Enhanced Arc Beyond the Edge': 2,
      'Absolute Fullness': 1,
    },
    outro: { 'From Gloom to Gleam': 1 },
  },
  'jianxin': {
    normal: stages('Stage', 1, 4),
    skill: { 'Chi Counter': 1 },
    liberation: { 'Resonance Liberation Continuous': 10, 'Resonance Liberation Explosion': 1 },
    intro: INTRO,
    forte: { 'Zhoutian Progress Continuous': 12, 'Minor Zhoutian Shock': 1, 'Major Zhoutian: Inner Shock': 1, 'Major Zhoutian: Outer Shock': 1 },
  },
  // About eight lances in Qingloong Mode's 10s
  'jiyan': {
    normal: stages('Stage', 1, 5),
    skill: { Skill: 2 },
    liberation: { 'Lance of Qingloong Stage 1': 3, 'Lance Of Qingloong Stage 2': 3, 'Lance Of Qingloong Stage 3': 2 },
    intro: INTRO,
    forte: { 'Emerald Storm: Finale': 1 },
    outro: { 'Discipline Coordinated Attack, up to 2': 2 },
  },
  // Heart Sword Intent fills during Ephemeral Transcendence, then Heaven's Reckoning
  'qingxiao': {
    normal: { ...stages('Basic Attack - Stringblade Stage', 1, 4, 2), 'Heavy Attack - Stringblade': 1 },
    skill: { 'Severing Note: Judgement': 1, 'Severing Note: Ascendant': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { ...stages('Basic Attack - Ephemeral Transcendence Stage', 1, 4, 2), 'Heaven\'s Reckoning: Ephemeral Transcendence': 1 },
    outro: { 'Lingering Song': 1 },
  },
  // The Intro Skill gives 400 of the 600 Swordster's Soliloquy, one Inkwash string the rest
  'qiuyuan': {
    skill: { Skill: 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: {
      ...stages('Thus Spoke the Blade: Inkwash Stage', 1, 4),
      'Thus Spoke the Blade: To Teach': 1,
      'Thus Spoke the Blade: To Save': 1,
      'Thus Spoke the Blade: To Sacrifice': 1,
    },
    outro: { 'Strike Before Ready': 1 },
  },
  // A healer's short turn: the Intro and Awakening Gale each lead into Cloudburst Dance, which is the 120 Windstrings Unbound
  // Flow needs (20 + 2 x 50)
  'rover-aero': {
    skill: { 'Awakening Gale': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { ...stages('Cloudburst Dance Stage', 1, 2, 2), ...stages('Unbound Flow Stage', 1, 2) },
  },
  // Two pairs of different Runes (Runic Outburst), then 100 Full Stop for Learn My True Name
  'sigrika': {
    normal: { ...stages('Basic Attack Stage', 1, 4), 'Basic Attack - Elucidated': 2 },
    skill: { 'BOOMY BOOM!': 1, 'BIG BOOMY BOOM!': 1, 'Soliskin to the Aid': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Heavy Attack - Schemata of Runes': 2, 'Runic Outburst': 2, 'Forte Circuit - Learn My True Name': 1 },
    outro: { 'In This Very Moment': 1 },
  },
  'yangyang': {
    normal: stages('Stage', 1, 4, 2),
    skill: { Skill: 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Stormy Strike': 1, 'Feather Release': 1 },
  },

  // Electro
  // Sublime is the Sun: nine Sunbornes, then Everbright Protector
  'augusta': {
    normal: { 'Heavy Attack - Thunderoar: Backstep': 1, 'Heavy Attack - Thunderoar: Spinslash': 1, 'Heavy Attack - Thunderoar: Uppercut': 1 },
    skill: { Skill: 1 },
    liberation: { 'Resonance Liberation - Sword of Eternal Oath': 1, 'Sublime is the Sun - Sunborne': 9, 'Sublime is the Sun - Everbright Protector': 1 },
    intro: INTRO,
    forte: { 'Resonance Skill - Undying Sunlight: Strike': 2, 'Resonance Skill - Undying Sunlight: Leap': 2, 'Resonance Skill - Undying Sunlight: Plunge': 2 },
  },
  // Harmony replaces the plain Flashing Thunder Spell; its array hits every 2s for 24s
  'buling': {
    normal: { ...stages('Stage', 1, 4), 'Heavy Attack - Mountain Over Thunder': 1 },
    skill: { 'Thunder Talisman': 1 },
    intro: INTRO,
    forte: { 'Flashing Thunder Spell - Harmony': 1, 'Five Thunders Spell Array Continuous': 12 },
  },
  // Three Death Messengers in Deathblade Gear's 11s, each after a Hounds Roar string: its five hits give the 5 Killing Intent
  // "Necessary Means" is the Intro Skill after Deathblade Gear
  'calcharo': {
    skill: stages('Extermination Order Stage', 1, 3, 2),
    liberation: { 'Skill': 1, ...stages('Hounds Roar Stage', 1, 5, 3), '"Necessary Means"': 1 },
    forte: { '"Mercy"': 1, '"Death Messenger"': 3 },
    outro: { 'Shadowy Raid': 1 },
  },
  // Resonance Mode - Unison (the mode her kit effects start in).
  // Answering Form up to Realm Protector, Formshift, Illumining Form up to Pillars Across Heaven; 21 Edict
  'hsin': {
    normal: {
      ...stages('Basic Attack - Answering Form Stage', 1, 4),
      ...stages('Basic Attack - Illumining Form Stage', 1, 3),
      'Basic Attack - Illumining Form: Modular Heartlock': 1,
      ...stages('Basic Attack - Illumining Form: Pillars Aligned Stage', 1, 4, 2),
    },
    skill: { 'Resonance Skill - Answering Form': 1, 'Resonance Skill - Illumining Form': 1 },
    liberation: { 'Pillars Across Heaven': 1, 'Soaring Pillar': 21 },
    intro: { 'Intro Skill - Answering Form: Manifold Unison': 1 },
    forte: {
      'Heavy Attack - Answering Form: Realm Protector': 1,
      'Resonance Skill - Illumining Form: Pillars Aligned': 1,
      'Heavy Attack - Illumining Form: Stilling All Horizons': 1,
    },
    outro: { 'Herself a Thousand Lanterns': 1 },
  },
  // Both Spotlight modes, and the four Laser beams of a full Spark bar on the Outro Skill
  'lumi': {
    normal: { 'Yellow Light: Basic Attack': 3 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { ...stages('Red Spotlight: Basic Attack', 1, 3), 'Energized Pounce': 1, 'Energized Rebound': 1, 'Glare': 6, 'Single Laser Beam': 4 },
  },
  // The machine gun up to 90 Overload: 5 shots at 2, 5 at 4 and 10 at 6
  'rebecca': {
    normal: { ...stages('Basic Attack - Huntress Stage', 1, 3), ...stages('Basic Attack - Guts Stage', 1, 3, 2) },
    skill: { 'Resonance Skill - It\'s Big Boomin\' Time!': 1, 'Resonance Skill - Come \'n\' Get Me!': 1 },
    liberation: { 'Mk. 31 HMG': 5, 'Mk. 31 HMG 1st Enhancement': 5, 'Mk. 31 HMG 2nd Enhancement': 10, 'BOOM! Fireworks!': 1 },
    intro: { 'Yo, It\'s Big Boomin\' Time!': 1 },
    forte: { 'Hack Response - Meltdown': 1, 'Rat-tat-tat!: Huntress': 1, 'Bang-bang-bang!: Guts': 1 },
    // 14s at 10 hits a second: the text gives no rate, so this is a guess
    outro: { 'Preem Choom turret, per hit': 140 },
  },
  // Overshock held for Apex Resonance: the ground string twice, each hit with a Thunder Bane
  'rover-electro': {
    normal: stages('Basic Attack Stage', 1, 4),
    skill: { 'Skill': 1, 'Basic Attack - Repel': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: {
      'Overshock': 1,
      ...stages('Thrum of All Sounds: Spectro Stage', 1, 3, 2),
      ...stages('Thrum of All Sounds: Havoc Stage', 1, 3, 2),
      'Thrum of All Sounds: Silencing Blade': 2,
      'Thunder Bane': 14,
    },
  },
  // Awakened Mind, Deep Mind, then Engraved Heart; six Thunder Crests off the field
  'suoming': {
    normal: { ...stages('Basic Attack Stage', 1, 3), ...stages('Basic Attack - Unfurled Canopy Stage', 1, 4, 2) },
    skill: { 'Resonance Skill - Furled Canopy: Rift Cleaver': 2 },
    liberation: { 'Resonance Liberation - Umbral Canopy: Miasma Lock': 1, 'Resonance Liberation - Blight Rain, Miasmic Thunder': 6 },
    intro: { 'Intro Skill - Furled Canopy: Flash Rift': 1 },
    forte: {
      'Resonance Skill - Furled Canopy: Sealed Delusion': 1,
      'Resonance Skill - Unfurled Canopy: Unforsaken Mind': 1,
      'Basic Attack - Umbral Canopy: Engraved Heart': 1,
      // The attacks while the button is held, before the final hit
      'Basic Attack - Umbral Canopy: Engraved Heart DMG (Hold)': 1,
    },
  },
  // Three Hypercubes, so three Laws of Reigns (5 Performance Capacity each)
  'xiangli-yao': {
    normal: stages('Stage', 1, 5),
    skill: { Skill: 1 },
    liberation: { 'Cogitation Model': 1, ...stages('Pivot - Impale Stage', 1, 3), 'Divergence': 2 },
    intro: INTRO,
    forte: { 'Decipher': 1, 'Law of Reigns': 3, 'Revamp': 3 },
    outro: { 'Chain Rule, up to 3': 3 },
  },
  // Punishment Mark: a Judgment Strike a second for 18s
  'yinlin': {
    normal: stages('Stage', 1, 4),
    skill: { 'Magnetic Roar': 1, 'Electromagnetic Blast': 4, 'Lightning Execution': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Chameleon Cipher': 1, 'Judgment Strike': 18 },
  },
  // The Thunder Wedge's coordinated attacks for 12s, and one Lightning Infused string
  'yuanwu': {
    skill: { 'Skill': 1, 'Thunder Wedge Coordinated Attack': 10, 'Rumbling Spark': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { ...stages('Lightning Infused Basic Attack Stage', 1, 5), 'Lightning Infused Heavy Attack': 1, 'Thunderweaver': 1 },
  },

  // Fusion
  // Three Seraphic Duets and Overdrive fill the Resonance Rate for Finale
  'aemeath': {
    normal: stages('Basic Attack - Aemeath Stage', 2, 4, 2),
    skill: {
      'Sync Strike: Armament Merge': 1,
      'Sync Strike: Call of Dawn': 1,
      ...stages('Basic Attack - Mech Stage', 2, 4, 2),
      'Heavy Attack - Mech Charged II': 1,
    },
    liberation: { 'Heavenfall Edict: Overdrive': 1, 'Heavenfall Edict: Finale': 1 },
    intro: { 'Songs Across the Universe': 1 },
    forte: { 'Tune Rupture Response - Starburst': 1, 'Seraphic Duet: Overture': 2, 'Seraphic Duet: Encore': 1 },
  },
  // Finale instead of Crescent Moon Waltz Stage 4, which would spend the Bloodthirst before Voracity: Eclipse
  'anna': {
    normal: {
      ...stages('Basic Attack - Thornrose Prelude Stage', 1, 3),
      'Mid-air Attack - Eclipse Phantom': 1,
      ...stages('Basic Attack - Crescent Moon Waltz Stage', 1, 3),
      'Basic Attack - Crescent Moon Waltz: Finale': 1,
    },
    skill: { 'Resonance Skill - Rosette Voracity': 1, 'Resonance Skill - Voracity: Thorncage': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Tune Rupture Response - Bloom of Voracity': 1, 'Resonance Skill - Pyre of Desire': 1, 'Resonance Skill - Voracity: Eclipse': 1 },
  },
  // Mid-air strings to fill Bravo (the Intro Skill skips the first stage), then Returned from Ashes
  'brant': {
    normal: { 'Mid-air Attack Stage 1': 2, ...stages('Mid-air Attack Stage', 2, 4, 3) },
    skill: { Skill: 2 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Returned from Ashes': 1 },
  },
  // Four Enflamement for each Flaming Sacrifice: from True Sights once, from the Liberation once
  'changli': {
    normal: stages('Basic Attack', 1, 4, 2),
    skill: { 'True Sight: Capture': 2, 'True Sight: Conquest': 2 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Flaming Sacrifice': 2 },
  },
  'chixia': {
    normal: stages('Stage', 1, 4, 2),
    skill: { Skill: 2 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Thermobaric Bullets': 30, 'Boom Boom': 1 },
    outro: { 'Leaping Flames': 1 },
  },
  // The Erosion Field ticks every 4s for 30s
  'denia': {
    normal: { ...stages('Basic Attack - Stagecraft Form Stage', 1, 4), ...stages('Basic Attack - Breakdown Form Stage', 1, 4, 2) },
    skill: {
      'Phantom Bubble - Stagecraft Form': 1,
      'Beckon - Breakdown Form': 1,
      ...stages('Banish - Breakdown Form Stage', 1, 2),
    },
    liberation: { 'Final Act - Stagecraft Form': 1, 'Final Act - Breakdown Form': 1 },
    intro: { 'It\'s Been A While!': 1 },
    forte: { 'Erosion Field DMG per tick': 7 },
  },
  // Cosmos Rave's 10s: three strings, two Rampages, and Cosmos Rupture at the end
  'encore': {
    normal: stages('Stage', 1, 4),
    skill: { 'Flaming Woolies': 1, 'Energetic Welcome': 1 },
    liberation: { ...stages('Cosmos: Frolicking Stage', 1, 3, 3), 'Stage 4': 3, 'Cosmos Rampage': 2 },
    intro: INTRO,
    forte: { 'Cosmos Rupture': 1 },
    outro: { 'Thermal Field, every 1.5s for 6s': 4 },
  },
  // Demon Hypostasis: Seraphic Execution loops from Stage 3
  'galbrena': {
    normal: stages('Basic Attack Stage', 1, 4),
    skill: { 'Resonance Skill - Encroach': 1, 'Resonance Skill - Ascent of Malice': 1 },
    liberation: { 'Resonance Liberation - Hellfire Absolution': 1 },
    intro: { 'Intro Skill - Hellflare Overload': 1 },
    forte: {
      'Basic Attack - Seraphic Execution Stage 2': 1,
      ...stages('Basic Attack - Seraphic Execution Stage', 3, 5, 3),
      ...stages('Heavy Attack - Flamewing Verdict Stage', 1, 3),
      'Resonance Skill - Ravage': 2,
    },
    outro: { 'Outro Skill': 1 },
  },
  // 100 Fire of Life is four empowered Heavy Attacks, alternating, each with a Chimei Wangliang
  'jingran': {
    normal: { ...stages('Basic Attack - Drink Soul Stage', 2, 4), ...stages('Basic Attack - Devil\'s Bane Stage', 2, 4) },
    skill: { 'Encroaching Yin': 1, 'Netherworld Traverse': 1, 'Scorching Yang': 1, 'Afterlife\'s Guide': 1 },
    liberation: { 'Burial of Thousand Souls': 1, 'Chimei Wangliang': 4 },
    intro: INTRO,
    forte: { 'Heavy Attack - Soul Raid': 2, 'Heavy Attack - Stardome Meander': 2 },
    outro: { 'Rising Fortune and Ebbing Evil': 1 },
  },
  // Dance With the Wolf, then the Climax in Burning Matchpoint. With the team's Pack Hunt at its cap the Intro Skill is
  // Nowhere to Run!
  'lupa': {
    normal: { ...stages('Stage', 1, 4, 2), 'Heavy Attack - Wolf\'s Gnawing': 2, 'Heavy Attack - Wolf\'s Claw': 2 },
    skill: { 'Skill': 1, 'Feral Fang': 1 },
    liberation: { Skill: 1, Foebreaker: 1 },
    intro: { 'Nowhere to Run!': 1 },
    forte: { 'Dance With the Wolf': 1, 'Dance With the Wolf: Climax': 1, 'Set the Arena Ablaze': 1 },
  },
  'mornye': {
    normal: { ...stages('Basic Attack Stage', 1, 4), ...stages('Basic Attack - Wide Field Observation Mode Stage', 1, 3) },
    skill: { 'Optimal Solution': 1, 'Distributed Array': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Tune Rupture Response - Particle Jet': 1, 'Syntony Field': 1, 'Heavy Attack - Geopotential Shift': 1, 'Heavy Attack - Inversion': 1 },
  },
  // Marcato follows the active Resonator's attacks for 10s
  'mortefi': {
    normal: stages('Stage', 1, 4),
    skill: { Skill: 1 },
    liberation: { 'Violent Finale': 1, 'Marcato': 20 },
    intro: INTRO,
    forte: { 'Fury Fugue': 1 },
  },

  // Glacio
  'baizhi': { normal: stages('Stage', 1, 4), skill: { Skill: 1 }, liberation: { 'Remnant Entities': 4 }, intro: INTRO },
  // Twilight Tango is four Death Knells and a Fatal Finale
  'carlotta': {
    normal: { ...stages('Basic Attack Stage', 1, 2), ...stages('Necessary Measures Stage', 1, 3), 'Heavy Attack': 1, 'Containment Tactics': 1 },
    skill: { 'Skill': 2, 'Chromatic Splendor': 2 },
    liberation: { 'Skill': 1, 'Death Knell': 4, 'Fatal Finale': 1 },
    intro: INTRO,
    forte: { 'Imminent Oblivion': 1 },
    outro: { 'Closing Remark': 1 },
  },
  // Frost Splinter, Inward Vision, then Foreclaimed Self with three Iai up to Blade Liberation
  'hiyuki': {
    normal: {
      ...stages('Basic Attack - Present Self Stage', 1, 3),
      'Heavy Attack - Frost Splinter: Present Self': 1,
      ...stages('Basic Attack - Foreclaimed Self Stage', 1, 5, 2),
      'Heavy Attack - Bitterfrost: Foreclaimed Self': 1,
    },
    skill: { 'Resonance Skill - Present Self': 1, 'Frostblight: Jade Cleave': 1 },
    liberation: { 'Foreclaiming: Inward Vision': 1, 'Foreclaiming: Blade Liberation Base': 1 },
    intro: INTRO,
    forte: { 'Basic Attack - Iai': 3 },
  },
  // Striding Lion lasts 10s with the Liberation
  'lingyang': {
    normal: stages('Stage', 1, 5),
    skill: { 'Ancient Arts': 1, 'Furious Punches': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Glorious Plunge': 1, ...stages('Feral Gyrate Stage', 1, 2, 4), 'Mountain Roamer': 3, 'Stormy Kicks': 1, 'Tail Strike': 1 },
    outro: { 'Frosty Marks': 1 },
  },
  // Three Photos: 150 Trace from the Intro Skill and Spotlight, so three Oblivions
  'lucilla': {
    normal: { ...stages('Basic Attack Stage', 1, 2), 'Basic Attack Stage 3 - Commendable': 1 },
    skill: { 'Phantom Frame': 1, 'Spotlight': 1 },
    liberation: { 'Clear As Day': 1, ...stages('Basic Attack - Tracing Forms Stage', 1, 3), 'Letting It Go': 1 },
    intro: { 'Clip It': 1 },
    forte: { Oblivion: 3 },
  },
  'sanhua': {
    normal: stages('Stage', 1, 5),
    skill: { Skill: 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Detonate': 2, 'Glacier Burst': 1, 'Ice Prism Burst': 1, 'Ice Thorn Burst': 1 },
  },
  'suisui': {
    // (the game's own label is missing a space in Stage 2)
    normal: {
      'Basic Attack - Zephyr Stance Stage 1': 1,
      'Basic Attack - Zephyr StanceStage 2': 1,
      'Basic Attack - Zephyr Stance Stage 3': 1,
      'Basic Attack - Zephyr Stance Stage 4': 1,
    },
    skill: { 'Resonance Skill - Zephyr Stance': 1, 'Awakening Spring': 1, 'Resonance Skill - Drizzle Stance': 1 },
    intro: INTRO,
    forte: stages('Basic Attack - Drizzle Stance Stage', 1, 4, 2),
  },
  // One of each Antique for the four Auspices
  'youhu': {
    normal: stages('Stage', 1, 4),
    skill: { Skill: 1, Chime: 1, Ruyi: 1, Ding: 1, Mask: 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Poetic Essence Skill': 1 },
  },
  // Three Phantasmic Imprints: two Strokes of Genius and a Creation's Zenith; all 21 Inklit Spirits
  'zhezhi': {
    normal: stages('Stage', 1, 3),
    skill: { Press: 1 },
    liberation: { 'Inklit Spirit': 21 },
    intro: { DMG: 1 },
    forte: { 'HA - Conjuration': 1, 'Stroke of Genius': 2, 'Creation\'s Zenith': 1 },
  },

  // Havoc
  // Ephemeral once (25s cooldown), then Vining Waltz strings in Budding Mode's 15s
  'camellya': {
    normal: stages('Basic Attack', 1, 5),
    skill: { 'Crimson Blossom': 2, ...stages('Vining Waltz', 1, 4, 3), 'Blazing Waltz': 1, 'Floral Ravage': 2 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { Ephemeral: 1 },
    outro: { 'Twining': 1, 'Twining, more after Ephemeral': 1 },
  },
  // Five Trance for five Phantom Stings, three Shiver for Perception Drain. The Diffusion line is all 21 Dreamweavers
  'cantarella': {
    normal: { 'Stage 3': 1 },
    skill: { 'Graceful Step': 1, 'Flickering Reverie': 1, 'Jolt': 2 },
    liberation: { 'Flowing Suffocation': 1, 'Diffusion': 1 },
    intro: { Ripple: 1 },
    forte: { 'Phantom Sting Stage 1': 2, 'Phantom Sting Stage 2': 2, 'Phantom Sting Stage 3': 1, 'Perception Drain': 1 },
  },
  // One Chainsaw Mode with the attacks held until the Ring of Chainsaw is spent
  'chisa': {
    normal: { ...stages('Stage', 1, 2, 2), 'Death Snip': 2 },
    skill: { 'Eye of Unraveling': 1, 'Serrated Loop': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Sawring - Blitz Stage 1': 1, 'Sawring - Blitz Stage 2 Hold': 1, 'Sawring - Blitz Stage 3 Hold': 1, 'Sawring - Eradication': 1 },
  },
  'danjin': {
    normal: stages('Stage', 1, 3, 2),
    skill: { 'Carmine Gleam': 1, ...stages('Crimson Erosion Stage', 1, 2, 2), ...stages('Sanguine Pulse Stage', 1, 3, 2) },
    liberation: { 'Consecutive Attack': 1, 'Scarlet Burst': 1 },
    intro: INTRO,
    // At 120 Ruby Blossom, which she is played for; the data doesn't say how much each attack gives (our own estimate)
    forte: { 'Full Energy Chaoscleave': 1, 'Full Energy Scatterbloom': 1 },
  },
  // Up to Scarlet Coda, then Hecate for 24s with an Enhanced Attack after every two, and two more from her Outro Skill in Maestro (one
  // Strings, one Winds)
  'phrolova': {
    normal: { ...stages('Stage', 1, 3, 2), 'Scarlet Coda': 1 },
    skill: { Skill: 2 },
    liberation: {
      ...stages('Basic Attack - Hecate Stage', 1, 2, 8),
      'Enhanced Attack - Hecate: Strings': 4,
      'Enhanced Attack - Hecate: Winds': 4,
      'Enhanced Attack - Hecate: Cadenza': 2,
      'Curtain Call': 1,
    },
    intro: { 'Suite of Quietus': 1 },
    forte: { 'Movement of Fate and Finality': 1, 'Murmurs in a Haunting Dream': 1 },
  },
  'roccia': {
    normal: { ...stages('Stage', 1, 4), 'Heavy Attack': 1 },
    skill: { Skill: 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: stages('Stage', 1, 3),
  },
  'rover-havoc': {
    normal: stages('Stage', 1, 5),
    skill: { Skill: 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Devastation': 1, ...stages('Umbra: Basic Attack Stage', 1, 5, 2), 'Umbra: Lifetaker': 1 },
    outro: { 'Soundweaver, every 2s for 6s': 3 },
  },
  'taoqi': { normal: stages('Stage', 1, 4), skill: { Skill: 1 }, liberation: { Skill: 1 }, intro: INTRO, forte: stages('Timed Counters Stage', 1, 3) },
  // One string in each stance, Heavy Azure (not Feather Fall) into Havoc in Bloom
  'yangyang-xuanling': {
    normal: { ...stages('Basic Attack - Azure Sword Stance Stage', 1, 4), ...stages('Basic Attack - Feather Sword Stance Stage', 1, 4) },
    liberation: { 'Hush of a Thousand Voices': 1, 'Shadow of Xuanling': 1 },
    intro: { 'Skybound Feather': 1 },
    forte: {
      'Resonance Skill - Sword Stance Flow: Azure': 1,
      'Resonance Skill - Sword Stance Flow: Feather': 1,
      'Heavy Attack - Azure Sword Stance': 1,
      ...stages('Basic Attack - Havoc in Bloom Stage', 1, 3),
    },
    outro: { 'As the Wind Wills': 1 },
  },

  // Spectro
  // One Incarnation: its string, Crescent Divinity and Illuminous Epiphany
  'jinhsi': {
    normal: stages('Stage', 1, 4),
    skill: { 'Skill': 1, 'Overflowing Radiance': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: {
      ...stages('Incarnation - Basic Attack', 1, 4),
      'Crescent Divinity': 1,
      'Illuminous Epiphany: Solar Flare': 1,
      'Illuminous Epiphany: Stella Glamor': 1,
    },
  },
  // Woven Fairytale with its Finale; about 10s of Dreambind, two hits a second
  'lily': {
    normal: stages('Basic Attack Stage', 1, 4, 2),
    skill: { 'Resonance Skill - Reverie Blend': 1 },
    liberation: { 'Dreambind Continuous': 20 },
    intro: { 'Intro Skill - First Bloom': 1 },
    forte: { 'Heavy Attack - Woven Fairytale': 1, 'Heavy Attack - Fairytale\'s Finale': 1 },
  },
  // Up to 8 coordinated attacks from Moby Jr.'s Aid
  'lucielle': {
    normal: { ...stages('Basic Attack - Rod Technique Stage', 1, 3, 2), 'Quick Draw - Perfect': 1 },
    skill: { 'Resonance Skill - Rod Technique': 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: {
      'Tune Rupture Response - Chambered Round': 1,
      ...stages('Basic Attack - Wave Chaser Stage', 1, 3, 2),
      'Basic Attack - Moby Jr.\'s Shock': 1,
      'Moby Jr. Coordinated Attack': 8,
    },
  },
  // Algorithm Compaction up to Multithreading, which turns Netrunner into Old Net Deep Dive. 21 of her 24 RAM: Ping (2), Cyberware
  // Malfunction and Breach Protocol (4 each, combatEffects.ts), Synapse Burnout (5) and Cripple Movement (6)
  'lucy': {
    normal: {
      ...stages('Basic Attack Stage', 1, 4),
      ...stages('Basic Attack - Thread Shredding Stage', 1, 4),
      'Heavy Attack - Dual Threading': 1,
      'Heavy Attack - Multithreading': 1,
    },
    skill: {
      'Resonance Skill - Payload Charge': 1,
      'Resonance Skill - Payload Follow-Up Attack': 1,
      'Resonance Skill - Pulse Interference': 1,
      'Resonance Skill - Deadlock': 1,
    },
    liberation: {
      'Resonance Liberation - Old Net Deep Dive: Override': 1,
      'Spoofing Program: Ping': 1,
      'Spoofing Program: Synapse Burnout': 1,
      'Spoofing Program: Cripple Movement': 1,
    },
    intro: { 'Intro Skill - Outdated Hallucination': 1 },
    forte: { 'Hack Response - Data Crash': 1 },
  },
  // The three Aureoles of Execution in turn, the Ichor Deposit set off by Gavel of Earthshaker
  'luuk-herssen': {
    normal: {
      ...stages('Basic Attack Stage', 1, 4),
      'Mid-air Attack Stage 1': 2,
      'Mid-air Attack Stage 2 Scythe: Dissection': 2,
      'Mid-air Attack Stage 3 Scythe: Dissection': 2,
    },
    skill: {
      'Golden Reflux': 2,
      'Aureole of Execution: Ring': 1,
      'Aureole of Execution: Breach': 1,
      'Aureole of Execution: Glare': 1,
      'Basic Attack - Golden Impale': 2,
      'Ichor Deposit': 1,
    },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Gavel of Earthshaker': 1 },
    outro: { 'Bow to the Last Light': 1 },
  },
  // Three Polychrome Leaps for Visual Impact (25s cooldown), three more for Iridescent Splash
  'lynae': {
    normal: {
      ...stages('Basic Attack Stage', 1, 3),
      'Basic Attack - Spark Collision Lv. 3': 1,
      ...stages('Kaleidoscopic Parade - Basic Attack Stage', 2, 5, 2),
    },
    skill: { 'Lynae-Style Palettes': 1, 'Additive Color': 1 },
    liberation: { 'Prismatic Overblast': 1, 'Basic Attack - To a Vivid Tomorrow!': 1 },
    intro: { 'Time to Show Some Colors!': 1 },
    forte: {
      'Tune Rupture Response - Spectral Analysis': 1,
      ...stages('Basic Attack - Polychrome Leap', 1, 3, 2),
      'Basic Attack - Visual Impact': 1,
      'Basic Attack - Iridescent Splash': 1,
    },
    outro: { 'Let\'s Hit the Road!': 1 },
  },
  // Absolution: 60 Divine Voice is four Starflashes, one after each Chamuel's Star string
  'phoebe': {
    skill: { 'Skill': 1, 'Ring of Mirrors: Refracted Holy Light': 6, ...stages('Chamuel\'s Star: Stage', 1, 3, 4) },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Absolution Litany': 1, 'Heavy Attack: Starflash': 4 },
    outro: { 'Attentive Heart': 1 },
  },
  'rover-spectro': {
    normal: { ...stages('Stage', 1, 4, 2), 'Heavy Attack - Resonance': 1, 'Heavy Attack - Aftertune': 1 },
    skill: { Skill: 1 },
    liberation: { Skill: 1 },
    intro: INTRO,
    forte: { 'Resonating Spin': 1, 'Resonating Whirl': 1, ...stages('Resonating Echoes Stage', 1, 2) },
  },
  // Discernment is the Intro Skill inside a full Stellarealm, once for each one
  'the-shorekeeper': {
    normal: stages('Stage', 1, 4),
    skill: { 'Dim Star Butterfly': 5 },
    intro: { Discernment: 1 },
    forte: { 'Flare Star Butterfly': 5, 'Illation': 1 },
  },
  // Photosynthesis Mark: one coordinated attack a second for 12s
  'verina': {
    normal: stages('Stage', 1, 5),
    skill: { Skill: 1 },
    liberation: { 'Skill': 1, 'Coordinated Attack': 12 },
    intro: INTRO,
    forte: { 'Heavy Attack: Starflower Blooms': 1, ...stages('Mid-air Attack: Starflower Blooms Stage', 1, 3) },
  },
  // Inferno Mode: three Daybreak, Dawning, Nightfall strings, then The Last Stand
  'zani': {
    normal: { ...stages('Stage', 1, 4), Breakthrough: 1 },
    skill: { 'Standard Defense Protocol': 1, 'Targeted Action': 1 },
    liberation: { 'Rekindle': 1, 'The Last Stand': 1 },
    intro: INTRO,
    forte: { 'Heavy Slash - Daybreak': 3, 'Heavy Slash - Dawning': 3, 'Heavy Slash - Nightfall': 3 },
    outro: { 'Beacon For the Future': 1 },
  },
}
