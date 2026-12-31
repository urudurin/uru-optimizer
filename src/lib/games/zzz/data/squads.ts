// The squad each damage dealer's Default DPS score counts (team/standardSquad.ts gives the squadmates standard builds), after
// HSR's default teams. Unverified (Dec 30 2026): our own picks, and the guides' for the newest agents. Every squad meets the agent's own Additional Ability, which
// the score counts as met. Support and Defense agents have none: their score is for what they give the squad
// (optimizer/supportScore.ts), not their own damage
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

  // The newest agents: the squad most public team guides name (read Dec 30 2026, listed in DATA-SOURCES.md), not our model's pick.
  // Agents we have no data for (Cecilia) are left out
  // Cissia: Seed (her Direct Strike partner), Astra Yao
  '1521': ['1461', '1311'],
  // Starlight - Billy: Dialyn, Lucia
  '1531': ['1481', '1451'],
  // Promeia: Velina, Remielle
  '1541': ['1561', '1581'],
  // Pyrois: Dialyn, Sunna
  '1551': ['1481', '1491'],
  // Velina: Remielle, Phoenix (Fire, like the Vortex in her rotation)
  '1561': ['1581', '1641'],
  // Sigrid: Norma, Sunna
  '1591': ['1571', '1491'],
  // Sunbringer: Roxy, Robin
  '1601': ['1621', '1661'],
  // Claret: Roxy, Rina
  '1611': ['1621', '1211'],
  // Severian: Norma, Astra Yao
  '1631': ['1571', '1311'],
  // Phoenix: Remielle, Velina
  '1641': ['1581', '1561'],
  // Remielle: Phoenix, Velina. Always three Anomaly agents, which her kit is built on (the user)
  '1581': ['1641', '1561'],
  // Kafka: Vivian, Yuzuha (guides from before her release)
  '1651': ['1331', '1411'],

  // Stun agents, with the squad they're played for (public team guides, Dec 31 2026, listed in DATA-SOURCES.md).
  // Where the guide's squad doesn't meet their Additional Ability, another guide squad that does
  // Anby: Grace, Rina
  '1011': ['1181', '1211'],
  // Koleda: Sunbringer, Robin
  '1101': ['1601', '1661'],
  // Lycaon: Ellen, Soukaku
  '1141': ['1191', '1131'],
  // Lighter: Evelyn, Astra Yao
  '1161': ['1321', '1311'],
  // Qingyi: Cissia, Astra Yao
  '1251': ['1521', '1311'],
  // Pulchra: Starlight - Billy, Lucia
  '1351': ['1531', '1451'],
  // Trigger: Soldier 0 - Anby, Orphie & Magus
  '1361': ['1381', '1301'],
  // Ju Fufu: Ye Shunguang, Sunna
  '1391': ['1431', '1491'],
  // Dialyn: Ye Shunguang, Sunna
  '1481': ['1431', '1491'],
  // Nangong Yu: Miyabi, Yuzuha
  '1511': ['1091', '1411'],
  // Norma: Sunbringer (her faction), Robin
  '1571': ['1601', '1661'],
  // Roxy: Sunbringer, Robin
  '1621': ['1601', '1661'],
}
