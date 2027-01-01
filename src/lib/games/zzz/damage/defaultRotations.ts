// Default rotations (Dec 30 2026, Support and Defense agents Dec 31): our own estimates from the skill text, about 25 seconds on one enemy
// with one Chain Attack window and one Ultimate, unverified. Only one of two lines that exclude each other (charge levels,
// Evelyn's two Ultimates). Anomaly agents count two of their own anomalies and one Disorder, more for those whose kit sets
// off extra ones. Vivian's and Aria's Ablooms are on their own Corruption.
// A skill key counts every hit of it, `skill:index` one hit, `anomaly:...` an anomaly line. The other hand-written ones are in
// damage.ts DEFAULT_COUNTS; damage.ts turns these into hit keys
export const DEFAULT_ROTATIONS: Record<string, Record<string, number>> = {
  // Nekomata: Fluffy Piercing Claw from Purr Energy
  '1021': {
    BasicAttackKittySlash: 2,
    DodgeCounterFluffyPiercingClaw: 3,
    EXSpecialAttackSuperSurpriseAttack: 2,
    ChainAttackClawSwipe: 1,
    UltimateClawSmash: 1,
    SuperMeanPawprint: 20,
  },
  // Soldier 11: Fire Suppression strings
  '1041': {
    'BasicAttackFireSuppression:0': 3,
    'BasicAttackFireSuppression:1': 3,
    'BasicAttackFireSuppression:2': 3,
    'BasicAttackFireSuppression:3': 3,
    'EXSpecialAttackFerventFire': 2,
    'ChainAttackUpliftingFlame': 1,
    'UltimateBellowingFlame': 1,
  },
  // Yidhari: the third charge level
  '1051': {
    'BasicAttackCrushingStrike': 1,
    'BasicAttackFrostbiteEmbrace:2': 2,
    'EXSpecialAttackFrostCoil': 1,
    'EXSpecialAttackGlacialCrush': 2,
    'ChainAttackFrostboundOath:0': 1,
    'UltimateFinalActCrossingTheRiverOfRegret': 1,
  },
  '1061': { BasicAttackWipeout: 2, EXSpecialAttackSkirtAlert: 2, ChainAttackSorry: 1, UltimateVeryVerySorry: 1 },
  // Billy: about 30 Crouching Shots
  '1081': {
    'BasicAttackFullFirepower:3': 30,
    'BasicAttackFullFirepower:4': 2,
    'EXSpecialAttackClearanceTime': 2,
    'ChainAttackStarlightMirage': 1,
    'UltimateStarlightShineBright': 1,
  },
  // Miyabi: two fully charged Shimotsuki, Frostburn - Break with her Frostbite
  '1091': {
    'BasicAttackKazahana': 1,
    'BasicAttackShimotsuki:2': 2,
    'EXSpecialAttackHisetsu': 1,
    'ChainAttackSpringsCall': 1,
    'UltimateLingeringSnow': 1,
    'FrostburnBreak': 1,
    'anomaly:shatter': 1,
    'anomaly:disorder': 1,
  },
  // Anton: in Burst Mode
  '1111': {
    BasicAttackEnthusiasticDrillsBurstMode: 3,
    SpecialAttackExplosiveDrillBurstMode: 2,
    EXSpecialAttackSmashTheHorizonBro: 1,
    ChainAttackGoGoGo: 1,
    UltimateGoGoGoGoGo: 1,
  },
  // Lucy: her guard boars keep attacking off the field, Spinning Swing with her own attacks. How often is our guess
  '1151': {
    GuardBoarsToArms: 5,
    GuardBoarsSpinningSwing: 3,
    EXSpecialAttackHomeRun: 1,
    ChainAttackGrandSlam: 1,
    UltimateWalkOffHomeRun: 1,
  },
  // Burnice: Afterburn from squadmates' hits, 10 of the 12 that 100 Heat pays for
  '1171': {
    'BasicAttackMixedFlameBlend': 1,
    'EXSpecialAttackIntenseHeatStirringMethod': 1,
    'EXSpecialAttackIntenseHeatStirringMethodDoubleShot': 1,
    'EXSpecialAttackIntenseHeatTossingMethod': 1,
    'ChainAttackFuelFedFlame': 1,
    'UltimateGloriousInferno': 1,
    'Afterburn': 10,
    'anomaly:burn': 2,
    'anomaly:disorder': 1,
  },
  '1181': {
    'BasicAttackHighPressureSpike': 2,
    'EXSpecialAttackSuperchargedObstructionRemoval': 3,
    'ChainAttackCollaborativeConstruction': 1,
    'UltimateDemolitionBlastBeware': 1,
    'anomaly:shock': 2,
    'anomaly:disorder': 1,
  },
  // Ellen: Flash Freeze strings, charged by a full Arctic Ambush
  '1191': {
    'BasicAttackFlashFreezeTrimming': 3,
    'DashAttackArcticAmbush:2': 2,
    'EXSpecialAttackTailSwipe': 1,
    'EXSpecialAttackSharknami': 1,
    'ChainAttackAvalanche': 1,
    'UltimateEndlessWinter': 1,
  },
  // Harumasa: three Electro Prison dash strings
  '1201': {
    BasicAttackCloudPiercer: 1,
    BasicAttackFallingFeather: 2,
    DashAttackHitenNoTsuruSlash: 3,
    ChasingThunder: 6,
    EXSpecialAttackNowhereToRun: 1,
    EXSpecialAttackNowhereToRunPatrol: 1,
    ChainAttackKaiHanare: 1,
    UltimateZanshin: 1,
    ZanshinScatteredBlossoms: 1,
  },
  // Yanagi: each EX Special sets off a Polarity Disorder on an enemy with an anomaly
  '1221': {
    'StanceJougen': 2,
    'StanceKagen': 2,
    'EXSpecialAttackGekkaRuten': 2,
    'ChainAttackCelestialHarmony': 1,
    'UltimateRaieiTenge': 1,
    'anomaly:shock': 1,
    'anomaly:disorder': 1,
    'anomaly:polarity': 2,
  },
  // Zhu Yuan: nine Enhanced Shotshells
  '1241': {
    'BasicAttackPleaseDoNotResist:3': 3,
    'BasicAttackPleaseDoNotResist:4': 3,
    'BasicAttackPleaseDoNotResist:5': 3,
    'EXSpecialAttackFullBarrage': 2,
    'ChainAttackEradicationMode': 1,
    'UltimateMaxEradicationMode': 1,
  },
  '1261': {
    'BasicAttackDancingBlades': 1,
    'BasicAttackSalchowJump': 2,
    'EXSpecialAttackAerialSweepClearout': 1,
    'EXSpecialAttackAerialSweepOnslaught': 1,
    'ChainAttackFlowersOfSin': 1,
    'UltimateFinalCurtain': 1,
    'anomaly:assault': 3,
    'anomaly:disorder': 1,
  },
  '1281': {
    'EXSpecialAttackEngineSpin': 3,
    'EXSpecialAttackReallyHeavy': 2,
    'ChainAttackBuckleUp': 1,
    'UltimateHoldOnTight': 1,
    'anomaly:assault': 2,
    'anomaly:disorder': 1,
  },
  '1291': {
    BasicAttackDarkAbyssConcerto: 2,
    EXSpecialAttackSoulHunterPunishment: 2,
    ChainAttackTrickOfFate: 1,
    UltimateBlaspheme: 1,
  },
  '1301': {
    'BasicAttackHighPressureFlamethrower:5': 2,
    'SpecialAttackCorrosiveFlash': 2,
    'EXSpecialAttackWatchYourStep': 1,
    'EXSpecialAttackCrimsonVortex': 2,
    'EXSpecialAttackHeatCharge': 1,
    'EXSpecialAttackFieryEruption': 1,
    'ChainAttackOverheatedBarrel': 1,
    'UltimateDanceWithFire': 1,
  },
  // Evelyn: extra Chain Attacks from her own kit; Shadow is the Ultimate's other version
  '1321': {
    BasicAttackRazorWire: 1,
    BasicAttackGarroteFirstForm: 2,
    BasicAttackGarroteSecondForm: 2,
    EXSpecialAttackBindingSunderFinalForm: 2,
    ChainAttackLunaluxSnare: 3,
    UltimateLunaluxGarroteTimbre: 1,
  },
  // Vivian: an Abloom with every Featherbloom, her Prophecy over about 20s with an anomaly on the enemy
  '1331': {
    'BasicAttackFlutteringFrockSuspension': 2,
    'BasicAttackFeatherbloom': 4,
    'EXSpecialAttackVioletRequiem': 2,
    'ChainAttackChorusOfCelestialWings': 1,
    'UltimateSoaringBirdsSong': 1,
    'ViviansProphecy': 36,
    'anomaly:corruption': 2,
    'anomaly:disorder': 1,
    'anomaly:abloom:Ether': 4,
  },
  // Alice: three fully charged Starshine Waltzes, each with a Polarity Assault (100% of an Assault)
  '1401': {
    'BasicAttackCelestialOverture': 1,
    'BasicAttackStarshineWaltz:2': 3,
    'EXSpecialAttackAuroraThrustNorthernCross': 1,
    'EXSpecialAttackAuroraThrustSouthernCross': 1,
    'ChainAttackStarfallIntermission': 1,
    'UltimateStarfallFinale': 1,
    'anomaly:assault': 5,
    'anomaly:disorder': 1,
  },
  '1441': { BasicAttackBlazingWindMistySlash: 3, EXSpecialAttackReturnToAshesFall: 2, ChainAttackBlazingEruption: 1, UltimateMusouAratama: 1 },
  '1461': {
    BasicAttackFallingPetalsSlaughter: 2,
    BasicAttackFallingPetalsDownfallFirstForm: 1,
    BasicAttackFallingPetalsDownfallSecondForm: 1,
    EXSpecialAttackRainingIronPetals: 2,
    ChainAttackTempestOfFrostyPetals: 1,
    UltimateClockworkGardenBloom: 1,
  },
  // Banyue: one Visage of Wrath
  '1471': {
    BasicAttackTopplingMountain: 1,
    BasicAttackCrushingPeaks: 1,
    EXSpecialAttackEarthShaker: 1,
    EXSpecialAttackMountainTremor: 1,
    EXSpecialAttackOnesPath: 1,
    EXSpecialAttackLionsRoar: 1,
    EXSpecialAttackMountainTremorWrath: 2,
    EXSpecialAttackLionsRoarWrath: 2,
    ChainAttackBlazingWrath: 1,
    UltimateTheWorldTrembles: 1,
  },
  // Aria: an Abloom with each Perfect Pitch string's third hit
  '1501': {
    'BasicAttackPerfectPitch:0': 2,
    'BasicAttackPerfectPitch:1': 2,
    'BasicAttackPerfectPitch:2': 2,
    'EXSpecialAttackFallIntoDelusion': 1,
    'EXSpecialAttackInstantlyHooked': 1,
    'ChainAttackDreamCollab': 1,
    'Ultimate100Energy': 1,
    'anomaly:corruption': 2,
    'anomaly:disorder': 1,
    'anomaly:abloom:Ether': 2,
  },
  // Pyrois: every Ultimate once, their kit chains them
  '1551': {
    BasicAttackCelestialLight: 2,
    EXSpecialAttackSunsHalo: 2,
    ChainAttackCeremonialMarch: 1,
    UltimateTotalAnnihilation: 1,
    UltimateTriumphantReturn: 1,
    UltimateUnboundSwordstorm: 1,
    UltimateEternalImprisonment: 1,
  },
  // Velina: Vortex needs a teammate of another attribute (Fire here, from Phoenix in her Default squad: change it to your squad's)
  '1561': {
    'EXSpecialAttackWindShearPurifyingRise': 1,
    'EXSpecialAttackWindShearTripleDeathblow': 1,
    'EXSpecialAttackWindShearEyeOfTheStorm': 1,
    'SweepingCyclone': 1,
    'CondensedCyclone': 2,
    'ChainAttackThousandfoldSpiral': 1,
    'UltimateHeedTheTempest': 1,
    'anomaly:wind': 1,
    'anomaly:vortex:Fire': 3,
    'anomaly:abloom:condensed': 2,
    'anomaly:abloom:sweeping': 1,
    'anomaly:abloom:ultimate': 1,
  },
  // Remielle: one Phase Flow stores three Voidflares from her squadmates' anomalies. Flower & Feather Dance and the Ultimate use
  // them without spending them, then Fleeting Grace (instead of Rainbow's End) spends them
  '1581': {
    'BasicAttackSoloDance': 1,
    'BasicAttackFleetingGrace': 1,
    'EXSpecialAttackOdeToDawn': 2,
    'ChainAttackInterwovenDanceSteps': 1,
    'UltimateDazzlingCurtainCall': 1,
    'AssistFlowerFeatherDance': 1,
    'anomaly:luminize:feather': 1,
    'anomaly:luminize:ultimate': 1,
    'anomaly:luminize:fleeting': 1,
  },
  // Claret: Bloodbloom Oath; Maim has no line
  '1611': {
    BasicAttackBloodbloomOathStarforging: 2,
    BasicAttackBloodbloomOathSubduingAxe: 1,
    EXSpecialAttackBloodbloomOathSecretForgingTechniques: 2,
    SpecialAttackBloodbloomOathCleavingGoldAndIron: 1,
    SpecialAttackBloodbloomOathBloodBurialAssault: 1,
    ChainAttackBloodbloomOathResonantBloodPact: 1,
    UltimateBloodbloomOathTrialAfterTrial: 1,
  },
  '1631': {
    BasicAttackRagingWhirlwind: 2,
    BasicAttackAzureWindsShadowhunt: 2,
    EXSpecialAttackSwiftwindRupture: 2,
    ChainAttackColdbladeReap: 1,
    UltimateAnnihilatingWindstorm: 1,
  },
  '1641': {
    'BasicAttackSeverLife': 1,
    'BasicAttackPurifyingFlame': 2,
    'EXSpecialAttackBlazingSlash': 1,
    'EXSpecialAttackDazzlingFlare': 1,
    'EXSpecialAttackFallingSun': 1,
    'ChainAttackLastMinuteSalvation': 1,
    'UltimatePerpetualResurrection': 1,
    'SoulSearchingBlaze': 1,
    'CoreSkillSear': 3,
    'anomaly:burn': 2,
    'anomaly:disorder': 1,
    'anomaly:abloom:phoenix-basic': 2,
    'anomaly:abloom:phoenix-ult': 1,
  },

  // Stun agents (Dec 31 2026, unverified): their field time until the stun, then one Chain Attack and one Ultimate. Their
  // own anomalies aren't counted
  '1011': {
    BasicAttackTurboVolt: 2,
    BasicAttackThunderbolt: 2,
    EXSpecialAttackLightningBolt: 2,
    ChainAttackElectroEngine: 1,
    UltimateOverdriveEngine: 1,
  },
  // Koleda: enhanced Basic Attacks from Furnace Fire. The other lines are her attacks together with Ben
  '1101': {
    'BasicAttackSmashNBash:0': 2,
    'BasicAttackSmashNBash:1': 2,
    'BasicAttackSmashNBash:4': 2,
    'BasicAttackSmashNBash:5': 2,
    'EXSpecialAttackBoilingFurnace:0': 2,
    'EXSpecialAttackBoilingFurnace:1': 2,
    'ChainAttackNaturalDisaster': 1,
    'UltimateHammerquake:0': 1,
  },
  // Lycaon: every hit fully charged
  '1141': {
    'BasicAttackMoonHunter:1': 1,
    'BasicAttackMoonHunter:3': 1,
    'BasicAttackMoonHunter:5': 1,
    'BasicAttackMoonHunter:7': 1,
    'BasicAttackMoonHunter:10': 1,
    'EXSpecialAttackThrillOfTheHunt:2': 2,
    'ChainAttackAsYouWish': 1,
    'UltimateMissionComplete': 1,
  },
  // Lighter: one string that ends in Morale Burst, and one EX Special with its follow-up
  '1161': {
    'BasicAttackLFormThunderingFist:0': 1,
    'BasicAttackLFormThunderingFist:1': 1,
    'BasicAttackLFormThunderingFist:2': 1,
    'BasicAttackLFormThunderingFist:8': 1,
    'BasicAttackLFormThunderingFist:12': 1,
    'BasicAttackLFormThunderingFist:13': 1,
    'BasicAttackLFormThunderingFist:15': 1,
    'EXSpecialAttackVFormSunriseUppercutFullDistance:0': 2,
    'EXSpecialAttackVFormSunriseUppercutFullDistance:1': 1,
    'ChainAttackVFormScorchingSun': 1,
    'UltimateWFormCrownedInferno': 1,
  },
  // Qingyi: two full Enchanted Moonlit Blossoms, built up with enhanced fourth hits
  '1251': {
    'BasicAttackPenultimate:0': 2,
    'BasicAttackPenultimate:2': 2,
    'BasicAttackPenultimate:3': 2,
    'BasicAttackPenultimate:5': 2,
    'BasicAttackEnchantedMoonlitBlossoms': 2,
    'EXSpecialAttackMoonlitBegonia:0': 2,
    'ChainAttackTranquilSerenade': 1,
    'UltimateEightSoundsOfGanzhou': 1,
  },
  // Pulchra: one Nightmare Shadow, five hits and the Finishing Move, while a squadmate is on the field
  '1351': {
    'BasicAttackSwiftStrike': 2,
    'BasicAttackLeapingStrike': 1,
    'SpecialAttackRendingClawNightmareShadow:0': 5,
    'SpecialAttackRendingClawNightmareShadow:1': 1,
    'EXSpecialAttackRendingClawFlashstep': 2,
    'ChainAttackHeyDidntExpectThatRight': 1,
    'UltimateOhTimeToPlay': 1,
  },
  // Trigger: four sniper shots for 100 Purge, then Harmonizing Shots as a squadmate attacks (one every 3s, and four more
  // from Coordinated Support), two of them Tartarus
  '1361': {
    'BasicAttackSilencedShot:0': 4,
    'BasicAttackSilencedShot:2': 1,
    'BasicAttackHarmonizingShot': 8,
    'BasicAttackHarmonizingShotTartarus': 2,
    'EXSpecialAttackFlashBurial': 1,
    'ChainAttackStygianGuide': 1,
    'UltimateUnderworldRequiem': 1,
  },
  // Ju Fufu: Hu Wei attacks and spends 100 Might on each Suppressing Tiger Cauldron while a squadmate is on the field. Her two EX
  // Specials and Ultimate give 12 Momentum (3 + 3 + 6), a hit each in her spinning state. Might: 20 per Hu Wei attack, 80 per EX Special,
  // 100 for the Ultimate and 25 per Momentum hit make 720; six Cauldrons, since what's over 200 is lost
  '1391': {
    BasicAttackTigerSevenFormsFlamingClaw: 1,
    BasicAttackHuWei: 8,
    DashAttackTigerSevenFormsMountainKingsGameMomentum: 12,
    DashAttackTigerSevenFormsMountainKingsGameHuWei: 1,
    EXSpecialAttackTigerSevenFormsAltMountainDescendingSavageTiger: 2,
    ChainAttackTigerCauldronCollapse: 1,
    ChainAttackSuppressingTigerCauldron: 6,
    UltimateTigerSevenFormsRagingTigerExplosion: 1,
  },
  // Dialyn: Rock, Scissors and Paper in turn. The additional DMG from the agent before her is a kit effect (combatEffects.ts)
  '1481': {
    BasicAttackHappyToBeOfService: 1,
    BasicAttackRockPaperScissors: 1,
    EXSpecialAttackGetLost: 1,
    EXSpecialAttackRock: 1,
    EXSpecialAttackScissors: 1,
    EXSpecialAttackPaper: 1,
    ChainAttackWelcomeMat: 1,
    UltimateServiceStoppedForNumberDialed: 1,
  },
  // Nangong Yu: Adorable Explosive Impact, whose second and third hits follow her EX Specials. Its last line needs Aria. One Vibrato
  // Abloom (one stun) and 2 Polarity Disorders are a guess
  '1511': {
    'BasicAttackShootingStarStep': 1,
    'BasicAttackAdorableExplosiveImpact:0': 1,
    'BasicAttackAdorableExplosiveImpact:1': 2,
    'BasicAttackAdorableExplosiveImpact:2': 2,
    'EXSpecialAttackTheUnbearableWeightOfLove': 2,
    'ChainAttackCometGravity': 1,
    'UltimateMeteorShower': 1,
    'anomaly:abloom:vibrato:Ether': 1,
    'anomaly:polarity': 2,
  },
  // Norma: one En-Nah Barrage before the stun, held for 2s, and one on the stunned enemy. How often her turrets fire is a guess
  '1571': {
    'BasicAttackEngineeringInsurance': 1,
    'BasicAttackHatTrick': 2,
    'EXSpecialAttackEnNahBarrage:0': 2,
    'EXSpecialAttackEnNahBarrage:1': 1,
    'EXSpecialAttackEnNahBarrage:2': 1,
    'EXSpecialAttackEnNahBarrage:3': 2,
    'EXSpecialAttackEnNahBarrage:4': 2,
    'SpecialAttackTargetPractice': 6,
    'EXSpecialAttackExplosiveExperiment:1': 4,
    'ChainAttackImpactDrill': 1,
    'UltimateDoctrineOfSuperiorFirepower': 1,
  },
  // Roxy: two EX Specials with a second of Whirlwind each, three Eyes of the Storm from the 75 Energy, blown up as one Giant Windstorm
  '1621': {
    'BasicAttackDoStayAWhile': 1,
    'EXSpecialAttackDontCatchAChill': 2,
    'EXSpecialAttackKindlyRestInPeace:0': 2,
    'EXSpecialAttackKindlyRestInPeace:1': 3,
    'SpecialAttackForgiveMeForNotSeeingYouOff': 1,
    'EyeOfTheStorm:0': 3,
    'EyeOfTheStorm:2': 1,
    'ChainAttackGaleBurialGreatHammer': 1,
    'UltimateRequiemForTheNightBurial': 1,
  },

  // Support and Defense agents (Dec 31 2026, unverified): what they do in the same 25 seconds while a squadmate has most of the
  // field, for their own rotation damage. Their support score, for what they give the squad, doesn't use it. Two EX Specials
  // unless it says otherwise, which is a guess. No Assist Follow-Ups, and their own anomalies aren't counted
  // Nicole: tapped EX Specials (the Bombard and its Energy Field), then one string of the bullets they reload
  '1031': {
    'BasicAttackDoAsIPlease': 1,
    'EXSpecialAttackStuffedSugarcoatedBullet:1': 2,
    'EXSpecialAttackStuffedSugarcoatedBullet:2': 2,
    'ChainAttackEtherShellacking': 1,
    'UltimateEtherGrenade': 1,
  },
  // Caesar: one Parry Counter with a Perfect Block, whose Overpowered Shield Bash is free
  '1071': {
    'EXSpecialAttackParryCounter:2': 1,
    'EXSpecialAttackOverpoweredShieldBash:0': 1,
    'ChainAttackRoadRageSlam': 1,
    'UltimateSavageSmash': 1,
  },
  // Ben: one EX Special that blocks (like the Block Counter his Mindscape 2 counts) and one that doesn't, each with its follow-up
  '1121': {
    BasicAttackDebtReconciliation: 1,
    EXSpecialAttackCashflowCounter: 1,
    ChainAttackSignedAndSealed: 1,
    UltimateCompletePayback: 1,
  },
  // Soukaku: three Vortexes from two EX Specials and the Chain Attack, three from the Ultimate: a quick Fly the Flag for each, and a
  // string with the Frosted Banner
  '1131': {
    'BasicAttackMakingRiceCakesFrostedBanner': 1,
    'EXSpecialAttackFanningMosquitoes': 2,
    'SpecialAttackRally:1': 2,
    'ChainAttackPuddingSlash': 1,
    'UltimateJumboPuddingSlash': 1,
  },
  // Rina: Drusilla and Anastella attack every 2.5s while she's away, the seventh time with Midnight Cleanup
  '1211': {
    BasicAttackMorningCleanup: 3,
    BasicAttackMidnightCleanup: 1,
    EXSpecialAttackDimwitDisappearingTrick: 2,
    ChainAttackCodeOfConduct: 1,
    UltimateTheQueensAttendants: 1,
  },
  // Seth: charged EX Specials, each with the Electrified string its Resolve pays for
  '1271': {
    'BasicAttackLightningStrikeElectrified': 2,
    'EXSpecialAttackThunderShieldRushHighVoltage:1': 2,
    'ChainAttackFinalJudgment': 1,
    'UltimateJusticePrevails': 1,
  },
  // Astra Yao: three squadmates switch in with a Precise Assist (75 Energy): a Tremolo and three Tone Clusters each, and as much again
  // from her Additional Ability
  '1311': {
    'SpecialAttackWindchimesOaths': 1,
    'Chord:0': 6,
    'Chord:1': 18,
    'ChainAttackTipsyConcerto': 1,
    'UltimateFantasianSonata': 1,
  },
  // Zhao: her Entry Skill from a full Frostbite gauge and one EX Special (her heal is once every 30s), each followed by a charged Final
  // Verdict
  '1341': {
    BasicAttackFinalVerdict: 2,
    EXSpecialAttackFrostflowTundra: 1,
    EntrySkillBurstOfFrost: 1,
    ChainAttackTemporaryAlliance: 1,
    UltimateBunnyBarrage: 1,
  },
  // Yuzuha: Hard Candy Shot every 8s, each with Sugarburst Sparkles - Max, and a Sparkle every second of Sweet Scare (40s)
  '1411': {
    BasicAttackHardCandyShot: 3,
    BasicAttackSugarburstSparkles: 25,
    BasicAttackSugarburstSparklesMax: 3,
    EXSpecialAttackCavityAlert: 1,
    EXSpecialAttackCavityAlertRightNow: 1,
    ChainAttackPrankAssault: 1,
    UltimateSurrenderOrSufferTheMischief: 1,
  },
  // Pan Yinhu: three Touches of Death from the Break Force of each EX Special
  '1421': {
    BasicAttackUnyieldingStrikes: 1,
    SpecialAttackTouchOfDeath: 2,
    EXSpecialAttackMountainousPulseStrike: 2,
    ChainAttackAnointedWithWokSteam: 1,
    UltimateAFeastFitForAnEmperor: 1,
  },
  // Lucia: her 100 Dream Points pay for a Harmony fifth hit after each EX Special and two Aftershocks. The Ultimate's charge before its
  // strike isn't counted
  '1451': {
    'BasicAttackOrbitalCombo:5': 2,
    'SpecialAttackSymphonyOfTheReaperStorm:2': 2,
    'EXSpecialAttackSymphonyOfTheReaperDaybreak': 2,
    'ChainAttackStageOfBrilliance': 1,
    'UltimateChargeGreatArmor:1': 1,
  },
  // Sunna: Bubblegum Barrage, then Special Photography Technique with Bubblegum. Off the field Bubblegum attacks when Cat's Gaze is
  // gone: four times is a guess, from the 8 Claw Sharpeners of the Ether Veil and the Ultimate
  '1491': {
    'BasicAttackNaughtyCatSpotted': 4,
    'EXSpecialAttackBubblegumBarrage:0': 1,
    'EXSpecialAttackSpecialPhotographyTechnique': 1,
    'ChainAttackDontMessWithTheCat': 1,
    'UltimateSmashItAll': 1,
  },
  // Robin: in Backstage Concerto, six Aftershocks of 20 Starglow pay for one Entry Skill: two are Seismic Chorus
  '1661': {
    SpecialAttackAllVoicesSingWithMe: 1,
    SpecialAttackSongsInHarmony: 4,
    EXSpecialAttackSeismicChorus: 2,
    ChainAttackBoomingBeat: 1,
    UltimateStellarConcerto: 1,
    EntrySkillMomentOfStarglow: 1,
  },
}
