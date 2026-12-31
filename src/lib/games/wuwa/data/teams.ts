import type { SimulationTeammate } from 'lib/games/shared/characterMetadata'

// The team each damage dealer's Default DPS score counts (team/standardTeammates.ts gives the teammates standard builds), after
// HSR's default teams. Our own picks, unverified, unless a comment says otherwise (Dec 30 2026). Resonators mostly played for the team (the first list in
// data/recommendations.ts ROLE_SETS is a team one) are scored in the team of the main DPS they are played for, without that main DPS's Outro
// (team/teamBuffs.ts). Healers have none unless the user names one: they have a score of their own

const team = (...ids: [string, string]): [SimulationTeammate, SimulationTeammate] => [{ id: ids[0] }, { id: ids[1] }]
// Lily's set for Unison teams, in the user's own words (data/recommendations.ts)
const UNISON_LILY: SimulationTeammate = { id: 'lily', fourPiece: 'flower-of-tinged-yearning' }

// Who leaves right before a Resonator, where it isn't the teammate team/teamBuffs.ts would pick. Phrolova's team has no healer
// and goes Roccia, Cantarella, Phrolova, so Roccia comes in after Phrolova. General game knowledge, unverified
export const ENTERS_AFTER: Record<string, string> = { roccia: 'phrolova' }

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
  // Played for a main DPS: the highest tier team they are in with more than one guide naming it (same source, read Dec 31 2026).
  // Ciaccona's is also the user's team for Rover (Aero)
  'aalto': team('jiyan', 'the-shorekeeper'),
  'cantarella': team('phrolova', 'roccia'),
  'ciaccona': team('cartethyia', 'rover-aero'),
  'jianxin': team('xiangli-yao', 'the-shorekeeper'),
  'lucilla': team('hiyuki', 'suisui'),
  'lumi': team('carlotta', 'the-shorekeeper'),
  'mortefi': team('augusta', 'the-shorekeeper'),
  'roccia': team('phrolova', 'cantarella'),
  'sanhua': team('camellya', 'the-shorekeeper'),
  'yangyang': team('changli', 'the-shorekeeper'),
  'yinlin': team('xiangli-yao', 'the-shorekeeper'),
  'yuanwu': team('jinhsi', 'the-shorekeeper'),
  'zhezhi': team('carlotta', 'the-shorekeeper'),
}
