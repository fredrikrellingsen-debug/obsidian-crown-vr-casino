// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/config.js
// Global Constants, Level Curve, Economy Packages & EN/NO Translations
// ============================================================================

export const GAME_CONFIG = {
  VERSION: '1.0.0',
  STORAGE_KEY: 'obsidian_crown_vr_profile_v1',
  DEFAULT_LANG: 'en',
  STARTING_CHIPS: 2500,

  BET_STEPS: [10, 25, 50, 100, 250, 500, 1000, 2500, 5000],
  VIP_BET_STEPS: [100, 250, 500, 1000, 2500, 5000, 10000, 25000],

  OVERDRIVE_BET_MULT: 1.25,
  FEATURE_PASS_STANDARD_MULT: 80,
  FEATURE_PASS_SUPER_MULT: 250,

  WIN_TIERS: {
    BIG: 10,
    MEGA: 25,
    EPIC: 50,
    GRAND: 100
  },

  DAILY_REWARDS: [
    { day: 1, chips: 1000, isMegaWheel: false },
    { day: 2, chips: 1500, isMegaWheel: false },
    { day: 3, chips: 2500, isMegaWheel: false },
    { day: 4, chips: 4000, isMegaWheel: false },
    { day: 5, chips: 6000, isMegaWheel: false },
    { day: 6, chips: 8500, isMegaWheel: false },
    { day: 7, chips: 0, isMegaWheel: true }
  ],

  MEGA_WHEEL_SEGMENTS: [
    { label: '25K', chips: 25000, color: '#1e293b', accent: '#fbbf24', weight: 26 },
    { label: '40K', chips: 40000, color: '#7f1d1d', accent: '#fde047', weight: 20 },
    { label: '30K', chips: 30000, color: '#0f172a', accent: '#38bdf8', weight: 22 },
    { label: '75K', chips: 75000, color: '#4c1d95', accent: '#f472b6', weight: 10 },
    { label: '35K', chips: 35000, color: '#14532d', accent: '#4ade80', weight: 16 },
    { label: '100K', chips: 100000, color: '#b45309', accent: '#ffffff', weight: 6 }
  ],

  REFERRAL: {
    REQUIRED_LEVEL: 2,
    REWARD_CHIPS: 15000,
    XP_BOOST_MS: 15 * 60 * 1000 // 15 minutes 2x XP
  },

  CHIP_VAULT_PACKAGES: [
    {
      id: 'starter_pouch',
      nameEn: 'Starter Pouch',
      nameNo: 'Startpose',
      priceUsd: 1.99,
      priceDisplay: '$1.99',
      baseChips: 10000,
      firstPurchaseMult: 3,
      firstPurchaseChips: 30000,
      tagKey: 'tagFirst3x',
      accent: '#38bdf8',
      iconType: 'pouch'
    },
    {
      id: 'silver_stack',
      nameEn: 'Silver Stack',
      nameNo: 'Sølvstabel',
      priceUsd: 4.99,
      priceDisplay: '$4.99',
      baseChips: 35000,
      firstPurchaseMult: 1,
      firstPurchaseChips: 35000,
      tagKey: null,
      accent: '#cbd5e1',
      iconType: 'stack'
    },
    {
      id: 'golden_vault',
      nameEn: 'Golden Vault',
      nameNo: 'Gullhvelv',
      priceUsd: 9.99,
      priceDisplay: '$9.99',
      baseChips: 100000,
      firstPurchaseMult: 1,
      firstPurchaseChips: 100000,
      popular: true,
      tagKey: 'tagPopular',
      accent: '#fbbf24',
      iconType: 'vault'
    },
    {
      id: 'high_roller',
      nameEn: 'High Roller Briefcase',
      nameNo: 'High Roller-koffert',
      priceUsd: 24.99,
      priceDisplay: '$24.99',
      baseChips: 350000,
      firstPurchaseMult: 1,
      firstPurchaseChips: 350000,
      tagKey: 'tagHighRoller',
      accent: '#f97316',
      iconType: 'briefcase'
    },
    {
      id: 'obsidian_vip_pass',
      nameEn: 'Obsidian Crown VIP Pass',
      nameNo: 'Obsidian Crown VIP-pass',
      priceUsd: 49.99,
      priceDisplay: '$49.99',
      baseChips: 1000000,
      permanentXpMult: 1.5,
      goldAura: true,
      firstPurchaseMult: 1,
      firstPurchaseChips: 1000000,
      tagKey: 'tagVipPass',
      accent: '#f59e0b',
      iconType: 'crown'
    }
  ],

  VIP_UNLOCK_LEVELS: {
    5: 'sovereign-fortune-wheel',
    10: 'neon-syndicate',
    15: 'ward-13-blackout',
    20: 'depth-charge',
    25: 'wasteland-hoarder',
    35: 'dustwood-gallows',
    50: 'obsidian-crown-penthouse'
  },

  GLOBAL_JACKPOTS: {
    mini: 28450,
    minor: 112800,
    major: 645900,
    grand: 3482500
  },

  SIMULATED_HIGH_ROLLERS: [
    'ValkyrieXR',
    'NoirBaron',
    'AetherSovereign',
    'NordicLynx',
    'VelvetMonarch',
    'ChromeViper',
    'ObsidianDuke',
    'SolsticeAce',
    'IronMarquis',
    'AstralVesper'
  ]
};

// Build deterministic XP table for Levels 1 to 65
export const LEVEL_TABLE = (() => {
  const table = [];
  let cumulative = 0;
  for (let lvl = 1; lvl <= 65; lvl++) {
    const xpForNext = lvl === 1
      ? 120
      : Math.round(110 * Math.pow(lvl, 1.38));
    const rewardChips = lvl <= 5
      ? lvl * 500
      : Math.round((lvl * 750) / 100) * 100;
    table.push({
      level: lvl,
      xpRequired: cumulative,
      xpSpan: xpForNext,
      rewardChips,
      unlockSlotId: GAME_CONFIG.VIP_UNLOCK_LEVELS[lvl] || null
    });
    cumulative += xpForNext;
  }
  return table;
})();

export function formatChips(num, lang = 'en') {
  const n = Math.round(Number(num) || 0);
  if (lang === 'no') {
    return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  return n.toLocaleString('en-US');
}

export function formatCompact(num) {
  const n = Number(num) || 0;
  // Trim trailing zeros so a billion reads "1.2B", not "1.20B".
  const trim = (v, digits) => {
    const s = v.toFixed(digits);
    return s.indexOf('.') === -1 ? s : s.replace(/\.?0+$/, '');
  };
  if (n >= 1_000_000_000_000) return trim(n / 1_000_000_000_000, 2) + 'T';
  if (n >= 1_000_000_000) return trim(n / 1_000_000_000, 2) + 'B';
  if (n >= 1_000_000) return trim(n / 1_000_000, n % 1_000_000 === 0 ? 0 : 1) + 'M';
  if (n >= 10_000) return (n / 1_000).toFixed(n % 1_000 === 0 ? 0 : 1) + 'K';
  return Math.round(n).toLocaleString('en-US');
}

export const I18N = {
  en: {
    brandTitle: 'OBSIDIAN CROWN',
    brandSubtitle: 'LUXURY WEBXR SOCIAL CASINO',
    chips: 'CHIPS',
    level: 'LVL',
    xpBoostActive: '2X XP BOOST',
    vipAuraActive: '1.5X VIP AURA',
    floorMap: 'All 20 Slots',
    dailyBonus: 'Daily Bonus',
    chipVault: 'Chip Vault',
    referFriends: 'Refer & Earn',
    demoTools: 'Owner Demo',
    soundOn: 'Audio',
    audioTitle: 'AUDIO & MUSIC',
    audioSubtitle: 'Two warm lounge channels, tactile SFX and a master mute. Settings are saved on this device.',
    musicLabel: 'MUSIC CHANNEL',
    musicJazz: 'Velvet Vegas Jazz',
    musicLounge: 'Obsidian Deep Lounge',
    musicOff: 'Music OFF',
    musicVolumeLabel: 'MUSIC VOLUME',
    sfxVolumeLabel: 'SFX VOLUME',
    muteAll: 'MUTE ALL',
    unmuteAll: 'UNMUTE ALL',
    audioSaved: 'Audio settings saved',
    soundOff: 'Muted',
    enterVr: 'ENTER META QUEST VR',
    vrUnsupported: 'WebXR Ready (Connect Headset)',
    controlsHintPc: 'WASD / Arrows to Walk • Drag Mouse to Look • Click Cabinet or Press E to Play',
    controlsHintTouch: 'Left Joystick to Walk • Drag Screen to Look • Tap Any Machine to Play',
    interactCabinet: 'Press E or Click to Play',
    interactLocked: 'VIP Locked — Reach Level {level}',
    interactWheel: 'Press E or Click — Daily Bonus Wheel',
    interactVault: 'Press E or Click — Chip Vault & Referrals',

    // Seated Slot Controls
    spin: 'SPIN',
    spinning: 'SPINNING...',
    stopReels: 'STOP',
    turbo: 'TURBO',
    turboOn: 'TURBO ON',
    prevMachine: 'Previous Machine ([)',
    nextMachine: 'Next Machine (])',
    bet: 'BET',
    totalBet: 'TOTAL BET',
    lastWin: 'WIN',
    auto: 'AUTO',
    autoStop: 'STOP ({count})',
    maxBet: 'MAX BET',
    overdrive: 'OVERDRIVE +25%',
    overdriveOn: 'OVERDRIVE ON',
    featurePass: 'FEATURE PASS',
    paytable: 'PAYTABLE',
    exitToHall: 'EXIT TO HALL',
    freeSpinsBadge: 'FREE SPINS: {left} / {total}',
    respinBadge: 'VAULT RESPINS: {left}',
    globalMultBadge: 'MULTIPLIER: {mult}x',
    waysBadge: '{ways} WAYS',

    // Win Tiers
    winNormal: 'WIN',
    winBig: 'BIG WIN!',
    winMega: 'MEGA WIN!',
    winEpic: 'EPIC WIN!',
    winGrand: 'GRAND WIN!',
    winMax: 'MAX WIN CAP REACHED!',

    // Daily Check-in Modal
    dailyTitle: '7-DAY GRAND CHECK-IN & WHEEL',
    dailySubtitle: 'Return daily to build your streak. Day 7 unlocks the Mega Bonus Wheel up to 100,000 Chips!',
    dayLabel: 'DAY {day}',
    day7Mega: 'DAY 7 • MEGA WHEEL',
    claimDailyBtn: 'CLAIM +{chips} CHIPS',
    spinMegaWheelBtn: 'SPIN MEGA WHEEL (25K–100K!)',
    nextClaimIn: 'Next daily check-in ready in {time}',
    dailyClaimedToast: 'Daily Streak Day {day} claimed: +{chips} Chips!',
    megaWheelWonToast: 'MEGA BONUS WHEEL JACKPOT: +{chips} Chips!',

    // Referral Modal
    referralTitle: 'TWO-WAY VIP FRIEND REFERRAL',
    referralSubtitle: 'Share your personal Crown Code. When a friend redeems it and reaches Level 2, BOTH of you instantly receive +15,000 Chips & 15 min 2x XP!',
    yourCrownCode: 'YOUR PERSONAL CROWN CODE',
    copyCode: 'Copy Code',
    copyLink: 'Share Link',
    copiedToast: 'Copied to clipboard!',
    haveFriendCode: 'REFERRAL / PROMO CODE',
    haveFriendCodeHint: 'Redeem a friend\'s CROWN code or an owner promo code',
    enterCodePlaceholder: 'e.g. CROWN-7K9P',
    redeemBtn: 'Redeem Code',
    referralPendingMsg: 'Code {code} linked! Reach Level 2 to unlock +15,000 Chips & 15m 2x XP!',
    referralSuccessToast: 'Two-Way Referral Unlocked! +15,000 Chips & 15m 2x XP Boost!',
    referralInvalidToast: 'Please enter a valid Crown code (cannot use your own).',
    referralAlreadyToast: 'Friend referral reward has already been redeemed on this profile.',
    promoSuccessToast: 'PROMO CODE ACCEPTED: +{chips} Chips!',
    promoUnlockToast: '+{chips} Chips + All Levels & VIP Unlocked!',
    promoInvalidToast: 'That code is neither a CROWN referral code nor a valid promo code.',
    referredFriendsHeader: 'REFERRED HIGH ROLLERS ({count})',
    noReferralsYet: 'No friends referred yet — share your code above!',

    // Chip Vault Store
    vaultTitle: 'OBSIDIAN CHIP VAULT',
    vaultSubtitle: 'Instant Sandbox Checkout • Ready for Stripe & Meta Horizon Billing',
    tagFirst3x: 'FIRST PURCHASE 3X BONUS!',
    tagPopular: 'MOST POPULAR',
    tagHighRoller: 'HIGH LIMIT',
    tagVipPass: '1.5X PERMANENT XP + GOLD AURA',
    buyNow: 'ACQUIRE',
    vaultSuccessToast: 'Vault Unlocked: +{chips} Chips added to your balance!',
    insufficientChipsToast: 'Not enough Chips! Visit Daily Wheel, Referrals, or Chip Vault.',

    // Feature Pass Modal
    fpTitle: 'BLACK LABEL — FEATURE PASS',
    fpSubtitle: 'Bypass the base game and trigger instant high-volatility bonus action.',
    fpStandardTitle: 'STANDARD BONUS ENTRY',
    fpStandardDesc: 'Instant 3-Scatter trigger with full machine bonus mechanics.',
    fpSuperTitle: 'EXTREME SUPER BONUS',
    fpSuperDesc: '4+ Scatter Super Trigger: Enhanced starting multipliers, unlocked pods/rows & peak volatility!',
    fpCost: 'COST: {chips} CHIPS ({mult}x Bet)',
    fpConfirm: 'ACTIVATE BONUS',
    cancel: 'Cancel',

    // Paytable Modal
    ptVolatility: 'VOLATILITY',
    ptMaxWin: 'MAX WIN',
    ptEngine: 'ENGINE ARCHITECTURE',
    rtpLabel: 'RTP',
    ptMechanicsHeader: 'SIGNATURE MECHANICS',
    ptSymbolPayouts: 'SYMBOL PAYOUTS (AT CURRENT BASE BET)',

    // Floor Map Modal
    floorMapTitle: 'CASINO FLOOR MAP — ALL 20 MACHINES',
    floorMapSubtitle: '1-click smooth camera glide to any unlocked cabinet across Grand Hall, Black Label Alcove & VIP Lounge.',
    zoneMainHall: 'GRAND HALL (9 MACHINES)',
    zoneBlackLabel: 'BLACK LABEL EXTREME ALCOVE (4 MACHINES)',
    zoneVipLounge: 'VIP HIGH-LIMIT LOUNGE (7 MACHINES)',
    playNow: 'PLAY NOW',
    lockedLevel: 'LOCKED · LVL {level}',

    // Level Up & VIP
    levelUpToast: 'LEVEL {level} REACHED! +{chips} Bonus Chips!',
    vipUnlockedToast: 'VIP MACHINE UNLOCKED: {name}! Padlock shattered!',

    // Demo Tools
    demoTitle: 'OWNER DEMO & QA TOOLS',
    demoDesc: 'Test progression, Day 7 Wheel, Two-Way Referrals, VIP Unlocks, and Big/Max Wins instantly.',
    demoReadyDaily: 'Unlock Today\'s Check-In',
    demoJumpDay7: 'Set Streak to Day 7 (Mega Wheel)',
    demoSimReferral: 'Simulate Friend Reaching Level 2 (+15K & 2x XP)',
    demoLvlPlus5: '+5 Levels (Test VIP Unlocks)',
    demoUnlockAllVip: 'Reach Level 50 (Unlock All VIP)',
    demoForceBonus: 'Force Bonus on Next Spin',
    demoForceMegaWin: 'Trigger Instant Mega Win & Coin Rain',
    demoResetProfile: 'Reset Profile (2,500 Chips)'
  },

  no: {
    brandTitle: 'OBSIDIAN CROWN',
    brandSubtitle: 'EKSKLUSIVT WEBXR SOSIALT CASINO',
    chips: 'SJETONGER',
    level: 'NIVÅ',
    xpBoostActive: '2X XP-BOOST',
    vipAuraActive: '1,5X VIP-AURA',
    floorMap: '20 Automater',
    dailyBonus: 'Daglig Bonus',
    chipVault: 'Sjetonghvelv',
    referFriends: 'Verv Venner',
    demoTools: 'Demo-verktøy',
    soundOn: 'Lyd',
    audioTitle: 'LYD & MUSIKK',
    audioSubtitle: 'To varme lounge-kanaler, taktile lydeffekter og en hoveddemper. Innstillingene lagres på denne enheten.',
    musicLabel: 'MUSIKKKANAL',
    musicJazz: 'Velvet Vegas Jazz',
    musicLounge: 'Obsidian Deep Lounge',
    musicOff: 'Musikk AV',
    musicVolumeLabel: 'MUSIKKVOLUM',
    sfxVolumeLabel: 'LYDEFFEKT-VOLUM',
    muteAll: 'DEMP ALT',
    unmuteAll: 'SKRU PÅ LYD',
    audioSaved: 'Lydinnstillingene er lagret',
    soundOff: 'Lyd AV',
    enterVr: 'START META QUEST VR',
    vrUnsupported: 'WebXR Klar (Koble til briller)',
    controlsHintPc: 'WASD / Piltaster for å gå • Dra mus for å se • Klikk automat eller trykk E for å spille',
    controlsHintTouch: 'Venstre spak for å gå • Dra skjermen for å se • Trykk på en automat for å spille',
    interactCabinet: 'Trykk E eller klikk for å spille',
    interactLocked: 'VIP-låst — Nå Nivå {level}',
    interactWheel: 'Trykk E eller klikk — Daglig Lykkehjul',
    interactVault: 'Trykk E eller klikk — Chip Vault & Verving',

    // Seated Slot Controls
    spin: 'SPINN',
    spinning: 'SPINNER...',
    stopReels: 'STOPP',
    turbo: 'TURBO',
    turboOn: 'TURBO PÅ',
    prevMachine: 'Forrige automat ([)',
    nextMachine: 'Neste automat (])',
    bet: 'INNSATS',
    totalBet: 'TOTAL INNSATS',
    lastWin: 'GEVINST',
    auto: 'AUTO',
    autoStop: 'STOPP ({count})',
    maxBet: 'MAKS INNSATS',
    overdrive: 'OVERDRIVE +25%',
    overdriveOn: 'OVERDRIVE PÅ',
    featurePass: 'KJØP BONUS',
    paytable: 'GEVINSTTABELL',
    exitToHall: 'TILBAKE TIL HALLEN',
    freeSpinsBadge: 'GRATISSPINN: {left} / {total}',
    respinBadge: 'HVELV-RESPINN: {left}',
    globalMultBadge: 'MULTIPLIKATOR: {mult}x',
    waysBadge: '{ways} VEIER',

    // Win Tiers
    winNormal: 'GEVINST',
    winBig: 'STORGEVINST!',
    winMega: 'MEGAGEVINST!',
    winEpic: 'EPISK GEVINST!',
    winGrand: 'GRAND JACKPOT-GEVINST!',
    winMax: 'MAKSGEVINST NÅDD!',

    // Daily Check-in Modal
    dailyTitle: '7-DAGERS SJEKK-INN & LYKKEHJUL',
    dailySubtitle: 'Sjekk inn hver dag for å bygge rekken din. Dag 7 låser opp Mega-lykkehjulet med opptil 100 000 Chips!',
    dayLabel: 'DAG {day}',
    day7Mega: 'DAG 7 • MEGAHJUL',
    claimDailyBtn: 'HENT +{chips} CHIPS',
    spinMegaWheelBtn: 'SPINN MEGAHJULET (25K–100K!)',
    nextClaimIn: 'Neste daglige bonus klar om {time}',
    dailyClaimedToast: 'Dag {day} hentet: +{chips} Chips!',
    megaWheelWonToast: 'MEGA LYKKEHJUL-GEVINST: +{chips} Chips!',

    // Referral Modal
    referralTitle: 'TOVEIS VIP-VENNEVERVING',
    referralSubtitle: 'Del din personlige Crown-kode. Når en venn løser inn koden og når Nivå 2, får DERE BEGGE +15 000 Chips og 15 min 2x XP umiddelbart!',
    yourCrownCode: 'DIN PERSONLIGE CROWN-KODE',
    copyCode: 'Kopier kode',
    copyLink: 'Del lenke',
    copiedToast: 'Kopiert til utklippstavlen!',
    haveFriendCode: 'VERVE- / RABATTKODE',
    haveFriendCodeHint: 'Løs inn en venns CROWN-kode eller en eier-rabattkode',
    enterCodePlaceholder: 'f.eks. CROWN-7K9P',
    redeemBtn: 'Løs inn kode',
    referralPendingMsg: 'Kode {code} er koblet! Nå Nivå 2 for å utløse +15 000 Chips og 15m 2x XP!',
    referralSuccessToast: 'Toveis vervebonus utløst! +15 000 Chips og 15 min 2x XP-boost!',
    referralInvalidToast: 'Skriv inn en gyldig Crown-kode (du kan ikke bruke din egen).',
    referralAlreadyToast: 'Vervekode er allerede løst inn på denne profilen.',
    promoSuccessToast: 'RABATTKODE GODKJENT: +{chips} Chips!',
    promoUnlockToast: '+{chips} Chips + Alle nivåer og VIP låst opp!',
    promoInvalidToast: 'Koden er verken en CROWN-vervekode eller en gyldig rabattkode.',
    referredFriendsHeader: 'VERVEDE SPILLERE ({count})',
    noReferralsYet: 'Ingen vervede venner ennå — del koden din over!',

    // Chip Vault Store
    vaultTitle: 'OBSIDIAN CHIP VAULT',
    vaultSubtitle: 'Umiddelbar Sandbox-handel • Klar for Stripe & Meta Horizon Billing',
    tagFirst3x: 'FØRSTE KJØP: 3X BONUS!',
    tagPopular: 'MEST POPULÆR',
    tagHighRoller: 'HIGH ROLLER',
    tagVipPass: '1,5X PERMANENT XP + GULL-AURA',
    buyNow: 'KJØP NÅ',
    vaultSuccessToast: 'Chip Vault åpnet: +{chips} Chips lagt til saldoen din!',
    insufficientChipsToast: 'Ikke nok Chips! Besøk Lykkehjulet, Verving eller Chip Vault.',

    // Feature Pass Modal
    fpTitle: 'BLACK LABEL — FEATURE PASS',
    fpSubtitle: 'Gå rett til dramatiske bonusrunder med høy volatilitet.',
    fpStandardTitle: 'STANDARD BONUSRUNDE',
    fpStandardDesc: 'Garantert 3-Scatter innpass med automatens fulle bonusmekanikk.',
    fpSuperTitle: 'EXTREME SUPER BONUS',
    fpSuperDesc: '4+ Scatter Super-trigger: Høyere startmultiplikator, åpne rader/celler og maksimal spenning!',
    fpCost: 'PRIS: {chips} CHIPS ({mult}x innsats)',
    fpConfirm: 'AKTIVER BONUS',
    cancel: 'Avbryt',

    // Paytable Modal
    ptVolatility: 'VOLATILITET',
    ptMaxWin: 'MAKSGEVINST',
    ptEngine: 'SPILLMOTOR',
    rtpLabel: 'RTP',
    ptMechanicsHeader: 'SPESIALMEKANIKKER',
    ptSymbolPayouts: 'SYMBOLUTBETALINGER (VED NÅVÆRENDE GRUNNINNSATS)',

    // Floor Map Modal
    floorMapTitle: 'CASINOKART — ALLE 20 AUTOMATER',
    floorMapSubtitle: '1-klikks kameratur til enhver opplåst automat i Storsalen, Black Label-alkoven og VIP-loungen.',
    zoneMainHall: 'STORSALEN (9 AUTOMATER)',
    zoneBlackLabel: 'BLACK LABEL EXTREME-ALKOVE (4 AUTOMATER)',
    zoneVipLounge: 'VIP HIGH-LIMIT LOUNGE (7 AUTOMATER)',
    playNow: 'SPILL NÅ',
    lockedLevel: 'LÅST · NIVÅ {level}',

    // Level Up & VIP
    levelUpToast: 'NIVÅ {level} NÅDD! +{chips} Bonus-Chips!',
    vipUnlockedToast: 'VIP-AUTOMAT LÅST OPP: {name}! Hengelåsen knustes!',

    // Demo Tools
    demoTitle: 'DEMO- OG TESTVERKTØY',
    demoDesc: 'Test progresjon, Dag 7-hjulet, toveis venneverving, VIP-opplåsing og storgevinster direkte.',
    demoReadyDaily: 'Lås opp dagens sjekk-inn nå',
    demoJumpDay7: 'Sett streak til Dag 7 (Mega-hjul)',
    demoSimReferral: 'Simuler venn som når Nivå 2 (+15K & 2x XP)',
    demoLvlPlus5: '+5 Nivåer (Test VIP-opplåsing)',
    demoUnlockAllVip: 'Hopp til Nivå 50 (Lås opp alle VIP)',
    demoForceBonus: 'Tving Bonus på neste spinn',
    demoForceMegaWin: 'Utløs Mega Win & 3D-myntregn',
    demoResetProfile: 'Nullstill profil (2 500 Chips)'
  }
};

export function t(lang, key, vars = null) {
  const dict = I18N[lang] || I18N.en;
  let str = dict[key] !== undefined ? dict[key] : (I18N.en[key] || key);
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}
