import {
  annaInConcord,
  isStrainTeam,
  offTuneRate,
  shiftsTuneRupture,
  shiftsTuneStrain,
} from 'lib/games/wuwa/damage/setTriggers'
import {
  dealsStatus,
  type StatusKind,
} from 'lib/games/wuwa/damage/statusDamage'
import type { WuwaTeamBuff } from 'lib/games/wuwa/team/buffs'

// What teammates do for a Resonator's Negative Status, Tune and Hack damage (damage/statusDamage.ts), next to team/buffs.ts: DMG
// Amplified of one status, and Tune Break Boost. From the same datamine skill text (branch 4.0, Dec 29 2026). A status's
// buff only counts for Resonators with damage of that status

type Extra = Partial<Pick<WuwaTeamBuff, 'offByDefault' | 'minSequence'>>

const amplified = (id: string, label: string, kind: StatusKind | 'status', value: number, toggle: string, extra: Extra = {}): WuwaTeamBuff => ({
  id,
  label,
  stat: `amplify:${kind}`,
  toggle: { kind: 'switch', label: toggle },
  value: (c) => (dealsStatus(c.receiver.charId, kind === 'status' ? undefined : kind) ? value : 0),
  confidence: 'sourced',
  ...extra,
})

// Who doesn't live off Phoebe's Spectro Frazzle
const notZani = (receiverId: string) => receiverId !== 'zani'

const boost = (id: string, label: string, value: number, toggle: string, extra: Extra = {}): WuwaTeamBuff => ({
  id,
  label,
  stat: 'tuneBreakBoost',
  toggle: { kind: 'switch', label: toggle },
  value: () => value,
  confidence: 'sourced',
  ...extra,
})

// Denia is in Resonance Mode - Fusion Burst unless someone plays Tune Strain
const noStrainMode = (receiverId: string, _: string, team: string[]) => !shiftsTuneStrain(receiverId) && !isStrainTeam(team)

export const STATUS_TEAM_BUFFS: Record<string, WuwaTeamBuff[]> = {
  // Off like her Confession's RES shred: she starts in Absolution, but plays Confession for Zani
  phoebe: [
    amplified('confession-frazzle', 'Attentive Heart (Confession): Spectro Frazzle DMG Amplified 100%', 'frazzle', 100, 'Confession Outro', {
      offByDefault: notZani,
    }),
    amplified('confession-frazzle-s2', 'S2: Attentive Heart (Confession): Spectro Frazzle DMG Amplified 120% more', 'frazzle', 120, 'Confession Outro', {
      offByDefault: notZani,
      minSequence: 2,
    }),
  ],
  ciaccona: [amplified('windcalling-tune', 'Windcalling Tune: Aero Erosion DMG Amplified 100% for 30s', 'erosion', 100, 'After their Outro')],
  denia: [
    amplified(
      'unfinished-lies-burst',
      'Unfinished Lies: Fusion Burst DMG Amplified 60% for 30s (Resonance Mode - Fusion Burst)',
      'burst',
      60,
      'Fusion Burst Outro',
      { offByDefault: (receiver, _, team) => isStrainTeam([receiver, ...team]) },
    ),
    boost('etched-colors-tune', 'Etched Colors: Tune Break Boost +10 (Resonance Mode - Tune Strain)', 10, 'Tune Strain mode, Entropy Shift', {
      // On with her Tune Strain Outro (team/buffs.ts)
      offByDefault: noStrainMode,
    }),
    // "When a Resonator in the team has an Off-Tune Buildup Rate over 100%, every 10% that runs over increases the
    // Resonator's Tune Break Boost by 8, up to 40"
    {
      id: 'etched-colors-tune-rate',
      label: 'Etched Colors: Tune Break Boost, 8 per 10% of their Off-Tune Buildup Rate above 100%, up to 40 (Mornye in the team: 40)',
      stat: 'tuneBreakBoost',
      toggle: { kind: 'stacks', label: 'Tune Break Boost (0-40)', max: 40 },
      offByDefault: noStrainMode,
      startWith: (others) => Math.min(40, 0.8 * (offTuneRate(others) - 100)),
      value: (c) => (typeof c.setting === 'number' ? Math.min(40, c.setting) : 0),
      confidence: 'sourced',
    },
    boost('etched-colors-tune-s2', 'S2: Tune Break Boost +20 after they inflict Tune Strain - Shifting', 20, 'Tune Strain mode, after Shifting', {
      offByDefault: (receiver) => !shiftsTuneStrain(receiver),
      minSequence: 2,
    }),
  ],
  lucilla: [
    amplified('montage-chafe', 'Montage: Glacio Chafe DMG Amplified 60% for 30s (Resonance Mode - Glacio Chafe)', 'chafe', 60, 'Glacio Chafe Outro'),
    amplified(
      'montage-chafe-s2',
      'S2: Glacio Chafe DMG Amplified 80% after her Liberation (Resonance Mode - Glacio Chafe)',
      'chafe',
      80,
      'After her Liberation',
      {
        minSequence: 2,
      },
    ),
  ],
  chisa: [
    amplified('finality-status', 'S6: Unseen Snare - Finality: Negative Status DMG Amplified 30%', 'status', 30, 'Marked by Unseen Snare', { minSequence: 6 }),
  ],
  lynae: [boost('visual-impact', 'Visual Impact: Tune Break Boost +40 for 30s', 40, 'After Visual Impact')],
  // "When a Resonator in the team inflicts Hack - Shifting, their Tune Break Boost is increased by 30 for 30s"
  rebecca: [{
    ...boost('tag-tune', 'Tag, You\'re It!: Tune Break Boost +30 after they inflict Hack - Shifting', 30, 'After Hack - Shifting'),
    value: (c) => (c.receiver.charId === 'lucy' ? 30 : 0),
  }],
  anna: [{
    id: 'bloodbathed-tune',
    label: 'Bloodbathed: Tune Break Boost, 8 per 10% of their Off-Tune Buildup Rate above 100%, after they inflict her mode\'s Shifting',
    stat: 'tuneBreakBoost',
    toggle: { kind: 'stacks', label: 'Tune Break Boost (0-40)', max: 40 },
    // Only in Tune Rupture mode does anyone but Anna inflict it
    offByDefault: (receiver, _, team) => !shiftsTuneRupture(receiver) || annaInConcord([receiver, ...team]),
    startWith: (others) => Math.min(40, 0.8 * (offTuneRate(others) - 100)),
    value: (c) => (typeof c.setting === 'number' ? Math.min(40, c.setting) : 0),
    confidence: 'sourced',
  }],
}
