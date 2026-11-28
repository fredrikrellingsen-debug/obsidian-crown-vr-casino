// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/renderers/archetypeRegistry.js
// Maps all 20 Slot Machines to 6 Distinct AAA Visual & Mechanical Archetypes
// ZERO new Three.js meshes or GPU textures — pure 1024x1024 live canvas art!
// ============================================================================

export const ARCHETYPE_IDS = Object.freeze({
  LOCKDOWN: 'lockdown_sawblade',
  EXCAVATION: 'excavation_collector',
  PISTON_DUEL: 'piston_duel',
  SKYDROP: 'skydrop_orbs',
  BOOK_COLLECTOR: 'book_collector_ways',
  STEPPER_WHEEL: 'stepper_wheel_vault'
});

export const SLOT_TO_ARCHETYPE = Object.freeze({
  // A. LOCKDOWN & SAWBLADE ARCHETYPE
  'cellblock-99-lockdown': ARCHETYPE_IDS.LOCKDOWN,
  'anarchy-alley': ARCHETYPE_IDS.LOCKDOWN,
  'wasteland-hoarder': ARCHETYPE_IDS.LOCKDOWN,

  // B. EXCAVATION & COLLECTOR BONUS ARCHETYPE
  'blast-shaft-666': ARCHETYPE_IDS.EXCAVATION,
  'ward-13-blackout': ARCHETYPE_IDS.EXCAVATION,
  'depth-charge': ARCHETYPE_IDS.EXCAVATION,

  // C. PISTON NUDGE & DUEL ARCHETYPE
  'iron-spur-no-mercy': ARCHETYPE_IDS.PISTON_DUEL,
  'dustwood-gallows': ARCHETYPE_IDS.PISTON_DUEL,

  // D. SKY-DROP TUMBLE & LIGHTNING ORBS ARCHETYPE
  'aether-spire': ARCHETYPE_IDS.SKYDROP,
  'velvet-patisserie': ARCHETYPE_IDS.SKYDROP,
  'jade-ziggurat': ARCHETYPE_IDS.SKYDROP,

  // E. GOLDEN BOOK & COLLECTOR / SHIFTING WAYS ARCHETYPE
  'codex-sun-king': ARCHETYPE_IDS.BOOK_COLLECTOR,
  'chroma-flux': ARCHETYPE_IDS.BOOK_COLLECTOR,
  'fjord-trawler': ARCHETYPE_IDS.BOOK_COLLECTOR,
  'red-mesa-stampede': ARCHETYPE_IDS.BOOK_COLLECTOR,
  'neon-syndicate': ARCHETYPE_IDS.BOOK_COLLECTOR,

  // F. AUTHENTIC 3-DRUM STEPPER, ROYAL WHEEL & ARCTIC VAULT ARCHETYPE
  'ruby-777-heritage': ARCHETYPE_IDS.STEPPER_WHEEL,
  'sovereign-fortune-wheel': ARCHETYPE_IDS.STEPPER_WHEEL,
  'frostfang-ridge': ARCHETYPE_IDS.STEPPER_WHEEL,
  'obsidian-crown-penthouse': ARCHETYPE_IDS.STEPPER_WHEEL
});

export const BONUS_POSTER_META = Object.freeze({
  'cellblock-99-lockdown': {
    titleEn: 'RIOT LOCKDOWN SPINS',
    titleNo: 'RIOT LOCKDOWN-SPINN',
    featureEn: 'ALL LOCKDOWN PODS BREACHED • JUMPING MOLOTOV WILDS • CLEAVER SPLITS',
    featureNo: 'ALLE STÅLCELLER SPRENGT • HOPPENDE MOLOTOV-WILDS • KLØVER-SPLITT',
    tint: 'rgba(153, 27, 27, 0.34)',
    accent: '#f97316'
  },
  'anarchy-alley': {
    titleEn: 'ANARCHY SUBWAY RAID',
    titleNo: 'ANARCHY SUBWAY-RAID',
    featureEn: '6TH REEL UNCHAINED • ENHANCER CARTS EVERY SPIN • SPREADING WILDS',
    featureNo: '6. HJUL ÅPNET • SUBWAY-VOGNER HVERT SPINN • MOLOTOV-WILDS',
    tint: 'rgba(131, 24, 67, 0.34)',
    accent: '#ec4899'
  },
  'wasteland-hoarder': {
    titleEn: 'FALLOUT BUNKER PURGE',
    titleNo: 'FALLOUT BUNKER-RENSK',
    featureEn: 'LOW SYMBOLS PURGED • SAWBLADE ROW DOUBLERS • FRACTURE x4 STACKS',
    featureNo: 'LAVSYMBOLER FJERNET • SAGBLAD DOBLER RADER • FRACTURE x4',
    tint: 'rgba(120, 53, 15, 0.34)',
    accent: '#eab308'
  },
  'blast-shaft-666': {
    titleEn: 'MINE CART COLLECTOR',
    titleNo: 'GRUVEVOGN-COLLECTOR',
    featureEn: '6-COLUMN 3-RESPIN VAULT • GOLD BULLION CARTS • TNT & COLLECTOR BEAMS',
    featureNo: '6-KOLONNERS 3-RESPIN BRETT • GULLVOGNER • TNT & INNSAMLERSTRÅLER',
    tint: 'rgba(124, 45, 18, 0.36)',
    accent: '#fb923c'
  },
  'ward-13-blackout': {
    titleEn: 'WARD 13 CONTAINMENT VAULT',
    titleNo: 'AVDELING 13 BLACKOUT-VELV',
    featureEn: '6-COLUMN BIO-COLLECTOR BOARD • HIGH-VOLTAGE ARCS • PERSISTENT MULT',
    featureNo: '6-KOLONNERS BIO-COLLECTOR BRETT • HØYSPENT-BUER • LÅST MULT',
    tint: 'rgba(8, 51, 68, 0.38)',
    accent: '#22d3ee'
  },
  'depth-charge': {
    titleEn: 'STEEL HULL TORPEDO VAULT',
    titleNo: 'UBÅT-TORPEDO COLLECTOR',
    featureEn: '6-COLUMN SUBMARINE SUPPLY PODS • TORPEDO MULTIPLIERS • SONAR COLLECTOR',
    featureNo: '6-KOLONNERS UBÅT-KAPSLER • TORPEDO-MULTIPLIKATOR • SONAR-INNSAMLER',
    tint: 'rgba(6, 78, 59, 0.38)',
    accent: '#10b981'
  },
  'iron-spur-no-mercy': {
    titleEn: 'HIGH NOON CROSSFIRE',
    titleNo: 'CROSSFIRE DUELL-SPINN',
    featureEn: '3-ROW PISTON OUTLAW WILDS (+1x/STEP) • REVOLVER DUEL WILD SHOTS',
    featureNo: '3-RADS PISTON-WILDS (+1x/STEG) • REVOLVERDUELL GJØR SYMBOLER WILD',
    tint: 'rgba(127, 29, 29, 0.34)',
    accent: '#f59e0b'
  },
  'dustwood-gallows': {
    titleEn: 'GALLOWS REAPER DUEL',
    titleNo: 'GALLOWS REAPER-DUELL',
    featureEn: '2-3-3-3-1 EXECUTION GRID • REEL 5 HALVING BLADE x2 • PISTON STAMPS',
    featureNo: '2-3-3-3-1 RETTERSTED • HJUL 5 HALVERINGSBLAD x2 • PISTON-STEMPEL',
    tint: 'rgba(127, 29, 29, 0.38)',
    accent: '#dc2626'
  },
  'aether-spire': {
    titleEn: 'OLYMPUS STORM CITADEL',
    titleNo: 'HIMMELBORG TORDEN-SPINN',
    featureEn: 'GRAVITY SKY-DROPS • UP TO 500x LIGHTNING ORBS • TOTAL MULT CREST',
    featureNo: 'GRAVITASJONSFALL • OPPTIL 500x LYNKULER • TOTAL MULTIPLIKATOR',
    tint: 'rgba(30, 58, 138, 0.34)',
    accent: '#38bdf8'
  },
  'velvet-patisserie': {
    titleEn: 'GRAND PATISSERIE ROYALE',
    titleNo: 'KEISERLIG KONDITORI-BONUS',
    featureEn: 'SUGAR TUMBLE CASCADES • 2x–100x GLAZE BOMBS • COMPOUNDING TOTAL MULT',
    featureNo: 'FALLENDE SUKKERKASKADER • 2x–100x GLASURBOMBER • SAMLET MULT',
    tint: 'rgba(131, 24, 67, 0.32)',
    accent: '#f472b6'
  },
  'jade-ziggurat': {
    titleEn: 'SACRED TEMPLE AVALANCHE',
    titleNo: 'JADETEMPEL STEINSKRED',
    featureEn: 'CARVED STONE BLOCK DROPS • DOUBLING TOTEM LADDER 2x → 4x → 8x → 16x',
    featureNo: 'KNUSENDE TEMPELBLOKKER • DOBLENDE TOTEMSTIGE 2x → 4x → 8x → 16x',
    tint: 'rgba(6, 78, 59, 0.34)',
    accent: '#10b981'
  },
  'codex-sun-king': {
    titleEn: 'SACRED GOLDEN CODEX',
    titleNo: 'SOLKONGENS GULLBOK',
    featureEn: 'SPECIAL EXPANDING RELIC CHOSEN • SOLID 24K GOLD REEL EXPANSIONS',
    featureNo: 'UTVALGT GULLRELIKVIE • HELDEKKENDE 24K GULLHJUL BETALER OVERALT',
    tint: 'rgba(120, 53, 15, 0.34)',
    accent: '#fde047'
  },
  'fjord-trawler': {
    titleEn: 'ARCTIC CAPTAIN VOYAGE',
    titleNo: 'KAPTEINENS NORDLYSTOKT',
    featureEn: 'CAPTAIN REELS ALL CASH SALMON • TRAIL UPGRADES 2x → 3x → 10x',
    featureNo: 'KAPTEINEN HALER INN ALL FANGST • BONUSSTI 2x → 3x → 10x',
    tint: 'rgba(12, 74, 110, 0.34)',
    accent: '#2dd4bf'
  },
  'neon-syndicate': {
    titleEn: 'OVERCLOCK CYBER HEIST',
    titleNo: 'SYNDICATE OVERKLOKK-BONUS',
    featureEn: 'UP TO 117,649 DYNAMIC WAYS • TOP CYBER TRACKER • UNCAPPED +1x MULT',
    featureNo: 'OPPTIL 117 649 DYNAMISKE VEIER • TOPP-TRACKER • UBEGRENSET +1x MULT',
    tint: 'rgba(8, 47, 73, 0.36)',
    accent: '#22d3ee'
  },
  'chroma-flux': {
    titleEn: 'HYPER PRISM OVERDRIVE',
    titleNo: 'HYPER-PRISME BONUS',
    featureEn: 'PAYS BOTH WAYS • RAINBOW EXPANDING PRISM WILDS • LOCKED RESPINS',
    featureNo: 'BETALER BEGGE VEIER • REGNBUE PRISME-WILDS • LÅSTE RESPINN',
    tint: 'rgba(88, 28, 135, 0.34)',
    accent: '#c084fc'
  },
  'red-mesa-stampede': {
    titleEn: 'THUNDER CANYON STAMPEDE',
    titleNo: 'TORDENKLØFT STAMPEDE',
    featureEn: '4,096 WAYS • STACKED BLAZING MUSTANGS • COMPOUNDING 2x × 3x WILDS',
    featureNo: '4 096 VEIER • STABLEDE MUSTANGER • MULTIPLISERENDE 2x × 3x WILDS',
    tint: 'rgba(124, 45, 18, 0.34)',
    accent: '#fb923c'
  },
  'ruby-777-heritage': {
    titleEn: 'VEGAS RUBY 777 FEVER',
    titleNo: 'VEGAS RUBIN 777 BONUS',
    featureEn: '3 HEAVY CHROME MECHANICAL DRUMS • BLAZING 777s • 5x DIAMOND WILDS',
    featureNo: '3 MEKANISKE KROM-TØNNEHJUL • BRENNENDE 777 • 5x DIAMANT-WILDS',
    tint: 'rgba(136, 19, 55, 0.32)',
    accent: '#ef4444'
  },
  'sovereign-fortune-wheel': {
    titleEn: 'ROYAL SOVEREIGN WHEEL',
    titleNo: 'KONGELIG LYKKEHJUL-BONUS',
    featureEn: 'MULTI-RING 24K FORTUNE WHEEL • MINI / MINOR / MAJOR / GRAND JACKPOTS',
    featureNo: '24K KONGELIG LYKKEHJUL • MINI / MINOR / MAJOR / GRAND JACKPOT',
    tint: 'rgba(49, 46, 129, 0.36)',
    accent: '#fde047'
  },
  'frostfang-ridge': {
    titleEn: 'AURORA VAULT 3-RESPINS',
    titleNo: 'NORDLYS VELV-RESPINN',
    featureEn: 'ARCTIC HOLD & SPIN VAULT • CONSTELLATION LINKS • GRAND AURORA PRIZE',
    featureNo: 'ARKTISK 3-RESPIN VELV • STJERNEBILDE-LENKER • GRAND JACKPOT',
    tint: 'rgba(12, 74, 110, 0.38)',
    accent: '#60a5fa'
  },
  'obsidian-crown-penthouse': {
    titleEn: 'IMPERIAL PENTHOUSE CROWN',
    titleNo: 'OBSIDIAN TRONESAL-BONUS',
    featureEn: 'ROYAL CROWN MULTIPLIER WHEEL • SOLID 24K EXPANDING CROWNS • HALL SHOW',
    featureNo: 'KRONE-MULTIPLIKATORHJUL • 24K UTVIDENDE KRONER • LYSEKRONESHOW',
    tint: 'rgba(113, 63, 18, 0.36)',
    accent: '#fde047'
  }
});

export function getSlotArchetype(slotOrId) {
  const id = typeof slotOrId === 'string' ? slotOrId : slotOrId?.id;
  return SLOT_TO_ARCHETYPE[id] || ARCHETYPE_IDS.BOOK_COLLECTOR;
}

export function getBonusPosterMeta(slotOrId) {
  const id = typeof slotOrId === 'string' ? slotOrId : slotOrId?.id;
  return BONUS_POSTER_META[id] || BONUS_POSTER_META['codex-sun-king'];
}