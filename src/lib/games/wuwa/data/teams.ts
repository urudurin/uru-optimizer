import type { SimulationTeammate } from 'lib/games/shared/characterMetadata'

// The team each damage dealer's Default DPS score counts (team/standardTeammates.ts gives the teammates standard builds), after
// HSR's default teams. Our own picks, unverified, unless a comment says otherwise (Dec 30 2026). Resonators mostly played for the team (the first list in
// data/recommendations.ts ROLE_SETS is a team one) and healers have none unless the user names one: buffs for whoever is on the field would count for
// them, and supports have a score of their own

const team = (...ids: [string, string]): [SimulationTeammate, SimulationTeammate] => [{ id: ids[0] }, { id: ids[1] }]
// Lily's set for Unison teams, in the user's own words (data/recommendations.ts)
const UNISON_LILY: SimulationTeammate = { id: 'lily', fourPiece: 'flower-of-tinged-yearning' }

export const TEAMS: Record<string, [SimulationTeammate, SimulationTeammate]> = {
  // Hsin, Suoming and Lily are the user's own team
  'hsin': [{ id: 'suoming' }, UNISON_LILY],
  'suoming': [{ id: 'hsin' }, UNISON_LILY],
  // A healer's team, in the user's own words
  'rover-aero': team('ciaccona', 'cartethyia'),

  // Well-known teams, from general game knowledge
  'aemeath': team('lynae', 'mornye'),
  'augusta': team('iuno', 'the-shorekeeper'),
  'brant': team('changli', 'lupa'),
  'calcharo': team('yinlin', 'the-shorekeeper'),
  'camellya': team('roccia', 'the-shorekeeper'),
  'carlotta': team('zhezhi', 'the-shorekeeper'),
  'cartethyia': team('ciaccona', 'rover-aero'),
  'changli': team('brant', 'lupa'),
  'chixia': team('lupa', 'the-shorekeeper'),
  'encore': team('lupa', 'the-shorekeeper'),
  'galbrena': team('qiuyuan', 'the-shorekeeper'),
  'hiyuki': team('lucilla', 'suisui'),
  'iuno': team('augusta', 'the-shorekeeper'),
  'jinhsi': team('zhezhi', 'the-shorekeeper'),
  'jiyan': team('mortefi', 'the-shorekeeper'),
  'lingyang': team('sanhua', 'the-shorekeeper'),
  'lupa': team('changli', 'brant'),
  'lynae': team('aemeath', 'mornye'),
  'phoebe': team('rover-spectro', 'the-shorekeeper'),
  'rover-havoc': team('roccia', 'the-shorekeeper'),
  'rover-spectro': team('sanhua', 'the-shorekeeper'),
  'xiangli-yao': team('yinlin', 'the-shorekeeper'),
  // Phoebe plays Confession for her
  'zani': team('phoebe', 'the-shorekeeper'),

  // The team most guides name, from WuWa Wiki (wuwawiki.com/teams, version 3.8, read Dec 30 2026; free to use with credit).
  // Danjin's is level with Mortefi + Shorekeeper
  'danjin': team('roccia', 'the-shorekeeper'),
  'jingran': team('iuno', 'the-shorekeeper'),
  'lucy': team('rebecca', 'mornye'),
  'luuk-herssen': team('denia', 'mornye'),
  'phrolova': team('roccia', 'cantarella'),
  'qingxiao': team('denia', 'mornye'),
  'sigrika': team('qiuyuan', 'the-shorekeeper'),
  'yangyang-xuanling': team('chisa', 'suisui'),
  // The guides only play these for another main DPS, so they get that team
  'anna': team('suoming', 'mornye'),
  'chisa': team('yangyang-xuanling', 'suisui'),
  'denia': team('qingxiao', 'mornye'),
  'qiuyuan': team('sigrika', 'the-shorekeeper'),
  'rebecca': team('lucy', 'mornye'),
  'rover-electro': team('hsin', 'suisui'),
}
