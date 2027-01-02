import type {
  WuwaCombatContext,
  WuwaCombatEffect,
} from 'lib/games/wuwa/damage/combatEffects'

// What Resonators' kits and Sequences do for their own Negative Status, Tune and Hack damage (damage/statusDamage.ts), and what
// their Tune Break Boost gives them. Joined to the kits in combatEffects.ts resolveWuwaCombat. Read by hand from the datamine
// (Arikatsu/WutheringWaves_Data, branch 4.0, skill.json and resonantchain.json with the English MultiText, Dec 29 2026), not
// checked in game. How often extra hits land is our estimate for one default rotation (damage/defaultRotations.ts).
// Effects of a Resonance Mode the default rotation isn't in start off; the Rotation card's mode buttons
// (damage/rotationModes.ts) switch them. Left out: Anna S2's Tune Break Boost from Off-Tune Buildup Rate. Personal, non-commercial use.

const stacksOf = ({ setting }: WuwaCombatContext) => (typeof setting === 'number' ? setting : 0)

// "For each stack of Tune Strain - Interfered on the target, each point of Tune Break Boost increases total DMG by 0.12%". The
// most stacks is 1 plus 1 per Resonator in the team who responds to it
const strain = (id: string, start: number, mode = ''): WuwaCombatEffect => ({
  id: `${id}-tune-strain`,
  label: `Responds to Tune Strain - Interfered: all DMG +0.12% per point of Tune Break Boost, per stack${mode}`,
  toggle: { kind: 'stacks', label: 'Tune Strain stacks', max: 4, start },
  // Qingxiao's Sequence 6: "The effect of Qingxiao's response to Tune Strain - Interfered is increased by 20%"
  tuneStrain: (context) => stacksOf(context) * (id === 'qingxiao' && context.sequence >= 6 ? 1.2 : 1),
  confidence: 'sourced',
})

// Unison Boon goes to everyone who can answer Unison, its giver included. With Hsin and Suoming together each gets it from the other
// (team/buffs.ts), so this counts only without the other (ownUnisonBoonStacks)
const ownUnisonBoon = (id: string): WuwaCombatEffect => ({
  id: `${id}-unison-boon`,
  label: 'Unison Boon: total DMG +3% per stack (4.5% with Suoming\'s Sequence 6), from their own Unison Response; 0 when the other gives it',
  toggle: { kind: 'stacks', label: 'Unison Boon stacks (0-4)', max: 4, start: 3 },
  amplify: (context) => ({ all: 3 * (id === 'suoming' && context.sequence >= 6 ? 1.5 : 1) * stacksOf(context) }),
  confidence: 'sourced',
})

const RUPTURE_CRIT = 0.8 * 175

// How often Hiyuki applies Glacio Chafe in her default rotation (an attack that applies several stacks counts once)
const HIYUKI_APPLICATIONS = 14

export const STATUS_KITS: Record<string, WuwaCombatEffect[]> = {
  'lynae': [
    {
      id: 'lynae-visual-impact',
      label: 'Visual Impact: Tune Break Boost +40 for 30s',
      toggle: { kind: 'switch', label: 'After Visual Impact' },
      tuneBreakBoost: () => 40,
      confidence: 'sourced',
    },
    strain('lynae', 0, ' (Resonance Mode - Tune Strain)'),
  ],
  'mornye': [strain('mornye', 0, ' (with a Tune Strain team)')],
  'luuk-herssen': [
    strain('luuk-herssen', 2),
    {
      id: 'luuk-herssen-tune-amplify',
      label: 'Uncaused Diagnosis: DMG Amplified 5% per 10 Tune Break Boost against Tune Strain - Interfered, up to 30% (Sequence 2: 10%, up to 60%)',
      toggle: { kind: 'switch', label: 'Target has Tune Strain - Interfered' },
      amplifyPerBoost: ({ sequence }) => (sequence >= 2 ? { per: 1, max: 60 } : { per: 0.5, max: 30 }),
      confidence: 'sourced',
    },
    {
      id: 'luuk-herssen-s6-tune-strain',
      label: 'S6: Tune Strain - Interfered counts 2 stacks more for him',
      minSequence: 6,
      toggle: { kind: 'switch', label: 'Target has Tune Strain - Interfered' },
      tuneStrain: () => 2,
      confidence: 'sourced',
    },
  ],
  'qingxiao': [strain('qingxiao', 2)],
  // Outros that amplify a status on targets near whoever is on the field, for 30s: their own status damage gets it too
  'ciaccona': [{
    id: 'ciaccona-windcalling-tune',
    label: 'Windcalling Tune (Outro): Aero Erosion DMG Amplified 100% for 30s',
    toggle: { kind: 'switch', label: 'After her Outro' },
    amplify: () => ({ erosion: 100 }),
    confidence: 'sourced',
  }],
  'lucilla': [{
    id: 'lucilla-montage-chafe',
    label: 'Montage (Outro): Glacio Chafe DMG Amplified 60% for 30s (Resonance Mode - Glacio Chafe)',
    toggle: { kind: 'switch', label: 'Glacio Chafe Outro' },
    amplify: () => ({ chafe: 60 }),
    confidence: 'sourced',
  }, {
    id: 'lucilla-montage-chafe-s2',
    label: 'S2: Glacio Chafe DMG Amplified 80% after her Liberation (Resonance Mode - Glacio Chafe)',
    minSequence: 2,
    toggle: { kind: 'switch', label: 'After her Liberation' },
    amplify: () => ({ chafe: 80 }),
    confidence: 'sourced',
  }],
  // Her Outro gives Silent Prayer to whoever is on the field, which is her again once she is back
  'phoebe': [{
    id: 'phoebe-silent-prayer',
    label: 'Attentive Heart (Outro, Confession): Spectro Frazzle DMG Amplified 100% and the target\'s Spectro RES -10% for 30s',
    offByDefault: true,
    toggle: { kind: 'switch', label: 'In Confession, after her Outro' },
    amplify: () => ({ frazzle: 100 }),
    resShred: () => 10,
    confidence: 'sourced',
  }, {
    id: 'phoebe-silent-prayer-s2',
    label: 'S2: Attentive Heart (Confession): Spectro Frazzle DMG Amplified 120% more',
    minSequence: 2,
    offByDefault: true,
    toggle: { kind: 'switch', label: 'In Confession, after her Outro' },
    amplify: () => ({ frazzle: 120 }),
    confidence: 'sourced',
  }],
  'denia': [
    {
      id: 'denia-unfinished-lies',
      label: 'Unfinished Lies (Outro): Fusion Burst DMG Amplified 60% for 30s (Resonance Mode - Fusion Burst)',
      toggle: { kind: 'switch', label: 'Fusion Burst Outro' },
      amplify: () => ({ burst: 60 }),
      confidence: 'sourced',
    },
    strain('denia', 0, ' (Resonance Mode - Tune Strain)'),
    {
      id: 'denia-tune-boost',
      label: 'Etched Colors: Tune Break Boost +10 in Entropy Shift, +20 more at Sequence 2 (Resonance Mode - Tune Strain)',
      toggle: { kind: 'switch', label: 'Tune Strain mode, Entropy Shift' },
      offByDefault: true,
      tuneBreakBoost: ({ sequence }) => (sequence >= 2 ? 30 : 10),
      confidence: 'sourced',
    },
    {
      id: 'denia-tune-rate',
      label: 'Etched Colors: Tune Break Boost +8 per 10% of her Off-Tune Buildup Rate above 100%, up to 40 (Mornye in the team: 40)',
      toggle: { kind: 'stacks', label: 'Tune Break Boost (0-40)', max: 40, start: 0 },
      tuneBreakBoost: stacksOf,
      confidence: 'sourced',
    },
    {
      id: 'denia-s6-burst',
      label: 'S6: the Erosion Field sets off Fusion Burst at three times its damage, once per Final Act - Breakdown Form (Resonance Mode - Fusion Burst)',
      minSequence: 6,
      toggle: { kind: 'switch', label: 'Fusion Burst mode' },
      extraHits: () => [{
        key: 'kit:denia-erosion-burst',
        label: 'Fusion Burst set off by the Erosion Field',
        type: 'burst',
        ofStatus: true,
        multiplier: 300,
        count: 1,
      }],
      confidence: 'sourced',
    },
  ],
  'anna': [
    {
      id: 'anna-abloom-tune',
      label: 'Abloom: Tune Break Boost +40 for 30s after her Resonance Liberation',
      toggle: { kind: 'switch', label: 'After her Liberation' },
      tuneBreakBoost: () => 40,
      confidence: 'sourced',
    },
    {
      id: 'anna-tune-concord',
      label: 'Bloom of Voracity: the Tune Concord Response ignores DEF',
      lineBuffs: () => [{ labelStart: 'Tune Concord Response', defIgnore: 100 }],
      confidence: 'sourced',
    },
  ],
  'rebecca': [{
    id: 'rebecca-tag-tune',
    label: 'Tag, You\'re It!: Tune Break Boost +30 for 30s after inflicting Hack - Shifting',
    toggle: { kind: 'switch', label: 'After Hack - Shifting' },
    tuneBreakBoost: () => 30,
    confidence: 'sourced',
  }],
  'lucy': [{
    id: 'lucy-network-backdoor-hack',
    label: 'Function Cracking: Hack DMG Multiplier +10% per Network Backdoor (2 stacks: 25%)',
    toggle: { kind: 'stacks', label: 'Network Backdoor stacks', max: 2 },
    offByDefault: true,
    lineScale: (context) => [{
      labelStart: ['Hack Response', 'Spoofing Program: Cripple Movement'],
      scale: [0, 0.1, 0.25][stacksOf(context)] ?? 0,
    }],
    confidence: 'sourced',
  }],
  'aemeath': [
    {
      id: 'aemeath-rupturous-trail',
      label:
        'To Sculpt the Silence: every Seraphic Duet adds 5 hits of 109.35% Tune Rupture DMG (15 a rotation), 4% stronger per Rupturous Trail the first one removes (Resonance Mode - Tune Rupture)',
      // 10 per teammate's or her own Tune Rupture Response
      toggle: { kind: 'stacks', label: 'Rupturous Trail (0: Fusion Burst mode)', max: 60, start: 10 },
      // One Duet of three gets the Trail. Sequence 2: +20% per earlier hit, 40% on average over five
      extraHits: ({ setting, sequence }) => [{
        key: 'kit:aemeath-tune-rupture',
        label: 'Tune Rupture DMG added by Seraphic Duet',
        type: 'tune',
        multiplier: 109.35 * (1 + (sequence >= 2 ? 0.4 : 0) + 0.04 * (typeof setting === 'number' ? setting : 0) / 3),
        count: 15,
      }],
      confidence: 'sourced',
    },
    {
      id: 'aemeath-stardust-tune',
      label: 'Stardust Resonance: the two Seraphic Duets after Overdrive add 10 more of those hits each (Resonance Mode - Tune Rupture)',
      toggle: { kind: 'switch', label: 'Tune Rupture mode, after Overdrive' },
      // The Sequence 2 stacks are full by then
      extraHits: ({ sequence }) => [{
        key: 'kit:aemeath-stardust',
        label: 'Tune Rupture DMG added by Stardust Resonance',
        type: 'tune',
        multiplier: 109.35 * (sequence >= 2 ? 2 : 1),
        count: 20,
      }],
      confidence: 'sourced',
    },
    {
      id: 'aemeath-between-the-stars-burst',
      label: 'Between the Stars: Crit DMG +30% per Resonator inflicting Fusion Burst, up to 2 (Resonance Mode - Fusion Burst); replaced at Sequence 3',
      toggle: { kind: 'stacks', label: 'Stacks (herself included)', max: 2, start: 1 },
      offByDefault: true,
      bonus: (context) => ({ critDmg: context.sequence >= 3 ? 0 : 30 * stacksOf(context) }),
      // "With 2 stacks, Heavenfall Edict: Finale DMG is Amplified by 25%"
      lineBuffs: (context) => context.sequence < 3 && stacksOf(context) >= 2 ? [{ labelStart: 'Heavenfall Edict: Finale', amplify: 25 }] : [],
      confidence: 'sourced',
    },
    {
      id: 'aemeath-fusion-trail',
      label:
        'To Sculpt the Silence: every Seraphic Duet sets off Fusion Burst (3 a rotation), +200% in Stardust Resonance (two of them) and +10% per Fusion Trail the first one removes (Resonance Mode - Fusion Burst; Sequence 2: 400% and 15%)',
      toggle: { kind: 'stacks', label: 'Fusion Trail (0: Tune Rupture mode)', max: 60, start: 10 },
      offByDefault: true,
      extraHits: (context) => {
        const [stardust, trail] = context.sequence >= 2 ? [400, 15] : [200, 10]
        return [{
          key: 'kit:aemeath-fusion-burst',
          label: 'Fusion Burst set off by Seraphic Duet',
          type: 'burst',
          ofStatus: true,
          multiplier: 100 + (2 * stardust + trail * stacksOf(context)) / 3,
          count: 3,
        }]
      },
      confidence: 'sourced',
    },
    {
      id: 'aemeath-s6-tune-crit',
      label: 'S6: her Tune Rupture DMG and Fusion Burst DMG can crit, 80% of the time for 275%',
      minSequence: 6,
      lineBuffs: () => [{ types: ['tune', 'burst'], taken: RUPTURE_CRIT }],
      confidence: 'sourced',
    },
  ],
  'lucielle': [{
    id: 'lucielle-s1-quick-draw',
    label: 'S1: Quick Draw - Perfect adds a hit of 1,450% Tune Rupture DMG, 30% stronger from Sequence 4 (once a rotation)',
    minSequence: 1,
    toggle: { kind: 'switch', label: 'First Quick Draw of the fight, or Quick Charge' },
    extraHits: ({ sequence }) => [{
      key: 'kit:lucielle-quick-draw',
      label: 'Tune Rupture DMG added by Quick Draw - Perfect',
      type: 'tune',
      multiplier: sequence >= 4 ? 1885 : 1450,
      count: 1,
    }],
    confidence: 'sourced',
  }],
  'zani': [{
    id: 'zani-sunburst',
    label: 'Sunburst: her attacks that count as Spectro Frazzle DMG are Amplified 20%',
    toggle: { kind: 'switch', label: 'In Sunburst' },
    amplify: () => ({ frazzle: 20 }),
    confidence: 'sourced',
  }],
  'cartethyia': [{
    id: 'cartethyia-mandate',
    label: 'Mandate of Divinity: Aero Erosion DMG Amplified 50% in Manifest (counted at half, for the ticks inside it)',
    toggle: { kind: 'switch', label: 'With Mandate of Divinity' },
    // By type, so her Plunging Attacks that count as Aero Erosion DMG don't get it
    lineBuffs: () => [{ types: ['erosion'], amplify: 25 }],
    confidence: 'sourced',
  }],
  'hiyuki': [{
    id: 'hiyuki-snow-rust',
    label:
      'Fine Snow: Glacio Bite DMG Amplified 30% at 1 Snow Rust and 60% at 3; at 2, every application adds a 102% hit (Sequence 3: 488% stronger; Sequence 6: 25% more taken at 3)',
    // Each Resonator who applies Glacio Chafe or Havoc Bane gives one, herself included
    toggle: { kind: 'stacks', label: 'Snow Rust stacks', max: 3, start: 1 },
    amplify: (context) => ({ chafe: [0, 30, 30, 60][stacksOf(context)] ?? 0 }),
    extraHits: (context) =>
      stacksOf(context) >= 2
        ? [{
          key: 'kit:hiyuki-snow-rust',
          label: 'Glacio Bite added by Snow Rust',
          type: 'chafe',
          multiplier: context.sequence >= 3 ? 102 * 5.88 : 102,
          count: HIYUKI_APPLICATIONS,
        }]
        : [],
    lineBuffs: (context) => (context.sequence >= 6 && stacksOf(context) >= 3 ? [{ types: ['chafe'], taken: 25 }] : []),
    confidence: 'sourced',
  }],
  'suoming': [ownUnisonBoon('suoming')],
  'hsin': [ownUnisonBoon('hsin'), {
    id: 'hsin-heart-of-thunder',
    label:
      'Heartward by Moon: sets off Electro Flare at 35% of its damage per Heart of Thunder, once a rotation (Resonance Mode - Electro Flare; Sequence 1: 42%, at least 50 stacks)',
    // One per Electro Rage the team inflicts, which is what goes over the target's Electro Flare limit
    toggle: { kind: 'stacks', label: 'Heart of Thunder (0: Unison mode)', max: 100, start: 20 },
    offByDefault: true,
    extraHits: (context) => [{
      key: 'kit:hsin-heartward',
      label: 'Electro Flare set off by Heartward by Moon',
      type: 'flare',
      ofStatus: true,
      multiplier: context.sequence >= 1 ? 42 * Math.max(50, stacksOf(context)) : 35 * stacksOf(context),
      count: 1,
    }],
    confidence: 'sourced',
  }, {
    id: 'hsin-s3-flare',
    label: 'S3: Pillars Across Heaven sets off Electro Flare at 1,500% of its damage (Resonance Mode - Electro Flare)',
    minSequence: 3,
    toggle: { kind: 'switch', label: 'Electro Flare mode' },
    offByDefault: true,
    extraHits: () => [{
      key: 'kit:hsin-pillars',
      label: 'Electro Flare set off by Pillars Across Heaven',
      type: 'flare',
      ofStatus: true,
      multiplier: 1500,
      count: 1,
    }],
    confidence: 'sourced',
  }, {
    id: 'hsin-s6-flare-crit',
    label: 'S6: Electro Flare DMG can crit, 80% of the time for 230% (Resonance Mode - Electro Flare)',
    minSequence: 6,
    lineBuffs: () => [{ types: ['flare'], taken: 0.8 * 130 }],
    confidence: 'sourced',
  }],
}
