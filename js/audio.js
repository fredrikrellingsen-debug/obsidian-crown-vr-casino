// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/audio.js
// Synthetic Spatial WebAudio Engine: Luxury Lounge, Reel Mechanics, Cascades,
// Industrial Sirens, Heartbeat Near-Miss, Explosions, Saw Slices & Fanfares
// ============================================================================

export class CasinoAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.ambientGain = null;
    this.compressor = null;
    this.muted = false;
    this.unlocked = false;
    this._ambientTimer = null;
    this._bonusLoopTimer = null;
    this._bonusBeatIndex = 0;
    this._bonusModeActive = false;
    this._bonusArchetype = null;
    this._chordIndex = 0;
    this._noiseBuffer = null;
    this._lastWinTickAt = 0;
    this.activeProfile = { wave: 'triangle', pitchMult: 1.0, filterFreq: 1200 };
  }

  setMachineProfile(slot) {
    if (!slot) return;
    if (slot.cabinetType === 'C') {
      this.activeProfile = { wave: 'square', pitchMult: 1.32, filterFreq: 2200 };
    } else if (slot.cabinetType === 'D') {
      const pitch = 0.78 + ((slot.index % 5) * 0.06);
      this.activeProfile = { wave: 'sawtooth', pitchMult: pitch, filterFreq: 850 };
    } else if (slot.cabinetType === 'B') {
      const pitch = 1.08 + ((slot.index % 4) * 0.07);
      this.activeProfile = { wave: 'sine', pitchMult: pitch, filterFreq: 1900 };
    } else {
      const pitch = 0.94 + ((slot.index % 4) * 0.05);
      this.activeProfile = { wave: 'triangle', pitchMult: pitch, filterFreq: 1400 };
    }
  }

  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 4;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.82;

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.88;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.14;

    this.sfxGain.connect(this.compressor);
    this.ambientGain.connect(this.compressor);
    this.compressor.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);

    this._buildNoiseBuffer();
    this.unlocked = true;
    this._startLuxuryLoungeAmbient();
  }

  _buildNoiseBuffer() {
    if (!this.ctx) return;
    const length = this.ctx.sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this._noiseBuffer = buffer;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.82, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  _startLuxuryLoungeAmbient() {
    if (this._ambientTimer) return;
    // Velvet late-night Vegas jazz chords (Dm9 -> G13 -> Cmaj9 -> A7b13)
    const chords = [
      [146.83, 220.00, 261.63, 329.63, 392.00],
      [98.00, 196.00, 246.94, 293.66, 329.63],
      [130.81, 196.00, 246.94, 293.66, 392.00],
      [110.00, 220.00, 277.18, 329.63, 349.23]
    ];

    const playPad = () => {
      if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const notes = chords[this._chordIndex % chords.length];
      this._chordIndex++;

      for (let i = 0; i < notes.length; i++) {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();

        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(notes[i], now);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(620 + i * 90, now);

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(i === 0 ? 0.14 : 0.055, now + 1.4);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 5.6);

        osc.connect(filter);
        filter.connect(g);
        g.connect(this.ambientGain);

        osc.start(now);
        osc.stop(now + 5.7);
      }
    };

    playPad();
    this._ambientTimer = setInterval(playPad, 5500);
  }

  playButtonClick(variant = 'gold') {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = variant === 'heavy' ? 210 : variant === 'switch' ? 520 : 680;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, now + 0.045);

    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playLeverPull() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.032;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160 + i * 35, t);
      osc.frequency.exponentialRampToValueAtTime(90, t + 0.025);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.03);
    }
  }

  playReelStop(reelIndex = 0, hasScatter = false, isBlackLabel = false) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Metallic mechanical reel lock thud tailored to active machine sound profile!
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isBlackLabel ? 'sawtooth' : (this.activeProfile?.wave || 'triangle');
    const pMult = this.activeProfile?.pitchMult || 1.0;
    const startFreq = ((isBlackLabel ? 135 : 175) + reelIndex * 14) * pMult;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(46 * pMult, now + 0.095);

    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);

    // Scatter chime if scatter landed on this reel
    if (hasScatter) {
      const sOsc = this.ctx.createOscillator();
      const sGain = this.ctx.createGain();
      sOsc.type = 'sine';
      const pitch = 587.33 * Math.pow(1.189, reelIndex);
      sOsc.frequency.setValueAtTime(pitch, now);
      sOsc.frequency.exponentialRampToValueAtTime(pitch * 1.5, now + 0.24);
      sGain.gain.setValueAtTime(0.28, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      sOsc.connect(sGain);
      sGain.connect(this.sfxGain);
      sOsc.start(now);
      sOsc.stop(now + 0.3);
    }
  }

  playNearMissPulse(intensity = 1, isBlackLabel = false) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Double sub-bass heartbeat (lub-dub)
    const beats = [0, 0.14];
    beats.forEach((offset, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 64 : 52, now + offset);
      osc.frequency.exponentialRampToValueAtTime(30, now + offset + 0.12);
      g.gain.setValueAtTime(0.35 * Math.min(1.3, intensity), now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.13);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.14);
    });

    // Industrial warning siren sweep for Black Label Extreme cabinets
    if (isBlackLabel) {
      const sOsc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const sGain = this.ctx.createGain();
      sOsc.type = 'sawtooth';
      sOsc.frequency.setValueAtTime(440, now);
      sOsc.frequency.linearRampToValueAtTime(780, now + 0.22);
      sOsc.frequency.linearRampToValueAtTime(510, now + 0.38);
      filter.type = 'bandpass';
      filter.frequency.value = 900;
      sGain.gain.setValueAtTime(0.14, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      sOsc.connect(filter);
      filter.connect(sGain);
      sGain.connect(this.sfxGain);
      sOsc.start(now);
      sOsc.stop(now + 0.41);
    }
  }

  playCascadeHit(stepIndex = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Ascending major scale intervals
    const scaleSemitones = [0, 2, 4, 7, 9, 12, 14, 16, 19, 24];
    const semi = scaleSemitones[Math.min(scaleSemitones.length - 1, stepIndex)];
    const freq = 440 * Math.pow(2, semi / 12);

    [1, 1.5].forEach((harm, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * harm, now);
      g.gain.setValueAtTime(idx === 0 ? 0.25 : 0.12, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.34);
    });
  }

  playPistonNudge(step = 1) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Hydraulic noise burst + heavy iron slam
    if (this._noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.1);
    }

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95 + step * 18, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playDetonatorExplosion() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    if (this._noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, now);
      lp.frequency.exponentialRampToValueAtTime(140, now + 0.48);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.45, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      src.connect(lp);
      lp.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.55);
    }

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(110, now);
    sub.frequency.exponentialRampToValueAtTime(26, now + 0.42);
    sg.gain.setValueAtTime(0.45, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    sub.connect(sg);
    sg.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.46);
  }

  playSawbladeSlice() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.19);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  playFractureSplit() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [740, 1110, 1480].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.028);
      g.gain.setValueAtTime(0.16, now + i * 0.028);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.028 + 0.09);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.028);
      osc.stop(now + i * 0.028 + 0.1);
    });
  }

  playCoinClink() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 2150 + Math.random() * 650;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.setValueAtTime(base * 1.42, now + 0.025);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playWinFanfare(tier = 'WIN') {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const sequences = {
      WIN: [523.25, 659.25, 783.99],
      BIG: [523.25, 659.25, 783.99, 1046.50],
      MEGA: [392.00, 523.25, 659.25, 783.99, 1046.50, 1318.51],
      EPIC: [440.00, 554.37, 659.25, 880.00, 1108.73, 1318.51, 1760.00],
      GRAND: [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98, 2093.00]
    };
    const notes = sequences[tier] || sequences.WIN;
    notes.forEach((freq, i) => {
      const t = now + i * 0.085;
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();

      osc.type = 'triangle';
      osc2.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc2.frequency.setValueAtTime(freq * 0.5, t);

      const dur = i === notes.length - 1 ? 0.65 : 0.22;
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(g);
      osc2.connect(g);
      g.connect(this.sfxGain);

      osc.start(t);
      osc2.start(t);
      osc.stop(t + dur + 0.02);
      osc2.stop(t + dur + 0.02);
    });
  }

  playPadlockShatter() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    this.playWinFanfare('MEGA');
    for (let i = 0; i < 7; i++) {
      setTimeout(() => this.playCoinClink(), i * 55);
    }
  }

  playWheelTick() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.03);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playSlamStop() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Punchy damped low-end drum-brake thud
    const body = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(160, now);
    body.frequency.exponentialRampToValueAtTime(36, now + 0.075);
    bodyGain.gain.setValueAtTime(0.42, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    body.connect(bodyGain);
    bodyGain.connect(this.sfxGain);
    body.start(now);
    body.stop(now + 0.105);

    // Crisp mechanical brake clamp transient
    const latch = this.ctx.createOscillator();
    const latchGain = this.ctx.createGain();
    latch.type = 'square';
    latch.frequency.setValueAtTime(420, now);
    latch.frequency.exponentialRampToValueAtTime(110, now + 0.028);
    latchGain.gain.setValueAtTime(0.14, now);
    latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    latch.connect(latchGain);
    latchGain.connect(this.sfxGain);
    latch.start(now);
    latch.stop(now + 0.035);

    if (this._noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 2.2;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.22, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.05);
    }
  }

  playVaultLock() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Solid metallic vault bolt seat
    const bolt = this.ctx.createOscillator();
    const boltGain = this.ctx.createGain();
    bolt.type = 'triangle';
    bolt.frequency.setValueAtTime(125, now);
    bolt.frequency.exponentialRampToValueAtTime(54, now + 0.09);
    boltGain.gain.setValueAtTime(0.26, now);
    boltGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    bolt.connect(boltGain);
    boltGain.connect(this.sfxGain);
    bolt.start(now);
    bolt.stop(now + 0.12);

    // Resonant crystalline gold/aurora chime lock chord
    const chord = [587.33, 880.0, 1108.73, 1479.98, 1760.0];
    chord.forEach((freq, idx) => {
      const t = now + idx * 0.018;
      const osc = this.ctx.createOscillator();
      const shimmer = this.ctx.createOscillator();
      const g = this.ctx.createGain();

      osc.type = 'sine';
      shimmer.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      shimmer.frequency.setValueAtTime(freq * 2.0, t);

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(idx < 2 ? 0.16 : 0.10, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.62);

      osc.connect(g);
      shimmer.connect(g);
      g.connect(this.sfxGain);

      osc.start(t);
      shimmer.start(t);
      osc.stop(t + 0.65);
      shimmer.stop(t + 0.65);
    });
  }

  playStickyLock() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;

    // Rising synth prism shimmer lock sweep
    const intervals = [
      [523.25, 783.99],
      [659.25, 987.77],
      [783.99, 1318.51]
    ];
    intervals.forEach(([startF, endF], idx) => {
      const t = now + idx * 0.032;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = idx === 2 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(startF, t);
      osc.frequency.exponentialRampToValueAtTime(endF, t + 0.16);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200 + idx * 450, t);
      filter.frequency.exponentialRampToValueAtTime(3600, t + 0.18);
      filter.Q.value = 1.6;

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  // ==========================================================================
  // NEW 6-ARCHETYPE CHOREOGRAPHY SFX & BONUS MUSIC ENGINE
  // ==========================================================================

  setBonusMusicMode(active, archetypeKey = 'lockdown_sawblade') {
    if (this._bonusModeActive === Boolean(active) && this._bonusArchetype === archetypeKey) return;
    this._bonusModeActive = Boolean(active);
    this._bonusArchetype = archetypeKey;

    if (this._bonusLoopTimer) {
      clearInterval(this._bonusLoopTimer);
      this._bonusLoopTimer = null;
    }
    if (!active) {
      if (this.ambientGain && this.ctx) {
        this.ambientGain.gain.setTargetAtTime(0.14, this.ctx.currentTime, 0.15);
      }
      return;
    }

    this.unlock();
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.1);
    }

    const scales = {
      lockdown_sawblade: [73.42, 87.31, 98.0, 110.0, 103.83, 87.31, 73.42, 65.41],
      excavation_collector: [65.41, 77.78, 98.0, 92.5, 65.41, 87.31, 98.0, 116.54],
      piston_duel: [82.41, 98.0, 110.0, 123.47, 110.0, 98.0, 82.41, 73.42],
      skydrop_orbs: [130.81, 164.81, 196.0, 246.94, 261.63, 246.94, 196.0, 164.81],
      book_collector_ways: [110.0, 116.54, 138.59, 164.81, 138.59, 116.54, 110.0, 98.0],
      stepper_wheel_vault: [130.81, 155.56, 196.0, 233.08, 261.63, 196.0, 155.56, 130.81]
    };
    const pulseStep = () => {
      if (!this.ctx || this.muted || !this._bonusModeActive || this.ctx.state !== 'running') return;
      const seq = scales[this._bonusArchetype] || scales.lockdown_sawblade;
      const now = this.ctx.currentTime;
      const step = this._bonusBeatIndex++;
      const freq = seq[step % seq.length];

      const bass = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      const heavy = this._bonusArchetype === 'lockdown_sawblade' || this._bonusArchetype === 'excavation_collector';
      bass.type = heavy ? 'sawtooth' : 'triangle';
      bass.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(heavy ? 480 : 880, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.24);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

      bass.connect(filter);
      filter.connect(g);
      g.connect(this.ambientGain);
      bass.start(now);
      bass.stop(now + 0.28);

      if (step % 2 === 0) {
        const hi = this.ctx.createOscillator();
        const hg = this.ctx.createGain();
        hi.type = 'sine';
        hi.frequency.setValueAtTime(freq * 4, now);
        hg.gain.setValueAtTime(0.045, now);
        hg.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
        hi.connect(hg);
        hg.connect(this.ambientGain);
        hi.start(now);
        hi.stop(now + 0.15);
      }
    };

    pulseStep();
    this._bonusLoopTimer = setInterval(pulseStep, 280);
  }

  playWinTick(pitchRatio = 0.5) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWinTickAt < 0.042) return;
    this._lastWinTickAt = now;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    const f = 680 + Math.max(0, Math.min(1.5, pitchRatio)) * 720;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 1.18, now + 0.032);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playSkyDropLand(colIndex = 0, isStone = false) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isStone ? 'triangle' : 'sine';
    const startF = (isStone ? 155 : 260) + colIndex * 24;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(isStone ? 52 : 95, now + 0.075);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playClusterShatter(wave = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 620 * Math.pow(1.15, Math.min(6, wave));
    [1, 1.26, 1.5, 2.0].forEach((m, idx) => {
      const t = now + idx * 0.022;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(base * m, t);
      osc.frequency.exponentialRampToValueAtTime(base * m * 1.35, t + 0.14);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  playOrbZap(multVal = 2) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    const topF = Math.min(2400, 780 + Math.log2(Math.max(2, multVal)) * 220);
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(topF, now + 0.18);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playFuseSizzle(duration = 0.34) {
    this.unlock();
    if (!this.ctx || this.muted || !this._noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now);
    bp.frequency.linearRampToValueAtTime(4600, now + duration);
    bp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playDuelGunshot() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    if (this._noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1600, now);
      hp.frequency.exponentialRampToValueAtTime(320, now + 0.22);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.42, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      src.connect(hp);
      hp.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.26);
    }
    // Western ricochet whistle
    const ric = this.ctx.createOscillator();
    const rg = this.ctx.createGain();
    ric.type = 'sine';
    ric.frequency.setValueAtTime(2100, now + 0.05);
    ric.frequency.exponentialRampToValueAtTime(620, now + 0.28);
    rg.gain.setValueAtTime(0.15, now + 0.05);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
    ric.connect(rg);
    rg.connect(this.sfxGain);
    ric.start(now + 0.05);
    ric.stop(now + 0.31);
  }

  playBookPageFlip(step = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 + (step % 8) * 65, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.032);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.038);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  playGoldenReelExpand(colIndex = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 369.99, 440.0, 587.33, 739.99];
    const base = notes[Math.min(notes.length - 1, colIndex)];
    [1, 1.5, 2].forEach((h, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = idx === 1 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(base * h * 0.85, now);
      osc.frequency.exponentialRampToValueAtTime(base * h, now + 0.22);
      g.gain.setValueAtTime(idx === 1 ? 0.09 : 0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  playFishingCastAndReel(fishIndex = 0) {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    const startF = 440 + fishIndex * 90;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.65, now + 0.18);
    g.gain.setValueAtTime(0.20, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }
}
