// The squad each damage dealer's Default DPS score counts (team/standardSquad.ts gives the squadmates standard builds), after
// HSR's default teams. Our own picks, unverified (Dec 30 2026). Every squad meets the agent's own Additional Ability, which
// the score counts as met. Remielle has none: most of her damage isn't modelled, so her score keeps the typical squad buffs
export const SQUADS: Record<string, [string, string]> = {
  // Well-known squads, from general game knowledge
  // Nekomata: Anby, Nicole
  '1021': ['1011', '1031'],
  // Soldier 11: Lighter, Astra Yao
  '1041': ['1161', '1311'],
  // Yidhari: Dialyn, Lucia
  '1051': ['1481', '1451'],
  // Corin: Lycaon, Rina
  '1061': ['1141', '1211'],
  // Billy: Anby, Nicole
  '1081': ['1011', '1031'],
  // Miyabi: Yanagi, Astra Yao
  '1091': ['1221', '1311'],
  // Anton: Qingyi, Rina
  '1111': ['1251', '1211'],
  // Burnice: Jane, Yuzuha
  '1171': ['1261', '1411'],
  // Grace: Yanagi, Rina
  '1181': ['1221', '1211'],
  // Ellen: Lycaon, Soukaku
  '1191': ['1141', '1131'],
  // Harumasa: Qingyi, Astra Yao
  '1201': ['1251', '1311'],
  // Yanagi: Burnice, Astra Yao
  '1221': ['1171', '1311'],
  // Zhu Yuan: Qingyi, Nicole
  '1241': ['1251', '1031'],
  // Jane: Burnice, Yuzuha
  '1261': ['1171', '1411'],
  // Piper: Burnice, Lucy
  '1281': ['1171', '1151'],
  // Hugo: Lycaon, Astra Yao
  '1291': ['1141', '1311'],
  // Orphie & Magus: Trigger, Astra Yao
  '1301': ['1361', '1311'],
  // Evelyn: Lighter, Astra Yao
  '1321': ['1161', '1311'],
  // Vivian: Miyabi, Astra Yao
  '1331': ['1091', '1311'],
  // Yixuan: Ju Fufu, Pan Yinhu
  '1371': ['1391', '1421'],
  // Soldier 0 - Anby: Trigger, Astra Yao
  '1381': ['1361', '1311'],
  // Alice: Vivian, Yuzuha
  '1401': ['1331', '1411'],
  // Ye Shunguang: Dialyn, Zhao
  '1431': ['1481', '1341'],
  // Manato: Ju Fufu, Lucia
  '1441': ['1391', '1451'],
  // Seed: Orphie & Magus (her Direct Strike partner), Astra Yao
  '1461': ['1301', '1311'],
  // Banyue: Dialyn, Lucia
  '1471': ['1481', '1451'],
  // Aria: Nangong Yu, Sunna
  '1501': ['1511', '1491'],

  // Too new for one: the most damage in our own model, half of it on a stunned enemy, out of every Stun agent (for Anomaly
  // agents: another attribute's Anomaly agent, for their Disorder) with every Support or Defense agent. Two buffers would come
  // out ahead of both, since Daze and Anomaly Buildup aren't modelled
  // Cissia: Dialyn, Sunna
  '1521': ['1481', '1491'],
  // Starlight - Billy: Qingyi, Lucia
  '1531': ['1251', '1451'],
  // Promeia: Velina, Sunna
  '1541': ['1561', '1491'],
  // Pyrois: Dialyn, Sunna
  '1551': ['1481', '1491'],
  // Velina: Yanagi (Electric, like the Vortex in her rotation), Yuzuha
  '1561': ['1221', '1411'],
  // Sigrid: Dialyn, Sunna
  '1591': ['1481', '1491'],
  // Sunbringer: Roxy (within 1% of Qingyi, and her buffs are for Armorers and don't wait for a stun), Robin
  '1601': ['1621', '1661'],
  // Claret: Roxy (within 1% of Qingyi, and her buffs are for Armorers and don't wait for a stun), Robin
  '1611': ['1621', '1661'],
  // Severian: Roxy (his Core Skill wants another Wind agent), Sunna
  '1631': ['1621', '1491'],
  // Phoenix: Promeia, Caesar
  '1641': ['1541', '1071'],
  // Kafka: Velina, Caesar
  '1651': ['1561', '1071'],
}
