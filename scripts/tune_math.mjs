// ============================================================================
// scripts/tune_math.mjs — SOLVER for the SLOT_MATH_TUNING table in js/slotMath.js
// ----------------------------------------------------------------------------
// For every machine it solves, against the production pay model itself:
//   * hit-rate knobs (low/high min-match, low/high weight, stepper line count)
//   * scatterWeight   -> one bonus every ~90-120 paid spins  (log bisection)
//   * payScale        -> base RTP inside 94.0-96.2 %          (exact algebra)
//   * overdriveScale  -> Overdrive RTP inside the window      (two-point solve)
//   * featurePass multipliers -> bonus-buy RTP in the window  (exact algebra)
//
// payScale is linear in every payout, so base RTP is solved in one algebraic
// step (target / measured) instead of iterating blindly. Overdrive is NOT
// linear (only base-game wins scale), so it is solved as RTP(s) = s*A + B with
// two measurements. Writes js/slotMath.tuning.js.txt for paste-in.
//
//   node scripts/tune_math.mjs
// ============================================================================

import { writeFile } from 'node:fs/promises';
import { SLOT_CATALOG } from '../js/slotCatalog.js';
import {
  SLOT_MATH_TUNING,
  DEFAULT_TUNING,
  getSlotMathTuning,
  getFeaturePassCost,
  STEPPER_LINES
} from '../js/slotMath.js';
import { runStats, baseBetFor, hitTarget, rtpWithError } from './sim_rtp.mjs';

const TARGET_BONUS_RATE = 1 / 105;  // one bonus every ~105 paid spins
const TARGET_FP_RTP = 95.2;
const RTP_MEASURE_SPINS = 80000;

const pct = (v, d = 2) => Number(v).toFixed(d);

function targetRtpFor(slot) {
  const spread = [95.0, 95.15, 95.3, 95.45, 95.6];
  return spread[slot.index % spread.length];
}

function statsOf(slot, spins, opts) {
  const acc = runStats(slot, spins, opts);
  const e = rtpWithError(acc, baseBetFor(slot));
  return {
    acc,
    rtp: e.rtp,
    stderr: e.stderr,
    hit: (acc.hits / acc.spins) * 100,
    bonus: (acc.bonusRounds / acc.spins) * 100,
    perRoundWin: acc.bonusWinSum / Math.max(1, acc.bonusRounds),
    baseWinShare: acc.baseWinSum / Math.max(1, acc.won)
  };
}

// --------------------------------------------------------------- hit rate ---
// The hit frequency of a ways/scatter machine is set by (a) how many of a kind
// a symbol needs before it pays, (b) how the reel weight is distributed and
// (c) how often wilds appear. The solver searches that space per machine.
const BASE_COMBOS = [
  { lowFrom: 3, highFrom: 3, lowWeight: 1.0, highWeight: 1.0 },
  { lowFrom: 3, highFrom: 4, lowWeight: 0.8, highWeight: 1.2 },
  { lowFrom: 4, highFrom: 3, lowWeight: 0.8, highWeight: 1.0 },
  { lowFrom: 4, highFrom: 4, lowWeight: 0.6, highWeight: 1.4 },
  { lowFrom: 4, highFrom: 4, lowWeight: 1.0, highWeight: 1.0 },
  { lowFrom: 4, highFrom: 4, lowWeight: 1.6, highWeight: 1.0 },
  { lowFrom: 5, highFrom: 4, lowWeight: 0.6, highWeight: 1.2 },
  { lowFrom: 5, highFrom: 3, lowWeight: 0.6, highWeight: 1.0 },
  { lowFrom: 3, highFrom: 3, lowWeight: 1.9, highWeight: 1.0 }
];
const CANDIDATES = [];
for (const c of BASE_COMBOS) {
  for (const wildWeight of [0.4, 1.0, 1.8]) CANDIDATES.push({ ...c, wildWeight });
}

function applyCandidate(tun, c) {
  tun.lowFrom = c.lowFrom;
  tun.highFrom = c.highFrom;
  tun.lowWeight = c.lowWeight;
  tun.highWeight = c.highWeight;
  tun.wildWeight = c.wildWeight;
}

function solveHitRate(slot, tun, seed) {
  const target = hitTarget(slot);
  const mid = (target.min + target.max) / 2;

  if (slot.engineType === 'classic_stepper') {
    let best = null;
    for (let lines = 9; lines <= STEPPER_LINES.length; lines += 2) {
      tun.stepperLines = lines;
      const s = statsOf(slot, 6000, { seed });
      let score = Math.abs(s.hit - mid);
      if (s.hit < target.min || s.hit > target.max) score += 10;
      if (!best || score < best.score) best = { score, hit: s.hit, lines };
    }
    tun.stepperLines = best.lines;
    return best.hit;
  }

  let best = null;
  for (const cand of CANDIDATES) {
    applyCandidate(tun, cand);
    const s = statsOf(slot, 4000, { seed });
    let score = Math.abs(s.hit - mid);
    if (s.hit < target.min || s.hit > target.max) score += 10;
    if (!best || score < best.score) best = { score, hit: s.hit, cand };
  }
  applyCandidate(tun, best.cand);

  // Local refinement: lowWeight is the dominant knob, so sweep it around the
  // coarse winner and keep the candidate closest to the middle of the band.
  const base = best.cand;
  for (const lw of [0.5, 0.7, 0.85, 1.0, 1.2, 1.45, 1.8, 2.2]) {
    tun.lowWeight = Number((base.lowWeight * lw).toFixed(3));
    const s = statsOf(slot, 4000, { seed: seed + 7 });
    let score = Math.abs(s.hit - mid);
    if (s.hit < target.min || s.hit > target.max) score += 10;
    if (score < best.score) best = { score, hit: s.hit, cand: { ...base, lowWeight: tun.lowWeight } };
  }
  applyCandidate(tun, best.cand);
  if (best.hit < target.min || best.hit > target.max) {
    console.log('   !! ' + slot.id + ' hit ' + best.hit.toFixed(1) + ' outside ' + target.min + '-' + target.max);
  }
  return best.hit;
}

// ------------------------------------------------------------ bonus rate ---
function solveScatterWeight(slot, tun, seed) {
  // Log-space bisection: bonus rate is monotone in the scatter weight, and the
  // target is a RATE (one bonus per ~105 paid spins), not an RTP.
  let lo = Math.log10(0.05);
  let hi = Math.log10(80);
  let mid = Math.log10(tun.scatterWeight || 1);
  for (let i = 0; i < 9; i++) {
    tun.scatterWeight = Number(Math.pow(10, mid).toFixed(4));
    const s = statsOf(slot, 9000, { seed: seed + i * 131 });
    const rate = s.bonus / 100;
    if (rate < TARGET_BONUS_RATE * 0.97) lo = mid;
    else if (rate > TARGET_BONUS_RATE * 1.03) hi = mid;
    else { lo = mid; hi = mid; break; }
    mid = (lo + hi) / 2;
  }
  tun.scatterWeight = Number(Math.pow(10, mid).toFixed(4));
  return tun.scatterWeight;
}

// ------------------------------------------------------------------- RTP ---
function solvePayScale(slot, tun, targetRtp, seed) {
  tun.payScale = 1;
  const s = statsOf(slot, RTP_MEASURE_SPINS, { seed });
  const scale = s.rtp > 0 ? targetRtp / s.rtp : 1;
  tun.payScale = Number(scale.toFixed(6));
  return { scale: tun.payScale, rawRtp: s.rtp, stderrAt1: s.stderr };
}

function solveOverdrive(slot, tun, targetRtp, seed) {
  // The whole Overdrive round shares one pay scale, so RTP is linear in it:
  // one measurement, one division.
  const saved = tun.overdriveScale;
  tun.overdriveScale = 1;
  const o = statsOf(slot, 120000, { seed: seed + 311, overdrive: true });
  const s = o.rtp > 0 ? targetRtp / o.rtp : 1;
  tun.overdriveScale = Number(Math.max(0.02, Math.min(3, s)).toFixed(5));
  if (!(tun.overdriveScale > 0)) tun.overdriveScale = saved;
  return tun.overdriveScale;
}

function solveFeaturePass(slot, tun, seed) {
  const bet = baseBetFor(slot);
  for (const tier of ['standard', 'super']) {
    const s = statsOf(slot, 8000, { seed: seed + (tier === 'super' ? 401 : 211), forceBonus: true, isSuper: tier === 'super' });
    let mult = Math.round(s.perRoundWin / (bet * (TARGET_FP_RTP / 100)));
    mult = Math.max(20, Math.min(900, mult));
    if (tier === 'standard') tun.fpStandardMult = mult; else tun.fpSuperMult = mult;
  }
}

// ------------------------------------------------------------------ drive ---
function tuneSlot(slot) {
  const targetRtp = targetRtpFor(slot);
  const seed = 0x51ed270b + slot.index * 7919;
  SLOT_MATH_TUNING[slot.id] = { ...DEFAULT_TUNING };
  const tun = getSlotMathTuning(slot);

  for (let pass = 0; pass < 2; pass++) {
    solveHitRate(slot, tun, seed + pass * 500 + 3);
    solveScatterWeight(slot, tun, seed + pass * 500 + 101);
    solvePayScale(slot, tun, targetRtp, seed + pass * 500 + 211);
  }
  if (slot.cabinetLine === 'black_label') {
    solveOverdrive(slot, tun, targetRtp, seed);
    solveFeaturePass(slot, tun, seed);
  }
  tun.rtp = targetRtp;

  const verify = statsOf(slot, 40000, { seed: seed + 50000 });
  const od = slot.cabinetLine === 'black_label'
    ? statsOf(slot, 15000, { seed: seed + 60000, overdrive: true }) : null;
  const fp = slot.cabinetLine === 'black_label' ? {
    standard: (() => { const a = runStats(slot, 4000, { seed: seed + 70000, cost: getFeaturePassCost(slot, baseBetFor(slot), 'standard'), forceBonus: true }); return (a.won / a.wagered) * 100; })(),
    super: (() => { const a = runStats(slot, 4000, { seed: seed + 80000, cost: getFeaturePassCost(slot, baseBetFor(slot), 'super'), forceBonus: true, isSuper: true }); return (a.won / a.wagered) * 100; })()
  } : null;

  return { slot, tun, targetRtp, verify: { rtp: verify.rtp, err: verify.stderr, hit: verify.hit, bonus: verify.bonus, bonusShare: 1 - verify.baseWinShare, od: od && od.rtp, fp } };
}

async function main() {
  const t0 = Date.now();
  const out = [];
  for (const slot of SLOT_CATALOG) {
    const r = tuneSlot(slot);
    out.push(r);
    const t = hitTarget(slot);
    console.log(
      String(slot.index).padStart(2, '0') + ' ' + slot.name.slice(0, 26).padEnd(26) +
      ' rtp=' + pct(r.verify.rtp) + '±' + pct(r.verify.err, 2) + ' (tgt ' + r.targetRtp.toFixed(2) + ')' +
      ' hit=' + pct(r.verify.hit, 1) + ' [' + t.min + '-' + t.max + ']' +
      ' bonus=' + pct(r.verify.bonus, 2) + '%' +
      (r.verify.od !== null ? ' od=' + pct(r.verify.od) : '') +
      (r.verify.fp ? ' fp=' + pct(r.verify.fp.standard, 1) + '/' + pct(r.verify.fp.super, 1) : '') +
      ' split=' + pct(r.verify.bonusShare * 100, 0) + '%' +
      ' | len ' + r.tun.lowFrom + '/' + r.tun.highFrom +
      (r.tun.stepperLines ? ' lines=' + r.tun.stepperLines : '') +
      ' sw=' + r.tun.scatterWeight + ' scale=' + r.tun.payScale +
      (slot.cabinetLine === 'black_label' ? ' odScale=' + r.tun.overdriveScale + ' fpM=' + r.tun.fpStandardMult + '/' + r.tun.fpSuperMult : '')
    );
  }

  const keys = ['lowFrom', 'highFrom', 'lowWeight', 'highWeight', 'wildWeight', 'scatterWeight', 'anyCount', 'stepperLines', 'payScale', 'overdriveScale', 'fpStandardMult', 'fpSuperMult', 'rtp'];
  const lines = ['export const SLOT_MATH_TUNING = {'];
  for (const r of out) {
    const parts = [];
    for (const k of keys) {
      if (r.tun[k] === undefined) continue;
      const v = typeof r.tun[k] === 'number' ? Number(r.tun[k].toFixed(5)) : r.tun[k];
      parts.push(k + ': ' + v);
    }
    lines.push("  '" + r.slot.id + "': { " + parts.join(', ') + ' },');
  }
  lines.push('};');
  const literal = lines.join('\n');
  await writeFile('js/slotMath.tuning.js.txt', literal, 'utf8');
  await writeFile('js/slotMath.tuning.json', JSON.stringify(Object.fromEntries(out.map((r) => [r.slot.id, r.tun])), null, 2), 'utf8');
  console.log('\nSolved in ' + ((Date.now() - t0) / 1000).toFixed(1) + 's -> js/slotMath.tuning.js.txt');
}

main();