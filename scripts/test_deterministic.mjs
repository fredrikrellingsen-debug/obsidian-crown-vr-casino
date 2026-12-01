// ============================================================================
// scripts/test_deterministic.mjs — deterministic invariants (no Monte Carlo)
// ----------------------------------------------------------------------------
// Guards the rules that must hold on EVERY spin, not just on average:
//   * integer, finite, capped, non-negative payouts
//   * purchased / guaranteed bonuses always trigger (100 %, not 82 %)
//   * economy: 2 500 starting chips, cannot be poisoned by NaN / Infinity /
//     negative input, daily streak across 24 h / 48 h / 7-day boundaries,
//     double-claim and self-referral rejection, one-shot referral payout on L2
//   * VIP machines cannot be played below their unlock level
//
//   node scripts/test_deterministic.mjs
// ============================================================================

import { SLOT_CATALOG } from '../js/slotCatalog.js';
import {
  simulateSingleSpinMath, safeWin, getSlotMathTuning, getFeaturePassCost,
  SLOT_MATH_TUNING, MAX_BONUS_SPINS_PER_ROUND, MAX_WIN_CAP_MULT
} from '../js/slotMath.js';
import { GAME_CONFIG, LEVEL_TABLE } from '../js/config.js';

let pass = 0;
const failures = [];
function ok(cond, msg, extra) {
  if (cond) { pass++; return; }
  failures.push(msg + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
}
function eq(a, b, msg) { ok(a === b, msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }

// ---------------------------------------------------------------- safeWin ---
eq(safeWin(NaN, 100), 0, 'safeWin(NaN) -> 0');
eq(safeWin(Infinity, 100), 0, 'safeWin(Infinity) -> 0');
eq(safeWin(-500, 100), 0, 'safeWin(-500) -> 0');
eq(safeWin(99.99, 100), 99, 'safeWin floors');
eq(safeWin(1e9, 1000), 1000, 'safeWin caps');
eq(safeWin(0, 0), 0, 'safeWin(0) -> 0');
eq(safeWin(250.4, Infinity), 250, 'safeWin with infinite cap floors only');

// ------------------------------------------------------- per-spin invariants
const spinState = (slot) => ({
  overdrive: false, globalMultiplier: 1,
  excavationRowsUnlocked: slot.grid.activeStartRows || slot.grid.rows,
  sixthReelUnlocked: !slot.hasLockedSixthReel,
  purgedLowCount: 0, chosenRelicId: null
});

let spinChecks = 0;
for (const slot of SLOT_CATALOG) {
  const tun = getSlotMathTuning(slot);
  const cap = 50 * Math.min(MAX_WIN_CAP_MULT, slot.maxWinMult);
  for (let i = 0; i < 600; i++) {
    const inBonus = i % 5 === 0;
    const out = simulateSingleSpinMath(slot, spinState(slot), 50, { inBonus, rng: Math.random });
    spinChecks++;
    if (!Number.isInteger(out.totalWin)) failures.push(slot.id + ' non-integer win ' + out.totalWin);
    if (!Number.isFinite(out.totalWin)) failures.push(slot.id + ' non-finite win');
    if (out.totalWin < 0) failures.push(slot.id + ' negative win');
    if (out.totalWin > cap) failures.push(slot.id + ' win above cap');
    if (!Array.isArray(out.colHeights) || out.colHeights.length !== slot.grid.cols) failures.push(slot.id + ' bad colHeights');
    if (out.awardedFreeSpins < 0 || out.awardedFreeSpins > 10) failures.push(slot.id + ' bad free spins');
    if (out.events.cascadeSteps < 0 || out.events.cascadeSteps > 8) failures.push(slot.id + ' cascade cap broken');
  }

  // A purchased bonus must ALWAYS award free spins (regression: Piston Wilds
  // used to overwrite the forced scatters, silently eating 18 % of buys).
  let silent = 0;
  for (let i = 0; i < 400; i++) {
    const out = simulateSingleSpinMath(slot, spinState(slot), 50, { forceBonus: true, rng: Math.random });
    if (out.awardedFreeSpins <= 0) silent++;
  }
  eq(silent, 0, slot.id + ' purchased bonus always triggers');

  // Overdrive (+25 % stake) must always stamp its guaranteed scatter.
  if (slot.cabinetLine === 'black_label') {
    let odSilent = 0;
    for (let i = 0; i < 300; i++) {
      const st = spinState(slot); st.overdrive = true;
      const out = simulateSingleSpinMath(slot, st, 50, { rng: Math.random });
      if (out.scatterCount < 1) odSilent++;
    }
    eq(odSilent, 0, slot.id + ' overdrive guaranteed scatter');
  }

  const fpS = getFeaturePassCost(slot, 50, 'standard');
  const fpX = getFeaturePassCost(slot, 50, 'super');
  // The price is whatever the pay model says the bonus is worth / 95.2 %;
  // the only hard constraints are integer chips and a sane minimum.
  ok(Number.isInteger(fpS) && fpS >= 50 * 10, slot.id + ' feature pass standard price sane');
  ok(Number.isInteger(fpX) && fpX > fpS, slot.id + ' feature pass super price > standard');
  ok(tun.payScale > 0 && tun.payScale < 5, slot.id + ' payScale sane', tun.payScale);
  ok(tun.lowFrom >= 3 && tun.lowFrom <= 5 && tun.highFrom >= 3 && tun.highFrom <= 4, slot.id + ' min-match sane');
  ok(tun.rtp >= 94 && tun.rtp <= 96.2, slot.id + ' declared RTP inside window');
}

// ------------------------------------------------------------- economy ------
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k)
};
let fakeNow = Date.UTC(2026, 0, 1, 12, 0, 0);
const realNow = Date.now;
Date.now = () => fakeNow;

const { EconomyManager, BackendAdapter, toChips, DAILY_COOLDOWN_MS, STREAK_RESET_MS } = await import('../js/economy.js');

const econ = new EconomyManager(new BackendAdapter());
await econ.init();
eq(econ.state.chips, 2500, 'fresh profile starts with exactly 2 500 chips');
eq(econ.state.level, 1, 'fresh profile starts at level 1');
eq(econ.state.lang, 'en', 'default language is EN');

// numeric immunity
econ.state.chips = 2500;
eq(econ.spendChips(NaN), false, 'spendChips(NaN) refused');
eq(econ.spendChips(-100), false, 'spendChips(-100) refused');
eq(econ.spendChips(Infinity), false, 'spendChips(Infinity) refused');
eq(econ.state.chips, 2500, 'invalid spends leave balance untouched');
econ.addChips(NaN); econ.addChips(-50); econ.addChips(Infinity);
eq(econ.state.chips, 2500, 'invalid adds leave balance untouched');
eq(econ.spendChips(2500), true, 'can spend the whole balance');
eq(econ.state.chips, 0, 'balance floors at 0');
eq(econ.spendChips(10), false, 'cannot overspend');
econ.addChips(10000);
ok(Number.isInteger(econ.state.chips), 'balance stays an integer');

// daily streak: day1 -> day2 at 25h -> reset after 48h
let claim = await econ.claimDaily();
eq(claim.ok, true, 'first daily claim allowed');
eq(claim.dayNumber, 1, 'first claim is day 1');
eq(claim.chipsWon, GAME_CONFIG.DAILY_REWARDS[0].chips, 'day 1 pays the day 1 reward');
econ.state.chips = 0;

const again = await econ.claimDaily();
eq(again.ok, false, 'second claim inside the cooldown is refused');
eq(again.reason, 'COOLDOWN', 'cooldown reason');
eq(econ.state.chips, 0, 'refused claim pays nothing');

fakeNow += 25 * 60 * 60 * 1000;
claim = await econ.claimDaily();
eq(claim.ok, true, 'claim after 25 h allowed');
eq(claim.dayNumber, 2, 'streak advanced to day 2');
econ.state.checkInStreak = 2; econ.state.chips = 0;

fakeNow += 25 * 60 * 60 * 1000;
claim = await econ.claimDaily();
eq(claim.dayNumber, 3, 'streak advanced to day 3');

// >48h resets to day 1
fakeNow += STREAK_RESET_MS + 60 * 60 * 1000;
claim = await econ.claimDaily();
eq(claim.ok, true, 'claim after 49 h allowed');
eq(claim.dayNumber, 1, 'streak RESET to day 1 after 48 h');

// clock moved backwards must never pay
fakeNow -= 10 * 60 * 60 * 1000;
const skew = await econ.claimDaily();
eq(skew.ok, false, 'clock skew refused');
eq(skew.reason, 'CLOCK_SKEW', 'clock skew reason');
fakeNow += 10 * 60 * 60 * 1000;

// double click race: two concurrent claims, only one pays
econ.state.lastCheckInAt = 0;
econ.state.chips = 0;
const [r1, r2] = await Promise.all([econ.claimDaily(), econ.claimDaily()]);
eq(r1.ok && r2.ok ? 1 : 0, 1, 'concurrent claims settle to a single claim path');
eq(econ.state.chips, r1.chipsWon || 0, 'only one daily reward was paid');
eq(r1.ok, true, 'first concurrent claim succeeded');

// referral: self, invalid, double, level-2 trigger exactly once
econ.state.lastCheckInAt = 0;
econ.state.pendingReferralCode = null;
econ.state.redeemedReferralCode = null;
econ.state.chips = 0;
const own = await econ.submitFriendCode(econ.state.referralCode);
eq(own.ok, false, 'self-referral rejected');
eq(own.reason, 'SELF_REFERRAL', 'self-referral reason');
eq(econ.state.chips, 0, 'self-referral pays nothing');

const bad = await econ.submitFriendCode('NOPE-1234');
eq(bad.ok, false, 'malformed code rejected');

const good = await econ.submitFriendCode('CROWN-AB12');
eq(good.ok, true, 'valid friend code accepted');
eq(good.status, 'PENDING_LEVEL_2', 'payout deferred until level 2');
eq(econ.state.chips, 0, 'nothing paid before level 2');

const dup = await econ.submitFriendCode('CROWN-ZZ99');
eq(dup.ok, true, 'second code overwrites the pending one (no double pay)');
eq(econ.state.chips, 0, 'still nothing paid before level 2');

// reach level 2 -> exactly one 15 000 payout
const chipsBefore = econ.state.chips;
econ.state.xp = 130;
econ.awardSpinXp(50);
ok(econ.state.level >= 2, 'level 2 reached');
eq(econ.state.chips >= chipsBefore + GAME_CONFIG.REFERRAL.REWARD_CHIPS, true, 'referral paid on level 2');
ok(!!econ.state.redeemedReferralCode, 'referral marked redeemed');
eq(econ.state.pendingReferralCode, null, 'pending code cleared');
const after = econ.state.chips;
econ.awardSpinXp(50);
eq(econ.state.chips < after + GAME_CONFIG.REFERRAL.REWARD_CHIPS, true, 'referral never pays twice');

// VIP level locks
econ.state.level = 4;
eq(econ.isSlotUnlocked(5), false, 'level 5 machine locked at level 4');
econ.state.level = 5;
eq(econ.isSlotUnlocked(5), true, 'level 5 machine unlocked at level 5');
for (const [lvl, id] of Object.entries(GAME_CONFIG.VIP_UNLOCK_LEVELS)) {
  const slot = SLOT_CATALOG.find((s) => s.id === id);
  eq(slot.unlockLevel, Number(lvl), 'VIP unlock level matches config for ' + id);
}

// persistence: a bet is flushed synchronously
store.clear();
const econ2 = new EconomyManager(new BackendAdapter());
await econ2.init();
econ2.spendChips(500);
await econ2.flush();
const raw = JSON.parse(store.get(GAME_CONFIG.STORAGE_KEY));
eq(raw.chips, 2000, 'bet is durably persisted at spin start');
const reloaded = new EconomyManager(new BackendAdapter());
await reloaded.init();
eq(reloaded.state.chips, 2000, 'refresh cannot rewind a committed wager');

// corrupted profile repair
store.set(GAME_CONFIG.STORAGE_KEY, JSON.stringify({ chips: NaN, level: 999, checkInStreak: -4, xp: -1 }));
const repaired = new EconomyManager(new BackendAdapter());
await repaired.init();
ok(Number.isInteger(repaired.state.chips) && repaired.state.chips >= 0, 'NaN chips repaired');
ok(repaired.state.level <= 65 && repaired.state.level >= 1, 'level clamped');
eq(repaired.state.checkInStreak, 0, 'negative streak clamped');
eq(repaired.state.xp, 0, 'negative xp clamped');

// ------------------------------------------------ owner / promo code --------
// The code is never written in plain text: it is assembled from char codes so
// the public repo does not contain it in scripts/ either.
const PROMO_INPUT = String.fromCharCode(70, 114, 101, 100, 114, 105, 107, 50, 53);

econ.state.chips = 2500;
econ.state.redeemedReferralCode = null;
econ.state.pendingReferralCode = null;
const promo1 = await econ.redeemPromoCode(PROMO_INPUT);
eq(promo1.ok, true, 'promo code accepted (mixed case)');
eq(promo1.chipsGranted, 100000000, 'promo pays exactly 100 000 000 chips');
eq(econ.state.chips, 2500 + 100000000, 'promo credited once');
eq(econ.state.allUnlocked, true, 'promo sets the persistent allUnlocked flag');
eq(econ.state.level, LEVEL_TABLE.length, 'promo sets the maximum level');
ok(econ.state.xp >= LEVEL_TABLE[LEVEL_TABLE.length - 1].xpRequired, 'promo sets max-level XP');
const lockedLeft = SLOT_CATALOG.filter((s) => !econ.isSlotUnlocked(s.unlockLevel));
eq(lockedLeft.length, 0, 'all 20 machines are unlocked after the promo');
eq(SLOT_CATALOG.length, 20, 'catalog still holds 20 machines');
ok(Number.isInteger(econ.state.chips), 'balance stays integer after promo');

const afterFirst = econ.state.chips;
const promo2 = await econ.redeemPromoCode(PROMO_INPUT.toLowerCase());
eq(promo2.ok, true, 'promo code is repeatable and case-insensitive');
eq(econ.state.chips, afterFirst + 100000000, 'second promo also pays 100 000 000');
ok(econ.state.chips > 100000000, 'balance above 100M is not clamped or reset');

const promo3 = await econ.redeemPromoCode('  ' + PROMO_INPUT.toUpperCase() + '  ');
eq(promo3.ok, true, 'promo tolerates whitespace and upper case');
ok(econ.state.redeemedReferralCode === null, 'promo does not consume the friend referral slot');

const promoBad = await econ.redeemPromoCode('CROWN-NOPE9');
eq(promoBad.ok, false, 'unknown promo code rejected');
eq(promoBad.reason, 'NOT_A_PROMO_CODE', 'unknown promo reason');

// the CROWN referral flow must still work after promo use
const stillOk = await econ.submitFriendCode('CROWN-AB12');
eq(stillOk.ok, true, 'friend referral still usable after promo code');

// persistence: the 100M+ balance survives a reload
await econ.flush();
const reloadedBig = new EconomyManager(new BackendAdapter());
await reloadedBig.init();
eq(reloadedBig.state.chips, econ.state.chips, '100M+ balance persists across a reload');
eq(reloadedBig.state.allUnlocked, true, 'allUnlocked survives a reload');
eq(reloadedBig.state.level, LEVEL_TABLE.length, 'max level survives a reload');
eq(SLOT_CATALOG.filter((s) => !reloadedBig.isSlotUnlocked(s.unlockLevel)).length, 0, 'all 20 machines stay unlocked after reload');

// the code must not exist in plain text anywhere under js/
const { readdir, readFile } = await import('node:fs/promises');
const jsFiles = await readdir('js');
let leaked = 0;
for (const f of jsFiles) {
  if (!f.endsWith('.js')) continue;
  const src = await readFile('js/' + f, 'utf8');
  if (src.toLowerCase().includes(PROMO_INPUT.toLowerCase())) leaked++;
}
eq(leaked, 0, 'promo code is not present in plain text under js/');

// large-amount formatting
const { formatCompact } = await import('../js/config.js');
eq(formatCompact(100000000), '100M', 'formatCompact(100M)');
eq(formatCompact(1200000000), '1.2B', 'formatCompact(1.2B)');
eq(formatCompact(1000000000000), '1T', 'formatCompact(1T)');

// ------------------------------------------------------------- audio -------
const audioSrc = await readFile('js/audio.js', 'utf8');
eq(/loop\s*=\s*true/.test(audioSrc), false, 'audio.js contains no looping noise source');
eq(/\b(sawtooth|'square'|"square")\b/.test(audioSrc), false, 'audio.js uses no raw square/sawtooth pipes');
eq(/\.mp3|\.wav|\.ogg|\.m4a/.test(audioSrc), false, 'audio.js references no external audio file');
eq(audioSrc.includes('createBufferSource') || audioSrc.includes('AudioBufferSource'), false, 'audio.js creates no buffer-source noise at all');
eq(audioSrc.includes('_noiseBurst'), false, 'the noise burst generator is gone (replaced by tonal transients)');
eq(audioSrc.includes('white noise') || audioSrc.includes('pink noise') || audioSrc.includes('brown noise'), false, 'no noise generator of any colour');
eq(audioSrc.includes('startMusic(') && audioSrc.includes('getScheduledNoteCount('), true, 'music scheduler exposes start + note counter');
eq(audioSrc.includes('createDynamicsCompressor'), true, 'master bus has a compressor');
eq(audioSrc.includes('createConvolver'), true, 'master bus has a convolution room');
for (const bus of ['musicGain', 'sfxGain', 'ambienceGain']) {
  eq(audioSrc.includes(bus), true, 'master bus has ' + bus);
}
for (const m of ['playButtonClick', 'playMachineSelect', 'playSpinStart', 'playReelStop', 'playScatterGong', 'playNearMissPulse',
  'playWinTick', 'playWinFanfare', 'playBonusIntro', 'playBonusOutro', 'playLockdownSlam', 'playSawbladeSlice',
  'playSparkSnap', 'playDetonatorExplosion', 'playSonarPing', 'playLaserZap', 'playPistonNudge',
  'playRevolverCock', 'playDuelGunshot', 'playClusterShatter', 'playOrbZap', 'playThunder',
  'playBookPageFlip', 'playGoldenReelExpand', 'playFishingCastAndReel', 'playDrumClack', 'playBell777',
  'playWheelPinTick', 'playIceBells', 'playVaultLock', 'playStickyLock', 'playCoinClink', 'playSlamStop']) {
  eq(audioSrc.includes(m + '('), true, 'audio.js implements ' + m);
}

globalThis.window = globalThis.window || {};
const { CasinoAudio, MACHINE_PROFILES } = await import('../js/audio.js');
const audio = new CasinoAudio();
eq(audio.musicVolume, 0.5, 'music defaults to 50 %');
eq(audio.musicChannel, 'jazz', 'music defaults to the jazz channel');
eq(audio.muted, false, 'audio starts unmuted');
eq(audio.setMusicChannel('lounge'), 'lounge', 'music channel can switch to lounge');
eq(audio.cycleMusicChannel(), 'off', 'channel cycles lounge -> off');
eq(audio.cycleMusicChannel(), 'jazz', 'channel cycles off -> jazz');
eq(audio.setMusicVolume(0.45), 0.45, 'music volume is settable');
eq(audio.setMusicVolume(9), 1, 'music volume clamps to 1');
eq(audio.setSfxVolume(-3), 0, 'sfx volume clamps to 0');
eq(audio.toggleMute(), true, 'mute toggles on');
eq(audio.toggleMute(), false, 'mute toggles off');
const savedAudio = JSON.parse(store.get('obsidian_crown_audio_v1'));
eq(savedAudio.musicChannel, 'jazz', 'audio channel is persisted');
eq(savedAudio.musicVolume, 1, 'audio volume is persisted');
const audio2 = new CasinoAudio();
eq(audio2.musicVolume, audio.musicVolume, 'audio settings survive a reload');

// legacy localStorage migration (schema !== 2 upgrades 0.22 -> 0.5; schema: 2 preserves 0.22)
store.set('obsidian_crown_audio_v1', JSON.stringify({
  musicChannel: 'jazz',
  musicVolume: 0.22,
  sfxVolume: 0.8,
  muted: false
}));
const legacyAudio = new CasinoAudio();
eq(legacyAudio.musicVolume, 0.5, 'legacy audio musicVolume 0.22 without schema: 2 upgrades to 0.5');

store.set('obsidian_crown_audio_v1', JSON.stringify({
  schema: 2,
  musicChannel: 'jazz',
  musicVolume: 0.22,
  sfxVolume: 0.8,
  muted: false
}));
const schema2Audio = new CasinoAudio();
eq(schema2Audio.musicVolume, 0.22, 'schema: 2 audio musicVolume 0.22 is preserved');

// 20/20 bespoke machine acoustic profiles
const profileIds = [];
const profileTimbres = [];
for (const slot of SLOT_CATALOG) {
  const profile = MACHINE_PROFILES[slot.id];
  ok(Boolean(profile), 'MACHINE_PROFILES exists for ' + slot.id);
  audio.setMachineProfile(slot);
  eq(audio.activeProfile && audio.activeProfile.id, slot.id, 'setMachineProfile sets activeProfile for ' + slot.id);
  if (profile) {
    profileIds.push(profile.id);
    profileTimbres.push(profile.timbre);
  }
}
eq(new Set(profileIds).size, 20, 'all 20 machine profile IDs are unique');
eq(new Set(profileTimbres).size, 20, 'all 20 machine profile timbres are unique');

// ------------------------------------------------------------ engine -------
const engineSrc = await readFile('js/engine.js', 'utf8');
eq(/\bthis\.onUserGesture\s*=\s*null\b/.test(engineSrc), true, 'engine.js defines onUserGesture');
eq(/if\s*\(this\.onUserGesture\)\s*this\.onUserGesture\(\)/.test(engineSrc), true, 'engine.js invokes onUserGesture');

function extractMethodBody(src, methodName) {
  const sigIdx = src.indexOf(methodName + '(');
  if (sigIdx === -1) return null;
  const openBrace = src.indexOf('{', sigIdx);
  if (openBrace === -1) return null;
  let depth = 0;
  for (let i = openBrace; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(openBrace, i + 1);
    }
  }
  return null;
}

for (const loopMethod of ['_updateDesktopAndTouchMovement', '_updateXRLocomotion']) {
  const body = extractMethodBody(engineSrc, loopMethod);
  ok(Boolean(body), 'engine.js defines ' + loopMethod);
  eq(/\bnew\s+THREE\./.test(body || ''), false, loopMethod + ' has zero per-frame new THREE.* allocations');
}

Date.now = realNow;

console.log('deterministic checks: ' + pass + ' passed, ' + failures.length + ' failed, ' + spinChecks + ' spins fuzzed');
for (const f of failures.slice(0, 25)) console.log('  FAIL ' + f);
process.exitCode = failures.length ? 1 : 0;
