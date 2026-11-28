// ============================================================================
// scripts/solve_scale.mjs — HIGH-PRECISION RTP calibration for a subset of slots
// ----------------------------------------------------------------------------
// Monte-Carlo alone is not precise enough for a 94.0-96.2 % certificate: the
// win distribution is heavy-tailed, so a 400k-spin estimate still wobbles by
// more than a percentage point. This solver runs *adaptive batches* and keeps
// sampling until the relative standard error of the measured raw RTP is below
// 0.35 %, then sets payScale = target / rawRtp in one algebraic step (payouts
// are linear in payScale, so no iteration is needed).
//
// Overdrive and Feature Pass are solved the same way: the whole Overdrive round
// shares one scale (linear), and the bonus-buy price is E[bonus win] / target.
//
//   node scripts/solve_scale.mjs --slots=a,b,c --out=scale_a.json
// ============================================================================

import { writeFile } from 'node:fs/promises';
import { SLOT_CATALOG } from '../js/slotCatalog.js';
import { SLOT_MATH_TUNING, getSlotMathTuning, getFeaturePassCost } from '../js/slotMath.js';
import { runStats, baseBetFor, hitTarget } from './sim_rtp.mjs';

const BATCH = 250000;
const MAX_SPINS = 8000000;
const REL_TARGET = 0.0035;
const OD_MAX_SPINS = 6000000;
const FP_ROUNDS = 60000;
const FP_TARGET_RTP = 95.2;

const args = process.argv.slice(2);
const getArg = (k, d) => {
  const hit = args.find((a) => a.startsWith('--' + k + '='));
  return hit ? hit.split('=')[1] : d;
};
const ids = String(getArg('slots', '')).split(',').filter(Boolean);
const outFile = getArg('out', 'tmp_scale.json');

function targetRtpFor(slot) {
  return [95.0, 95.15, 95.3, 95.45, 95.6][slot.index % 5];
}

/** Accumulate paid-spin statistics until the relative stderr is small enough. */
function measure(slot, { overdrive = false, maxSpins = MAX_SPINS, relTarget = REL_TARGET, scaleKey = 'payScale', seedBase = 0x2f6e2b1 } = {}) {
  const bet = baseBetFor(slot);
  const tun = getSlotMathTuning(slot);
  const saved = tun[scaleKey];
  tun[scaleKey] = 1;
  let n = 0, sum = 0, sumSq = 0, wagered = 0, hits = 0, bonuses = 0;
  while (n < maxSpins) {
    const take = Math.min(BATCH, maxSpins - n);
    const acc = runStats(slot, take, { seed: seedBase + n, overdrive });
    n += take;
    sum += acc.won; sumSq += acc.winSq; wagered += acc.wagered;
    hits += acc.hits; bonuses += acc.bonusRounds;
    const mean = sum / n;
    const sd = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
    const rtp = (sum / wagered) * 100;
    const stderrPp = (sd / Math.sqrt(n) / bet) * 100;
    if (rtp > 0 && stderrPp / rtp < relTarget && n >= 500000) break;
  }
  tun[scaleKey] = saved;
  const mean = sum / n;
  const sd = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
  return {
    spins: n,
    rtp: (sum / wagered) * 100,
    stderrPp: (sd / Math.sqrt(n) / bet) * 100,
    relErr: (sd / Math.sqrt(n) / bet) * 100 / ((sum / wagered) * 100),
    hitRate: (hits / n) * 100,
    bonusRate: (bonuses / n) * 100
  };
}

const results = {};
for (const id of ids) {
  const slot = SLOT_CATALOG.find((s) => s.id === id);
  if (!slot) { console.error('unknown slot', id); continue; }
  const target = targetRtpFor(slot);
  const tun = getSlotMathTuning(slot);
  const seedBase = 0x2f6e2b1 + slot.index * 104729;

  const base = measure(slot, { seedBase });
  tun.payScale = Number((target / base.rtp).toFixed(6));

  const diag = { base: { ...base, target }, payScale: tun.payScale };

  if (slot.cabinetLine === 'black_label') {
    const od = measure(slot, { overdrive: true, maxSpins: OD_MAX_SPINS, scaleKey: 'overdriveScale', seedBase: seedBase + 7 });
    tun.overdriveScale = Number((target / od.rtp).toFixed(6));
    diag.overdrive = { ...od, scale: tun.overdriveScale };

    // Feature Pass: price the buy so its RTP equals the certified target.
    const bet = baseBetFor(slot);
    const savedStd = tun.payScale;
    for (const tier of ['standard', 'super']) {
      const acc = runStats(slot, FP_ROUNDS, {
        seed: seedBase + (tier === 'super' ? 31 : 17),
        forceBonus: true,
        isSuper: tier === 'super'
      });
      const eRound = acc.won / acc.bonusRounds;
      let mult = Math.round(eRound / (bet * (FP_TARGET_RTP / 100)));
      mult = Math.max(20, Math.min(900, mult));
      if (tier === 'standard') tun.fpStandardMult = mult;
      else tun.fpSuperMult = Math.max(mult, tun.fpStandardMult + 5);
    }
    diag.featurePass = { standardMult: tun.fpStandardMult, superMult: tun.fpSuperMult };
    diag.payScale = savedStd;
  }

  tun.rtp = target;
  results[id] = {
    tuning: { ...tun },
    diag,
    hitTarget: hitTarget(slot),
    name: slot.name,
    index: slot.index
  };
  const d = diag;
  console.log(
    String(slot.index).padStart(2, '0') + ' ' + slot.name.slice(0, 26).padEnd(26) +
    ' raw=' + base.rtp.toFixed(2) + ' rel=' + (base.relErr * 100).toFixed(2) + '%' +
    ' n=' + base.spins +
    ' -> scale=' + tun.payScale +
    (d.overdrive ? ' odRaw=' + d.overdrive.rtp.toFixed(1) + ' odScale=' + d.overdrive.scale : '') +
    (d.featurePass ? ' fpM=' + d.featurePass.standardMult + '/' + d.featurePass.superMult : '')
  );
}

await writeFile(outFile, JSON.stringify(results, null, 2), 'utf8');
console.log('wrote ' + outFile);