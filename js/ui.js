// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/ui.js
// 2D Luxury Vegas HUD, Seated Slot Control Deck, iPad Virtual Touch Joystick,
// VR Left-Wrist `wristBoard` (Chips, Level/XP, Daily Bonus, EN/NO),
// Chip Vault Store, 7-Day Daily Check-In + Wheel, Two-Way Referrals,
// Paytable, Feature Pass & Discreet Owner Demo Tools
// ============================================================================

import * as THREE from 'three';
import { GAME_CONFIG, formatChips, formatCompact, t } from './config.js';
import { drawAtlasSymbol } from './symbolArt.js';
import { getSlotMathTuning, getFeaturePassCost } from './slotMath.js';

export class CasinoUI {
  constructor({ engine, economy, audio, slotManager, hall, cabinetBuilder }) {
    this.engine = engine;
    this.economy = economy;
    this.audio = audio;
    this.slotManager = slotManager;
    this.hall = hall;
    this.cabinetBuilder = cabinetBuilder;

    this.activeModal = null;
    this.wheelSpinning = false;
    this.wheelAngle = 0;

    this._cacheElements();
    this._buildVRWristBoard();
    this._bindUIEvents();
    this._setupTouchJoystick();

    // Sync UI on economy changes, level-ups & VIP unlocks
    this.economy.onChange(() => {
      this.refreshHUD();
      this.renderVRWristBoard();
    });

    this.economy.onLevelUp(({ level, rewardChips }) => {
      const lang = this.economy.state.lang;
      this.audio.playWinFanfare('BIG');
      this.showToast(t(lang, 'levelUpToast', { level, chips: formatChips(rewardChips, lang) }), 'gold');
    });

    this.economy.onVipUnlock(({ slotId }) => {
      this.cabinetBuilder.unlockVipCabinet(slotId);
      this.audio.playPadlockShatter();
      const cab = this.cabinetBuilder.cabinets.find((c) => c.slot.id === slotId);
      const name = cab ? cab.slot.name : slotId;
      this.showToast(t(this.economy.state.lang, 'vipUnlockedToast', { name }), 'vip');
    });

    // Owner promo: unlock every machine and refresh every surface immediately,
    // no page reload. The 3D padlocks shatter through cabinetBuilder.unlockAll().
    const handleUnlockAll = () => {
      if (this.cabinetBuilder && typeof this.cabinetBuilder.unlockAll === 'function') {
        this.cabinetBuilder.unlockAll();
      }
      this.refreshHUD();
      this.renderVRWristBoard();
      if (this.activeModal) this._rerenderOpenModal();
    };
    this.economy.onAllUnlockedChange(handleUnlockAll);
    if (this.economy.state.allUnlocked) handleUnlockAll();

    this.economy.onReferralRewardCallback = () => {
      this.audio.playWinFanfare('MEGA');
      this.showToast(t(this.economy.state.lang, 'referralSuccessToast'), 'gold');
    };

    // Countdown interval for Daily Check-in & 2x XP Boost badge
    setInterval(() => {
      this._updateTimers();
    }, 1000);
  }

  _cacheElements() {
    this.el = {
      hudChips: document.getElementById('hud-chips'),
      hudLevel: document.getElementById('hud-level'),
      hudXpFill: document.getElementById('hud-xp-fill'),
      hudBoostBadge: document.getElementById('hud-boost-badge'),
      hudVipAuraBadge: document.getElementById('hud-vip-badge'),
      btnFloorMap: document.getElementById('btn-floor-map'),
      btnDaily: document.getElementById('btn-daily'),
      dailyDot: document.getElementById('daily-ready-dot'),
      btnVault: document.getElementById('btn-vault'),
      btnRefer: document.getElementById('btn-refer'),
      btnDemo: document.getElementById('btn-demo'),
      btnLang: document.getElementById('btn-lang'),
      btnAudio: document.getElementById('btn-audio'),
      btnEnterVr: document.getElementById('btn-enter-vr'),
      controlsHint: document.getElementById('controls-hint'),
      hoverPrompt: document.getElementById('hover-prompt'),
      toastContainer: document.getElementById('toast-container'),

      // Seated Slot Control Bar
      slotBar: document.getElementById('slot-control-bar'),
      btnPrevMachine: document.getElementById('slot-btn-prev'),
      btnNextMachine: document.getElementById('slot-btn-next'),
      slotTitle: document.getElementById('slot-bar-title'),
      slotSubtitle: document.getElementById('slot-bar-subtitle'),
      slotBetVal: document.getElementById('slot-bet-val'),
      slotWinVal: document.getElementById('slot-win-val'),
      btnBetMinus: document.getElementById('slot-bet-minus'),
      btnBetPlus: document.getElementById('slot-bet-plus'),
      btnSpin: document.getElementById('slot-btn-spin'),
      btnTurbo: document.getElementById('slot-btn-turbo'),
      btnAuto: document.getElementById('slot-btn-auto'),
      btnMaxBet: document.getElementById('slot-btn-max'),
      btnOverdrive: document.getElementById('slot-btn-overdrive'),
      btnFeaturePass: document.getElementById('slot-btn-feature'),
      btnPaytable: document.getElementById('slot-btn-paytable'),
      btnExitMachine: document.getElementById('slot-btn-exit'),

      // Modal Backdrop & Containers
      modalBackdrop: document.getElementById('modal-backdrop'),
      modalContent: document.getElementById('modal-content'),

      // Touch Joystick
      touchLayer: document.getElementById('touch-controls'),
      joyZone: document.getElementById('joystick-zone'),
      joyKnob: document.getElementById('joystick-knob')
    };
  }

  // ==========================================================================
  // META QUEST VR LEFT-WRIST HOLOGRAPHIC WRISTBOARD
  // ==========================================================================
  _buildVRWristBoard() {
    this.wristCanvas = document.createElement('canvas');
    this.wristCanvas.width = 512;
    this.wristCanvas.height = 320;
    this.wristCtx = this.wristCanvas.getContext('2d');
    this.wristTex = new THREE.CanvasTexture(this.wristCanvas);
    this.wristTex.colorSpace = THREE.SRGBColorSpace;

    this.wristGroup = new THREE.Group();
    this.wristGroup.position.set(0.05, 0.055, -0.06);
    this.wristGroup.rotation.set(-0.55, 0.22, -0.15);

    const bezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.15, 0.012),
      new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.9, roughness: 0.22 })
    );
    this.wristGroup.add(bezel);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.228, 0.14),
      new THREE.MeshBasicMaterial({ map: this.wristTex, toneMapped: false })
    );
    screen.position.z = 0.007;
    this.wristGroup.add(screen);

    // Interactive VR laser buttons on wristBoard (Daily Claim & EN/NO switch)
    const dailyHit = new THREE.Mesh(
      new THREE.PlaneGeometry(0.105, 0.036),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    dailyHit.position.set(-0.052, -0.044, 0.01);
    dailyHit.position.set(-0.0543, -0.0287, 0.01);
    dailyHit.scale.set(0.98, 0.49, 1);
    this.wristGroup.add(dailyHit);
    this.engine.registerInteractable(dailyHit, { type: 'wrist_daily' });

    const langHit = new THREE.Mesh(
      new THREE.PlaneGeometry(0.105, 0.036),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    langHit.position.set(0.0543, -0.0287, 0.01);
    langHit.scale.set(0.98, 0.49, 1);
    this.wristGroup.add(langHit);
    this.engine.registerInteractable(langHit, { type: 'wrist_lang' });

    // Audio controls on the wrist: MUSIC channel, SFX volume, MUTE.
    const mkHit = (x, w, type) => {
      const hit = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.022), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(x, -0.0508, 0.01);
      hit.scale.set(w / 0.06, 1, 1);
      this.wristGroup.add(hit);
      this.engine.registerInteractable(hit, { type });
    };
    mkHit(-0.0721, 0.0623, 'wrist_music');
    mkHit(-0.0036, 0.0623, 'wrist_sfx');
    mkHit(0.0686, 0.0695, 'wrist_mute');

    this.engine.leftController.add(this.wristGroup);
    this.renderVRWristBoard();
  }

  renderVRWristBoard() {
    if (!this.wristCtx) return;
    const ctx = this.wristCtx;
    const snap = this.economy.getSnapshot();
    const lang = snap.lang;

    ctx.fillStyle = '#070912';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 308);

    ctx.font = '900 24px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'left';
    ctx.fillText('OBSIDIAN CROWN', 24, 42);

    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`${t(lang, 'level')} ${snap.level}`, 488, 42);

    // Chips Balance
    ctx.textAlign = 'left';
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(t(lang, 'chips'), 24, 86);

    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillStyle = '#4ade80';
    ctx.fillText(snap.chips >= 1000000000 ? formatCompact(snap.chips) : formatChips(snap.chips, lang), 24, 136);

    // XP Bar
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(24, 162, 464, 24);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(24, 162, Math.round(464 * snap.xpProgress), 24);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 162, 464, 24);

    // Bottom controls: DAILY / LANG on top, MUSIC / SFX / MUTE below.
    const drawBtn = (x, y, w, h, label, bg, border, textCol) => {
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);
      ctx.font = '800 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = textCol;
      ctx.fillText(label, x + w / 2, y + h / 2 + 6);
    };

    ctx.fillStyle = snap.isDailyReady ? '#15803d' : '#1e293b';
    ctx.fillRect(24, 202, 220, 44);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 202, 220, 44);
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(snap.isDailyReady ? t(lang, 'dailyBonus') + '!' : t(lang, 'dailyBonus'), 134, 229);

    drawBtn(268, 202, 220, 44, 'LANG: ' + lang.toUpperCase(), '#312e81', '#38bdf8', '#fde047');

    const chLabel = this.audio.musicChannel === 'jazz' ? 'JAZZ'
      : this.audio.musicChannel === 'lounge' ? 'LOUNGE' : 'OFF';
    drawBtn(24, 252, 140, 46, '♪ ' + chLabel, this.audio.musicChannel === 'off' ? '#1e293b' : '#0f766e', '#2dd4bf', '#ecfeff');
    drawBtn(178, 252, 140, 46, 'SFX ' + Math.round(this.audio.sfxVolume * 100) + '%', '#1e293b', '#94a3b8', '#e2e8f0');
    drawBtn(332, 252, 156, 46, this.audio.muted ? 'MUTED' : 'MUTE', this.audio.muted ? '#7f1d1d' : '#1e293b', '#f87171', '#fecaca');

    this.wristTex.needsUpdate = true;
  }

  _bindUIEvents() {
    this.el.btnFloorMap?.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.openFloorMapModal();
    });
    this.el.btnDaily.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.openDailyModal();
    });
    this.el.btnVault.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.openVaultModal();
    });
    this.el.btnRefer.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.openReferralModal();
    });
    this.el.btnDemo.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.openDemoModal();
    });
    this.el.btnLang.addEventListener('click', () => {
      this.economy.toggleLanguage();
      this.audio.playButtonClick();
      if (this.activeModal) this._rerenderOpenModal();
    });
    this.el.btnAudio.addEventListener('click', () => {
      this.audio.unlock();
      this.showAudioModal();
    });
    this.el.btnEnterVr.addEventListener('click', async () => {
      this.audio.unlock();
      const res = await this.engine.toggleVRSession();
      if (!res.ok) {
        this.showToast(t(this.economy.state.lang, 'vrUnsupported'), 'info');
      }
    });

    // Seated Slot Control Deck
    this.el.btnPrevMachine?.addEventListener('click', () => this.switchAdjacentMachine(-1));
    this.el.btnNextMachine?.addEventListener('click', () => this.switchAdjacentMachine(1));
    this.el.btnBetMinus.addEventListener('click', () => this.slotManager.changeBet(-1));
    this.el.btnBetPlus.addEventListener('click', () => this.slotManager.changeBet(1));
    this.el.btnSpin.addEventListener('click', () => {
      const m = this.slotManager.activeMachine;
      if (m && m.phase === 'SPINNING') {
        if (typeof this.slotManager.slamStop === 'function') {
          this.slotManager.slamStop();
        } else {
          this.slotManager.requestSpin();
        }
      } else {
        this.slotManager.requestSpin();
      }
    });
    this.el.btnTurbo?.addEventListener('click', () => {
      this.audio.playButtonClick('switch');
      this.slotManager.toggleTurbo?.();
      this.updateSeatedSlotBar(this.slotManager.activeMachine);
    });
    this.el.btnAuto.addEventListener('click', () => this.slotManager.toggleAutoSpin(25));
    this.el.btnMaxBet.addEventListener('click', () => this.slotManager.setMaxBet());
    this.el.btnOverdrive.addEventListener('click', () => this.slotManager.toggleOverdrive());
    this.el.btnFeaturePass.addEventListener('click', () => {
      this.audio.playButtonClick('heavy');
      this.openFeaturePassModal();
    });
    this.el.btnPaytable.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.openPaytableModal();
    });
    this.el.btnExitMachine.addEventListener('click', () => {
      this.audio.playButtonClick();
      this.engine.exitCabinetFocus();
      this.slotManager.setActiveCabinet(null);
    });

    this.el.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.el.modalBackdrop) this.closeModal();
    });
  }

  _setupTouchJoystick() {
    if (this.engine.isTouchDevice) {
      this.el.touchLayer.classList.remove('hidden');
    }

    let activeTouchId = null;
    let centerX = 0;
    let centerY = 0;
    const maxR = 46;

    this.el.joyZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.audio.unlock();
      const touch = e.changedTouches[0];
      activeTouchId = touch.identifier;
      const rect = this.el.joyZone.getBoundingClientRect();
      centerX = rect.left + rect.width / 2;
      centerY = rect.top + rect.height / 2;
    }, { passive: false });

    this.el.joyZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const touch of e.changedTouches) {
        if (touch.identifier === activeTouchId) {
          let dx = touch.clientX - centerX;
          let dy = touch.clientY - centerY;
          const dist = Math.hypot(dx, dy);
          if (dist > maxR) {
            dx = (dx / dist) * maxR;
            dy = (dy / dist) * maxR;
          }
          this.el.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
          this.engine.touchMoveVec.x = dx / maxR;
          this.engine.touchMoveVec.y = dy / maxR;
        }
      }
    }, { passive: false });

    const resetJoy = (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === activeTouchId) {
          activeTouchId = null;
          this.el.joyKnob.style.transform = 'translate(0px, 0px)';
          this.engine.touchMoveVec.x = 0;
          this.engine.touchMoveVec.y = 0;
        }
      }
    };
    this.el.joyZone.addEventListener('touchend', resetJoy);
    this.el.joyZone.addEventListener('touchcancel', resetJoy);
  }

  refreshHUD() {
    const snap = this.economy.getSnapshot();
    const lang = snap.lang;

    // Compact above 10M so a 100M+ or multi-billion balance never overflows the
    // HUD pill (the vault and modals keep the full formatted number).
    this.el.hudChips.textContent = snap.chips >= 10000000
      ? formatCompact(snap.chips)
      : formatChips(snap.chips, lang);
    this.el.hudLevel.textContent = `${t(lang, 'level')} ${snap.level}`;
    this.el.hudXpFill.style.width = `${Math.round(snap.xpProgress * 100)}%`;

    const fmLabel = this.el.btnFloorMap?.querySelector('.btn-label');
    if (fmLabel) fmLabel.textContent = t(lang, 'floorMap');
    this.el.btnDaily.querySelector('.btn-label').textContent = t(lang, 'dailyBonus');
    this.el.dailyDot.classList.toggle('hidden', !snap.isDailyReady);
    this.el.btnVault.querySelector('.btn-label').textContent = t(lang, 'chipVault');
    this.el.btnRefer.querySelector('.btn-label').textContent = t(lang, 'referFriends');
    this.el.btnDemo.textContent = t(lang, 'demoTools');
    this.el.btnLang.textContent = lang === 'en' ? 'EN / NO' : 'NO / EN';
    const channelName = this.audio.musicChannel === 'jazz' ? 'JAZZ'
      : this.audio.musicChannel === 'lounge' ? 'LOUNGE' : 'OFF';
    this.el.btnAudio.textContent = this.audio.muted
      ? t(lang, 'soundOff')
      : `${t(lang, 'soundOn')} · ${channelName} ${Math.round(this.audio.musicVolume * 100)}%`;
    this.el.btnEnterVr.textContent = t(lang, 'enterVr');

    this.el.controlsHint.textContent = this.engine.isTouchDevice
      ? t(lang, 'controlsHintTouch')
      : t(lang, 'controlsHintPc');

    this.el.hudVipAuraBadge.classList.toggle('hidden', !snap.vipPassOwned);
    this.el.hudVipAuraBadge.textContent = t(lang, 'vipAuraActive');

    this._updateTimers();
    this.updateSeatedSlotBar(this.slotManager.activeMachine);
  }

  _updateTimers() {
    const snap = this.economy.getSnapshot();
    const lang = snap.lang;
    if (snap.isXpBoostActive) {
      const m = Math.floor(snap.xpBoostRemainingSec / 60);
      const s = String(snap.xpBoostRemainingSec % 60).padStart(2, '0');
      this.el.hudBoostBadge.classList.remove('hidden');
      this.el.hudBoostBadge.textContent = `${t(lang, 'xpBoostActive')} (${m}:${s})`;
    } else {
      this.el.hudBoostBadge.classList.add('hidden');
    }

    const cdEl = document.getElementById('daily-countdown-live');
    if (cdEl && !snap.isDailyReady) {
      const remSec = Math.max(0, Math.ceil((snap.nextDailyReadyAt - Date.now()) / 1000));
      const hh = String(Math.floor(remSec / 3600)).padStart(2, '0');
      const mm = String(Math.floor((remSec % 3600) / 60)).padStart(2, '0');
      const ss = String(remSec % 60).padStart(2, '0');
      cdEl.textContent = t(lang, 'nextClaimIn', { time: `${hh}:${mm}:${ss}` });
    }
  }

  updateHoverPrompt(hoverData) {
    if (!hoverData || this.slotManager.activeMachine) {
      this.el.hoverPrompt.classList.add('hidden');
      return;
    }
    const lang = this.economy.state.lang;
    let msg = '';
    if (hoverData.type === 'cabinet') {
      const cab = hoverData.cabinet;
      msg = cab.isLocked
        ? `${cab.slot.name} — ${t(lang, 'interactLocked', { level: cab.slot.unlockLevel })}`
        : `${cab.slot.name} — ${t(lang, 'interactCabinet')}`;
    } else if (hoverData.type === 'kiosk_wheel') {
      msg = t(lang, 'interactWheel');
    } else if (hoverData.type === 'kiosk_vault') {
      msg = t(lang, 'interactVault');
    }

    if (msg) {
      this.el.hoverPrompt.textContent = msg;
      this.el.hoverPrompt.classList.remove('hidden');
    } else {
      this.el.hoverPrompt.classList.add('hidden');
    }
  }

  updateSeatedSlotBar(m) {
    if (!m) {
      this.el.slotBar.classList.add('hidden');
      this.el.controlsHint.classList.remove('hidden');
      return;
    }
    const lang = this.economy.state.lang;
    this.el.slotBar.classList.remove('hidden');
    this.el.slotBar.classList.toggle('black-label-bar', m.cab.isBlackLabel);
    this.el.controlsHint.classList.add('hidden');
    this.el.hoverPrompt.classList.add('hidden');

    this.el.slotTitle.textContent = m.slot.name;
    this.el.slotSubtitle.textContent = lang === 'no' ? m.slot.subtitleNo : m.slot.subtitleEn;

    if (this.el.btnPrevMachine) {
      this.el.btnPrevMachine.title = t(lang, 'prevMachine');
      this.el.btnPrevMachine.setAttribute('aria-label', t(lang, 'prevMachine'));
    }
    if (this.el.btnNextMachine) {
      this.el.btnNextMachine.title = t(lang, 'nextMachine');
      this.el.btnNextMachine.setAttribute('aria-label', t(lang, 'nextMachine'));
    }

    const spinCost = this.slotManager.getTotalSpinCost(m) || this.slotManager.getBaseBet(m);
    this.el.slotBetVal.textContent = formatChips(spinCost, lang);
    this.el.slotWinVal.textContent = formatChips(m.lastWin, lang);

    const isSpinning = m.phase === 'SPINNING';
    const isNonSkippable = m.phase !== 'IDLE' && !isSpinning;
    this.el.btnSpin.disabled = isNonSkippable;
    this.el.btnSpin.classList.toggle('spin-stop-pulse', isSpinning);
    if (isSpinning) {
      this.el.btnSpin.textContent = t(lang, 'stopReels');
    } else if (m.freeSpinsLeft > 0) {
      this.el.btnSpin.textContent = `FREE (${m.freeSpinsLeft})`;
    } else {
      this.el.btnSpin.textContent = t(lang, 'spin');
    }

    if (this.el.btnTurbo) {
      const isTurbo = Boolean(this.slotManager.turbo || this.slotManager.isTurbo || m.turbo);
      this.el.btnTurbo.textContent = isTurbo ? t(lang, 'turboOn') : t(lang, 'turbo');
      this.el.btnTurbo.classList.toggle('active-toggle', isTurbo);
    }

    this.el.btnAuto.textContent = m.autoSpinsRemaining > 0
      ? t(lang, 'autoStop', { count: m.autoSpinsRemaining })
      : t(lang, 'auto');
    this.el.btnAuto.classList.toggle('active-toggle', m.autoSpinsRemaining > 0);

    this.el.btnMaxBet.textContent = t(lang, 'maxBet');
    this.el.btnPaytable.textContent = t(lang, 'paytable');
    this.el.btnExitMachine.textContent = t(lang, 'exitToHall');

    // Black Label Extreme exclusive buttons
    if (m.cab.isBlackLabel) {
      this.el.btnOverdrive.classList.remove('hidden');
      this.el.btnFeaturePass.classList.remove('hidden');
      this.el.btnOverdrive.textContent = m.overdrive ? t(lang, 'overdriveOn') : t(lang, 'overdrive');
      this.el.btnOverdrive.classList.toggle('overdrive-active', m.overdrive);
      this.el.btnFeaturePass.textContent = t(lang, 'featurePass');
    } else {
      this.el.btnOverdrive.classList.add('hidden');
      this.el.btnFeaturePass.classList.add('hidden');
    }
  }

  showToast(message, variant = 'gold') {
    const item = document.createElement('div');
    item.className = `casino-toast toast-${variant}`;
    item.textContent = message;
    this.el.toastContainer.appendChild(item);
    setTimeout(() => {
      item.classList.add('fade-out');
      setTimeout(() => item.remove(), 350);
    }, 3800);
  }

  closeModal() {
    this.activeModal = null;
    this.el.modalBackdrop.classList.add('hidden');
    this.el.modalContent.innerHTML = '';
  }

  async switchAdjacentMachine(dir = 1) {
    const unlocked = [...this.cabinetBuilder.cabinets]
      .filter((c) => !c.isLocked)
      .sort((a, b) => a.slot.index - b.slot.index);
    if (unlocked.length <= 1) return;

    const currentCab = this.slotManager.activeMachine?.cab || this.engine.focusedCabinet;
    const curIdx = currentCab ? unlocked.findIndex((c) => c.slot.id === currentCab.slot.id) : 0;
    const nextIdx = (Math.max(0, curIdx) + dir + unlocked.length) % unlocked.length;
    const nextCab = unlocked[nextIdx];
    if (!nextCab) return;

    this.audio.playButtonClick('gold');
    this.engine.focusCabinet(nextCab);
    await this.slotManager.setActiveCabinet(nextCab);
  }

  _rerenderOpenModal() {
    if (this.activeModal === 'daily') this.openDailyModal();
    else if (this.activeModal === 'vault') this.openVaultModal();
    else if (this.activeModal === 'referral') this.openReferralModal();
    else if (this.activeModal === 'paytable') this.openPaytableModal();
    else if (this.activeModal === 'feature') this.openFeaturePassModal();
    else if (this.activeModal === 'demo') this.openDemoModal();
    else if (this.activeModal === 'floormap') this.openFloorMapModal();
    else if (this.activeModal === 'audio') this.showAudioModal();
  }

  // ==========================================================================
  // 0. 1-CLICK CASINO FLOOR MAP MODAL (ALL 20 SLOTS IN 3 ZONES)
  // ==========================================================================
  openFloorMapModal() {
    this.activeModal = 'floormap';
    const lang = this.economy.state.lang;
    const activeSlotId = this.slotManager.activeMachine?.slot.id || null;
    const allCabs = [...this.cabinetBuilder.cabinets].sort((a, b) => a.slot.index - b.slot.index);

    const zones = [
      { key: 'main_hall', title: t(lang, 'zoneMainHall'), cls: 'fm-zone-hall' },
      { key: 'black_label_alcove', title: t(lang, 'zoneBlackLabel'), cls: 'fm-zone-bl' },
      { key: 'vip_lounge', title: t(lang, 'zoneVipLounge'), cls: 'fm-zone-vip' }
    ];

    const sectionsHtml = zones.map((z) => {
      const list = allCabs.filter((c) => c.slot.zone === z.key);
      const cardsHtml = list.map((cab) => {
        const s = cab.slot;
        const isLocked = cab.isLocked;
        const isActive = s.id === activeSlotId;
        const rtpVal = Number(getSlotMathTuning(s).rtp || 95).toFixed(1);
        const maxWinStr = s.maxWinMult.toLocaleString('en-US');
        const btnLabel = isLocked
          ? t(lang, 'lockedLevel', { level: s.unlockLevel })
          : t(lang, 'playNow');

        return `
          <article class="fm-card ${isLocked ? 'fm-card-locked' : ''} ${isActive ? 'fm-card-active' : ''} ${cab.isBlackLabel ? 'fm-card-bl' : ''}">
            <div class="fm-img-wrap">
              <img class="fm-card-img" src="./assets/slots/${s.id}/preview.webp" width="96" height="96" alt="${s.name}" loading="lazy" decoding="async" />
              <span class="fm-index-badge">#${String(s.index).padStart(2, '0')}</span>
              <span class="fm-type-badge">Type ${cab.cabinetType}</span>
            </div>
            <div class="fm-card-body">
              <h4 class="fm-card-title">${s.name}</h4>
              <div class="fm-pill-row">
                <span class="fm-pill fm-pill-vol">${s.volatility}</span>
                <span class="fm-pill fm-pill-win">MAX ${maxWinStr}x</span>
                <span class="fm-pill fm-pill-rtp">RTP ~${rtpVal}%</span>
              </div>
              <button class="fm-cta ${isLocked ? 'secondary-btn fm-cta-locked' : 'gold-cta-btn'}" data-slot-id="${s.id}">
                ${isLocked ? '🔒 ' : ''}${btnLabel}
              </button>
            </div>
          </article>
        `;
      }).join('');

      return `
        <section class="fm-section ${z.cls}">
          <h3 class="fm-section-title">${z.title}</h3>
          <div class="fm-grid">${cardsHtml}</div>
        </section>
      `;
    }).join('');

    this.el.modalContent.innerHTML = `
      <button class="modal-close" id="modal-close-x" aria-label="Close">✕</button>
      <h2 class="modal-title">${t(lang, 'floorMapTitle')}</h2>
      <p class="modal-subtitle">${t(lang, 'floorMapSubtitle')}</p>
      <div class="fm-sections">${sectionsHtml}</div>
    `;
    this.el.modalBackdrop.classList.remove('hidden');

    document.getElementById('modal-close-x').onclick = () => this.closeModal();
    this.el.modalContent.querySelectorAll('.fm-cta').forEach((btn) => {
      btn.onclick = async () => {
        const sid = btn.getAttribute('data-slot-id');
        const cab = this.cabinetBuilder.cabinets.find((c) => c.slot.id === sid);
        if (!cab) return;

        if (cab.isLocked) {
          this.audio.playButtonClick('switch');
          this.showToast(
            `${cab.slot.name} — ${t(lang, 'interactLocked', { level: cab.slot.unlockLevel })}`,
            'warn'
          );
          return;
        }

        this.audio.playButtonClick('gold');
        this.closeModal();
        this.engine.focusCabinet(cab);
        await this.slotManager.setActiveCabinet(cab);
      };
    });
  }

  // ==========================================================================
  // 0b. AUDIO & MUSIC MODAL (2D HUD)
  // ==========================================================================
  showAudioModal() {
    this.activeModal = 'audio';
    const lang = this.economy.state.lang;
    const st = this.audio.getSettings();

    const channelBtn = (id, label, active) =>
      `<button id="${id}" class="secondary-btn ${active ? 'active-toggle' : ''}" style="min-width:150px">${label}</button>`;

    this.el.modalContent.innerHTML = `
      <button class="modal-close" id="modal-close-x" aria-label="Close">✕</button>
      <h2 class="modal-title">${t(lang, 'audioTitle')}</h2>
      <p class="modal-subtitle">${t(lang, 'audioSubtitle')}</p>
      <div class="code-caption">${t(lang, 'musicLabel')}</div>
      <div class="audio-channel-row">
        ${channelBtn('audio-ch-jazz', t(lang, 'musicJazz'), st.musicChannel === 'jazz')}
        ${channelBtn('audio-ch-lounge', t(lang, 'musicLounge'), st.musicChannel === 'lounge')}
        ${channelBtn('audio-ch-off', t(lang, 'musicOff'), st.musicChannel === 'off')}
      </div>
      <div class="audio-slider-row">
        <label for="audio-music-vol">${t(lang, 'musicVolumeLabel')}</label>
        <input id="audio-music-vol" type="range" min="0" max="100" value="${Math.round(st.musicVolume * 100)}" />
        <span id="audio-music-val">${Math.round(st.musicVolume * 100)}%</span>
      </div>
      <div class="audio-channel-row">
        <button id="audio-sfx-toggle" class="secondary-btn ${st.sfxVolume > 0 ? 'active-toggle' : ''}" style="min-width:150px">${st.sfxVolume > 0 ? 'CASINO SFX ON' : 'CASINO SFX OFF'}</button>
      </div>
      <div class="audio-slider-row">
        <label for="audio-sfx-vol">${t(lang, 'sfxVolumeLabel')}</label>
        <input id="audio-sfx-vol" type="range" min="0" max="100" value="${Math.round(st.sfxVolume * 100)}" />
        <span id="audio-sfx-val">${Math.round(st.sfxVolume * 100)}%</span>
      </div>
      <div class="modal-actions">
        <button id="audio-mute-btn" class="${st.muted ? 'crimson-cta-btn' : 'gold-cta-btn'}">${st.muted ? t(lang, 'unmuteAll') : t(lang, 'muteAll')}</button>
      </div>
    `;
    this.el.modalBackdrop.classList.remove('hidden');
    document.getElementById('modal-close-x').onclick = () => this.closeModal();
    document.getElementById('audio-ch-jazz').onclick = () => { this.audio.setMusicChannel('jazz'); this.audio.playButtonClick(); this.showAudioModal(); this.refreshHUD(); };
    document.getElementById('audio-ch-lounge').onclick = () => { this.audio.setMusicChannel('lounge'); this.audio.playButtonClick(); this.showAudioModal(); this.refreshHUD(); };
    document.getElementById('audio-ch-off').onclick = () => { this.audio.setMusicChannel('off'); this.audio.playButtonClick(); this.showAudioModal(); this.refreshHUD(); };
    const mv = document.getElementById('audio-music-vol');
    mv.oninput = () => {
      this.audio.setMusicVolume(Number(mv.value) / 100);
      document.getElementById('audio-music-val').textContent = mv.value + '%';
      this.refreshHUD();
    };
    const sv = document.getElementById('audio-sfx-vol');
    sv.oninput = () => {
      this.audio.setSfxVolume(Number(sv.value) / 100);
      document.getElementById('audio-sfx-val').textContent = sv.value + '%';
      this.audio.playButtonClick();
    };
    const sfxToggle = document.getElementById('audio-sfx-toggle');
    sfxToggle.onclick = () => {
      if (this.audio.sfxVolume > 0) {
        this._sfxPrev = this.audio.sfxVolume;
        this.audio.setSfxVolume(0);
      } else {
        this.audio.setSfxVolume(this._sfxPrev || 0.8);
        this.audio.playButtonClick();
      }
      this.showAudioModal();
    };
    document.getElementById('audio-mute-btn').onclick = () => {
      this.audio.toggleMute();
      this.showAudioModal();
      this.refreshHUD();
    };
  }

  // ==========================================================================
  // 1. DAILY 7-DAY CHECK-IN & MEGA BONUS WHEEL MODAL
  // ==========================================================================
  openDailyModal() {
    this.activeModal = 'daily';
    const snap = this.economy.getSnapshot();
    const lang = snap.lang;

    const cardsHtml = GAME_CONFIG.DAILY_REWARDS.map((r) => {
      const isUpcoming = r.day === snap.upcomingDay && snap.isDailyReady;
      const isDone = !snap.isDailyReady
        ? r.day <= snap.checkInStreak
        : r.day < snap.upcomingDay;
      const cls = [
        'streak-card',
        r.isMegaWheel ? 'streak-day7' : '',
        isUpcoming ? 'streak-active' : '',
        isDone ? 'streak-done' : ''
      ].join(' ');

      return `
        <div class="${cls}">
          <div class="streak-day">${r.isMegaWheel ? t(lang, 'day7Mega') : t(lang, 'dayLabel', { day: r.day })}</div>
          <div class="streak-val">${r.isMegaWheel ? '25K – 100K' : '+' + formatChips(r.chips, lang)}</div>
          <div class="streak-sub">${isDone ? '✓' : 'CHIPS'}</div>
        </div>
      `;
    }).join('');

    const upcomingDef = GAME_CONFIG.DAILY_REWARDS[snap.upcomingDay - 1];
    const actionBtnHtml = snap.isDailyReady
      ? `<button id="modal-claim-daily-btn" class="gold-cta-btn">${
          upcomingDef.isMegaWheel
            ? t(lang, 'spinMegaWheelBtn')
            : t(lang, 'claimDailyBtn', { chips: formatChips(upcomingDef.chips, lang) })
        }</button>`
      : `<div id="daily-countdown-live" class="cooldown-pill">...</div>`;

    this.el.modalContent.innerHTML = `
      <button class="modal-close" id="modal-close-x">✕</button>
      <h2 class="modal-title">${t(lang, 'dailyTitle')}</h2>
      <p class="modal-subtitle">${t(lang, 'dailySubtitle')}</p>
      <div class="streak-grid">${cardsHtml}</div>
      <div class="wheel-preview-wrap">
        <canvas id="modal-wheel-canvas" width="280" height="280"></canvas>
        <div class="wheel-pointer-top">▼</div>
      </div>
      <div class="modal-actions">${actionBtnHtml}</div>
    `;
    this.el.modalBackdrop.classList.remove('hidden');
    this._updateTimers();
    this._drawModalWheel(this.wheelAngle);

    document.getElementById('modal-close-x').onclick = () => this.closeModal();
    const claimBtn = document.getElementById('modal-claim-daily-btn');
    if (claimBtn) {
      claimBtn.onclick = async () => {
        if (this.wheelSpinning) return;
        claimBtn.disabled = true;
        const res = await this.economy.claimDaily();
        if (!res.ok) return;

        this.hall.spinLobbyWheelBurst();
        if (res.isMegaWheel) {
          this._animateModalWheelToSegment(res.wheelSegmentIndex, () => {
            this.audio.playWinFanfare('GRAND');
            this.slotManager.spawnCoinRain(this.engine.playerRig.position.x, 2.2, this.engine.playerRig.position.z - 1.2, 0, 160);
            this.showToast(t(lang, 'megaWheelWonToast', { chips: formatChips(res.chipsWon, lang) }), 'vip');
            this.openDailyModal();
          });
        } else {
          this.audio.playWinFanfare('BIG');
          this.showToast(t(lang, 'dailyClaimedToast', { day: res.dayNumber, chips: formatChips(res.chipsWon, lang) }), 'gold');
          this.openDailyModal();
        }
      };
    }
  }

  _drawModalWheel(angleRad = 0) {
    const canvas = document.getElementById('modal-wheel-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const segs = GAME_CONFIG.MEGA_WHEEL_SEGMENTS;
    const cx = 140;
    const cy = 140;
    const segA = (Math.PI * 2) / segs.length;

    ctx.clearRect(0, 0, 280, 280);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);

    segs.forEach((s, i) => {
      const a0 = i * segA - Math.PI / 2;
      const a1 = a0 + segA;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 130, a0, a1);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fbbf24';
      ctx.stroke();

      ctx.save();
      ctx.rotate(a0 + segA / 2);
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.fillStyle = s.accent;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(s.label, 112, 0);
      ctx.restore();
    });

    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#fde047';
    ctx.fill();
    ctx.restore();
  }

  _animateModalWheelToSegment(segIdx, onComplete) {
    this.wheelSpinning = true;
    const segs = GAME_CONFIG.MEGA_WHEEL_SEGMENTS;
    const segA = (Math.PI * 2) / segs.length;
    const targetAngle = (Math.PI * 2 * 6) - (segIdx * segA + segA / 2);
    const startAngle = this.wheelAngle % (Math.PI * 2);
    const startTime = performance.now();
    const dur = 3200;
    let lastTickStep = 0;

    const step = (now) => {
      const p = Math.min(1, (now - startTime) / dur);
      const ease = 1 - Math.pow(1 - p, 3.5);
      this.wheelAngle = startAngle + (targetAngle - startAngle) * ease;
      this._drawModalWheel(this.wheelAngle);

      const tickIdx = Math.floor(this.wheelAngle / segA);
      if (tickIdx !== lastTickStep) {
        lastTickStep = tickIdx;
        this.audio.playWheelTick();
      }

      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        this.wheelSpinning = false;
        if (onComplete) onComplete();
      }
    };
    requestAnimationFrame(step);
  }

  // ==========================================================================
  // 2. TWO-WAY VIP FRIEND REFERRAL MODAL
  // ==========================================================================
  openReferralModal() {
    this.activeModal = 'referral';
    const snap = this.economy.getSnapshot();
    const lang = snap.lang;
    const shareUrl = `${window.location.origin}${window.location.pathname}?ref=${snap.referralCode}`;

    const friendsListHtml = snap.referredFriends.length === 0
      ? `<div class="empty-note">${t(lang, 'noReferralsYet')}</div>`
      : snap.referredFriends.map((f) => `
          <div class="friend-row">
            <span>★ ${f.name} (LVL ${f.level}+)</span>
            <span class="friend-reward">+${formatChips(f.rewardChips, lang)} CHIPS & 2x XP</span>
          </div>
        `).join('');

    const pendingBanner = snap.pendingReferralCode
      ? `<div class="pending-ref-banner">${t(lang, 'referralPendingMsg', { code: snap.pendingReferralCode })}</div>`
      : '';

    this.el.modalContent.innerHTML = `
      <button class="modal-close" id="modal-close-x">✕</button>
      <h2 class="modal-title">${t(lang, 'referralTitle')}</h2>
      <p class="modal-subtitle">${t(lang, 'referralSubtitle')}</p>

      <div class="crown-code-box">
        <div class="code-caption">${t(lang, 'yourCrownCode')}</div>
        <div class="crown-code-big">${snap.referralCode}</div>
        <div class="code-btn-row">
          <button id="btn-copy-code" class="secondary-btn">${t(lang, 'copyCode')}</button>
          <button id="btn-copy-link" class="gold-cta-btn small-cta">${t(lang, 'copyLink')}</button>
        </div>
      </div>

      ${pendingBanner}

      <div class="redeem-box">
        <label class="code-caption" for="friend-code-input">${t(lang, 'haveFriendCode')}</label>
        <div class="code-hint">${t(lang, 'haveFriendCodeHint')}</div>
        <div class="redeem-input-row">
          <input id="friend-code-input" type="text" maxlength="16" placeholder="${t(lang, 'enterCodePlaceholder')}" value="" autocomplete="off" spellcheck="false" />
          <button id="btn-redeem-code" class="gold-cta-btn small-cta">${t(lang, 'redeemBtn')}</button>
        </div>
      </div>

      <div class="friends-list-section">
        <div class="code-caption">${t(lang, 'referredFriendsHeader', { count: snap.referredFriends.length })}</div>
        <div class="friends-list">${friendsListHtml}</div>
      </div>
    `;
    this.el.modalBackdrop.classList.remove('hidden');

    document.getElementById('modal-close-x').onclick = () => this.closeModal();
    document.getElementById('btn-copy-code').onclick = () => {
      navigator.clipboard?.writeText(snap.referralCode);
      this.audio.playButtonClick();
      this.showToast(t(lang, 'copiedToast'), 'info');
    };
    document.getElementById('btn-copy-link').onclick = () => {
      navigator.clipboard?.writeText(shareUrl);
      this.audio.playButtonClick();
      this.showToast(t(lang, 'copiedToast'), 'info');
    };
    const redeemBtn = document.getElementById('btn-redeem-code');
    if (redeemBtn) {
      redeemBtn.onclick = async () => {
        const input = document.getElementById('friend-code-input');
        const val = input.value;
        if (!val || !val.trim()) return;

        // Owner / promo codes are unlimited and independent of the one-shot
        // friend referral, so they are tried first and never lock anything.
        const promo = await this.economy.redeemPromoCode(val);
        if (promo.ok) {
          redeemBtn.disabled = true;
          input.value = '';
          this.audio.playWinFanfare('GRAND');
          this.slotManager.spawnCoinRain(
            this.engine.playerRig.position.x, 2.2,
            this.engine.playerRig.position.z - 1.2, 0, 180
          );
          const key = promo.allUnlocked ? 'promoUnlockToast' : 'promoSuccessToast';
          this.showToast(t(lang, key, { chips: formatChips(promo.chipsGranted, lang) }), 'vip');
          if (promo.allUnlocked) {
            this.refreshHUD();
            this.renderVRWristBoard();
          }
          this.openReferralModal();
          return;
        }

        if (snap.redeemedReferralCode) {
          this.showToast(t(lang, 'promoInvalidToast'), 'warn');
          return;
        }
        const res = await this.economy.submitFriendCode(val);
        if (!res.ok) {
          this.showToast(t(lang, res.reason === 'ALREADY_REDEEMED' ? 'referralAlreadyToast' : 'promoInvalidToast'), 'warn');
          return;
        }
        if (res.status === 'PENDING_LEVEL_2') {
          this.audio.playButtonClick();
          this.showToast(t(lang, 'referralPendingMsg', { code: res.code }), 'info');
        }
        this.openReferralModal();
      };
    }
  }

  // ==========================================================================
  // 3. OBSIDIAN CHIP VAULT (STORE MODAL)
  // ==========================================================================
  openVaultModal() {
    this.activeModal = 'vault';
    const snap = this.economy.getSnapshot();
    const lang = snap.lang;

    const cardsHtml = GAME_CONFIG.CHIP_VAULT_PACKAGES.map((pkg) => {
      const isStarter3x = pkg.id === 'starter_pouch' && !snap.firstPurchaseUsed;
      const displayChips = isStarter3x ? pkg.firstPurchaseChips : pkg.baseChips;
      const pkgTitle = lang === 'no' ? pkg.nameNo : pkg.nameEn;
      const tagBadge = pkg.tagKey && (pkg.id !== 'starter_pouch' || isStarter3x)
        ? `<div class="vault-tag" style="background:${pkg.accent};color:#090d16">${t(lang, pkg.tagKey)}</div>`
        : '';

      return `
        <div class="vault-card ${pkg.popular ? 'vault-popular' : ''}" style="--pkg-accent:${pkg.accent}">
          ${tagBadge}
          <div class="vault-pkg-name">${pkgTitle}</div>
          <div class="vault-pkg-chips">+${formatChips(displayChips, lang)}</div>
          ${isStarter3x ? `<div class="vault-strike">${formatChips(pkg.baseChips, lang)} CHIPS</div>` : '<div class="vault-sub">CHIPS</div>'}
          <button class="gold-cta-btn vault-buy-btn" data-pkg="${pkg.id}">${t(lang, 'buyNow')} • ${pkg.priceDisplay}</button>
        </div>
      `;
    }).join('');

    this.el.modalContent.innerHTML = `
      <button class="modal-close" id="modal-close-x">✕</button>
      <h2 class="modal-title">${t(lang, 'vaultTitle')}</h2>
      <p class="modal-subtitle">${t(lang, 'vaultSubtitle')}</p>
      <div class="vault-grid">${cardsHtml}</div>
    `;
    this.el.modalBackdrop.classList.remove('hidden');

    document.getElementById('modal-close-x').onclick = () => this.closeModal();
    this.el.modalContent.querySelectorAll('.vault-buy-btn').forEach((btn) => {
      btn.onclick = async () => {
        btn.disabled = true;
        const pkgId = btn.getAttribute('data-pkg');
        const platform = this.engine.renderer.xr.isPresenting ? 'webxr_quest' : 'web';
        const res = await this.economy.purchaseVaultPackage(pkgId, platform);
        if (res.ok) {
          this.audio.playWinFanfare('MEGA');
          this.slotManager.spawnCoinRain(
            this.engine.playerRig.position.x,
            2.1,
            this.engine.playerRig.position.z - 1.2,
            this.engine.playerRig.position.y,
            120
          );
          this.showToast(t(lang, 'vaultSuccessToast', { chips: formatChips(res.chipsGranted, lang) }), 'gold');
          this.openVaultModal();
        }
      };
    });
  }

  // ==========================================================================
  // 4. BLACK LABEL FEATURE PASS (BUY BONUS CONFIRMATION)
  // ==========================================================================
  openFeaturePassModal() {
    const m = this.slotManager.activeMachine;
    if (!m || !m.cab.isBlackLabel) return;
    this.activeModal = 'feature';
    const lang = this.economy.state.lang;
    const baseBet = this.slotManager.getBaseBet(m);
    // Prices come from the pay model so the bonus buy keeps the machine's RTP.
    const stdCost = getFeaturePassCost(m.slot, baseBet, 'standard');
    const supCost = getFeaturePassCost(m.slot, baseBet, 'super');
    const stdMult = Math.max(1, Math.round(stdCost / baseBet));
    const supMult = Math.max(1, Math.round(supCost / baseBet));

    this.el.modalContent.innerHTML = `
      <button class="modal-close" id="modal-close-x">✕</button>
      <h2 class="modal-title crimson-title">${t(lang, 'fpTitle')} — ${m.slot.name}</h2>
      <p class="modal-subtitle">${t(lang, 'fpSubtitle')}</p>
      <div class="fp-grid">
        <div class="fp-card">
          <h3>${t(lang, 'fpStandardTitle')}</h3>
          <p>${t(lang, 'fpStandardDesc')}</p>
          <div class="fp-price">${t(lang, 'fpCost', { chips: formatChips(stdCost, lang), mult: stdMult })}</div>
          <button id="fp-buy-std" class="gold-cta-btn">${t(lang, 'fpConfirm')}</button>
        </div>
        <div class="fp-card fp-super">
          <div class="vault-tag" style="background:#ef4444;color:#fff">MAX VOLATILITY</div>
          <h3>${t(lang, 'fpSuperTitle')}</h3>
          <p>${t(lang, 'fpSuperDesc')}</p>
          <div class="fp-price">${t(lang, 'fpCost', { chips: formatChips(supCost, lang), mult: supMult })}</div>
          <button id="fp-buy-sup" class="crimson-cta-btn">${t(lang, 'fpConfirm')}</button>
        </div>
      </div>
    `;
    this.el.modalBackdrop.classList.remove('hidden');

    document.getElementById('modal-close-x').onclick = () => this.closeModal();
    document.getElementById('fp-buy-std').onclick = () => {
      this.closeModal();
      this.slotManager.buyFeaturePass('standard');
    };
    document.getElementById('fp-buy-sup').onclick = () => {
      this.closeModal();
      this.slotManager.buyFeaturePass('super');
    };
  }

  // ==========================================================================
  // 5. PAYTABLE & BESPOKE VECTOR SYMBOL GUIDE MODAL
  // ==========================================================================
  async openPaytableModal() {
    const m = this.slotManager.activeMachine;
    if (!m) return;
    this.activeModal = 'paytable';
    const lang = this.economy.state.lang;
    const s = m.slot;
    const targetSlotId = s.id;
    const baseBet = this.slotManager.getBaseBet(m);
    const mechs = lang === 'no' ? s.mechanicsNo : s.mechanicsEn;
    // The RTP shown is the simulated, certified value from the pay model —
    // never a marketing placeholder.
    const tuning = getSlotMathTuning(s);
    const rtpVal = Number(tuning.rtp || 95).toFixed(1);

    this.el.modalContent.innerHTML = `
      <button class="modal-close" id="modal-close-x" aria-label="Close">✕</button>
      <h2 class="modal-title">${s.name}</h2>
      <p class="modal-subtitle">${lang === 'no' ? s.descNo : s.descEn}</p>
      <div class="pt-meta-row">
        <div class="pt-stat"><span>${t(lang, 'ptVolatility')}</span><strong>${s.volatility}</strong></div>
        <div class="pt-stat"><span>${t(lang, 'ptMaxWin')}</span><strong>${s.maxWinMult.toLocaleString('en-US')}x</strong></div>
        <div class="pt-stat"><span>${t(lang, 'ptEngine')}</span><strong>${s.grid.cols}x${s.grid.rows}</strong></div>
        <div class="pt-stat"><span>${t(lang, 'rtpLabel')}</span><strong>~${rtpVal}%</strong></div>
      </div>
      <div class="pt-mech-box">
        <div class="code-caption">${t(lang, 'ptMechanicsHeader')}</div>
        <ul>${mechs.map((item) => `<li>${item}</li>`).join('')}</ul>
      </div>
      <div class="code-caption">${t(lang, 'ptSymbolPayouts')}</div>
      <div id="pt-symbols-grid" class="pt-sym-grid"></div>
    `;
    this.el.modalBackdrop.classList.remove('hidden');
    document.getElementById('modal-close-x').onclick = () => this.closeModal();

    let vramEntry = this.slotManager.vramManager.getEntry(targetSlotId);
    if (!vramEntry?.symbolsImg) {
      await this.slotManager.vramManager.ensureHighResLoaded(targetSlotId);
      vramEntry = this.slotManager.vramManager.getEntry(targetSlotId);
    }
    if (this.activeModal !== 'paytable' || this.slotManager.activeMachine?.slot.id !== targetSlotId) {
      return;
    }

    const symGrid = document.getElementById('pt-symbols-grid');
    if (!symGrid) return;
    symGrid.innerHTML = '';

    for (const sym of s.symbols.slice(0, 10)) {
      const card = document.createElement('div');
      card.className = 'pt-sym-card';
      const preview = document.createElement('canvas');
      preview.width = 76;
      preview.height = 76;
      const pctx = preview.getContext('2d');
      if (!drawAtlasSymbol(pctx, vramEntry?.symbolsImg, sym.atlasIndex, 0, 0, 76, 76)) {
        pctx.fillStyle = sym.color || '#fbbf24';
        pctx.fillRect(8, 8, 60, 60);
      }

      const info = document.createElement('div');
      const sName = lang === 'no' ? sym.nameNo : sym.nameEn;
      // Low symbols on a Black Label machine start paying at 4 or 5 of a kind.
      // The table states the real minimum, so what is displayed is what pays.
      const minLen = sym.tier === 'low' ? tuning.lowFrom : (sym.tier === 'high' ? tuning.highFrom : 3);
      const pays = sym.pay.slice(0, 3).map((p, i) => `${minLen + i}x: ${formatChips(baseBet * p, lang)}`).join(' • ');
      info.innerHTML = `
        <div class="pt-sym-name">${sName}</div>
        <div class="pt-sym-pays">${pays}</div>
      `;
      card.appendChild(preview);
      card.appendChild(info);
      symGrid.appendChild(card);
    }
  }

  // ==========================================================================
  // 6. OWNER DEMO & QA TOOLS MODAL
  // ==========================================================================
  openDemoModal() {
    this.activeModal = 'demo';
    const lang = this.economy.state.lang;

    const machineBtnsHtml = this.cabinetBuilder.cabinets.map((c) => `
      <button class="secondary-btn demo-jump-slot" data-slot="${c.slot.id}" style="font-size:0.74rem;padding:7px 9px">
        #${String(c.slot.index).padStart(2, '0')} [${c.cabinetType}] ${c.slot.name}
      </button>
    `).join('');

    this.el.modalContent.innerHTML = `
      <button class="modal-close" id="modal-close-x">✕</button>
      <h2 class="modal-title">${t(lang, 'demoTitle')}</h2>
      <p class="modal-subtitle">${t(lang, 'demoDesc')}</p>
      <div class="demo-btn-grid">
        <button id="demo-ready-daily" class="secondary-btn">${t(lang, 'demoReadyDaily')}</button>
        <button id="demo-day7" class="secondary-btn">${t(lang, 'demoJumpDay7')}</button>
        <button id="demo-referral" class="secondary-btn">${t(lang, 'demoSimReferral')}</button>
        <button id="demo-lvl5" class="secondary-btn">${t(lang, 'demoLvlPlus5')}</button>
        <button id="demo-lvl50" class="gold-cta-btn small-cta">${t(lang, 'demoUnlockAllVip')}</button>
        <button id="demo-force-bonus" class="secondary-btn">${t(lang, 'demoForceBonus')}</button>
        <button id="demo-mega-win" class="crimson-cta-btn">${t(lang, 'demoForceMegaWin')}</button>
        <button id="demo-reset" class="secondary-btn">${t(lang, 'demoResetProfile')}</button>
      </div>
      <div class="code-caption" style="margin-top:16px">QUICK-FOCUS ANY CABINET (1–20)</div>
      <div class="demo-btn-grid" style="grid-template-columns:repeat(auto-fill,minmax(185px,1fr))">${machineBtnsHtml}</div>
    `;
    this.el.modalBackdrop.classList.remove('hidden');

    this.el.modalContent.querySelectorAll('.demo-jump-slot').forEach((btn) => {
      btn.onclick = async () => {
        const sid = btn.getAttribute('data-slot');
        const cab = this.cabinetBuilder.cabinets.find((x) => x.slot.id === sid);
        if (cab) {
          if (cab.isLocked) await this.economy.demoJumpToLevel(cab.slot.unlockLevel);
          this.closeModal();
          this.engine.focusCabinet(cab);
          await this.slotManager.setActiveCabinet(cab);
        }
      };
    });

    document.getElementById('modal-close-x').onclick = () => this.closeModal();
    document.getElementById('demo-ready-daily').onclick = async () => {
      await this.economy.demoUnlockDailyNow();
      this.openDailyModal();
    };
    document.getElementById('demo-day7').onclick = async () => {
      await this.economy.demoSetDay7MegaWheel();
      this.openDailyModal();
    };
    document.getElementById('demo-referral').onclick = async () => {
      await this.economy.demoSimulateFriendLevel2();
      this.audio.playWinFanfare('MEGA');
      this.showToast(t(lang, 'referralSuccessToast'), 'gold');
      this.openReferralModal();
    };
    document.getElementById('demo-lvl5').onclick = async () => {
      await this.economy.demoJumpToLevel(this.economy.state.level + 5);
    };
    document.getElementById('demo-lvl50').onclick = async () => {
      await this.economy.demoJumpToLevel(50);
      this.closeModal();
    };
    document.getElementById('demo-force-bonus').onclick = () => {
      this.slotManager.forceNextBonus = true;
      this.closeModal();
      this.showToast('Next spin guaranteed to land 3+ Scatters!', 'gold');
    };
    document.getElementById('demo-mega-win').onclick = () => {
      this.closeModal();
      this.slotManager.demoTriggerMegaWin();
    };
    document.getElementById('demo-reset').onclick = async () => {
      await this.economy.demoResetProfile();
      window.location.reload();
    };
  }
}
