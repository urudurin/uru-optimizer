import type { Bonus } from 'lib/games/wuwa/stats/computeStats'
import type { WuwaTeamBuff } from 'lib/games/wuwa/team/buffs'
import type { ElementDmgKey } from 'lib/games/wuwa/types'

// What a teammate's main echo gives the team once they use its Echo Skill. From the same skill text as data/generated/echoSkills.json
// (community datamine, Arikatsu/WutheringWaves_Data), sourced, not checked in game. A Phantom echo is a skin of the ordinary one.
// Counted as used every rotation, and right before the Outro where it has to be (our estimate). Two teammates with one echo
// give it once. Personal, non-commercial use.

// "Casting Outro Skill within 15s after summoning <echo> ... the incoming Resonator for 15s"
const forNext = (id: string, name: string, stat: WuwaTeamBuff['stat'], percent: number, element?: ElementDmgKey): WuwaTeamBuff[] => [{
  id: `echo-${id}`,
  label: `${name} (main echo): +${percent}% for the incoming Resonator, with an Outro within 15s of the Echo Skill`,
  stat,
  ...(element ? { element } : {}),
  incoming: true,
  toggle: { kind: 'switch', label: 'Echo Skill before their Outro' },
  value: () => percent,
  confidence: 'sourced',
}]

const forTeam = (id: string, label: string, stat: WuwaTeamBuff['stat'], percent: number): WuwaTeamBuff[] => [{
  id: `echo-${id}`,
  label,
  stat,
  toggle: { kind: 'switch', label: 'After their Echo Skill' },
  value: () => percent,
  confidence: 'sourced',
}]

// By echo id
const ECHO_TEAM_BUFFS: Record<string, WuwaTeamBuff[]> = {
  // "the Resonator gains 10% bonus Energy Regen and all team members 10% bonus ATK for 20s"
  'fallacy-of-no-return': forTeam('fallacy-of-no-return', 'Fallacy of No Return (main echo): ATK +10% for the team for 20s', 'atkPct', 10),
  // "provides 50.00% DMG Reduction and 10.00% DMG Boost for the current team members, and disappears after the current character is hit for 3 times"
  'bell-borne-geochelone': forTeam(
    'bell-borne-geochelone',
    'Bell-Borne Geochelone (main echo): DMG +10% for the team for 15s, or until hit 3 times',
    'elementDmg',
    10,
  ),
  // "the next character's damage dealt will be boosted by 12% for 15s"
  'impermanence-heron': forNext('impermanence-heron', 'Impermanence Heron: DMG', 'elementDmg', 12),
  'hyvatia': forNext('hyvatia', 'Hyvatia: DMG', 'elementDmg', 10),
  'polemos': forNext('polemos', 'Polemos: ATK', 'atkPct', 10),
  'voidwing-moth': forNext('voidwing-moth', 'Voidwing Moth: ATK', 'atkPct', 12),
  'glommoth': forNext('glommoth', 'Glommoth: Glacio DMG', 'glacioDmg', 12, 'glacioDmg'),
  'reminiscence-denia': forNext('reminiscence-denia', 'Reminiscence: Denia: Fusion DMG', 'fusionDmg', 12, 'fusionDmg'),
  'soulfrayer': forNext('soulfrayer', 'Soulfrayer: Electro DMG', 'electroDmg', 12, 'electroDmg'),
}

const ordinary = (echoId: string) => echoId.replace(/^phantom-/, '')

export const echoTeamBuffs = (echoId: string | undefined): WuwaTeamBuff[] => ECHO_TEAM_BUFFS[ordinary(echoId ?? '')] ?? []

// What a main echo gives only its wearer beyond data/generated/echoSkills.json's mainSlot: for 15s after the Echo Skill (20s cooldown,
// counted for the whole rotation like other buffs this long), and main-slot sentences the extraction didn't read.
// triggers: whether they can set off a set's effect (damage/setTriggers.ts), for the echoes with the same condition.
// Not counted: bonuses to the Echo Skill's own hits (Diurnus Knight, Dreamless), and Jue's extra Spectro DMG once per second
type EchoWearer = { charId: string, triggers: (setEffect: string) => boolean }
const OWN_ECHO_BUFFS: Record<string, Bonus | ((wearer: EchoWearer) => Bonus)> = {
  'crownless': { havocDmg: 12, skillDmg: 12 },
  'feilian-beringal': { aeroDmg: 12, heavyDmg: 12 },
  'inferno-rider': { fusionDmg: 12, basicDmg: 12 },
  // "Blessing of Time ... 16.00% Resonance Skill DMG Bonus"
  'jue': { skillDmg: 16 },
  // 4% each per shock, 3 in one use
  'lampylumen-myriad': { glacioDmg: 12, skillDmg: 12 },
  'mech-abomination': { atkPct: 12 },
  'mourning-aix': { spectroDmg: 12, libDmg: 12 },
  'tempest-mephis': { electroDmg: 12, heavyDmg: 12 },
  'thundering-mephis': { electroDmg: 12, libDmg: 12 },
  // "Resonators with this Echo equipped in the main slot gain 12.00% Havoc DMG and 12.00% Heavy Attack DMG bonuses"
  'thousand-puppet-pavilion': { havocDmg: 12, heavyDmg: 12 },
  // "When Rover: Aero or Cartethyia equips this Echo, they gain 10.00% more Aero DMG Bonus"
  'reminiscence-fleurdelys': ({ charId }) => (charId === 'rover-aero' || charId === 'cartethyia' ? { aeroDmg: 10 } : {}),
  // "additionally gains 10.00% Aero DMG Bonus for 15s when inflicting Tune Strain - Shifting"
  'calamity-effigy': ({ triggers }) => (triggers('set-heart-of-evils-purge') ? { aeroDmg: 10 } : {}),
  // "Inflicting Electro Flare, gaining Unison, or triggering Unison Response grants ... an extra 10.00% Electro DMG Bonus for 30s"
  'reminiscence-suhsin-the-inevitable': ({ triggers }) => (triggers('set-heart-of-sworn-vigil') ? { electroDmg: 10 } : {}),
}

export function ownEchoBuff(echoId: string | undefined, wearer: EchoWearer): Bonus {
  const buff = OWN_ECHO_BUFFS[ordinary(echoId ?? '')] ?? {}
  return typeof buff === 'function' ? buff(wearer) : buff
}

// The wearer's own share of the two that reach the whole team, without what a teammate's copy gives already
// (given: the ids of the team buffs that count)
export function ownEchoShare(echoId: string | undefined, element: ElementDmgKey | undefined, given: string[]): Bonus {
  const id = ordinary(echoId ?? '')
  const shared = given.includes(`echo-${id}`)
  if (id === 'fallacy-of-no-return') return { energyRegen: 10, ...(shared ? {} : { atkPct: 10 }) }
  if (id === 'bell-borne-geochelone' && element && !shared) return { [element]: 10 }
  return {}
}

// The main echo our standard teammates use (team/standardTeammates.ts), by the set they wear: the 4-cost one of that set that helps
// others. Only for those played for others; our own picks, unverified
export const SUPPORT_MAIN_ECHO: Record<string, string> = {
  'rejuvenating-glow': 'fallacy-of-no-return',
  'moonlit-clouds': 'impermanence-heron',
  'pact-of-neonlight-leap': 'hyvatia',
  'thorns-of-ambition': 'polemos',
  'chromatic-foam': 'reminiscence-denia',
}
