// ============================================================================
// OBSIDIAN CROWN VR CASINO - js/audio.js
// AAA synthetic WebAudio engine: 2-operator FM synthesis, WaveShaper warmth,
// BiquadFilter shaping, DynamicsCompressor + Convolver room, zero external media.
//
// DESIGN INVARIANTS:
//   * Pure OscillatorNode ('sine' / 'triangle') & 2-operator FM synthesis only.
//   * Every voice is layered with click-free envelopes and filtered tails.
//   * Master bus: musicGain / sfxGain / ambienceGain -> compressor -> master,
//     plus a generated convolution room + stereo delay (wet ~17 %).
//   * Music: dual Vegas channels (96 BPM Velvet Jazz, 114 BPM Deep VIP Lounge)
//     with adaptive bonus transposition and -10 dB ducking under fanfares.
//   * 20 bespoke machine acoustic profiles (MACHINE_PROFILES) wired into core SFX.
// ============================================================================

const STORAGE_KEY = 'obsidian_crown_audio_v1';
const MUSIC_DEFAULT = 0.5;
const SFX_DEFAULT = 0.8;

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export const MACHINE_PROFILES = Object.freeze({
  'cellblock-99-lockdown': Object.freeze({
    id: 'cellblock-99-lockdown',
    rootMidi: 48,
    scale: Object.freeze([0, 3, 5, 6, 7, 10]),
    timbre: 'prison_iron',
    reelBaseHz: 112,
    reelDrop: 0.36,
    clickHz: 2900,
    fmRatio: 2.73,
    fmIndex: 190,
    filterFreq: 2400,
    drive: true
  }),
  'blast-shaft-666': Object.freeze({
    id: 'blast-shaft-666',
    rootMidi: 50,
    scale: Object.freeze([0, 1, 5, 7, 8, 10]),
    timbre: 'mine_anvil',
    reelBaseHz: 96,
    reelDrop: 0.32,
    clickHz: 2150,
    fmRatio: 3.14,
    fmIndex: 220,
    filterFreq: 1900,
    drive: true
  }),
  'codex-sun-king': Object.freeze({
    id: 'codex-sun-king',
    rootMidi: 50,
    scale: Object.freeze([0, 1, 4, 5, 7, 8, 10]),
    timbre: 'egypt_temple',
    reelBaseHz: 132,
    reelDrop: 0.52,
    clickHz: 1650,
    fmRatio: 1.5,
    fmIndex: 75,
    filterFreq: 3100,
    drive: false
  }),
  'aether-spire': Object.freeze({
    id: 'aether-spire',
    rootMidi: 55,
    scale: Object.freeze([0, 2, 4, 6, 7, 9, 11]),
    timbre: 'sky_crystal',
    reelBaseHz: 245,
    reelDrop: 0.78,
    clickHz: 4400,
    fmRatio: 3.0,
    fmIndex: 110,
    filterFreq: 6200,
    drive: false
  }),
  'iron-spur-no-mercy': Object.freeze({
    id: 'iron-spur-no-mercy',
    rootMidi: 45,
    scale: Object.freeze([0, 2, 3, 7, 8, 10]),
    timbre: 'western_spur',
    reelBaseHz: 124,
    reelDrop: 0.42,
    clickHz: 3300,
    fmRatio: 2.5,
    fmIndex: 160,
    filterFreq: 2800,
    drive: true
  }),
  'anarchy-alley': Object.freeze({
    id: 'anarchy-alley',
    rootMidi: 51,
    scale: Object.freeze([0, 3, 5, 7, 10]),
    timbre: 'street_boom',
    reelBaseHz: 104,
    reelDrop: 0.34,
    clickHz: 3800,
    fmRatio: 2.0,
    fmIndex: 240,
    filterFreq: 3400,
    drive: true
  }),
  'velvet-patisserie': Object.freeze({
    id: 'velvet-patisserie',
    rootMidi: 54,
    scale: Object.freeze([0, 2, 4, 7, 9]),
    timbre: 'candy_marimba',
    reelBaseHz: 280,
    reelDrop: 0.85,
    clickHz: 3600,
    fmRatio: 4.0,
    fmIndex: 55,
    filterFreq: 5400,
    drive: false
  }),
  'chroma-flux': Object.freeze({
    id: 'chroma-flux',
    rootMidi: 53,
    scale: Object.freeze([0, 2, 4, 7, 9, 11]),
    timbre: 'synth_prism',
    reelBaseHz: 185,
    reelDrop: 0.48,
    clickHz: 4100,
    fmRatio: 2.0,
    fmIndex: 145,
    filterFreq: 4800,
    drive: false
  }),
  'fjord-trawler': Object.freeze({
    id: 'fjord-trawler',
    rootMidi: 52,
    scale: Object.freeze([0, 2, 3, 5, 7, 9, 10]),
    timbre: 'nordic_sea',
    reelBaseHz: 138,
    reelDrop: 0.56,
    clickHz: 2100,
    fmRatio: 1.5,
    fmIndex: 65,
    filterFreq: 2700,
    drive: false
  }),
  'jade-ziggurat': Object.freeze({
    id: 'jade-ziggurat',
    rootMidi: 53,
    scale: Object.freeze([0, 2, 5, 7, 10]),
    timbre: 'jade_stone',
    reelBaseHz: 168,
    reelDrop: 0.62,
    clickHz: 2450,
    fmRatio: 2.42,
    fmIndex: 90,
    filterFreq: 3200,
    drive: false
  }),
  'frostfang-ridge': Object.freeze({
    id: 'frostfang-ridge',
    rootMidi: 56,
    scale: Object.freeze([0, 2, 3, 7, 8, 11]),
    timbre: 'arctic_ice',
    reelBaseHz: 220,
    reelDrop: 0.72,
    clickHz: 5100,
    fmRatio: 3.51,
    fmIndex: 130,
    filterFreq: 6800,
    drive: false
  }),
  'red-mesa-stampede': Object.freeze({
    id: 'red-mesa-stampede',
    rootMidi: 43,
    scale: Object.freeze([0, 2, 4, 7, 9, 10]),
    timbre: 'canyon_tom',
    reelBaseHz: 92,
    reelDrop: 0.44,
    clickHz: 1750,
    fmRatio: 1.33,
    fmIndex: 80,
    filterFreq: 2200,
    drive: false
  }),
  'ruby-777-heritage': Object.freeze({
    id: 'ruby-777-heritage',
    rootMidi: 58,
    scale: Object.freeze([0, 4, 7, 9, 12]),
    timbre: 'vintage_stepper',
    reelBaseHz: 196,
    reelDrop: 0.58,
    clickHz: 3100,
    fmRatio: 2.76,
    fmIndex: 120,
    filterFreq: 4500,
    drive: false
  }),
  'sovereign-fortune-wheel': Object.freeze({
    id: 'sovereign-fortune-wheel',
    rootMidi: 57,
    scale: Object.freeze([0, 2, 4, 6, 7, 9, 11]),
    timbre: 'royal_wheel',
    reelBaseHz: 156,
    reelDrop: 0.54,
    clickHz: 2950,
    fmRatio: 2.0,
    fmIndex: 95,
    filterFreq: 4200,
    drive: false
  }),
  'neon-syndicate': Object.freeze({
    id: 'neon-syndicate',
    rootMidi: 49,
    scale: Object.freeze([0, 3, 5, 7, 10, 11]),
    timbre: 'cyber_fm',
    reelBaseHz: 146,
    reelDrop: 0.38,
    clickHz: 4600,
    fmRatio: 1.41,
    fmIndex: 260,
    filterFreq: 5200,
    drive: true
  }),
  'ward-13-blackout': Object.freeze({
    id: 'ward-13-blackout',
    rootMidi: 47,
    scale: Object.freeze([0, 1, 3, 6, 7, 9]),
    timbre: 'voltage_arc',
    reelBaseHz: 118,
    reelDrop: 0.35,
    clickHz: 5400,
    fmRatio: 3.33,
    fmIndex: 210,
    filterFreq: 5600,
    drive: true
  }),
  'depth-charge': Object.freeze({
    id: 'depth-charge',
    rootMidi: 46,
    scale: Object.freeze([0, 2, 3, 7, 8]),
    timbre: 'sub_hull',
    reelBaseHz: 86,
    reelDrop: 0.40,
    clickHz: 1480,
    fmRatio: 2.12,
    fmIndex: 150,
    filterFreq: 1850,
    drive: true
  }),
  'wasteland-hoarder': Object.freeze({
    id: 'wasteland-hoarder',
    rootMidi: 44,
    scale: Object.freeze([0, 3, 5, 6, 10]),
    timbre: 'scrap_saw',
    reelBaseHz: 108,
    reelDrop: 0.33,
    clickHz: 3550,
    fmRatio: 2.89,
    fmIndex: 250,
    filterFreq: 3100,
    drive: true
  }),
  'dustwood-gallows': Object.freeze({
    id: 'dustwood-gallows',
    rootMidi: 40,
    scale: Object.freeze([0, 2, 3, 7, 8, 11]),
    timbre: 'gallows_bell',
    reelBaseHz: 82,
    reelDrop: 0.38,
    clickHz: 1950,
    fmRatio: 2.36,
    fmIndex: 175,
    filterFreq: 2300,
    drive: true
  }),
  'obsidian-crown-penthouse': Object.freeze({
    id: 'obsidian-crown-penthouse',
    rootMidi: 60,
    scale: Object.freeze([0, 2, 4, 7, 9, 11, 14]),
    timbre: 'imperial_crown',
    reelBaseHz: 174,
    reelDrop: 0.60,
    clickHz: 3900,
    fmRatio: 3.0,
    fmIndex: 85,
    filterFreq: 5800,
    drive: false
  })
});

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

    this._warmCurve = null;
    this._musicTimer = null;
    this._nextStepTime = 0;
    this._step = 0;
    this._bonusMode = false;
    this._bonusArchetype = null;
    this._ambienceTimer = null;
    this._duckUntil = 0;
    this._lastWinTickAt = 0;
    this._winTickIndex = 0;
    this._notesScheduled = 0;
    this.activeProfile = MACHINE_PROFILES['obsidian-crown-penthouse'];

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
        const vol = Math.max(0, Math.min(1, Number(s.musicVolume)));
        if (s.schema !== 2 && (Math.abs(vol - 0.22) < 0.03 || Math.abs(vol - 0.2) < 0.03)) {
          this.musicVolume = MUSIC_DEFAULT;
        } else {
          this.musicVolume = vol;
        }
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
        schema: 2,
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
    const target = (this.muted || this.musicChannel === 'off') ? 0 : this.musicVolume;
    this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, smooth);
  }

  // -------------------------------------------------------------- master bus
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().then(() => {
          this._applyMusicLevel(0.04);
          this._restartMusic();
        }).catch(() => {});
      }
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

    this._warmCurve = this._makeWarmCurve(2.6);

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
    this.reverb.buffer = this._makeImpulse(1.6);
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
    this.musicGain.gain.value = (this.muted || this.musicChannel === 'off') ? 0 : this.musicVolume;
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

    this._notesScheduled = 0;
    ctx.onstatechange = () => {
      if (ctx.state === 'running' && this.musicChannel !== 'off' && !this.muted) {
        this._applyMusicLevel(0.04);
        this._restartMusic();
      }
    };
    this.unlocked = true;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        this._applyMusicLevel(0.04);
        this._restartMusic();
      }).catch(() => {});
    }

    this._restartMusic();
    this._scheduleAmbience(4200);
  }

  /** Precomputed warm soft-clipping transfer curve for WaveShaperNode. */
  _makeWarmCurve(drive = 2.6) {
    const n = 1024;
    const curve = new Float32Array(n);
    const norm = Math.tanh(drive);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * drive) / norm;
    }
    return curve;
  }

  /** Short exponential-decay stereo impulse response (no external file). */
  _makeImpulse(seconds = 1.6) {
    const rate = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(rate * seconds));
    const buffer = this.ctx.createBuffer(2, len, rate);
    const partials = [110, 165, 220, 330, 440, 660];
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      const detune = ch === 0 ? 1 : 1.006;
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        let v = 0;
        for (let p = 0; p < partials.length; p++) {
          v += Math.sin(2 * Math.PI * partials[p] * detune * t) * Math.exp(-t * (3.4 + p * 0.9)) * (0.5 / (p + 1));
        }
        data[i] = v * Math.min(1, t * 24) * 0.5;
      }
    }
    return buffer;
  }

  // ------------------------------------------------------------- voice utils
  /** Layered voice: harmonic body through a filter, optional pan, click-free. */
  _voice(opts) {
    if (!this.ctx || this.muted) return null;
    const ctx = this.ctx;
    const t0 = Math.max(ctx.currentTime, opts.at !== undefined ? opts.at : ctx.currentTime);
    const dur = Math.max(0.02, opts.dur || 0.2);
    const osc = ctx.createOscillator();
    osc.type = opts.type === 'triangle' ? 'triangle' : 'sine';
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

    let ws = null;
    if (opts.shaper && this._warmCurve) {
      ws = ctx.createWaveShaper();
      ws.curve = this._warmCurve;
      ws.oversample = '2x';
      osc.connect(ws);
      ws.connect(filter);
    } else {
      osc.connect(filter);
    }
    filter.connect(gain);
    out.connect(opts.bus || this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
    this._notesScheduled = (this._notesScheduled || 0) + 1;
    osc.onended = () => {
      try {
        osc.disconnect();
        if (ws) ws.disconnect();
        filter.disconnect();
        gain.disconnect();
        if (panner) panner.disconnect();
      } catch { /* noop */ }
    };
    return osc;
  }

  /**
   * 2-operator FM voice using pure 'sine' / 'triangle' oscillators + optional WaveShaper warmth.
   */
  _fmVoice(opts = {}) {
    if (!this.ctx || this.muted) return null;
    const ctx = this.ctx;
    const t0 = Math.max(ctx.currentTime, opts.at !== undefined ? opts.at : ctx.currentTime);
    const dur = Math.max(0.02, opts.dur || 0.25);

    const f0 = Math.max(20, opts.freq || 440);
    const f1 = opts.freqEnd ? Math.max(20, opts.freqEnd) : f0;
    const ratio = Math.max(0.25, opts.modRatio !== undefined ? opts.modRatio : 1.0);
    const modIdx = Math.max(0.01, opts.modIndex !== undefined ? opts.modIndex : 40);
    const modEnd = opts.modEnd !== undefined ? Math.max(0.01, opts.modEnd) : null;

    const carrier = ctx.createOscillator();
    carrier.type = opts.carrierType === 'triangle' ? 'triangle' : 'sine';
    carrier.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) {
      carrier.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    }

    const modOsc = ctx.createOscillator();
    modOsc.type = opts.modType === 'triangle' ? 'triangle' : 'sine';
    modOsc.frequency.setValueAtTime(f0 * ratio, t0);
    if (f1 !== f0) {
      modOsc.frequency.exponentialRampToValueAtTime(f1 * ratio, t0 + dur);
    }

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(modIdx, t0);
    if (modEnd !== null && modEnd !== modIdx) {
      modGain.gain.exponentialRampToValueAtTime(modEnd, t0 + dur);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'lowpass';
    filter.frequency.setValueAtTime(opts.filter || 3200, t0);
    if (opts.filterEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, opts.filterEnd), t0 + dur);
    }
    filter.Q.value = opts.q !== undefined ? opts.q : 0.7;

    const gain = ctx.createGain();
    const peak = Math.max(0.0001, opts.gain !== undefined ? opts.gain : 0.1);
    const atk = Math.min(dur * 0.5, opts.attack !== undefined ? opts.attack : 0.008);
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

    modOsc.connect(modGain);
    modGain.connect(carrier.frequency);

    let ws = null;
    if (opts.shaper && this._warmCurve) {
      ws = ctx.createWaveShaper();
      ws.curve = this._warmCurve;
      ws.oversample = '2x';
      carrier.connect(ws);
      ws.connect(filter);
    } else {
      carrier.connect(filter);
    }
    filter.connect(gain);
    out.connect(opts.bus || this.sfxGain);

    carrier.start(t0);
    modOsc.start(t0);
    carrier.stop(t0 + dur + 0.025);
    modOsc.stop(t0 + dur + 0.025);
    this._notesScheduled = (this._notesScheduled || 0) + 1;

    carrier.onended = () => {
      try {
        carrier.disconnect();
        modOsc.disconnect();
        modGain.disconnect();
        if (ws) ws.disconnect();
        filter.disconnect();
        gain.disconnect();
        if (panner) panner.disconnect();
      } catch { /* noop */ }
    };
    return carrier;
  }

  /**
   * Percussive transient made from tonal oscillators only.
   */
  _transient(opts = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = opts.at !== undefined ? opts.at : this.ctx.currentTime;
    const dur = Math.max(0.008, Math.min(0.12, opts.dur || 0.03));
    const base = Math.max(200, Math.min(12000, opts.freq || 2600));
    const peak = Math.max(0.0001, opts.gain !== undefined ? opts.gain : 0.05);
    const ratio = opts.freqEnd ? Math.max(0.25, Math.min(1, opts.freqEnd / base)) : 0.94;
    const bus = opts.bus || this.sfxGain;
    this._voice({ at: t0, type: 'sine', freq: base, freqEnd: base * ratio, dur, gain: peak, filterType: 'highpass', filter: 2000, q: opts.q, attack: 0.001, pan: opts.pan, bus });
    this._voice({ at: t0, type: 'triangle', freq: base * 1.5, dur: dur * 0.7, gain: peak * 0.45, filterType: 'highpass', filter: 3500, attack: 0.001, pan: opts.pan, bus });
  }

  /** Sub punch: the weight under every mechanical hit. */
  _sub(t0, f0, f1, dur, gain, pan, bus) {
    return this._voice({ at: t0, type: 'sine', freq: f0, freqEnd: f1, dur, gain, filter: 320, pan, bus });
  }

  /** Additive metallic bell (inharmonic partials, pure sine). */
  _bell(t0, freq, dur = 0.9, gain = 0.09, pan, bus) {
    const partials = [1, 2.01, 3.02, 4.19, 5.43];
    const amps = [1, 0.5, 0.32, 0.2, 0.12];
    for (let i = 0; i < partials.length; i++) {
      this._voice({
        at: t0, type: 'sine', freq: freq * partials[i], dur: dur * (1 - i * 0.13),
        gain: gain * amps[i], filter: 7200, attack: 0.004, pan, bus
      });
    }
  }

  /** Crystal coin clink: 2-3 kHz inharmonic partials, 25-40 ms. */
  _coin(t0, base = 2380, gain = 0.055, pan, bus) {
    const partials = [1, 1.47, 2.09];
    for (let i = 0; i < partials.length; i++) {
      this._voice({
        at: t0 + i * 0.004, type: 'sine', freq: base * partials[i],
        dur: 0.028 + i * 0.006, gain: gain * (1 - i * 0.28), filter: 9000, attack: 0.002, pan, bus
      });
    }
    this._transient({ at: t0, dur: 0.012, freq: base * 1.6, q: 2.2, gain: gain * 0.5, pan, bus });
  }

  /** Duck the music ~10 dB under fanfares, then bring it back. */
  _duck(holdSec = 1.6) {
    if (!this.musicGain || !this.ctx || this.musicChannel === 'off' || this.muted) return;
    const now = this.ctx.currentTime;
    if (now < this._duckUntil - 0.15) return;
    this._duckUntil = now + holdSec;
    const target = this.musicVolume;
    const g = this.musicGain.gain;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(Math.max(0.0001, target * 0.316), now, 0.07);
    g.setTargetAtTime(Math.max(0.0001, target), now + holdSec, 0.4);
  }

  _profile() {
    return this.activeProfile || MACHINE_PROFILES['obsidian-crown-penthouse'];
  }

  _scaleMidi(degree = 0, octaveOffset = 0) {
    const p = this._profile();
    const sc = p.scale && p.scale.length ? p.scale : [0, 2, 4, 7, 9];
    const len = sc.length;
    const idx = ((degree % len) + len) % len;
    const oct = Math.floor(degree / len) + octaveOffset;
    return p.rootMidi + sc[idx] + oct * 12;
  }

  setMachineProfile(slot) {
    if (!slot) return;
    if (slot.id && MACHINE_PROFILES[slot.id]) {
      this.activeProfile = MACHINE_PROFILES[slot.id];
      return;
    }
    const idx = Number.isFinite(Number(slot.index)) ? Number(slot.index) : 0;
    const cab = slot.cabinetType || 'A';
    const scales = {
      A: [0, 2, 4, 7, 9],
      B: [0, 2, 3, 7, 9, 10],
      C: [0, 2, 4, 6, 7, 9, 11],
      D: [0, 3, 5, 6, 7, 10]
    };
    this.activeProfile = {
      id: slot.id || `custom-${cab}-${idx}`,
      rootMidi: 44 + (idx % 12),
      scale: scales[cab] || scales.A,
      timbre: `custom_${cab}`,
      reelBaseHz: 96 + (idx % 8) * 18,
      reelDrop: cab === 'C' ? 0.65 : cab === 'D' ? 0.35 : 0.48,
      clickHz: 2000 + (idx % 6) * 420,
      fmRatio: cab === 'D' ? 2.75 : cab === 'C' ? 3.0 : 2.0,
      fmIndex: cab === 'D' ? 185 : 95,
      filterFreq: cab === 'C' ? 4600 : cab === 'D' ? 2200 : 3200,
      drive: cab === 'D'
    };
  }

  // ------------------------------------------------------------------- music
  /** Public entry points used by the UI and by the QA harness. */
  startMusic() {
    this.unlock();
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        this._applyMusicLevel(0.04);
        this._restartMusic();
      }).catch((err) => console.warn('[audio] resume failed:', err));
    }
    this._restartMusic();
    return this.isMusicPlaying();
  }

  stopMusic() {
    this.setMusicChannel('off');
  }

  isMusicPlaying() {
    return Boolean(this.ctx && this._musicTimer && this.musicChannel !== 'off' && !this.muted && this.ctx.state === 'running');
  }

  getScheduledNoteCount() {
    return this._notesScheduled || 0;
  }

  _restartMusic() {
    if (this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
    if (!this.ctx || this.musicChannel === 'off' || this.muted) {
      this._applyMusicLevel(0.04);
      return;
    }
    this._step = 0;
    this._nextStepTime = this.ctx.currentTime + 0.02;
    this._applyMusicLevel(0.04);
    this._scheduleMusic();
    this._musicTimer = setInterval(() => this._scheduleMusic(), 80);
  }

  _scheduleMusic() {
    if (!this.ctx || this.musicChannel === 'off' || this.muted) return;
    if (this.ctx.state !== 'running') return;
    const jazz = this.musicChannel === 'jazz';
    const bpm = this._bonusMode ? (jazz ? 110 : 128) : (jazz ? 96 : 114);
    const stepDur = 60 / bpm / 2; // eighth notes
    const horizon = this.ctx.currentTime + 0.3;
    let guard = 0;
    while (this._nextStepTime < horizon && guard++ < 16) {
      this._playMusicStep(this._step, this._nextStepTime, stepDur);
      this._step++;
      this._nextStepTime += stepDur;
    }
  }

  _getBonusTransposeShift(homeBassMidi = 38) {
    if (!this._bonusMode) return 0;
    const p = this._profile();
    let target = Number.isFinite(p.rootMidi) ? p.rootMidi : homeBassMidi;
    while (target < 36) target += 12;
    while (target > 47) target -= 12;
    return target - homeBassMidi;
  }

  _wrapBassMidi(note) {
    let n = note;
    while (n < 36) n += 12;
    while (n > 47) n -= 12;
    return n;
  }

  _playMusicStep(step, t, dur) {
    const bus = this.musicGain;
    if (!bus) return;
    const bar = Math.floor(step / 8) % 8;
    const inBar = step % 8;
    const shift = this._getBonusTransposeShift(38);

    if (this.musicChannel === 'jazz') {
      // 8-bar progression: Dm9 -> G13 -> Cmaj9 -> A7alt -> Fmaj9 -> Bm7b5 -> E7alt -> Am9
      const jazzProgression = [
        { bass: 38, notes: [50, 53, 57, 60, 64] }, // Dm9
        { bass: 43, notes: [53, 57, 59, 64, 67] }, // G13
        { bass: 36, notes: [52, 55, 59, 62, 67] }, // Cmaj9
        { bass: 45, notes: [55, 58, 61, 65, 69] }, // A7alt
        { bass: 41, notes: [53, 57, 60, 64, 67] }, // Fmaj9
        { bass: 47, notes: [50, 53, 57, 59, 64] }, // Bm7b5
        { bass: 40, notes: [50, 56, 60, 63, 67] }, // E7alt
        { bass: 45, notes: [52, 55, 59, 60, 64] }  // Am9
      ];
      const cur = jazzProgression[bar];
      const next = jazzProgression[(bar + 1) % 8];

      // Warm FM Rhodes chords
      if (inBar === 0 || inBar === 3 || (this._bonusMode && inBar === 6)) {
        const chordDur = inBar === 0 ? dur * 2.9 : dur * 3.8;
        const nList = this._bonusMode ? cur.notes.slice(0, 4) : cur.notes;
        for (let i = 0; i < nList.length; i++) {
          this._fmVoice({
            at: t + i * 0.011,
            freq: midi(nList[i] + shift),
            modRatio: 1.0,
            modIndex: 42,
            modEnd: 7,
            dur: chordDur + i * 0.05,
            gain: 0.11 / (1 + i * 0.25),
            attack: 0.014,
            filter: 2400,
            filterEnd: 1150,
            q: 0.6,
            pan: -0.28 + i * 0.14,
            shaper: true,
            bus
          });
        }
      }

      // Walking upright acoustic bass (sub fundamental + 2nd-harmonic triangle pluck at 750 Hz)
      if (inBar % 2 === 0) {
        let walkMidi = cur.bass;
        if (inBar === 2) walkMidi = cur.bass + 4;
        else if (inBar === 4) walkMidi = cur.bass + 7;
        else if (inBar === 6) walkMidi = next.bass + (bar % 2 === 0 ? 1 : -1);
        const bassNote = this._wrapBassMidi(walkMidi + shift);
        const bf = midi(bassNote);
        this._voice({
          at: t, type: 'sine', freq: bf, dur: dur * 1.75,
          gain: 0.18, filter: 360, attack: 0.008, bus
        });
        this._voice({
          at: t, type: 'triangle', freq: bf * 2, dur: dur * 0.9,
          gain: 0.09, filter: 750, filterEnd: 340, attack: 0.004, bus
        });
      }

      // Crisp swing ride/hi-hat metallic FM shimmer on beats 2 & 4 + swing 'and's
      if (inBar === 2 || inBar === 6) {
        this._fmVoice({
          at: t, freq: 3900, modRatio: 2.73, modIndex: 420,
          dur: 0.095, gain: 0.044, filterType: 'highpass', filter: 4500,
          attack: 0.001, pan: 0.36, bus
        });
      } else if (inBar === 3 || inBar === 7) {
        this._fmVoice({
          at: t + dur * 0.18, freq: 4400, modRatio: 2.73, modIndex: 380,
          dur: 0.048, gain: 0.026, filterType: 'highpass', filter: 5000,
          attack: 0.001, pan: 0.38, bus
        });
      }

      // Tasteful vibraphone melody fills on bars 2, 4, 6, 8 (1-indexed: bar 1, 3, 5, 7)
      if (bar % 2 === 1 && (inBar === 1 || inBar === 3 || inBar === 5)) {
        const fillIndex = (inBar - 1) / 2;
        const fillNote = cur.notes[Math.min(cur.notes.length - 1, fillIndex + 2)] + 12 + shift;
        this._fmVoice({
          at: t + (inBar === 3 ? dur * 0.15 : 0),
          freq: midi(fillNote),
          modRatio: 4.0,
          modIndex: 36,
          modEnd: 5,
          dur: 0.44,
          gain: 0.052,
          attack: 0.006,
          filter: 3800,
          filterEnd: 1600,
          pan: -0.32 + fillIndex * 0.24,
          bus
        });
      }
    } else {
      // Channel 'lounge' (Obsidian Deep VIP Lounge, 114 BPM / 128 BPM in bonus)
      const loungeRoots = [38, 41, 43, 36, 38, 46, 43, 45];
      const root = this._wrapBassMidi(loungeRoots[bar] + shift);

      // Punchy four-on-the-floor deep house kick (135 -> 42 Hz sub punch)
      if (inBar % 2 === 0) {
        this._voice({
          at: t, type: 'sine', freq: 135, freqEnd: 42, dur: 0.22,
          gain: 0.22, filter: 260, attack: 0.002, bus
        });
        this._fmVoice({
          at: t, freq: 880, freqEnd: 160, modRatio: 1.5, modIndex: 45,
          dur: 0.028, gain: 0.045, filter: 1400, attack: 0.001, bus
        });
      }

      // Syncopated FM sub-bass groove
      if (inBar === 1 || inBar === 3 || inBar === 4 || inBar === 6 || inBar === 7) {
        const bassPitch = (inBar === 3 || inBar === 7) ? root + 12 : root;
        this._fmVoice({
          at: t, freq: midi(bassPitch), modRatio: 2.0, modIndex: 68, modEnd: 12,
          dur: dur * 1.15, gain: 0.17, attack: 0.005,
          filter: 640, filterEnd: 240, shaper: true, bus
        });
      }

      // Lush stereo minor-9th synth pads
      if (inBar === 0) {
        const pad = [root + 12, root + 15, root + 19, root + 22, root + 26];
        for (let i = 0; i < pad.length; i++) {
          this._fmVoice({
            at: t + i * 0.018, freq: midi(pad[i]),
            modRatio: 1.0, modIndex: 28, modEnd: 8,
            dur: dur * 7.4,
            gain: 0.08 / (1 + i * 0.22),
            attack: 0.16,
            filter: 2200,
            filterEnd: 950,
            q: 0.55,
            pan: i % 2 === 0 ? -0.45 : 0.45,
            shaper: true,
            bus
          });
        }
      }

      // Hypnotic arpeggiated crystalline top-line + subtle FM hi-hat tick
      if (inBar % 2 === 1 || this._bonusMode) {
        const arpOffsets = [24, 27, 31, 34, 38, 34, 31, 27];
        const arpNote = root + arpOffsets[(step + bar) % arpOffsets.length];
        this._fmVoice({
          at: t, freq: midi(arpNote), modRatio: 3.0, modIndex: 54, modEnd: 8,
          dur: dur * 0.88, gain: 0.048, attack: 0.004,
          filter: 4400, filterEnd: 1800,
          pan: step % 2 === 0 ? -0.34 : 0.34, bus
        });
      }
      if (inBar % 2 === 1) {
        this._fmVoice({
          at: t, freq: 4700, modRatio: 2.83, modIndex: 360,
          dur: 0.032, gain: 0.024, filterType: 'highpass', filter: 5200,
          attack: 0.001, pan: 0.32, bus
        });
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
    const wait = delayMs !== undefined ? delayMs : 6000 + Math.random() * 8000;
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
          this._coin(this.ctx.currentTime + 0.01, 2100, 0.02, pan, this.ambienceGain);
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
    this._transient({ at: now, dur: 0.014, freq: 2600 * pitch, q: 1.6, gain: heavy ? 0.075 : 0.05 });
    this._sub(now, 150 * pitch, 58, 0.075, heavy ? 0.16 : 0.1);
    this._voice({ at: now, type: 'triangle', freq: 520 * pitch, freqEnd: 760 * pitch, dur: 0.05, gain: 0.045, filter: 3600, attack: 0.002 });
  }

  /** Signature 3-note welcome flourish announcing the seated machine's acoustic world. */
  playMachineSelect(slot = null) {
    if (slot) this.setMachineProfile(slot);
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const p = this._profile();
    const len = p.scale.length;
    const degrees = [0, Math.min(2, len - 1), len - 1];
    this._sub(now, p.reelBaseHz, Math.max(36, p.reelBaseHz * p.reelDrop), 0.14, 0.16);
    for (let i = 0; i < degrees.length; i++) {
      const freq = midi(this._scaleMidi(degrees[i], 1));
      this._fmVoice({
        at: now + i * 0.065,
        freq,
        modRatio: p.fmRatio,
        modIndex: p.fmIndex * 0.72,
        modEnd: Math.max(4, p.fmIndex * 0.12),
        dur: 0.36 + i * 0.08,
        gain: 0.095 - i * 0.01,
        attack: 0.006,
        filter: p.filterFreq,
        filterEnd: Math.max(450, p.filterFreq * 0.45),
        pan: -0.22 + i * 0.22,
        shaper: p.drive
      });
    }
    this._transient({ at: now, dur: 0.018, freq: p.clickHz, q: 1.4, gain: 0.045 });
  }

  /** Profile-driven mechanical/tonal spin kick + spin-up character sweep. */
  playSpinStart() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const p = this._profile();
    const dropTarget = Math.max(32, p.reelBaseHz * p.reelDrop);
    this._transient({ at: now, dur: 0.026, freq: p.clickHz, q: 1.1, gain: 0.075 });
    this._sub(now, p.reelBaseHz * 1.15, dropTarget, 0.1, 0.18);
    this._fmVoice({
      at: now + 0.015,
      freq: p.reelBaseHz * 1.45,
      freqEnd: p.reelBaseHz * 2.8,
      modRatio: p.fmRatio,
      modIndex: p.fmIndex * 0.85,
      modEnd: Math.max(8, p.fmIndex * 0.2),
      dur: 0.22,
      gain: 0.085,
      attack: 0.014,
      filter: p.filterFreq,
      filterEnd: Math.max(600, p.filterFreq * 0.55),
      shaper: p.drive
    });
    this._fmVoice({
      at: now + 0.04,
      freq: midi(this._scaleMidi(0, 2)),
      freqEnd: midi(this._scaleMidi(2, 2)),
      modRatio: p.fmRatio,
      modIndex: p.fmIndex * 0.45,
      dur: 0.15,
      gain: 0.04,
      attack: 0.008,
      filter: Math.min(8000, p.filterFreq * 1.3),
      shaper: p.drive
    });
  }

  /** Rising gong climbing the active machine's scale from rootMidi + 12. */
  playScatterGong(count = 1) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const p = this._profile();
    const n = Math.max(1, Math.min(4, count));
    for (let i = 0; i < n; i++) {
      const f = midi(this._scaleMidi(i, 1));
      const pan = -0.25 + i * 0.17;
      this._fmVoice({
        at: now + i * 0.09,
        freq: f,
        modRatio: p.fmRatio,
        modIndex: p.fmIndex * 0.75,
        modEnd: Math.max(6, p.fmIndex * 0.15),
        dur: 0.95 - i * 0.08,
        gain: 0.085,
        attack: 0.004,
        filter: Math.min(9000, p.filterFreq * 1.4),
        pan,
        shaper: p.drive
      });
      this._bell(now + i * 0.09, f, 0.95 - i * 0.1, 0.045, pan);
    }
    this._voice({ at: now, type: 'sine', freq: midi(p.rootMidi), dur: 0.5, gain: 0.06, filter: 900, attack: 0.01 });
  }

  playLeverPull() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const p = this._profile();
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.034;
      this._transient({ at: t, dur: 0.012, freq: p.clickHz * 0.8 + i * 180, q: 1.8, gain: 0.05 - i * 0.004 });
      this._sub(t, p.reelBaseHz + i * 12, Math.max(45, p.reelBaseHz * 0.55), 0.03, 0.055);
    }
    this._transient({ at: now, dur: 0.12, freq: 900, freqEnd: 300, q: 0.7, gain: 0.035 });
    this._sub(now + 0.22, p.reelBaseHz * 1.4, Math.max(36, p.reelBaseHz * p.reelDrop), 0.16, 0.12);
  }

  playReelStop(reelIndex = 0, hasScatter = false, isBlackLabel = false) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const p = this._profile();
    const semi = p.scale[reelIndex % p.scale.length];
    const pitchFactor = Math.pow(2, semi / 12);
    const baseHz = p.reelBaseHz * pitchFactor;
    const dropHz = Math.max(32, p.reelBaseHz * p.reelDrop * pitchFactor);

    this._sub(now, baseHz, dropHz, 0.072, 0.24);
    this._fmVoice({
      at: now,
      freq: baseHz * 1.15,
      freqEnd: dropHz,
      modRatio: p.fmRatio,
      modIndex: p.fmIndex,
      modEnd: Math.max(8, p.fmIndex * 0.2),
      dur: 0.088,
      gain: 0.105,
      attack: 0.002,
      filter: p.filterFreq,
      filterEnd: Math.max(240, p.filterFreq * 0.35),
      shaper: p.drive
    });
    this._transient({
      at: now, dur: 0.026,
      freq: p.clickHz * (0.94 + semi / 24),
      q: 1.0,
      gain: isBlackLabel ? 0.095 : 0.065
    });
    this._transient({ at: now + 0.006, dur: 0.045, freq: 480 * pitchFactor, q: 0.6, gain: 0.035 });

    if (hasScatter) {
      const bellMidi = p.rootMidi + 24 + semi;
      this._bell(now + 0.01, midi(bellMidi), 0.72, 0.055);
      this._fmVoice({
        at: now + 0.01,
        freq: midi(bellMidi),
        modRatio: p.fmRatio,
        modIndex: p.fmIndex * 0.55,
        modEnd: 6,
        dur: 0.45,
        gain: 0.045,
        attack: 0.003,
        filter: Math.min(9000, p.filterFreq * 1.35)
      });
    }
  }

  playSlamStop() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const p = this._profile();
    this._sub(now, p.reelBaseHz * 1.25, Math.max(32, p.reelBaseHz * 0.3), 0.12, 0.3);
    this._transient({ at: now, dur: 0.07, freq: p.clickHz * 0.65, freqEnd: 360, q: 0.7, gain: 0.12 });
    this._bell(now + 0.03, midi(p.rootMidi + 12), 0.6, 0.05);
  }

  playNearMissPulse(intensity = 1, isBlackLabel = false) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const p = this._profile();
    const k = Math.max(0.4, Math.min(1.6, intensity));
    this._sub(now, 82 * k, 44, 0.16, 0.2 * k);
    this._sub(now + 0.17, 74 * k, 40, 0.14, 0.14 * k);
    this._transient({ at: now + 0.02, dur: 0.09, freq: p.clickHz * 1.15, q: 1.6, gain: isBlackLabel ? 0.045 : 0.03 });
    this._fmVoice({
      at: now + 0.05,
      freq: midi(this._scaleMidi(2, 2)),
      modRatio: p.fmRatio,
      modIndex: p.fmIndex * 0.4,
      dur: 0.3,
      gain: 0.028,
      filter: 5200,
      pan: 0.2 * k,
      shaper: p.drive
    });
  }

  playWinTick(pitchRatio = 0.5) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWinTickAt < 0.022) return;
    this._lastWinTickAt = now;
    const p = this._profile();
    this._winTickIndex = (this._winTickIndex + 1) % 24;
    const semi = p.scale[this._winTickIndex % p.scale.length];
    const oct = Math.floor(this._winTickIndex / p.scale.length) * 12;
    const base = midi(p.rootMidi + 24 + semi + oct) * (0.98 + pitchRatio * 0.04);
    const pan = this._winTickIndex % 2 === 0 ? -0.18 : 0.18;
    this._coin(now, base, 0.045, pan);
    this._fmVoice({
      at: now, freq: base, modRatio: p.fmRatio, modIndex: p.fmIndex * 0.28,
      dur: 0.06, gain: 0.025, attack: 0.002, filter: Math.min(9000, p.filterFreq * 1.4), pan
    });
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
    this._transient({ at: now, dur: 0.09, freq: 900, freqEnd: 260, q: 0.6, gain: 0.14 });
    this._sub(now, 120, 38, 0.11, 0.24);
    this._bell(now + 0.02, midi(55), 0.5, 0.05);
  }

  playSawbladeSlice() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._transient({ at: now, dur: 0.11, freq: 6200, freqEnd: 2200, q: 2.4, gain: 0.11 });
    this._voice({ at: now, type: 'sine', freq: midi(96), freqEnd: midi(89), dur: 0.22, gain: 0.05, filter: 8000, attack: 0.002 });
    this._voice({ at: now + 0.01, type: 'sine', freq: midi(103), dur: 0.16, gain: 0.03, filter: 9000, attack: 0.002, pan: 0.35 });
    this._sub(now, 90, 48, 0.09, 0.08);
  }

  playSparkSnap() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._transient({ at: now, dur: 0.02, freq: 5200, q: 3.5, gain: 0.09 });
    this._voice({ at: now, type: 'sine', freq: 3400, freqEnd: 1400, dur: 0.05, gain: 0.045, filter: 9000, attack: 0.001 });
  }

  playPadlockShatter() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._transient({ at: now, dur: 0.05, freq: 3000, freqEnd: 900, q: 1.4, gain: 0.12 });
    this._bell(now, midi(86), 0.8, 0.07);
    this._bell(now + 0.03, midi(93), 0.55, 0.05);
    for (let i = 0; i < 5; i++) {
      this._transient({ at: now + 0.05 + Math.random() * 0.3, dur: 0.03, freq: 2200 + Math.random() * 1800, q: 2.2, gain: 0.028 });
    }
  }

  // ==========================================================================
  // ARCHETYPE: EXCAVATION & COLLECTOR
  // ==========================================================================
  playFuseSizzle(duration = 0.34) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._transient({ at: now, dur: Math.min(0.12, duration), freq: 5200, freqEnd: 1800, q: 1.1, gain: 0.045 });
  }

  playDetonatorExplosion() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._transient({ at: now, dur: 0.045, freq: 5200, freqEnd: 2400, q: 1.2, gain: 0.05 });
    const t = now + 0.045;
    this._sub(t, 110, 26, 0.34, 0.36);
    this._transient({ at: t, dur: 0.11, freq: 700, freqEnd: 180, q: 0.5, gain: 0.16 });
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
    this._transient({ at: now, dur: 0.03, freq: 4200, q: 2.6, gain: 0.035 });
  }

  playFishingCastAndReel(fishIndex = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._transient({ at: now, dur: 0.06, freq: 1200 + fishIndex * 90, freqEnd: 500, q: 0.8, gain: 0.05 });
    this.playWaterSplash();
    for (let i = 0; i < 4; i++) {
      this._transient({ at: now + 0.08 + i * 0.05, dur: 0.012, freq: 2600, q: 2.4, gain: 0.03 });
    }
  }

  playWaterSplash() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._transient({ at: now, dur: 0.09, freq: 1600, freqEnd: 500, q: 0.7, gain: 0.07 });
    this._voice({ at: now, type: 'sine', freq: 420, freqEnd: 180, dur: 0.12, gain: 0.045, filter: 1200, attack: 0.004 });
  }

  // ==========================================================================
  // ARCHETYPE: PISTON NUDGE & DUEL
  // ==========================================================================
  playPistonPuff() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._transient({ at: now, dur: 0.07, freq: 900, freqEnd: 380, q: 0.6, gain: 0.06 });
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
      this._transient({ at: t, dur: 0.03, freq: 1400, q: 1.1, gain: 0.07 });
      this._voice({ at: t, type: 'triangle', freq: 180, freqEnd: 70, dur: 0.09, gain: 0.06, filter: 700, attack: 0.001 });
    }
  }

  playRevolverCock() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._transient({ at: now, dur: 0.014, freq: 2800, q: 2.4, gain: 0.07 });
    this._transient({ at: now + 0.055, dur: 0.012, freq: 3400, q: 2.8, gain: 0.05 });
    this._sub(now, 160, 90, 0.04, 0.06);
  }

  playDuelGunshot() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playRevolverCock();
    const t = now + 0.09;
    this._transient({ at: t, dur: 0.07, freq: 2200, freqEnd: 380, q: 0.5, gain: 0.22 });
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
      this._transient({ at: now, dur: 0.03, freq: 700, q: 0.8, gain: 0.05 });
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
    this._transient({ at: now, dur: 0.02, freq: 5200, q: 2.2, gain: 0.03 });
  }

  playClusterShatter(wave = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      this._transient({ at: now + i * 0.035, dur: 0.05, freq: 6200 - i * 900, freqEnd: 2400, q: 1.8, gain: 0.06 });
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
    this._transient({ at: now, dur: 0.03, freq: 6800, freqEnd: 3200, q: 2.6, gain: 0.08 });
    this._transient({ at: now + 0.02, dur: 0.12, freq: 420, freqEnd: 120, q: 0.5, gain: 0.14 });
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
      this._transient({ at: now + i * 0.028, dur: 0.045, freq: 2600 + i * 500 + step * 40, q: 0.9, gain: 0.035 - i * 0.006, pan: -0.3 + i * 0.3 });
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
      this._transient({ at: now + i * 0.03, dur: 0.014, freq: 3200, q: 3.2, gain: 0.06 });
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
    this._transient({ at: now, dur: 0.016, freq: 1800 + index * 220, q: 1.8, gain: 0.07 });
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
    this._transient({ at: now, dur: 0.01, freq: 2600, q: 3.4, gain: 0.045 * Math.max(0.3, Math.min(1, speed)) });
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
    this._transient({ at: now, dur: 0.06, freq: 1200, freqEnd: 300, q: 0.6, gain: 0.1 });
    this._bell(now + 0.05, midi(76), 0.9, 0.06);
  }

  playStickyLock() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._bell(now, midi(91), 0.5, 0.05);
    this._transient({ at: now, dur: 0.02, freq: 4200, q: 2.6, gain: 0.04 });
  }

  // ==========================================================================
  // FANFARES (voiced in the active machine's rootMidi + scale + FM timbre)
  // ==========================================================================
  playWinFanfare(tier = 'WIN') {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const p = this._profile();
    const t = String(tier || 'WIN').toUpperCase();

    const stack = (notes, start, gap, dur, gain) => {
      for (let i = 0; i < notes.length; i++) {
        const f = midi(notes[i]);
        this._fmVoice({
          at: start + i * gap,
          freq: f,
          modRatio: p.fmRatio,
          modIndex: p.fmIndex * 0.72,
          modEnd: Math.max(6, p.fmIndex * 0.14),
          dur,
          gain: gain / (1 + i * 0.12),
          attack: 0.01,
          filter: Math.max(2200, p.filterFreq),
          filterEnd: Math.max(800, p.filterFreq * 0.45),
          pan: -0.25 + (i / Math.max(1, notes.length - 1)) * 0.5,
          shaper: p.drive
        });
        this._voice({
          at: start + i * gap, type: 'sine', freq: midi(notes[i] - 12),
          dur: dur * 0.9, gain: gain * 0.55, filter: 900, attack: 0.01
        });
      }
    };

    if (t === 'WIN') {
      const notes = [this._scaleMidi(0, 1), this._scaleMidi(2, 1), this._scaleMidi(4, 1)];
      stack(notes, now, 0.06, 0.52, 0.085);
      this.playCoinFountain(4, 0.5);
      return;
    }

    this._duck(t === 'BIG' ? 1.5 : 2.4);
    if (t === 'BIG') {
      const notes = [
        this._scaleMidi(0, 1),
        this._scaleMidi(2, 1),
        this._scaleMidi(4, 1),
        this._scaleMidi(0, 2)
      ];
      stack(notes, now, 0.075, 0.72, 0.1);
      this._bell(now, midi(this._scaleMidi(2, 2)), 1.0, 0.055);
      this.playCoinFountain(10, 1.8);
      return;
    }

    // MEGA / EPIC / GRAND
    this._sub(now, p.reelBaseHz * 1.1, Math.max(30, p.reelBaseHz * 0.28), 0.5, 0.3);
    this._transient({ at: now, dur: 0.1, freq: p.clickHz * 0.5, freqEnd: 220, q: 0.5, gain: 0.1 });
    const notes = t === 'GRAND'
      ? [
          this._scaleMidi(0, 0),
          this._scaleMidi(2, 0),
          this._scaleMidi(4, 0),
          this._scaleMidi(0, 1),
          this._scaleMidi(2, 1),
          this._scaleMidi(4, 1),
          this._scaleMidi(0, 2)
        ]
      : [
          this._scaleMidi(0, 0),
          this._scaleMidi(2, 0),
          this._scaleMidi(3, 1),
          this._scaleMidi(4, 1),
          this._scaleMidi(0, 2)
        ];
    stack(notes, now + 0.05, 0.07, 1.25, 0.095);
    this._bell(now + 0.1, midi(this._scaleMidi(2, 2)), 1.6, 0.07);
    this._bell(now + 0.22, midi(this._scaleMidi(4, 2)), 1.2, 0.045);
    this.playCoinFountain(t === 'GRAND' ? 22 : 14, 2.4);
  }

  playBonusIntro() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const p = this._profile();
    this._duck(1.8);
    this._sub(now, p.reelBaseHz, Math.max(34, p.reelBaseHz * 0.36), 0.35, 0.24);
    for (let i = 0; i < 5; i++) {
      this._fmVoice({
        at: now + i * 0.055,
        freq: midi(this._scaleMidi(i, 1)),
        modRatio: p.fmRatio,
        modIndex: p.fmIndex * 0.7,
        modEnd: 8,
        dur: 0.52,
        gain: 0.075,
        attack: 0.006,
        filter: Math.max(2400, p.filterFreq),
        pan: -0.3 + i * 0.15,
        shaper: p.drive
      });
    }
    this._bell(now + 0.28, midi(this._scaleMidi(0, 2)), 1.2, 0.06);
    this.setBonusMusicMode(true);
  }

  playBonusOutro() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const p = this._profile();
    this._duck(2.0);
    const degrees = [5, 4, 2, 0];
    for (let i = 0; i < degrees.length; i++) {
      this._fmVoice({
        at: now + i * 0.09,
        freq: midi(this._scaleMidi(degrees[i], 1)),
        modRatio: p.fmRatio,
        modIndex: p.fmIndex * 0.65,
        modEnd: 6,
        dur: 0.82,
        gain: 0.075,
        attack: 0.01,
        filter: Math.max(2200, p.filterFreq),
        pan: 0.25 - i * 0.16,
        shaper: p.drive
      });
    }
    this._bell(now + 0.3, midi(this._scaleMidi(0, 1)), 1.4, 0.055);
    this.playCoinFountain(8, 1.4);
    this.setBonusMusicMode(false);
  }

  playFractureSplit() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSparkSnap();
    this._transient({ at: now + 0.01, dur: 0.05, freq: 2600, freqEnd: 1100, q: 1.4, gain: 0.05 });
    this._bell(now + 0.02, midi(88), 0.4, 0.03);
  }
}
