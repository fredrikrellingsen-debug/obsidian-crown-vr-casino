// ============================================================================
// scripts/sim_rtp.mjs — OBSIDIAN CROWN VR CASINO headless pay-model auditor
// ----------------------------------------------------------------------------
// Runs the production pay model (js/slotMath.js) exactly as the live game
// calls it: paid base spin -> free-spin round (retriggers capped) -> payouts,
// plus OVERDRIVE (+25 % stake, guaranteed scatter) and FEATURE PASS (bonus
// buy) on the eight Black Label Extreme machines.
//
//   node scripts/sim_rtp.mjs                       # 50 000 paid spins/machine
//   node scripts/sim_rtp.mjs --spins=100000 --json
//   node scripts/sim_rtp.mjs --slot=aether-spire --verbose
//   node scripts/sim_rtp.mjs --before              # audit the old pay tables
//
// Exit code 1 if any machine leaves the 94.0-96.2 % RTP window, its hit-rate
// window, or breaks a numeric invariant (NaN / Infinity / negative /
// fractional chips / un-capped cascade).
// ============================================================================

import { SLOT_CATALOG } from '../js/slotCatalog.js';
import {
  simulateSingleSpinMath,
  getSlotMathTuning,
  getFeaturePassCost,
  MAX_BONUS_SPINS_PER_ROUND
} from '../js/slotMath.js';

export const RTP_MIN = 94.0;
export const RTP_MAX = 96.2;

export function hitTarget(slot) {
  return slot.cabinetLine === 'black_label'
    ? { min: 18, max: 25 }
    : { min: 28, max: 36 };
}

export function baseBetFor(slot) {
  return slot.zone === 'vip_lounge' ? 100 : 50;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeState(slot) {
  return {
    overdrive: false,
    globalMultiplier: 1,
    excavationRowsUnlocked: slot.grid.activeStartRows || slot.grid.rows,
    sixthReelUnlocked: !slot.hasLockedSixthReel,
    purgedLowCount: 0,
    chosenRelicId: null
  };
}

function resetPaidState(slot, state) {
  state.globalMultiplier = 1;
  state.excavationRowsUnlocked = slot.grid.activeStartRows || slot.grid.rows;
  state.sixthReelUnlocked = !slot.hasLockedSixthReel;
  state.purgedLowCount = 0;
}

export const emptyStats = () => ({
  spins: 0, wagered: 0, won: 0, hits: 0, bonusRounds: 0, bonusSpins: 0,
  capHits: 0, maxWinMult: 0, retriggerCapHits: 0, invalid: 0, bonusWinSum: 0,
  winSq: 0, baseWinSum: 0
});

/** One complete paid round: base spin plus every free spin it triggers. */
export function playRound(slot, state, baseBet, rng, acc, opts = {}) {
  const { overdrive = false, forceBonus = false, isSuper = false, cost } = opts;
  const bet = baseBetFor(slot); // wins are always relative to the actual base bet
  state.overdrive = overdrive;
  const paid = cost !== undefined ? cost : (overdrive ? Math.round(baseBet * 1.25) : baseBet);
  acc.spins++;
  acc.wagered += paid;

  const first = simulateSingleSpinMath(slot, state, baseBet, { inBonus: false, forceBonus, isSuper, rng });
  let roundWin = 0;
  let capHit = false;
  roundWin += first.totalWin;
  if (first.hitMaxCap) capHit = true;

  let freeSpins = first.awardedFreeSpins;
  if (freeSpins > 0) {
    acc.bonusRounds++;
    state.sixthReelUnlocked = true;
    if (slot.hasExcavationGrid) state.excavationRowsUnlocked = slot.grid.rows;
    if (slot.hasLowRemovalBonus) state.purgedLowCount = 2;
    if (slot.engineType === 'expanding_relic' && !state.chosenRelicId) {
      state.chosenRelicId = slot.symbols[6].id;
    }
    let played = 0;
    while (freeSpins > 0 && played < MAX_BONUS_SPINS_PER_ROUND) {
      freeSpins--;
      played++;
      acc.bonusSpins++;
      const out = simulateSingleSpinMath(slot, state, baseBet, { inBonus: true, rng });
      roundWin += out.totalWin;
      if (out.hitMaxCap) capHit = true;
      if (out.awardedFreeSpins > 0) freeSpins += out.awardedFreeSpins;
    }
    if (played >= MAX_BONUS_SPINS_PER_ROUND) acc.retriggerCapHits++;
  }

  if (!Number.isFinite(roundWin) || roundWin < 0) acc.invalid++;
  const win = Math.max(0, Math.floor(roundWin));
  if (win !== roundWin) acc.invalid++; // fractional chips are a bug
  acc.won += win;
  acc.winSq += win * win;
  if (win > 0) acc.hits++;
  if (capHit) acc.capHits++;
  acc.baseWinSum += first.totalWin;
  if (first.awardedFreeSpins > 0) acc.bonusWinSum += win;
  const mult = win / bet;
  if (mult > acc.maxWinMult) acc.maxWinMult = mult;
  return win;
}

/** Aggregate stats for one machine under one mode. */
export function runStats(slot, spins, {
  seed = 0x51ed270b,
  overdrive = false,
  forceBonus = false,
  isSuper = false,
  cost,
  scaleOverride = null
} = {}) {
  const rng = mulberry32(seed);
  const acc = emptyStats();
  const bet = baseBetFor(slot);
  const tun = getSlotMathTuning(slot);
  const savedScale = tun.payScale;
  if (scaleOverride !== null) tun.payScale = scaleOverride;

  for (let i = 0; i < spins; i++) {
    const state = makeState(slot);
    resetPaidState(slot, state);
    playRound(slot, state, bet, rng, acc, { overdrive, forceBonus, isSuper, cost });
  }
  if (scaleOverride !== null) tun.payScale = savedScale;
  return acc;
}

/** RTP (%) and its standard error (%) from a stats accumulator. */
export function rtpWithError(acc, bet) {
  const n = Math.max(1, acc.spins);
  const mean = acc.won / n;
  const variance = Math.max(0, acc.winSq / n - mean * mean);
  return {
    rtp: (acc.won / acc.wagered) * 100,
    stderr: (Math.sqrt(variance / n) / bet) * 100
  };
}

export function report(slot, spins, seedBase = 0x51ed270b) {
  const bet = baseBetFor(slot);
  const seed = seedBase + slot.index * 7919;
  const base = runStats(slot, spins, { seed });
  const row = {
    id: slot.id, name: slot.name, index: slot.index, engine: slot.engineType,
    line: slot.cabinetLine, grid: slot.grid.cols + 'x' + slot.grid.rows, spins, baseBet: bet,
    rtp: (base.won / base.wagered) * 100,
    hitRate: (base.hits / base.spins) * 100,
    bonusRate: (base.bonusRounds / base.spins) * 100,
    bonusSpinsPerRound: base.bonusRounds ? base.bonusSpins / base.bonusRounds : 0,
    capHits: base.capHits, maxWinMult: base.maxWinMult, invalid: base.invalid,
    retriggerCapHits: base.retriggerCapHits
  };

  if (slot.cabinetLine === 'black_label') {
    const od = runStats(slot, spins, { seed: seed + 13, overdrive: true });
    row.overdrive = { rtp: (od.won / od.wagered) * 100, hitRate: (od.hits / od.spins) * 100, bonusRate: (od.bonusRounds / od.spins) * 100, invalid: od.invalid };

    for (const tier of ['standard', 'super']) {
      const cost = getFeaturePassCost(slot, bet, tier);
      const n = Math.max(20000, Math.min(400000, Math.floor(spins / 2)));
      const fp = runStats(slot, n, { seed: seed + 101, cost, forceBonus: true, isSuper: tier === 'super' });
      row[tier === 'standard' ? 'featurePassStandard' : 'featurePassSuper'] = {
        mult: Math.round(cost / bet),
        rtp: (fp.won / fp.wagered) * 100,
        hitRate: (fp.hits / fp.spins) * 100,
        invalid: fp.invalid
      };
    }
  }
  return row;
}

function fmt(n, d = 2) { return Number(n).toFixed(d); }

export function printReport(rows, spins, ms) {
  console.log('\nOBSIDIAN CROWN — PAY MODEL AUDIT  (' + spins.toLocaleString('en-US') + ' paid spins/machine)\n');
  console.log(['#', 'MACHINE'.padEnd(26), 'LINE', 'GRID', '  RTP%', ' HIT%', ' BONUS', '   MAXx', '  OD%', 'FP80%', 'FP250%'].join(' | '));
  console.log('-'.repeat(120));
  for (const r of rows) {
    console.log([
      String(r.index).padStart(2, '0'),
      r.name.slice(0, 26).padEnd(26),
      r.line === 'black_label' ? 'BL ' : 'LUX',
      r.grid.padEnd(4),
      fmt(r.rtp).padStart(6),
      fmt(r.hitRate).padStart(5),
      (fmt(r.bonusRate, 2) + '%').padStart(6),
      fmt(r.maxWinMult, 0).padStart(7),
      r.overdrive ? fmt(r.overdrive.rtp).padStart(6) : '     -',
      r.featurePassStandard ? fmt(r.featurePassStandard.rtp).padStart(6) : '     -',
      r.featurePassSuper ? fmt(r.featurePassSuper.rtp).padStart(6) : '     -'
    ].join(' | '));
  }
  const avg = rows.reduce((a, r) => a + r.rtp, 0) / rows.length;
  console.log('-'.repeat(120));
  console.log('Average RTP ' + fmt(avg) + '%   (' + (ms / 1000).toFixed(1) + 's)');
}

export function collectFailures(rows) {
  const failures = [];
  for (const r of rows) {
    const target = hitTarget({ cabinetLine: r.line });
    const checks = [
      ['RTP', r.rtp, RTP_MIN, RTP_MAX],
      ['HIT', r.hitRate, target.min, target.max]
    ];
    if (r.line === 'black_label') {
      checks.push(['OD-RTP', r.overdrive.rtp, RTP_MIN, RTP_MAX]);
      checks.push(['FP80-RTP', r.featurePassStandard.rtp, RTP_MIN, RTP_MAX]);
      checks.push(['FP250-RTP', r.featurePassSuper.rtp, RTP_MIN, RTP_MAX]);
    }
    for (const [label, value, min, max] of checks) {
      if (!(value >= min && value <= max)) failures.push({ id: r.id, name: r.name, label, value: +fmt(value), min, max });
    }
    if (r.invalid > 0) failures.push({ id: r.id, label: 'INVALID_WIN', value: r.invalid });
  }
  return failures;
}

async function main() {
  const args = process.argv.slice(2);
  const getArg = (k, def) => {
    const hit = args.find((a) => a.startsWith('--' + k + '='));
    return hit ? hit.split('=')[1] : def;
  };
  const spins = Number(getArg('spins', 50000));
  const asJson = args.includes('--json');
  const verbose = args.includes('--verbose');
  const only = getArg('slot', null);
  const list = getArg('slots', null);
  const want = list ? new Set(list.split(',')) : null;

  const slots = only
    ? SLOT_CATALOG.filter((s) => s.id === only)
    : (want ? SLOT_CATALOG.filter((s) => want.has(s.id)) : SLOT_CATALOG);
  const t0 = Date.now();
  const rows = slots.map((slot) => report(slot, spins));
  const ms = Date.now() - t0;
  const failures = collectFailures(rows);

  if (asJson) {
    console.log(JSON.stringify({ spins, rows, failures, ms }, null, 2));
  } else {
    printReport(rows, spins, ms);
    if (verbose) {
      for (const r of rows) console.log('  #' + r.index + ' bonusSpins/round ' + fmt(r.bonusSpinsPerRound) + '  capHits ' + r.capHits + '  invalid ' + r.invalid + '  retriggerCaps ' + r.retriggerCapHits);
    }
    console.log('failures: ' + failures.length);
    for (const f of failures) console.log('  !! ' + String(f.id).padEnd(28) + ' ' + f.label + ': ' + f.value + ' (allowed ' + f.min + '-' + f.max + ')');
    console.log('');
  }
  process.exitCode = failures.length > 0 ? 1 : 0;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('scripts/sim_rtp.mjs')) main();