// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/audio.js
// AAA synthetic WebAudio engine.
//
// DESIGN RULES (enforced by scripts/test_deterministic.mjs):
//   * NO continuous noise / drone / static anywhere. Noise is only ever used
//     as a short (<130 ms) gated burst inside a percussive SFX. Nothing loops.
//   * Every voice is layered: sub punch + transient texture + harmonic body,
//     with click-free linear/exponential envelopes and a filtered tail.
//   * Master bus: musicGain / sfxGain / ambienceGain -> compressor -> master,
//     plus a generated convolution room + stereo delay (wet ~17 %) so nothing
//     sounds dry, sharp or cheap.
//   * Music: two warm lounge channels (92 BPM jazz, 110 BPM deep lounge) with
//     a bonus-mode pattern and -10 dB smart ducking under fanfares.
//   * Ambience: a single discrete casino moment every 7-15 s, quiet, panned.
// ============================================================================

const STORAGE_KEY = 'obsidian_crown_audio_v1';
const MUSIC_DEFAULT = 0.2;
const SFX_DEFAULT = 0.8;

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class CasinoAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.ambienceGain = null;
    this.compressor = null;
    this.reverb = null;
    this.reverbGain = null;
    this.delay = null;
    this.delayGain = null;
    this.musicBus = null;

    this.muted = false;
    this.unlocked = false;
    this.musicChannel = 'jazz'; // 'jazz' | 'lounge' | 'off'
    this.musicVolume = MUSIC_DEFAULT;
    this.sfxVolume = SFX_DEFAULT;

    this._noise = null;
    this._musicTimer = null;
    this._nextStepTime = 0;
    this._step = 0;
    this._bonusMode = false;
    this._bonusArchetype = null;
    this._ambienceTimer = null;
    this._duckUntil = 0;
    this._lastWinTickAt = 0;
    this._winTickIndex = 0;
    this.activeProfile = { wave: 'triangle', pitchMult: 1, filterFreq: 1400 };

    this._loadSettings();
  }

  // ---------------------------------------------------------------- settings
  _loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.musicChannel === 'jazz' || s.musicChannel === 'lounge' || s.musicChannel === 'off') {
        this.musicChannel = s.musicChannel;
      }
      if (Number.isFinite(Number(s.musicVolume))) {
        this.musicVolume = Math.max(0, Math.min(1, Number(s.musicVolume)));
      }
      if (Number.isFinite(Number(s.sfxVolume))) {
        this.sfxVolume = Math.max(0, Math.min(1, Number(s.sfxVolume)));
      }
      this.muted = s.muted === true;
    } catch { /* corrupt settings must never break sound */ }
  }

  _saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        musicChannel: this.musicChannel,
        musicVolume: this.musicVolume,
        sfxVolume: this.sfxVolume,
        muted: this.muted
      }));
    } catch { /* private mode: ignore */ }
  }

  getSettings() {
    return {
      musicChannel: this.musicChannel,
      musicVolume: this.musicVolume,
      sfxVolume: this.sfxVolume,
      muted: this.muted
    };
  }

  setMusicChannel(channel) {
    const next = ['jazz', 'lounge', 'off'].includes(channel) ? channel : 'off';
    this.musicChannel = next;
    this._saveSettings();
    this.unlock();
    this._restartMusic();
    return next;
  }

  cycleMusicChannel() {
    const order = ['jazz', 'lounge', 'off'];
    return this.setMusicChannel(order[(order.indexOf(this.musicChannel) + 1) % order.length]);
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, Number(v) || 0));
    this._applyMusicLevel(0.05);
    this._saveSettings();
    return this.musicVolume;
  }

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, Number(v) || 0));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume, this.ctx.currentTime, 0.05);
    }
    this._saveSettings();
    return this.sfxVolume;
  }

  toggleMute() {
    this.muted = !this.muted;
    this._applyMusicLevel(0.03);
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume, this.ctx.currentTime, 0.03);
    }
    if (this.ambienceGain && this.ctx) {
      this.ambienceGain.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.03);
    }
    this._saveSettings();
    return this.muted;
  }

  _applyMusicLevel(smooth = 0.25) {
    if (!this.musicGain || !this.ctx) return;
    const target = (this.muted || this.musicChannel === 'off') ? 0 : this.musicVolume * 0.55;
    this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, smooth);
  }

  // -------------------------------------------------------------- master bus
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
    } catch {
      return;
    }
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.9;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -16;
    this.compressor.knee.value = 22;
    this.compressor.ratio.value = 3.4;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.22;

    // generated room impulse: warm, short, no external file
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._makeImpulse(1.9, 2.6);
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.17;

    // soft stereo delay for width
    this.delay = ctx.createDelay(0.6);
    this.delay.delayTime.value = 0.19;
    const delayLp = ctx.createBiquadFilter();
    delayLp.type = 'lowpass';
    delayLp.frequency.value = 2200;
    this.delayGain = ctx.createGain();
    this.delayGain.gain.value = 0.11;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.22;

    this.delay.connect(delayLp);
    delayLp.connect(this.delayGain);
    delayLp.connect(feedback);
    feedback.connect(this.delay);

    this.musicGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.ambienceGain = ctx.createGain();
    this.musicGain.gain.value = 0;
    this.sfxGain.gain.value = this.muted ? 0 : this.sfxVolume;
    this.ambienceGain.gain.value = this.muted ? 0 : 0.55;

    this.musicGain.connect(this.compressor);
    this.sfxGain.connect(this.compressor);
    this.ambienceGain.connect(this.compressor);
    this.compressor.connect(this.master);
    this.master.connect(ctx.destination);

    // sends
    this.musicGain.connect(this.reverbGain);
    this.sfxGain.connect(this.reverbGain);
    this.ambienceGain.connect(this.reverbGain);
    this.reverbGain.connect(this.reverb);
    this.reverb.connect(this.master);
    this.sfxGain.connect(this.delay);

    this._noise = this._makeNoiseBuffer();
    this.unlocked = true;
    this._restartMusic();
    this._scheduleAmbience(4200);
  }

  /** Short exponential-decay stereo impulse response (no file, no noise loop). */
  _makeImpulse(seconds = 1.9, decay = 2.6) {
    const rate = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * seconds));
    const buffer = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // diffuse tail, slightly different per channel for width
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (ch === 0 ? 1 : 0.92);
      }
    }
    return buffer;
  }

  /** One 1.5 s noise buffer, only ever read in short gated bursts. */
  _makeNoiseBuffer() {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.floor(rate * 1.5), rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // ------------------------------------------------------------- voice utils
  /** Layered voice: harmonic body through a filter, optional pan, click-free. */
  _voice(opts) {
    if (!this.ctx || this.muted) return null;
    const ctx = this.ctx;
    const t0 = opts.at !== undefined ? opts.at : ctx.currentTime;
    const dur = Math.max(0.02, opts.dur || 0.2);
    const osc = ctx.createOscillator();
    osc.type = opts.type || 'sine';
    const f0 = Math.max(20, opts.freq || 440);
    const f1 = opts.freqEnd ? Math.max(20, opts.freqEnd) : f0;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) {
      if (opts.freqCurve === 'linear') osc.frequency.linearRampToValueAtTime(f1, t0 + dur);
      else osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    }
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'lowpass';
    filter.frequency.setValueAtTime(opts.filter || 6000, t0);
    if (opts.filterEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, opts.filterEnd), t0 + dur);
    }
    filter.Q.value = opts.q !== undefined ? opts.q : 0.7;

    const gain = ctx.createGain();
    const peak = Math.max(0.0001, opts.gain !== undefined ? opts.gain : 0.12);
    const atk = Math.min(dur * 0.5, opts.attack !== undefined ? opts.attack : 0.006);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + atk);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    let out = gain;
    let panner = null;
    if (opts.pan !== undefined && ctx.createStereoPanner) {
      panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
      gain.connect(panner);
      out = panner;
    }
    osc.connect(filter);
    filter.connect(gain);
    out.connect(opts.bus || this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    osc.onended = () => {
      try { osc.disconnect(); filter.disconnect(); gain.disconnect(); if (panner) panner.disconnect(); } catch { /* noop */ }
    };
    return osc;
  }

  /** Short gated noise burst — never looped, always stopped. */
  _noiseBurst(opts = {}) {
    if (!this.ctx || this.muted || !this._noise) return;
    const ctx = this.ctx;
    const t0 = opts.at !== undefined ? opts.at : ctx.currentTime;
    const dur = Math.max(0.008, Math.min(0.13, opts.dur || 0.05));
    const src = ctx.createBufferSource();
    src.buffer = this._noise;
    src.loop = false;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freq || 2600, t0);
    if (opts.freqEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(80, opts.freqEnd), t0 + dur);
    filter.Q.value = opts.q !== undefined ? opts.q : 0.9;
    const gain = ctx.createGain();
    const peak = Math.max(0.0001, opts.gain !== undefined ? opts.gain : 0.05);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.006, dur * 0.4));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let out = gain;
    if (opts.pan !== undefined && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      gain.connect(p);
      out = p;
    }
    src.connect(filter);
    filter.connect(gain);
    out.connect(opts.bus || this.sfxGain);
    const offset = Math.random() * 0.4;
    src.start(t0, offset, dur + 0.02);
    src.stop(t0 + dur + 0.01);
    src.onended = () => {
      try { src.disconnect(); filter.disconnect(); gain.disconnect(); } catch { /* noop */ }
    };
  }

  /** Sub punch: the weight under every mechanical hit. */
  _sub(t0, f0, f1, dur, gain, pan) {
    return this._voice({ at: t0, type: 'sine', freq: f0, freqEnd: f1, dur, gain, filter: 320, pan });
  }

  /** Additive metallic bell (inharmonic partials, no raw square). */
  _bell(t0, freq, dur = 0.9, gain = 0.09, pan) {
    const partials = [1, 2.01, 3.02, 4.19, 5.43];
    const amps = [1, 0.5, 0.32, 0.2, 0.12];
    for (let i = 0; i < partials.length; i++) {
      this._voice({
        at: t0, type: 'sine', freq: freq * partials[i], dur: dur * (1 - i * 0.13),
        gain: gain * amps[i], filter: 7200, attack: 0.004, pan
      });
    }
  }

  /** Crystal coin clink: 2-3 kHz inharmonic partials, 25-40 ms. */
  _coin(t0, base = 2380, gain = 0.055, pan) {
    const partials = [1, 1.47, 2.09];
    for (let i = 0; i < partials.length; i++) {
      this._voice({
        at: t0 + i * 0.004, type: 'sine', freq: base * partials[i],
        dur: 0.028 + i * 0.006, gain: gain * (1 - i * 0.28), filter: 9000, attack: 0.002, pan
      });
    }
    this._noiseBurst({ at: t0, dur: 0.012, freq: base * 1.6, q: 2.2, gain: gain * 0.5, pan });
  }

  /** Duck the music ~10 dB under fanfares, then bring it back. */
  _duck(holdSec = 1.6) {
    if (!this.musicGain || !this.ctx || this.musicChannel === 'off' || this.muted) return;
    const now = this.ctx.currentTime;
    if (now < this._duckUntil - 0.15) return;
    this._duckUntil = now + holdSec;
    const target = this.musicVolume * 0.55;
    const g = this.musicGain.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(Math.max(0.0001, target * 0.316), now, 0.07);
    g.setTargetAtTime(Math.max(0.0001, target), now + holdSec, 0.4);
  }

  setMachineProfile(slot) {
    if (!slot) return;
    if (slot.cabinetType === 'C') {
      this.activeProfile = { wave: 'triangle', pitchMult: 1.18, filterFreq: 2100 };
    } else if (slot.cabinetType === 'D') {
      this.activeProfile = { wave: 'triangle', pitchMult: 0.86 + ((slot.index % 5) * 0.045), filterFreq: 950 };
    } else if (slot.cabinetType === 'B') {
      this.activeProfile = { wave: 'sine', pitchMult: 1.07 + ((slot.index % 4) * 0.05), filterFreq: 1900 };
    } else {
      this.activeProfile = { wave: 'triangle', pitchMult: 0.96 + ((slot.index % 4) * 0.04), filterFreq: 1400 };
    }
  }

  // ------------------------------------------------------------------- music
  _restartMusic() {
    if (this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
    if (!this.ctx || this.musicChannel === 'off' || this.muted) {
      this._applyMusicLevel(0.2);
      return;
    }
    this._step = 0;
    this._nextStepTime = this.ctx.currentTime + 0.1;
    this._musicTimer = setInterval(() => this._scheduleMusic(), 90);
    this._applyMusicLevel(0.5);
  }

  _scheduleMusic() {
    if (!this.ctx || this.musicChannel === 'off' || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const jazz = this.musicChannel === 'jazz';
    const bpm = this._bonusMode ? (jazz ? 104 : 124) : (jazz ? 92 : 110);
    const stepDur = 60 / bpm / 2; // eighth notes
    const horizon = this.ctx.currentTime + 0.3;
    let guard = 0;
    while (this._nextStepTime < horizon && guard++ < 16) {
      this._playMusicStep(this._step, this._nextStepTime, stepDur);
      this._step++;
      this._nextStepTime += stepDur;
    }
  }

  _playMusicStep(step, t, dur) {
    const bar = Math.floor(step / 8) % 4;
    const inBar = step % 8;
    const jazzChords = [
      [50, 57, 60, 64, 67], // Dm9
      [43, 53, 59, 62, 65], // G13
      [48, 55, 59, 64, 67], // Cmaj9
      [45, 52, 55, 61, 64]  // A7
    ];
    const loungeRoots = [38, 41, 43, 36];
    const bus = this.musicGain;
    if (!bus) return;

    if (this.musicChannel === 'jazz') {
      const chord = jazzChords[bar];
      if (inBar === 0 || inBar === 4 || (this._bonusMode && inBar === 6)) {
        const notes = this._bonusMode ? [chord[0], chord[2], chord[3]] : [chord[1], chord[2], chord[3], chord[4]];
        for (let i = 0; i < notes.length; i++) {
          this._voice({
            at: t + i * 0.012, type: i === 0 ? 'sine' : 'triangle',
            freq: midi(notes[i]), dur: (this._bonusMode ? 0.5 : 1.5) + i * 0.08,
            gain: (this._bonusMode ? 0.05 : 0.045) / (1 + i * 0.25),
            filter: 1100, filterEnd: 700, attack: 0.03 + i * 0.006, q: 0.6, bus
          });
        }
      }
      if (inBar % 4 === 0) {
        this._voice({ at: t, type: 'sine', freq: midi(chord[0] - 12), dur: 0.34, gain: 0.085, filter: 320, attack: 0.01, bus });
      } else if (inBar === 2 || inBar === 6) {
        this._voice({ at: t, type: 'sine', freq: midi(chord[0] - 5), dur: 0.22, gain: 0.05, filter: 300, attack: 0.012, bus });
      }
      if (inBar === 2 || inBar === 6) {
        this._noiseBurst({ at: t, dur: 0.016, freq: 3400, q: 1.2, gain: 0.018, bus });
      }
      if (this._bonusMode && (inBar === 3 || inBar === 7)) {
        this._voice({ at: t, type: 'triangle', freq: midi(chord[2] + 12), dur: 0.16, gain: 0.028, filter: 2400, bus });
      }
    } else {
      const root = loungeRoots[bar];
      if (inBar % 2 === 0) {
        this._voice({
          at: t, type: 'sine', freq: midi(root - 12), dur: this._bonusMode ? 0.2 : 0.34,
          gain: this._bonusMode ? 0.1 : 0.075, filter: 280, attack: 0.008, bus
        });
      }
      if (inBar === 0) {
        const pad = [root + 12, root + 19, root + 24, root + 31];
        for (let i = 0; i < pad.length; i++) {
          this._voice({
            at: t + i * 0.02, type: 'triangle', freq: midi(pad[i]), dur: 2.1,
            gain: 0.022 / (1 + i * 0.3), filter: 900, filterEnd: 600, attack: 0.35, q: 0.5, bus
          });
        }
      }
      if (inBar === 4) {
        this._noiseBurst({ at: t, dur: 0.018, freq: 2800, q: 1.4, gain: 0.014, bus });
      }
    }
  }

  setBonusMusicMode(active, archetypeKey = 'lockdown_sawblade') {
    const next = Boolean(active);
    if (next === this._bonusMode && archetypeKey === this._bonusArchetype) return;
    this._bonusMode = next;
    this._bonusArchetype = archetypeKey;
    this._restartMusic();
  }

  // ---------------------------------------------------------------- ambience
  /** One discrete, quiet, panned casino moment every 7-15 s. Nothing loops. */
  _scheduleAmbience(delayMs) {
    if (this._ambienceTimer) clearTimeout(this._ambienceTimer);
    const wait = delayMs !== undefined ? delayMs : 7000 + Math.random() * 8000;
    this._ambienceTimer = setTimeout(() => {
      this._ambienceTimer = null;
      if (this.ctx && this.ctx.state === 'running' && !this.muted) {
        const pan = Math.random() < 0.5 ? -0.55 : 0.55;
        if (Math.random() < 0.55) {
          const base = midi(84 + Math.floor(Math.random() * 5));
          const t = this.ctx.currentTime;
          this._voice({ at: t, type: 'sine', freq: base, dur: 0.5, gain: 0.028, filter: 4200, attack: 0.004, pan, bus: this.ambienceGain });
          this._voice({ at: t + 0.16, type: 'sine', freq: base * 1.25, dur: 0.42, gain: 0.022, filter: 4200, attack: 0.004, pan, bus: this.ambienceGain });
          this._voice({ at: t + 0.32, type: 'sine', freq: base * 1.5, dur: 0.36, gain: 0.016, filter: 4200, attack: 0.004, pan, bus: this.ambienceGain });
        } else {
          this._coin(this.ctx.currentTime + 0.01, 2100, 0.02, pan);
        }
      }
      this._scheduleAmbience();
    }, wait);
  }

  // ==========================================================================
  // CORE MECHANICS
  // ==========================================================================
  playButtonClick(variant = 'gold') {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const heavy = variant === 'heavy';
    const soft = variant === 'switch';
    const pitch = heavy ? 0.82 : soft ? 1.16 : 1;
    this._noiseBurst({ at: now, dur: 0.014, freq: 2600 * pitch, q: 1.6, gain: heavy ? 0.075 : 0.05 });
    this._sub(now, 150 * pitch, 58, 0.075, heavy ? 0.16 : 0.1);
    this._voice({ at: now, type: 'triangle', freq: 520 * pitch, freqEnd: 760 * pitch, dur: 0.05, gain: 0.045, filter: 3600, attack: 0.002 });
  }

  /** Mechanical spin kick + a short airy reel spin-up. */
  playSpinStart() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.03, freq: 1500, q: 0.9, gain: 0.07 });
    this._sub(now, 165, 62, 0.09, 0.16);
    this._voice({ at: now + 0.02, type: 'triangle', freq: 240, freqEnd: 520, dur: 0.22, gain: 0.035, filter: 2400, attack: 0.02 });
    this._noiseBurst({ at: now + 0.03, dur: 0.12, freq: 2400, freqEnd: 900, q: 0.6, gain: 0.03 });
  }

  /** Rising gold gong for each scatter on the same spin (C5 -> E5 -> G5). */
  playScatterGong(count = 1) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const ladder = [72, 76, 79, 84];
    const n = Math.max(1, Math.min(4, count));
    for (let i = 0; i < n; i++) {
      this._bell(now + i * 0.09, midi(ladder[i]), 1.1 - i * 0.1, 0.07, -0.25 + i * 0.17);
    }
    this._voice({ at: now, type: 'sine', freq: midi(60), dur: 0.5, gain: 0.05, filter: 900, attack: 0.01 });
  }

  playLeverPull() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.034;
      this._noiseBurst({ at: t, dur: 0.012, freq: 2100 + i * 180, q: 1.8, gain: 0.05 - i * 0.004 });
      this._sub(t, 170 + i * 12, 90, 0.03, 0.05);
    }
    this._noiseBurst({ at: now, dur: 0.12, freq: 900, freqEnd: 300, q: 0.7, gain: 0.035 });
    this._sub(now + 0.22, 220, 60, 0.16, 0.11);
  }

  playReelStop(reelIndex = 0, hasScatter = false, isBlackLabel = false) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const lift = 1 + Math.min(5, reelIndex) * 0.035;
    // heavy mechanical THUNK: 140 Hz -> 45 Hz in ~65 ms
    this._sub(now, 140 * lift, 45, 0.065, 0.24);
    this._voice({ at: now, type: 'triangle', freq: 120 * lift, freqEnd: 52, dur: 0.075, gain: 0.09, filter: 900, attack: 0.001 });
    this._noiseBurst({ at: now, dur: 0.028, freq: 1700 * lift, q: 0.9, gain: isBlackLabel ? 0.09 : 0.06 });
    this._noiseBurst({ at: now + 0.006, dur: 0.05, freq: 480, q: 0.6, gain: 0.035 });
    if (hasScatter) this._bell(now + 0.01, midi(84 + reelIndex), 0.7, 0.05);
  }

  playSlamStop() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._sub(now, 190, 40, 0.12, 0.3);
    this._noiseBurst({ at: now, dur: 0.07, freq: 1400, freqEnd: 400, q: 0.7, gain: 0.12 });
    this._bell(now + 0.03, midi(64), 0.6, 0.05);
  }

  playNearMissPulse(intensity = 1, isBlackLabel = false) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const k = Math.max(0.4, Math.min(1.6, intensity));
    this._sub(now, 82 * k, 44, 0.16, 0.2 * k);
    this._sub(now + 0.17, 74 * k, 40, 0.14, 0.14 * k);
    this._noiseBurst({ at: now + 0.02, dur: 0.09, freq: 3600, q: 1.6, gain: 0.03 });
    this._voice({ at: now + 0.05, type: 'sine', freq: midi(88), dur: 0.3, gain: 0.02, filter: 5200, pan: 0.2 * k });
  }

  playWinTick(pitchRatio = 0.5) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWinTickAt < 0.022) return;
    this._lastWinTickAt = now;
    this._winTickIndex = (this._winTickIndex + 1) % 24;
    const base = midi(86 + this._winTickIndex * 0.5) * (0.98 + pitchRatio * 0.04);
    this._coin(now, base, 0.045, this._winTickIndex % 2 === 0 ? -0.18 : 0.18);
  }

  playCoinClink() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    this._coin(this.ctx.currentTime, midi(88 + Math.floor(Math.random() * 6)), 0.04, Math.random() * 1.2 - 0.6);
  }

  playCoinFountain(count = 10, spread = 1.8) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < count; i++) {
      this._coin(now + Math.random() * spread, midi(84 + Math.floor(Math.random() * 12)), 0.03, Math.random() * 1.4 - 0.7);
    }
  }

  // ==========================================================================
  // ARCHETYPE: LOCKDOWN & SAWBLADE
  // ==========================================================================
  playLockdownSlam() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.09, freq: 900, freqEnd: 260, q: 0.6, gain: 0.14 });
    this._sub(now, 120, 38, 0.11, 0.24);
    this._bell(now + 0.02, midi(55), 0.5, 0.05);
  }

  playSawbladeSlice() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.11, freq: 6200, freqEnd: 2200, q: 2.4, gain: 0.11 });
    this._voice({ at: now, type: 'sine', freq: midi(96), freqEnd: midi(89), dur: 0.22, gain: 0.05, filter: 8000, attack: 0.002 });
    this._voice({ at: now + 0.01, type: 'sine', freq: midi(103), dur: 0.16, gain: 0.03, filter: 9000, attack: 0.002, pan: 0.35 });
    this._sub(now, 90, 48, 0.09, 0.08);
  }

  playSparkSnap() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.02, freq: 5200, q: 3.5, gain: 0.09 });
    this._voice({ at: now, type: 'sine', freq: 3400, freqEnd: 1400, dur: 0.05, gain: 0.045, filter: 9000, attack: 0.001 });
  }

  playPadlockShatter() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.05, freq: 3000, freqEnd: 900, q: 1.4, gain: 0.12 });
    this._bell(now, midi(86), 0.8, 0.07);
    this._bell(now + 0.03, midi(93), 0.55, 0.05);
    for (let i = 0; i < 5; i++) {
      this._noiseBurst({ at: now + 0.05 + Math.random() * 0.3, dur: 0.03, freq: 2200 + Math.random() * 1800, q: 2.2, gain: 0.028 });
    }
  }

  // ==========================================================================
  // ARCHETYPE: EXCAVATION & COLLECTOR
  // ==========================================================================
  playFuseSizzle(duration = 0.34) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: Math.min(0.12, duration), freq: 5200, freqEnd: 1800, q: 1.1, gain: 0.045 });
  }

  playDetonatorExplosion() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.045, freq: 5200, freqEnd: 2400, q: 1.2, gain: 0.05 });
    const t = now + 0.045;
    this._sub(t, 110, 26, 0.34, 0.36);
    this._noiseBurst({ at: t, dur: 0.11, freq: 700, freqEnd: 180, q: 0.5, gain: 0.16 });
    this._voice({ at: t, type: 'triangle', freq: 80, freqEnd: 32, dur: 0.3, gain: 0.11, filter: 420, attack: 0.002 });
    this._bell(t + 0.02, midi(45), 0.6, 0.04);
  }

  playSonarPing() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._voice({ at: now, type: 'sine', freq: 1180, freqEnd: 900, dur: 0.42, gain: 0.06, filter: 5000, attack: 0.003 });
    this._voice({ at: now + 0.02, type: 'sine', freq: 2360, freqEnd: 1800, dur: 0.24, gain: 0.022, filter: 6000, attack: 0.003 });
  }

  playLaserZap(multVal = 2) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const f = 900 + Math.min(500, (multVal || 2) * 40);
    this._voice({ at: now, type: 'triangle', freq: f * 2.2, freqEnd: f, dur: 0.11, gain: 0.07, filter: 7000, attack: 0.002 });
    this._noiseBurst({ at: now, dur: 0.03, freq: 4200, q: 2.6, gain: 0.035 });
  }

  playFishingCastAndReel(fishIndex = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.06, freq: 1200, freqEnd: 500, q: 0.8, gain: 0.05 });
    this.playWaterSplash();
    for (let i = 0; i < 4; i++) {
      this._noiseBurst({ at: now + 0.08 + i * 0.05, dur: 0.012, freq: 2600, q: 2.4, gain: 0.03 });
    }
  }

  playWaterSplash() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.09, freq: 1600, freqEnd: 500, q: 0.7, gain: 0.07 });
    this._voice({ at: now, type: 'sine', freq: 420, freqEnd: 180, dur: 0.12, gain: 0.045, filter: 1200, attack: 0.004 });
  }

  // ==========================================================================
  // ARCHETYPE: PISTON NUDGE & DUEL
  // ==========================================================================
  playPistonPuff() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.07, freq: 900, freqEnd: 380, q: 0.6, gain: 0.06 });
  }

  playPistonNudge(step = 1) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const k = Math.max(1, Math.min(4, step));
    this.playPistonPuff();
    for (let i = 0; i < k; i++) {
      const t = now + 0.03 + i * 0.085;
      this._sub(t, 130 + i * 10, 44, 0.1, 0.2);
      this._noiseBurst({ at: t, dur: 0.03, freq: 1400, q: 1.1, gain: 0.07 });
      this._voice({ at: t, type: 'triangle', freq: 180, freqEnd: 70, dur: 0.09, gain: 0.06, filter: 700, attack: 0.001 });
    }
  }

  playRevolverCock() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.014, freq: 2800, q: 2.4, gain: 0.07 });
    this._noiseBurst({ at: now + 0.055, dur: 0.012, freq: 3400, q: 2.8, gain: 0.05 });
    this._sub(now, 160, 90, 0.04, 0.06);
  }

  playDuelGunshot() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playRevolverCock();
    const t = now + 0.09;
    this._noiseBurst({ at: t, dur: 0.07, freq: 2200, freqEnd: 380, q: 0.5, gain: 0.22 });
    this._sub(t, 150, 34, 0.24, 0.28);
    this._voice({ at: t + 0.02, type: 'sine', freq: midi(98), freqEnd: midi(91), dur: 0.4, gain: 0.03, filter: 7000, attack: 0.002, pan: 0.4 });
  }

  // ==========================================================================
  // ARCHETYPE: SKY-DROP TUMBLE & LIGHTNING
  // ==========================================================================
  playSkyDropLand(colIndex = 0, isStone = false) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (isStone) {
      this._sub(now, 110, 52, 0.07, 0.12);
      this._noiseBurst({ at: now, dur: 0.03, freq: 700, q: 0.8, gain: 0.05 });
    } else {
      this._bell(now, midi(88 + (colIndex % 6) * 2), 0.28, 0.035, (colIndex % 2 ? 0.25 : -0.25));
    }
  }

  playCascadeHit(stepIndex = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const n = Math.min(6, stepIndex);
    this._bell(now, midi(84 + n * 3), 0.42, 0.045, n % 2 ? 0.22 : -0.22);
    this._noiseBurst({ at: now, dur: 0.02, freq: 5200, q: 2.2, gain: 0.03 });
  }

  playClusterShatter(wave = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      this._noiseBurst({ at: now + i * 0.035, dur: 0.05, freq: 6200 - i * 900, freqEnd: 2400, q: 1.8, gain: 0.06 });
      this._bell(now + i * 0.03, midi(92 + wave * 2 + i * 2), 0.3, 0.03);
    }
    this._sub(now, 130, 60, 0.1, 0.1);
  }

  playOrbZap(multVal = 2) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playThunder();
    this._voice({ at: now + 0.02, type: 'sine', freq: midi(84 + Math.min(12, multVal) * 0.6), dur: 0.28, gain: 0.05, filter: 8000, attack: 0.002 });
  }

  playThunder() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.03, freq: 6800, freqEnd: 3200, q: 2.6, gain: 0.08 });
    this._noiseBurst({ at: now + 0.02, dur: 0.12, freq: 420, freqEnd: 120, q: 0.5, gain: 0.14 });
    this._sub(now + 0.02, 90, 28, 0.4, 0.22);
  }

  // ==========================================================================
  // ARCHETYPE: BOOK, COLLECTOR & SHIFTING
  // ==========================================================================
  playBookPageFlip(step = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      this._noiseBurst({ at: now + i * 0.028, dur: 0.045, freq: 2600 + i * 500, q: 0.9, gain: 0.035 - i * 0.006, pan: -0.3 + i * 0.3 });
    }
    this._voice({ at: now, type: 'sine', freq: midi(72), dur: 0.22, gain: 0.03, filter: 2600, attack: 0.01 });
  }

  playGoldenReelExpand(colIndex = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const base = midi(72 + (colIndex % 5) * 2);
    for (let i = 0; i < 6; i++) {
      this._voice({
        at: now + i * 0.032, type: 'sine', freq: base * Math.pow(2, i / 12),
        dur: 0.5, gain: 0.032 / (1 + i * 0.15), filter: 5200, attack: 0.004, pan: -0.3 + i * 0.12
      });
    }
  }

  playHarpGliss() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 8; i++) {
      this._voice({ at: now + i * 0.035, type: 'sine', freq: midi(74 + i * 2), dur: 0.4, gain: 0.03, filter: 5600, attack: 0.003, pan: -0.4 + i * 0.1 });
    }
  }

  playReelShift() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      this._noiseBurst({ at: now + i * 0.03, dur: 0.014, freq: 3200, q: 3.2, gain: 0.06 });
    }
    this._voice({ at: now, type: 'triangle', freq: 300, freqEnd: 620, dur: 0.09, gain: 0.05, filter: 3000, attack: 0.002 });
  }

  // ==========================================================================
  // ARCHETYPE: STEPPER, ROYAL WHEEL & ARCTIC
  // ==========================================================================
  playDrumClack(index = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.016, freq: 1800 + index * 220, q: 1.8, gain: 0.07 });
    this._sub(now, 160, 70, 0.05, 0.1);
  }

  playBell777() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._bell(now, midi(88), 1.1, 0.08);
    this._bell(now + 0.06, midi(95), 0.8, 0.05);
    this._bell(now + 0.12, midi(100), 0.6, 0.035);
  }

  playWheelPinTick(speed = 1) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._noiseBurst({ at: now, dur: 0.01, freq: 2600, q: 3.4, gain: 0.045 * Math.max(0.3, Math.min(1, speed)) });
    this._voice({ at: now, type: 'sine', freq: 720, dur: 0.05, gain: 0.025, filter: 4200, attack: 0.001 });
  }

  playWheelTick() {
    this.playWheelPinTick(1);
  }

  playIceBells() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [88, 92, 95, 100];
    for (let i = 0; i < notes.length; i++) {
      this._bell(now + i * 0.07, midi(notes[i]), 0.9, 0.035, -0.3 + i * 0.2);
    }
  }

  playVaultLock() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._sub(now, 120, 40, 0.14, 0.26);
    this._noiseBurst({ at: now, dur: 0.06, freq: 1200, freqEnd: 300, q: 0.6, gain: 0.1 });
    this._bell(now + 0.05, midi(76), 0.9, 0.06);
  }

  playStickyLock() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._bell(now, midi(91), 0.5, 0.05);
    this._noiseBurst({ at: now, dur: 0.02, freq: 4200, q: 2.6, gain: 0.04 });
  }

  // ==========================================================================
  // FANFARES
  // ==========================================================================
  playWinFanfare(tier = 'WIN') {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const t = String(tier || 'WIN').toUpperCase();
    const stack = (notes, start, gap, dur, gain, type) => {
      for (let i = 0; i < notes.length; i++) {
        this._voice({
          at: start + i * gap, type: type || 'triangle', freq: midi(notes[i]),
          dur, gain: gain / (1 + i * 0.12), filter: 3600, attack: 0.012
        });
        this._voice({
          at: start + i * gap, type: 'sine', freq: midi(notes[i] - 12),
          dur: dur * 0.9, gain: gain * 0.5, filter: 900, attack: 0.01
        });
      }
    };

    if (t === 'WIN') {
      stack([72, 76, 79], now, 0.06, 0.5, 0.07);
      this.playCoinFountain(4, 0.5);
      return;
    }
    this._duck(t === 'BIG' ? 1.5 : 2.4);
    if (t === 'BIG') {
      stack([67, 72, 76, 79], now, 0.075, 0.7, 0.09);
      this._bell(now, midi(84), 1.0, 0.05);
      this.playCoinFountain(10, 1.8);
      return;
    }
    // MEGA / EPIC / GRAND
    this._sub(now, 130, 30, 0.5, 0.3);
    this._noiseBurst({ at: now, dur: 0.1, freq: 900, freqEnd: 200, q: 0.5, gain: 0.1 });
    const notes = t === 'GRAND' ? [60, 64, 67, 72, 76, 79, 84] : [62, 67, 71, 74, 79];
    stack(notes, now + 0.05, 0.07, 1.2, 0.085);
    this._bell(now + 0.1, midi(88), 1.6, 0.07);
    this._bell(now + 0.22, midi(95), 1.2, 0.045);
    this.playCoinFountain(t === 'GRAND' ? 22 : 14, 2.4);
  }

  playBonusIntro() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._duck(1.8);
    this._sub(now, 110, 40, 0.35, 0.24);
    for (let i = 0; i < 5; i++) {
      this._voice({ at: now + i * 0.05, type: 'triangle', freq: midi(60 + i * 4), dur: 0.5, gain: 0.06, filter: 3200, attack: 0.006 });
    }
    this._bell(now + 0.28, midi(84), 1.2, 0.06);
    this.setBonusMusicMode(true);
  }

  playBonusOutro() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._duck(2.0);
    const notes = [79, 76, 72, 67];
    for (let i = 0; i < notes.length; i++) {
      this._voice({ at: now + i * 0.09, type: 'triangle', freq: midi(notes[i]), dur: 0.8, gain: 0.06, filter: 3000, attack: 0.01 });
    }
    this._bell(now + 0.3, midi(72), 1.4, 0.05);
    this.playCoinFountain(8, 1.4);
    this.setBonusMusicMode(false);
  }

  playFractureSplit() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSparkSnap();
    this._noiseBurst({ at: now + 0.01, dur: 0.05, freq: 2600, freqEnd: 1100, q: 1.4, gain: 0.05 });
    this._bell(now + 0.02, midi(88), 0.4, 0.03);
  }
}
