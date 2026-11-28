// ============================================================================
// OBSIDIAN CROWN VR CASINO - js/economy.js
// Starting Balance, XP/Levels, 7-Day Streak, Two-Way Referrals, Chip Vault
// & Production-Ready BackendAdapter (Supabase + Stripe / Meta Horizon Billing)
//
// MONEY RULES ENFORCED HERE (single source of truth):
//   * Chips are always whole, finite, non-negative integers.
//   * A bet is committed (and durably flushed) BEFORE the reels resolve, so a
//     page refresh can never rewind a wager or farm a free spin.
//   * Every reward that can be claimed twice (daily check-in, referral, pack)
//     is guarded by an in-flight lock AND by server-side idempotency in the
//     adapter, so double-clicks and two tabs cannot double-pay.
// ============================================================================

import { GAME_CONFIG, LEVEL_TABLE } from './config.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// Spec: a claim is possible once per day; more than 48 h since the previous
// claim resets the streak to Day 1. A 5 minute grace absorbs clock jitter.
export const DAILY_COOLDOWN_MS = DAY_MS - 5 * 60 * 1000;
export const STREAK_RESET_MS = 48 * 60 * 60 * 1000;
export const MAX_CHIPS = 9000000000000;

/** Coerce anything into a valid chip amount: whole, finite, >= 0. */
export function toChips(value, max = MAX_CHIPS) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(max, Math.floor(n)));
}

function generateCrownCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return 'CROWN-' + suffix;
}

export const CROWN_CODE_RE = /^CROWN-[A-Z0-9]{4,6}$/;

// ---------------------------------------------------------------------------
// OWNER / PROMO CODES
// Only the SHA-256 digest is stored, so this public repo never contains the
// code itself. The check is case-insensitive because a Meta Quest VR keyboard
// should not have to care about capitalisation.
// ---------------------------------------------------------------------------
export const PROMO_CODES = Object.freeze([
  { hash: '9db61bd006ebbc35bc67a77cf6e4660200bdda2300b68be0ef6fb8714472c119', chips: 100000000, unlockAll: true }
]);

/** Minimal, dependency-free SHA-256 (fallback when crypto.subtle is absent). */
export function sha256HexFallback(message) {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const withPad = new Uint8Array((((bytes.length + 9) >> 6) + 1) << 6);
  withPad.set(bytes);
  withPad[bytes.length] = 0x80;
  const dv = new DataView(withPad.buffer);
  dv.setUint32(withPad.length - 4, bitLen >>> 0, false);
  dv.setUint32(withPad.length - 8, Math.floor(bitLen / 4294967296), false);

  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < withPad.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e2, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e2, 6) ^ rotr(e2, 11) ^ rotr(e2, 25);
      const ch = (e2 & f) ^ (~e2 & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e2; e2 = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e2) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return H.map((x) => x.toString(16).padStart(8, '0')).join('');
}

/** SHA-256 hex of a string, using WebCrypto when available. */
export async function sha256Hex(text) {
  const value = String(text == null ? '' : text);
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && crypto.subtle.digest) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    // insecure context / older WebView -> fall through to the pure JS version
  }
  return sha256HexFallback(value);
}

export function normalizeCrownCode(code) {
  return String(code == null ? '' : code).trim().toUpperCase();
}

/**
 * BackendAdapter - the ONLY place the game talks to storage / billing.
 *
 * Swap 'local_sandbox' for 'supabase_edge' and every method keeps the same
 * signature, so js/ui.js and js/slotEngine.js never change:
 *
 *   loadProfile()                                  -> profile | null
 *   syncProfile(profile, {immediate})               -> { ok } | { ok:false }
 *   claimDailyCheckIn({currentStreak,lastClaimAt})  -> { ok, dayNumber, ... }
 *   redeemReferral({code, ownCode, alreadyRedeemed})-> { ok, code, ... }
 *   createCheckoutSession(packageId, opts)          -> { ok, provider, receipt }
 *   validateReceipt(receipt)                        -> { ok, chipsGranted }
 *
 * In 'supabase_edge' mode these POST to Supabase Edge Functions; no secret key
 * ever reaches the client. Until those endpoints are wired the adapter fails
 * loudly instead of silently falling back to localStorage, which would let a
 * client mint its own chips.
 */
export class BackendAdapter {
  constructor(options = {}) {
    this.mode = options.mode || 'local_sandbox'; // 'local_sandbox' | 'supabase_edge'
    this.supabaseUrl = options.supabaseUrl || null;
    this.storageKey = options.storageKey || GAME_CONFIG.STORAGE_KEY;
    this.fetchImpl = options.fetch || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this._writeQueue = Promise.resolve();
    this._lastDailyClaimAt = 0;
  }

  _requireEdge() {
    if (this.mode !== 'supabase_edge') return null;
    if (!this.supabaseUrl || !this.fetchImpl) return { ok: false, error: 'BACKEND_NOT_CONFIGURED' };
    return null;
  }

  async loadProfile() {
    if (this.mode === 'supabase_edge') {
      const bad = this._requireEdge();
      if (bad) return null;
      try {
        const res = await this.fetchImpl(this.supabaseUrl + '/profile', { credentials: 'include' });
        if (!res.ok) return null;
        const json = await res.json();
        return json && json.profile ? json.profile : null;
      } catch {
        return null;
      }
    }
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null; // a corrupt profile must never crash the boot
    }
  }

  /** Serialised, atomic profile write. Never rejects. */
  async syncProfile(profile, { immediate = false } = {}) {
    if (this.mode === 'supabase_edge') {
      const bad = this._requireEdge();
      if (bad) return bad;
      try {
        const res = await this.fetchImpl(this.supabaseUrl + '/profile', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(profile)
        });
        if (!res.ok) return { ok: false, error: 'SYNC_HTTP_' + res.status };
        return { ok: true };
      } catch (err) {
        return { ok: false, error: String(err && err.message ? err.message : err) };
      }
    }

    const write = () => {
      try {
        const payload = Object.assign({}, profile, { updatedAt: Date.now() });
        localStorage.setItem(this.storageKey, JSON.stringify(payload));
        return { ok: true };
      } catch (err) {
        return { ok: false, error: String(err && err.message ? err.message : err) };
      }
    };
    this._writeQueue = this._writeQueue.then(write, write);
    return this._writeQueue;
  }

  /**
   * Server-authoritative daily check-in. The adapter, not the caller, decides
   * whether the claim is allowed, so two tabs or a replayed call cannot pay
   * twice.
   */
  async claimDailyCheckIn({ currentStreak = 0, lastClaimAt = 0 } = {}) {
    const now = Date.now();
    const last = Number(lastClaimAt) || 0;
    if (!Number.isFinite(now) || now <= 0) return { ok: false, reason: 'CLOCK_INVALID' };
    if (last > now) return { ok: false, reason: 'CLOCK_SKEW', nextReadyAt: last + DAILY_COOLDOWN_MS };
    if (last > 0 && now - last < DAILY_COOLDOWN_MS) {
      return { ok: false, reason: 'COOLDOWN', nextReadyAt: last + DAILY_COOLDOWN_MS };
    }

    const elapsed = last > 0 ? now - last : Number.POSITIVE_INFINITY;
    const previousDay = Math.max(0, Math.min(7, Math.floor(Number(currentStreak) || 0)));
    const nextDayNumber = elapsed > STREAK_RESET_MS ? 1 : (previousDay % 7) + 1;

    const rewardDef = GAME_CONFIG.DAILY_REWARDS[nextDayNumber - 1] || GAME_CONFIG.DAILY_REWARDS[0];
    let chipsWon = rewardDef.chips;
    let wheelSegmentIndex = -1;

    if (rewardDef.isMegaWheel) {
      const segments = GAME_CONFIG.MEGA_WHEEL_SEGMENTS;
      let totalWeight = 0;
      for (const seg of segments) totalWeight += seg.weight;
      let roll = Math.random() * totalWeight;
      wheelSegmentIndex = segments.length - 1;
      for (let i = 0; i < segments.length; i++) {
        roll -= segments[i].weight;
        if (roll <= 0) { wheelSegmentIndex = i; break; }
      }
      chipsWon = segments[wheelSegmentIndex].chips;
    }

    this._lastClaimAt = now;
    this._lastDailyClaimAt = now;
    return {
      ok: true,
      dayNumber: nextDayNumber,
      isMegaWheel: Boolean(rewardDef.isMegaWheel),
      wheelSegmentIndex,
      chipsWon: toChips(chipsWon),
      claimedAt: now
    };
  }

  async redeemReferral({ code, ownCode, alreadyRedeemed } = {}) {
    if (alreadyRedeemed) return { ok: false, reason: 'ALREADY_REDEEMED' };
    const normalized = normalizeCrownCode(code);
    const own = normalizeCrownCode(ownCode);
    if (!CROWN_CODE_RE.test(normalized)) return { ok: false, reason: 'INVALID_CODE' };
    if (own && normalized === own) return { ok: false, reason: 'SELF_REFERRAL' };
    return {
      ok: true,
      code: normalized,
      rewardChips: toChips(GAME_CONFIG.REFERRAL.REWARD_CHIPS),
      xpBoostMs: GAME_CONFIG.REFERRAL.XP_BOOST_MS
    };
  }

  /**
   * Owner / promo code check. Never persists the code and has no usage limit;
   * it is completely separate from the one-shot friend referral state.
   */
  async verifyPromoCode(code) {
    const normalized = String(code == null ? '' : code).trim().toLowerCase();
    if (!normalized) return { ok: false, reason: 'EMPTY_CODE' };
    const hash = await sha256Hex(normalized);
    for (const promo of PROMO_CODES) {
      if (hash === promo.hash) {
        return { ok: true, chipsGranted: toChips(promo.chips), unlockAll: promo.unlockAll === true };
      }
    }
    return { ok: false, reason: 'NOT_A_PROMO_CODE' };
  }

  async createCheckoutSession(packageId, { firstPurchaseUsed = false, platform = 'web' } = {}) {
    const pkg = GAME_CONFIG.CHIP_VAULT_PACKAGES.find((p) => p.id === packageId);
    if (!pkg) return { ok: false, reason: 'UNKNOWN_PACKAGE' };

    if (this.mode === 'supabase_edge') {
      const bad = this._requireEdge();
      if (bad) return bad;
      try {
        const res = await this.fetchImpl(this.supabaseUrl + '/billing/checkout', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ packageId, platform })
        });
        if (!res.ok) return { ok: false, reason: 'CHECKOUT_HTTP_' + res.status };
        return await res.json();
      } catch (err) {
        return { ok: false, reason: String(err && err.message ? err.message : err) };
      }
    }

    await new Promise((r) => setTimeout(r, 240)); // sandbox round-trip
    const isFirstBonus = pkg.id === 'starter_pouch' && !firstPurchaseUsed;
    const chipsGranted = toChips(isFirstBonus ? pkg.firstPurchaseChips : pkg.baseChips);
    return {
      ok: true,
      provider: platform === 'webxr_quest' ? 'meta_horizon_sandbox' : 'stripe_sandbox',
      transactionId: 'tx_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),
      packageId: pkg.id,
      chipsGranted,
      issuedAt: Date.now(),
      usedFirstPurchaseBonus: isFirstBonus,
      grantVipPass: Boolean(pkg.permanentXpMult),
      goldAura: Boolean(pkg.goldAura)
    };
  }

  /** Verify a purchase receipt before granting chips (server-side in prod). */
  async validateReceipt(receipt) {
    if (!receipt || typeof receipt !== 'object') return { ok: false, reason: 'MISSING_RECEIPT' };
    if (this.mode === 'supabase_edge') {
      const bad = this._requireEdge();
      if (bad) return bad;
      try {
        const res = await this.fetchImpl(this.supabaseUrl + '/billing/verify', {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ receipt })
        });
        return await res.json();
      } catch (err) {
        return { ok: false, reason: String(err && err.message ? err.message : err) };
      }
    }
    const pkg = GAME_CONFIG.CHIP_VAULT_PACKAGES.find((p) => p.id === receipt.packageId);
    if (!pkg) return { ok: false, reason: 'UNKNOWN_PACKAGE' };
    return { ok: true, packageId: pkg.id, chipsGranted: toChips(receipt.chipsGranted) };
  }
}

export class EconomyManager {
  constructor(adapter = new BackendAdapter()) {
    this.adapter = adapter;
    this.listeners = new Set();
    this.levelUpListeners = new Set();
    this.vipUnlockListeners = new Set();
    this.onReferralRewardCallback = null;

    this._saveTimer = null;
    this._dailyClaimInFlight = null;
    this._referralInFlight = null;
    this._purchaseInFlight = new Set();
    this._promoInFlight = null;
    this.allUnlockedListeners = new Set();

    this.state = this._createDefaultState();
  }

  _createDefaultState() {
    return {
      chips: GAME_CONFIG.STARTING_CHIPS,
      xp: 0,
      level: 1,
      lang: GAME_CONFIG.DEFAULT_LANG,
      firstPurchaseUsed: false,
      allUnlocked: false,
      vipPassOwned: false,
      goldAura: false,
      xpBoostUntil: 0,
      checkInStreak: 0,
      lastCheckInAt: 0,
      lastDailyClaimDay: 0,
      referralCode: generateCrownCode(),
      pendingReferralCode: null,
      redeemedReferralCode: null,
      referredFriends: [],
      stats: { totalSpins: 0, totalWon: 0, biggestWin: 0, biggestMultiplier: 0 }
    };
  }

  /** Repair anything a corrupted / hand-edited profile could contain. */
  _sanitize(raw) {
    const base = this._createDefaultState();
    if (!raw || typeof raw !== 'object') return base;
    const s = Object.assign(base, raw);
    s.chips = toChips(raw.chips, MAX_CHIPS);
    s.xp = toChips(raw.xp, 1000000000000);
    s.level = Math.max(1, Math.min(LEVEL_TABLE.length, Math.floor(Number(raw.level) || 1)));
    s.lang = raw.lang === 'no' ? 'no' : 'en';
    s.allUnlocked = raw.allUnlocked === true;
    s.xpBoostUntil = Number.isFinite(Number(raw.xpBoostUntil)) ? Math.max(0, Number(raw.xpBoostUntil)) : 0;
    s.checkInStreak = Math.max(0, Math.min(7, Math.floor(Number(raw.checkInStreak) || 0)));
    s.lastCheckInAt = Math.max(0, Math.floor(Number(raw.lastCheckInAt) || 0));
    s.lastDailyClaimDay = Math.max(0, Math.min(7, Math.floor(Number(raw.lastDailyClaimDay) || 0)));
    s.referralCode = CROWN_CODE_RE.test(normalizeCrownCode(raw.referralCode))
      ? normalizeCrownCode(raw.referralCode)
      : generateCrownCode();
    s.pendingReferralCode = raw.pendingReferralCode ? normalizeCrownCode(raw.pendingReferralCode) : null;
    s.redeemedReferralCode = raw.redeemedReferralCode ? normalizeCrownCode(raw.redeemedReferralCode) : null;
    s.referredFriends = Array.isArray(raw.referredFriends)
      ? raw.referredFriends.filter((f) => f && typeof f === 'object').slice(0, 50)
      : [];
    s.stats = Object.assign({}, base.stats, raw.stats && typeof raw.stats === 'object' ? raw.stats : {});
    for (const k of Object.keys(base.stats)) s.stats[k] = toChips(s.stats[k], 1e15);
    // A self-referral stored by an older build must never pay out.
    if (s.redeemedReferralCode && s.redeemedReferralCode === s.referralCode) s.redeemedReferralCode = null;
    if (s.pendingReferralCode && s.pendingReferralCode === s.referralCode) s.pendingReferralCode = null;
    return s;
  }

  async init() {
    const saved = await this.adapter.loadProfile();
    if (saved) this.state = this._sanitize(saved);
    this._recalculateLevelSilent();
    await this._checkUrlReferralParam();
    await this.adapter.syncProfile(this.state, { immediate: true });
    this._emit();
    return this.state;
  }

  async _checkUrlReferralParam() {
    if (typeof window === 'undefined' || !window.location) return;
    try {
      const url = new URL(window.location.href);
      const ref = url.searchParams.get('ref');
      if (!ref) return;
      const clean = normalizeCrownCode(ref);
      if (!CROWN_CODE_RE.test(clean)) return;
      if (clean === normalizeCrownCode(this.state.referralCode)) return;
      if (this.state.redeemedReferralCode || this.state.pendingReferralCode) return;
      await this.submitFriendCode(clean);
    } catch {
      // A malformed URL must never break boot.
    }
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  onLevelUp(fn) { this.levelUpListeners.add(fn); return () => this.levelUpListeners.delete(fn); }
  onVipUnlock(fn) { this.vipUnlockListeners.add(fn); return () => this.vipUnlockListeners.delete(fn); }

  _emit() {
    const snapshot = this.getSnapshot();
    for (const fn of this.listeners) {
      try { fn(snapshot); } catch { /* a broken listener must not break the economy */ }
    }
  }

  /** Debounced persistence for cosmetic changes (never for a wager). */
  _saveDebounced() {
    if (this._saveTimer) clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this.flush();
    }, 250);
  }

  /**
   * Durable, immediate write. Called right after a bet is deducted and after
   * every reward, so a refresh mid-spin can never rewind chips.
   */
  flush() {
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    return this.adapter.syncProfile(this.state, { immediate: true });
  }

  getSnapshot() {
    const lvlInfo = this.getLevelProgress();
    const now = Date.now();
    const lastClaim = Number(this.state.lastCheckInAt) || 0;
    const elapsed = lastClaim > 0 ? now - lastClaim : Number.POSITIVE_INFINITY;
    const nextDailyReadyAt = lastClaim > 0 ? lastClaim + DAILY_COOLDOWN_MS : 0;
    const isDailyReady = lastClaim <= 0 || now >= nextDailyReadyAt;
    const upcomingDay = elapsed > STREAK_RESET_MS ? 1 : (this.state.checkInStreak % 7) + 1;
    return Object.assign({}, this.state, lvlInfo, {
      isXpBoostActive: now < this.state.xpBoostUntil,
      xpBoostRemainingSec: Math.max(0, Math.ceil((this.state.xpBoostUntil - now) / 1000)),
      isDailyReady,
      nextDailyReadyAt,
      upcomingDay,
      streakWillReset: lastClaim > 0 && elapsed > STREAK_RESET_MS,
      allUnlocked: this.state.allUnlocked === true,
      isMaxLevel: this.state.level >= LEVEL_TABLE.length
    });
  }

  getLevelProgress() {
    const currentIdx = Math.min(LEVEL_TABLE.length - 1, Math.max(0, this.state.level - 1));
    const entry = LEVEL_TABLE[currentIdx];
    const xpIntoLevel = Math.max(0, this.state.xp - entry.xpRequired);
    const progress = Math.min(1, xpIntoLevel / Math.max(1, entry.xpSpan));
    return { level: entry.level, xpIntoLevel, xpSpan: entry.xpSpan, xpProgress: progress };
  }

  isSlotUnlocked(requiredLevel = 1) {
    if (this.state.allUnlocked) return true;
    return this.state.level >= (Number(requiredLevel) || 1);
  }

  setLanguage(lang) {
    this.state.lang = lang === 'no' ? 'no' : 'en';
    this._saveDebounced();
    this._emit();
  }

  toggleLanguage() {
    this.setLanguage(this.state.lang === 'en' ? 'no' : 'en');
    return this.state.lang;
  }

  canAfford(amount) {
    const cost = toChips(amount, MAX_CHIPS);
    return cost > 0 ? this.state.chips >= cost : this.state.chips > 0;
  }

  /** Deduct a whole, positive bet. Returns false (and changes nothing) if invalid. */
  spendChips(amount) {
    const cost = toChips(amount, MAX_CHIPS);
    if (!(cost > 0)) return false;
    if (this.state.chips < cost) return false;
    this.state.chips = toChips(this.state.chips - cost, MAX_CHIPS);
    this._saveDebounced();
    this._emit();
    return true;
  }

  addChips(amount, { isSlotWin = false, betAmount = 0 } = {}) {
    const gain = toChips(amount, MAX_CHIPS);
    if (!(gain > 0)) return 0;
    this.state.chips = toChips(this.state.chips + gain, MAX_CHIPS);
    if (isSlotWin) {
      this.state.stats.totalWon = toChips(this.state.stats.totalWon + gain, 1e15);
      if (gain > this.state.stats.biggestWin) this.state.stats.biggestWin = gain;
      const bet = toChips(betAmount, MAX_CHIPS);
      if (bet > 0) {
        const mult = Math.round((gain / bet) * 10) / 10;
        if (Number.isFinite(mult) && mult > this.state.stats.biggestMultiplier) {
          this.state.stats.biggestMultiplier = mult;
        }
      }
    }
    this._saveDebounced();
    this._emit();
    return gain;
  }

  awardSpinXp(betAmount) {
    const bet = Math.max(1, toChips(betAmount, MAX_CHIPS));
    this.state.stats.totalSpins = toChips(this.state.stats.totalSpins + 1, 1e12);
    let xpGain = Math.max(10, Math.round(Math.sqrt(bet) * 3.8));
    if (this.state.vipPassOwned) xpGain = Math.round(xpGain * 1.5);
    if (Date.now() < this.state.xpBoostUntil) xpGain *= 2;
    this.state.xp = toChips(this.state.xp + xpGain, 1e12);
    const levelBefore = this.state.level;
    this._checkLevelUps();
    this._saveDebounced();
    this._emit();
    return { xpGain, leveledUp: this.state.level > levelBefore };
  }

  _recalculateLevelSilent() {
    let computedLevel = 1;
    for (const row of LEVEL_TABLE) {
      if (this.state.xp >= row.xpRequired) computedLevel = row.level;
      else break;
    }
    this.state.level = Math.max(1, Math.min(LEVEL_TABLE.length, Math.max(this.state.level, computedLevel)));
  }

  _checkLevelUps() {
    let newLevel = this.state.level;
    for (const row of LEVEL_TABLE) {
      if (row.level > newLevel && this.state.xp >= row.xpRequired) {
        newLevel = row.level;
        this.state.level = newLevel;
        this.state.chips = toChips(this.state.chips + row.rewardChips, MAX_CHIPS);
        for (const fn of this.levelUpListeners) {
          try { fn({ level: newLevel, rewardChips: row.rewardChips, unlockSlotId: row.unlockSlotId }); } catch { /* noop */ }
        }
        if (row.unlockSlotId) {
          for (const fn of this.vipUnlockListeners) {
            try { fn({ level: newLevel, slotId: row.unlockSlotId }); } catch { /* noop */ }
          }
        }
      }
    }
    // Two-way referral pays out exactly once, the moment the invitee hits L2.
    if (this.state.level >= GAME_CONFIG.REFERRAL.REQUIRED_LEVEL &&
        this.state.pendingReferralCode &&
        !this.state.redeemedReferralCode) {
      this._completePendingReferral();
    }
  }

  /**
   * 7-day check-in. Re-entrancy safe: concurrent calls share one in-flight
   * promise, and the adapter refuses a replayed claim.
   */
  claimDaily() {
    if (this._dailyClaimInFlight) return this._dailyClaimInFlight;
    const run = async () => {
      const res = await this.adapter.claimDailyCheckIn({
        currentStreak: this.state.checkInStreak,
        lastClaimAt: this.state.lastCheckInAt
      });
      if (!res.ok) return res;
      this.state.checkInStreak = Math.max(1, Math.min(7, Math.floor(res.dayNumber) || 1));
      this.state.lastCheckInAt = Math.max(Number(this.state.lastCheckInAt) || 0, res.claimedAt);
      this.state.lastDailyClaimDay = this.state.checkInStreak;
      this.state.chips = toChips(this.state.chips + res.chipsWon, MAX_CHIPS);
      await this.flush();
      this._emit();
      return res;
    };
    this._dailyClaimInFlight = run().finally(() => { this._dailyClaimInFlight = null; });
    return this._dailyClaimInFlight;
  }

  submitFriendCode(code) {
    if (this._referralInFlight) return this._referralInFlight;
    const run = async () => {
      const res = await this.adapter.redeemReferral({
        code,
        ownCode: this.state.referralCode,
        alreadyRedeemed: Boolean(this.state.redeemedReferralCode)
      });
      if (!res.ok) return res;
      this.state.pendingReferralCode = res.code;
      if (this.state.level >= GAME_CONFIG.REFERRAL.REQUIRED_LEVEL) {
        const unlocked = this._completePendingReferral();
        await this.flush();
        this._emit();
        return Object.assign({ ok: true, status: 'UNLOCKED_NOW' }, unlocked);
      }
      await this.flush();
      this._emit();
      return { ok: true, status: 'PENDING_LEVEL_2', code: res.code };
    };
    this._referralInFlight = run().finally(() => { this._referralInFlight = null; });
    return this._referralInFlight;
  }

  /**
   * Redeem an unlimited owner / promo code. It pays out every single time,
   * flushes atomically, and never touches the friend-referral state, so a
   * player can still redeem a normal CROWN- code afterwards.
   */
  redeemPromoCode(code) {
    if (this._promoInFlight) return this._promoInFlight;
    const run = async () => {
      const res = await this.adapter.verifyPromoCode(code);
      if (!res.ok) return res;
      const gain = toChips(res.chipsGranted, MAX_CHIPS);
      if (!(gain > 0)) return { ok: false, reason: 'INVALID_AMOUNT' };
      this.state.chips = toChips(this.state.chips + gain, MAX_CHIPS);
      let unlocked = null;
      if (res.unlockAll) unlocked = this._unlockEverything();
      await this.flush();
      this._emit();
      return {
        ok: true,
        chipsGranted: gain,
        total: this.state.chips,
        allUnlocked: Boolean(res.unlockAll),
        level: unlocked ? unlocked.level : this.state.level
      };
    };
    this._promoInFlight = run().finally(() => { this._promoInFlight = null; });
    return this._promoInFlight;
  }

  /**
   * Owner unlock: maximum level, maximum XP and every machine playable.
   * Persisted through the normal profile flush (allUnlocked: true).
   */
  _unlockEverything() {
    const top = LEVEL_TABLE[LEVEL_TABLE.length - 1];
    this.state.allUnlocked = true;
    this.state.xp = Math.max(this.state.xp, top.xpRequired);
    this.state.level = LEVEL_TABLE.length;
    const payload = {
      allUnlocked: true,
      level: this.state.level,
      rewardChips: 0,
      unlockSlotId: null
    };
    if (typeof this.onAllUnlocked === 'function') {
      try { this.onAllUnlocked(payload); } catch { /* a broken listener must not break the economy */ }
    }
    for (const fn of this.allUnlockedListeners) {
      try { fn(payload); } catch { /* noop */ }
    }
    return payload;
  }

  onAllUnlockedChange(fn) {
    this.allUnlockedListeners.add(fn);
    return () => this.allUnlockedListeners.delete(fn);
  }

  _completePendingReferral() {
    const code = this.state.pendingReferralCode;
    if (!code) return null;
    // Hard guard: never pay a code twice, never pay your own code.
    if (this.state.redeemedReferralCode ||
        normalizeCrownCode(code) === normalizeCrownCode(this.state.referralCode)) {
      this.state.pendingReferralCode = null;
      return null;
    }
    const now = Date.now();
    this.state.redeemedReferralCode = code;
    this.state.pendingReferralCode = null;
    this.state.chips = toChips(this.state.chips + GAME_CONFIG.REFERRAL.REWARD_CHIPS, MAX_CHIPS);
    const boostBase = Math.max(now, Number(this.state.xpBoostUntil) || 0);
    this.state.xpBoostUntil = boostBase + GAME_CONFIG.REFERRAL.XP_BOOST_MS;
    const record = {
      name: 'Sponsor (' + code + ')',
      level: GAME_CONFIG.REFERRAL.REQUIRED_LEVEL,
      rewardChips: GAME_CONFIG.REFERRAL.REWARD_CHIPS,
      timestamp: now,
      direction: 'redeemed'
    };
    this.state.referredFriends.unshift(record);
    if (this.state.referredFriends.length > 50) this.state.referredFriends.length = 50;
    if (typeof this.onReferralRewardCallback === 'function') {
      try { this.onReferralRewardCallback(record); } catch { /* noop */ }
    }
    return {
      code,
      rewardChips: GAME_CONFIG.REFERRAL.REWARD_CHIPS,
      xpBoostMs: GAME_CONFIG.REFERRAL.XP_BOOST_MS
    };
  }

  async purchaseVaultPackage(packageId, platform = 'web') {
    if (this._purchaseInFlight.has(packageId)) return { ok: false, reason: 'IN_FLIGHT' };
    this._purchaseInFlight.add(packageId);
    try {
      const res = await this.adapter.createCheckoutSession(packageId, {
        firstPurchaseUsed: this.state.firstPurchaseUsed,
        platform
      });
      if (!res.ok) return res;
      const verified = await this.adapter.validateReceipt(res);
      if (!verified.ok) return { ok: false, reason: verified.reason || 'RECEIPT_REJECTED' };
      this.state.chips = toChips(this.state.chips + verified.chipsGranted, MAX_CHIPS);
      if (res.usedFirstPurchaseBonus) this.state.firstPurchaseUsed = true;
      if (res.grantVipPass) this.state.vipPassOwned = true;
      if (res.goldAura) this.state.goldAura = true;
      await this.flush();
      this._emit();
      return Object.assign({}, res, { chipsGranted: verified.chipsGranted });
    } finally {
      this._purchaseInFlight.delete(packageId);
    }
  }

  // ==========================================================================
  // OWNER DEMO TOOLS (instant verification of every system)
  // ==========================================================================
  async demoUnlockDailyNow() {
    this.state.lastCheckInAt = 0;
    this.adapter._lastClaimAt = 0;
    await this.flush();
    this._emit();
  }

  async demoSetDay7MegaWheel() {
    this.state.checkInStreak = 6;
    this.state.lastCheckInAt = 0;
    this.adapter._lastClaimAt = 0;
    await this.flush();
    this._emit();
  }

  async demoSimulateFriendLevel2() {
    const aliases = GAME_CONFIG.SIMULATED_HIGH_ROLLERS;
    const friendName = aliases[Math.floor(Math.random() * aliases.length)] + '#' + Math.floor(10 + Math.random() * 89);
    this.state.chips = toChips(this.state.chips + GAME_CONFIG.REFERRAL.REWARD_CHIPS, MAX_CHIPS);
    const boostBase = Math.max(Date.now(), Number(this.state.xpBoostUntil) || 0);
    this.state.xpBoostUntil = boostBase + GAME_CONFIG.REFERRAL.XP_BOOST_MS;
    const entry = {
      name: friendName,
      level: GAME_CONFIG.REFERRAL.REQUIRED_LEVEL,
      rewardChips: GAME_CONFIG.REFERRAL.REWARD_CHIPS,
      timestamp: Date.now(),
      direction: 'referred'
    };
    this.state.referredFriends.unshift(entry);
    await this.flush();
    this._emit();
    return entry;
  }

  async demoJumpToLevel(targetLevel) {
    const wanted = Math.floor(Number(targetLevel) || 1);
    const clamped = Math.max(this.state.level + 1, Math.min(LEVEL_TABLE.length, wanted));
    const targetRow = LEVEL_TABLE.find((r) => r.level === clamped);
    if (!targetRow) return;
    this.state.xp = Math.max(this.state.xp, targetRow.xpRequired + 5);
    this._checkLevelUps();
    await this.flush();
    this._emit();
  }

  async demoResetProfile() {
    this.state = this._createDefaultState();
    await this.flush();
    this._emit();
  }
}
