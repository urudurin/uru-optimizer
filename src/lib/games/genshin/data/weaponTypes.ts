// What each character wields, from genshin-optimizer's character data (MIT; read Jan 1 2027). Enka's data has it too, but only
// once it loads (data/images.ts), and Gladiator's Finale and Wanderer's Troupe need it for every score. data/weaponTypes.test.ts
// fails when a new character is missing. Every Traveler has a sword

export type WeaponKind = 'Sword' | 'Claymore' | 'Polearm' | 'Catalyst' | 'Bow'

const WIELDERS: Record<WeaponKind, string> = {
  Sword: 'Jean Kaeya Xingqiu Bennett Qiqi Albedo Keqing KamisatoAyaka KaedeharaKazuha Kirara KukiShinobu KamisatoAyato '
    + 'Nilou Layla Alhaitham Lynette Furina Chiori Clorinde Xilonen Skirk Dahlia Durin Zibai Valeriy Vesna Odette',
  Claymore: 'Diluc Razor Beidou Noelle Chongyun Xinyan Eula Sayu AratakiItto Dori Dehya Kaveh Freminet Navia Gaming Kinich '
    + 'Mavuika Aino Varka Sandrone Danica',
  Polearm: 'Xiangling Xiao Zhongli Rosaria HuTao Thoma RaidenShogun Shenhe YunJin Cyno Candace Yaoyao Mika Chevreuse '
    + 'Arlecchino Emilie Kachina Iansan Escoffier Ineffa Flins Illuga Lohen Alyosha',
  Catalyst: 'Lisa Barbara Ningguang Klee Mona Sucrose Yanfei SangonomiyaKokomi YaeMiko ShikanoinHeizou Nahida Wanderer '
    + 'Baizhu Wriothesley Neuvillette Charlotte Xianyun Mualani Citlali LanYan YumemizukiMizuki Varesa Ifa Lauma '
    + 'Nefer Columbina Nicole Prune Mitya Vodyanitsa Somnia',
  Bow: 'Amber Venti Fischl Tartaglia Ganyu Diona Yoimiya Gorou KujouSara Yelan Aloy Collei Tighnari Faruzan Lyney '
    + 'Sigewinne Sethos Chasca Ororon Jahoda Linnea Anastasya',
}
const KINDS = new Map(Object.entries(WIELDERS).flatMap(([kind, ids]) => ids.split(' ').map((id) => [id, kind as WeaponKind])))

export const weaponKind = (characterId: string): WeaponKind | undefined => characterId.startsWith('Traveler') ? 'Sword' : KINDS.get(characterId)
