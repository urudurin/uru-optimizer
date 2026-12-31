import type { HitType } from 'lib/games/wuwa/damage/damage'

// Damage Outro Skills deal themselves. The skill data (data/generated/skills.json) only has Galbrena's, so the rest are by hand
// from the skill text (Arikatsu/WutheringWaves_Data, branch 4.0: BinData/skill/skill.json with the English MultiText, read Dec
// 30 2026). All scale on ATK and don't grow with skill level. Personal, non-commercial use.
// Counts for one rotation are in defaultRotations.ts. Not here: Phrolova's two extra Hecate attacks, counted on
// their own lines there, and Lucielle's Moby Jr., which is in the skill data.

export type OutroHit = {
  label: string,
  // Percent of ATK, one hit unless the label says otherwise
  multiplier: number,
  // What it counts as, Outro Skill DMG unless the text says otherwise
  type?: HitType,
}

export const OUTRO_HITS: Record<string, OutroHit[]> = {
  // "attacks the target ... dealing Glacio DMG equal to 587.94%"
  'lingyang': [{ label: 'Frosty Marks', multiplier: 587.94 }],
  'carlotta': [{ label: 'Closing Remark', multiplier: 794.2 }],
  'chixia': [{ label: 'Leaping Flames', multiplier: 530 }],
  // "176.76% of Encore's ATK every 1.5s for 6s"
  'encore': [{ label: 'Thermal Field, every 1.5s for 6s', multiplier: 176.76 }],
  'jingran': [{ label: 'Rising Fortune and Ebbing Evil', multiplier: 795 }],
  // "195.98%+391.96%"
  'calcharo': [{ label: 'Shadowy Raid', multiplier: 587.94 }],
  // On the incoming Resonator's Basic Attacks: "once every 2s, up to 3 times"
  'xiangli-yao': [{ label: 'Chain Rule, up to 3', multiplier: 237.63 }],
  // On the incoming Resonator's Heavy Attacks: "once every 1s, up to 2 times"
  'jiyan': [{ label: 'Discipline Coordinated Attack, up to 2', multiplier: 313.4 }],
  'hsin': [{ label: 'Herself a Thousand Lanterns', multiplier: 100 }],
  'iuno': [{ label: 'From Gloom to Gleam', multiplier: 100 }],
  // "considered as Echo Skill DMG"
  'qiuyuan': [{ label: 'Strike Before Ready', multiplier: 100, type: 'echo' }],
  'sigrika': [{ label: 'In This Very Moment', multiplier: 795 }],
  'qingxiao': [{ label: 'Lingering Song', multiplier: 800 }],
  // "Absolution Enhancement: Increase DMG Multiplier by 255%": combatEffects.ts
  'phoebe': [{ label: 'Attentive Heart', multiplier: 528.41 }],
  // 10% more per Heliacal Ember it removes: combatEffects.ts. "This DMG is considered Spectro Frazzle DMG": statusDamage.ts
  'zani': [{ label: 'Beacon For the Future', multiplier: 150 }],
  'lynae': [{ label: 'Let\'s Hit the Road!', multiplier: 100 }],
  'luuk-herssen': [{ label: 'Bow to the Last Light', multiplier: 500 }],
  // "After activating Forte Circuit's Ephemeral, the next Outro Skill Twining deals additional Havoc DMG equal to 459.02%"
  'camellya': [{ label: 'Twining', multiplier: 329.24 }, { label: 'Twining, more after Ephemeral', multiplier: 459.02 }],
  // "143.3% of Rover's ATK ... every 2s for 6s"
  'rover-havoc': [{ label: 'Soundweaver, every 2s for 6s', multiplier: 143.3 }],
  // "a turret that continuously attacks enemies for 14s, dealing 2.5% Electro DMG each hit". With Lucy its multiplier is 250% higher
  // for 4s instead, the same total at any one rate (14 = 4 x 3.5)
  'rebecca': [{ label: 'Preem Choom turret, per hit', multiplier: 2.5 }],
  'yangyang-xuanling': [{ label: 'As the Wind Wills', multiplier: 300 }],
}
