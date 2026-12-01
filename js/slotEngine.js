// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/slotEngine.js
// Complete 10-Engine Slot Mathematics & Visual Renderer w/ Meta Quest VRAM
// Protection (Lazy-Load `bg.webp` + `symbols.webp`, LRU `.dispose()` > 3 Slots,
// 60–90 FPS Active Screen + 1-per-4th-Frame Background Scheduler, 3D Drum Reels
// for Type C Stepper, and Pre-Allocated 180-Coin THREE.InstancedMesh Pool)
// ============================================================================

import * as THREE from 'three';
import { GAME_CONFIG, formatChips, formatCompact, t } from './config.js';
import { ARCHETYPE_IDS, getSlotArchetype } from './renderers/archetypeRegistry.js';
import {
  createParticlePool,
  drawBackdropAndTint,
  drawFooterMeters,
  drawBonusIntroOrOutroOverlay
} from './renderers/sharedFX.js';
import { renderLockdownArchetype } from './renderers/archetypeLockdown.js';
import { renderExcavationArchetype } from './renderers/archetypeExcavation.js';
import { renderPistonDuelArchetype } from './renderers/archetypePistonDuel.js';
import { renderSkyDropArchetype } from './renderers/archetypeSkyDrop.js';
import { renderBookCollectorArchetype } from './renderers/archetypeBookCollector.js';
import { renderStepperWheelArchetype } from './renderers/archetypeStepperWheel.js';

// Pre-allocated vectors/matrices — ZERO per-frame allocations in animation loop!
const _viewerPos = new THREE.Vector3();
const _viewerFwd = new THREE.Vector3();
const _toCab = new THREE.Vector3();
const _coinMat = new THREE.Matrix4();
const _coinPos = new THREE.Vector3();
const _coinQuat = new THREE.Quaternion();
const _coinEuler = new THREE.Euler();
const _coinScale = new THREE.Vector3(1, 1, 1);
const _zeroScaleMat = new THREE.Matrix4().makeScale(0, 0, 0);
const _protectedSet = new Set();

// Pure pay model lives in ./slotMath.js (no THREE import) so it can be audited
// headlessly by scripts/sim_rtp.mjs. Re-exported here for backwards compatibility.
import {
  pickWeightedSymbol,
  simulateSingleSpinMath,
  getFeaturePassCost,
  MAX_BONUS_SPINS_PER_ROUND
} from './slotMath.js';

export { pickWeightedSymbol, simulateSingleSpinMath, MAX_BONUS_SPINS_PER_ROUND };

// ---------------------------------------------------------------------------
// LOCKED STATE MACHINE
//   IDLE -> SPINNING -> EVALUATING -> BONUS -> PAYOUT(EFFECT_PAUSE) -> IDLE
// Every phase change goes through _setPhase(), which validates the edge and
// counts violations. A spin result is consumed exactly once, so a double click
// on SPIN / AUTO / MAX BET / EXIT can never pay a round twice.
// ---------------------------------------------------------------------------
export const PHASE_GRAPH = {
  IDLE: ['SPINNING'],
  SPINNING: ['EVALUATING'],
  EVALUATING: ['BONUS', 'CELEBRATING', 'EFFECT_PAUSE', 'IDLE'],
  BONUS: ['CELEBRATING', 'EFFECT_PAUSE', 'IDLE'],
  CELEBRATING: ['EFFECT_PAUSE', 'IDLE', 'BONUS'],
  EFFECT_PAUSE: ['IDLE', 'SPINNING']
};
export const MAX_FREE_SPINS_QUEUE = 40;
export const MAX_AUTO_SPINS = 100;

export class SlotEngineManager {
  constructor({ engine, cabinetBuilder, hall, economy, audio, vramManager }) {
    this.engine = engine;
    this.cabinetBuilder = cabinetBuilder;
    this.hall = hall;
    this.economy = economy;
    this.audio = audio;
    this.vramManager = vramManager;

    this.machines = new Map();
    this.activeMachine = null;
    this.forceNextBonus = false;

    this._frameCounter = 0;
    this._bgCabinetCursor = 0;

    this.onStateUpdate = null;
    this.onInsufficientChips = null;
    this.onWinCelebration = null;

    this._initCoinRainPool();
    this._initFloating3DWinBanner();
    this._initAllMachines();
  }

  _initCoinRainPool() {
    this.maxCoins = 180;
    const coinGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.014, 16);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#ffe57f',
      emissive: '#d97706',
      emissiveIntensity: 0.55,
      metalness: 0.95,
      roughness: 0.14,
      envMapIntensity: 2.1
    });

    this.coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, this.maxCoins);
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinMesh.frustumCulled = false;

    this.coins = [];
    for (let i = 0; i < this.maxCoins; i++) {
      this.coinMesh.setMatrixAt(i, _zeroScaleMat);
      this.coins.push({
        active: false,
        x: 0, y: 0, z: 0,
        vx: 0, vy: 0, vz: 0,
        rx: 0, ry: 0, rz: 0,
        vrx: 0, vry: 0,
        floorY: 0.02,
        life: 0,
        maxLife: 3.2
      });
    }
    this.coinMesh.instanceMatrix.needsUpdate = true;
    this.engine.scene.add(this.coinMesh);
  }

  _initFloating3DWinBanner() {
    this.winBannerCanvas = document.createElement('canvas');
    this.winBannerCanvas.width = 1024;
    this.winBannerCanvas.height = 256;
    this.winBannerTex = new THREE.CanvasTexture(this.winBannerCanvas);
    this.winBannerTex.colorSpace = THREE.SRGBColorSpace;

    this.winBannerSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.winBannerTex, transparent: true, toneMapped: false, depthTest: false })
    );
    this.winBannerSprite.scale.set(1.56, 0.40, 1);
    this.winBannerSprite.visible = false;
    this.winBannerTimer = 0;
    this._winBannerMachine = null;
    this._winBannerBaseY = 2.18;
    this.engine.scene.add(this.winBannerSprite);
  }

  _drawFloating3DBanner(tierText, chipsWon, elapsed = 0) {
    const ctx = this.winBannerCanvas.getContext('2d');
    const W = 1024;
    const H = 256;
    ctx.clearRect(0, 0, W, H);

    // Rich obsidian plaque with warm gold radial aura
    const bgGrad = ctx.createLinearGradient(0, 18, 0, H - 18);
    bgGrad.addColorStop(0, 'rgba(18, 20, 36, 0.96)');
    bgGrad.addColorStop(0.5, 'rgba(9, 11, 22, 0.97)');
    bgGrad.addColorStop(1, 'rgba(16, 14, 24, 0.96)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(54, 18, W - 108, H - 36);

    // Animated golden shimmer border
    const shimmerPos = ((elapsed * 0.75) % 1.4) - 0.2;
    const borderGrad = ctx.createLinearGradient(54, 18, W - 54, H - 18);
    borderGrad.addColorStop(0, '#b45309');
    borderGrad.addColorStop(Math.max(0.01, Math.min(0.95, shimmerPos - 0.14)), '#f59e0b');
    borderGrad.addColorStop(Math.max(0.02, Math.min(0.97, shimmerPos)), '#fef9c3');
    borderGrad.addColorStop(Math.max(0.03, Math.min(0.99, shimmerPos + 0.14)), '#fde047');
    borderGrad.addColorStop(1, '#b45309');

    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 9;
    ctx.strokeRect(54, 18, W - 108, H - 36);

    ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(66, 30, W - 132, H - 60);

    // Corner gold diamonds
    const corners = [[66, 30], [W - 66, 30], [66, H - 30], [W - 66, H - 30]];
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < corners.length; i++) {
      const [cx, cy] = corners[i];
      ctx.beginPath();
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx + 8, cy);
      ctx.lineTo(cx, cy + 8);
      ctx.lineTo(cx - 8, cy);
      ctx.closePath();
      ctx.fill();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(250, 204, 21, 0.72)';
    ctx.shadowBlur = 16;
    ctx.font = '900 62px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#fde047';
    ctx.fillText(tierText, W / 2, 106, W - 180);

    ctx.shadowColor = 'rgba(255, 255, 255, 0.35)';
    ctx.shadowBlur = 10;
    ctx.font = '900 58px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`+${formatChips(Math.round(chipsWon), this.economy.state.lang)} CHIPS`, W / 2, 188, W - 180);
    ctx.restore();

    this.winBannerTex.needsUpdate = true;
  }

  _showFloating3DBanner(cab, tierText, chipsWon, machine = null, elapsed = 0) {
    this._drawFloating3DBanner(tierText, chipsWon, elapsed);
    const fx = cab.slot.pos.x + Math.sin(cab.slot.pos.rotY) * 0.62;
    const fz = cab.slot.pos.z + Math.cos(cab.slot.pos.rotY) * 0.62;
    this._winBannerBaseY = cab.slot.pos.y + 2.22;
    this.winBannerSprite.position.set(fx, this._winBannerBaseY, fz);
    this.winBannerSprite.visible = true;
    this.winBannerTimer = 3.8;
    this._winBannerMachine = machine;
  }

  spawnCoinRain(originX, originY, originZ, floorY = 0, count = 150) {
    let spawned = 0;
    for (let i = 0; i < this.maxCoins && spawned < count; i++) {
      const c = this.coins[i];
      if (c.active && c.life < c.maxLife * 0.65) continue;
      c.active = true;
      c.life = 0;
      c.maxLife = 2.6 + Math.random() * 1.4;
      c.floorY = floorY + 0.03;

      const angle = Math.random() * Math.PI * 2;
      const spread = 0.16 + Math.random() * 0.78;
      c.x = originX + Math.cos(angle) * spread * 0.35;
      c.y = originY + Math.random() * 0.45;
      c.z = originZ + Math.sin(angle) * spread * 0.35;
      c.vx = Math.cos(angle) * (0.7 + Math.random() * 2.0);
      c.vy = 2.4 + Math.random() * 3.5;
      c.vz = Math.sin(angle) * (0.7 + Math.random() * 2.0);
      c.rx = Math.random() * Math.PI;
      c.ry = Math.random() * Math.PI;
      c.rz = Math.random() * Math.PI;
      c.vrx = 7 + Math.random() * 10;
      c.vry = 7 + Math.random() * 10;
      spawned++;
    }
  }

  /** Number of coins currently flying — must return to 0 after a celebration. */
  getActiveCoinCount() {
    let n = 0;
    for (let i = 0; i < this.coins.length; i++) if (this.coins[i].active) n++;
    return n;
  }

  /** Hard reset of the 3D coin rain (leaving a machine / aborting a celebration). */
  clearCoinRain() {
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      if (!c.active) continue;
      c.active = false;
      c.life = c.maxLife;
      this.coinMesh.setMatrixAt(i, _zeroScaleMat);
    }
    this.coinMesh.instanceMatrix.needsUpdate = true;
    this.winBannerSprite.visible = false;
    this.winBannerTimer = 0;
    this._winBannerMachine = null;
  }

  _initAllMachines() {
    for (const cab of this.cabinetBuilder.cabinets) {
      const slot = cab.slot;
      const isVip = slot.zone === 'vip_lounge';
      const cols = slot.grid.cols;
      const maxRows = slot.grid.rows;
      const colHeights = slot.grid.rowMask ? [...slot.grid.rowMask] : Array.from({ length: cols }, () => maxRows);

      const state = {
        cab,
        slot,
        cols,
        maxRows,
        colHeights,
        betSteps: isVip ? GAME_CONFIG.VIP_BET_STEPS : GAME_CONFIG.BET_STEPS,
        betIndex: isVip ? 0 : 2,
        overdrive: false,
        turbo: false,
        autoSpinsRemaining: 0,
        phase: 'IDLE',
        phaseTimer: 0,
        excavationRowsUnlocked: slot.grid.activeStartRows || maxRows,
        sixthReelUnlocked: !slot.hasLockedSixthReel,
        podsUnlocked: false,
        freeSpinsLeft: 0,
        freeSpinsTotal: 0,
        vaultRespinsLeft: 0,
        stickyWildCols: [],
        stickyRespinsLeft: 0,
        inStickyRespin: false,
        globalMultiplier: 1,
        chosenRelicId: null,
        purgedLowCount: 0,
        gridCells: [],
        reelStates: [],
        nearMissActive: false,
        nearMissSoundTimer: 0,
        fxBanner: null,
        sawbladeFxTimer: 0,
        sawbladeRow: 1,
        cleaverSlashTimer: 0,
        halvingBladeTimer: 0,
        detonatorFx: [],
        torpedoFxTimer: 0,
        subwayCarts: new Array(cols).fill(''),
        subwayDropTimer: 0,
        cascadeFxTimer: 0,
        cascadeStepsActive: 0,
        cascadePopups: [],
        expandedColFxTimer: 0,
        expandedCols: [],
        vaultLockedOrbs: [],
        vaultLockFxTimer: 0,
        collectorArcs: [],
        collectorArcTimer: 0,
        collectorCount: 0,
        bioShiftFxTimer: 0,
        pistonFxTimer: 0,
        podUnlockFxTimer: 0,
        activeWaysCount: 0,
        bonusSpinsPlayed: 0,
        fsmViolations: 0,
        lastPhase: 'IDLE',
        lastWin: 0,
        celebrationTargetWin: 0,
        celebrationDisplayWin: 0,
        celebrationTier: 'WIN',
        archetype: getSlotArchetype(slot),
        _ambientParticles: createParticlePool(slot),
        inBonusSession: false,
        inBonusCollectorView: false,
        bonusSessionWin: 0,
        bonusSessionSpins: 0,
        bonusIntroTimer: 0,
        bonusOutroTimer: 0,
        bookCeremonyTimer: 0,
        bookFlipSoundStep: -1,
        wheelBonusTimer: 0,
        wheelTickStep: -1,
        wheelTargetAngle: 0.42,
        duelFxTimer: 0,
        duelTargets: [],
        orbZapTimer: 0,
        displayTotalOrbMult: 1,
        cascadeMaxTimer: 1.75,
        prevWildPositions: [],
        wildJumpArcs: [],
        wildJumpTimer: 0,
        winRollupValue: 0,
        winRollupTimer: 0,
        seatAmbientTimer: 0,
        _pistonStepPlayed: 0,
        _detonatorBlastPlayed: false
      };

      for (let c = 0; c < cols; c++) {
        state.reelStates.push({
          spinning: false,
          stopTime: 0,
          scrollOffset: 0,
          bounceTime: 99,
          hasScatter: false
        });
      }

      // Curated showcase symbols on boot
      const cells = [];
      for (let c = 0; c < cols; c++) {
        const colArr = [];
        for (let r = 0; r < maxRows; r++) {
          const sym = slot.symbols[(c * 2 + r + 4) % 10];
          colArr.push({
            sym,
            splitWays: 1,
            mult: 1,
            cashVal: 0,
            voltageFrame: false,
            isWinning: false
          });
        }
        cells.push(colArr);
      }
      state.gridCells = cells;
      state.activeWaysCount = this._computeWays(state);
      this.machines.set(slot.id, state);
      this.vramManager.bindCabinet(slot.id, cab);
    }
  }

  /** Validated phase transition. Never allows an illegal edge silently. */
  _setPhase(m, next) {
    if (!m || m.phase === next) return next;
    const allowed = PHASE_GRAPH[m.phase];
    if (!allowed || !allowed.includes(next)) {
      m.fsmViolations++;
      // Recover into a legally reachable state instead of stranding the machine.
      if (m.phase === 'SPINNING') m.phase = 'EVALUATING';
      const retry = PHASE_GRAPH[m.phase];
      if (!retry || !retry.includes(next)) return m.phase;
    }
    m.lastPhase = m.phase;
    m.phase = next;
    return next;
  }

  _computeWays(m) {
    if (m.slot.engineType === 'classic_stepper') return 5;
    if (m.slot.engineType === 'scatter_cascade') return m.cols * m.maxRows;
    const activeCols = (m.slot.hasLockedSixthReel && !m.sixthReelUnlocked) ? m.cols - 1 : m.cols;
    let ways = 1;
    for (let c = 0; c < activeCols; c++) {
      const rLim = m.slot.hasExcavationGrid ? m.excavationRowsUnlocked : m.colHeights[c];
      let units = 0;
      for (let r = 0; r < rLim; r++) units += m.gridCells[c][r].splitWays;
      ways *= Math.max(1, units);
    }
    return ways;
  }

  getMachineByCabinet(cab) {
    return this.machines.get(cab.slot.id) || null;
  }

  /**
   * The active machine shows its own 1024x1024 live screen mesh (nudged 4 mm
   * toward the player so it covers its atlas tile with no z-fighting); every
   * other machine is drawn by the shared screen atlas.
   */
  _setLiveScreen(cab) {
    if (this._liveCab && this._liveCab !== cab) {
      const prev = this._liveCab;
      for (const m of prev.screenMeshes || []) {
        m.position.z = prev._screenBaseZ !== undefined ? prev._screenBaseZ : m.position.z;
        m.visible = false;
      }
    }
    this._liveCab = cab;
    if (!cab) return;
    for (const m of cab.screenMeshes || []) {
      if (cab._screenBaseZ === undefined) cab._screenBaseZ = m.position.z;
      m.position.z = cab._screenBaseZ + 0.004;
      m.visible = true;
    }
  }

  async setActiveCabinet(cab) {
    this._setLiveScreen(cab || null);
    if (!cab) {
      if (this.activeMachine) this.activeMachine.autoSpinsRemaining = 0;
      this.audio.setBonusMusicMode?.(false);
      // Exit must leave zero live particles behind: pool back to 0 active coins
      // and the floating banner hidden, otherwise the sprite lingers in VR.
      this.clearCoinRain();
      this.activeMachine = null;
      this._notifyUI();
      return;
    }
    const prevMachine = this.activeMachine;
    const m = this.getMachineByCabinet(cab);
    this.activeMachine = m;
    if (m) {
      m.seatAmbientTimer = 1.6;
      this.audio.setMachineProfile(m.slot);
      if (prevMachine !== m && typeof this.audio.playMachineSelect === 'function') {
        this.audio.playMachineSelect(m.slot);
      }
      this.audio.setBonusMusicMode?.(Boolean(m.inBonusSession && m.freeSpinsLeft > 0), m.archetype);
    }
    this._notifyUI();
    if (m) {
      await this.vramManager.ensureHighResLoaded(m.slot.id, () => {
        this._renderCabinetScreen(m, performance.now() * 0.001);
      });
      this._renderCabinetScreen(m, performance.now() * 0.001);
    }
  }

  getBaseBet(m = this.activeMachine) {
    if (!m) return 50;
    return m.betSteps[m.betIndex] || m.betSteps[0];
  }

  getTotalSpinCost(m = this.activeMachine) {
    if (!m) return 50;
    if (m.freeSpinsLeft > 0 || m.vaultRespinsLeft > 0 || m.stickyRespinsLeft > 0) return 0;
    const base = this.getBaseBet(m);
    return m.overdrive ? Math.round(base * GAME_CONFIG.OVERDRIVE_BET_MULT) : base;
  }

  /** True while the machine must not accept bet / mode changes. */
  _isRoundLocked(m) {
    return !!m && (m.phase !== 'IDLE' || m.freeSpinsLeft > 0 || m.vaultRespinsLeft > 0 ||
      m.stickyRespinsLeft > 0 || m.autoSpinsRemaining > 0);
  }

  changeBet(delta, cab = null) {
    const m = cab ? this.getMachineByCabinet(cab) : this.activeMachine;
    if (!m || this._isRoundLocked(m)) return;
    m.betIndex = Math.max(0, Math.min(m.betSteps.length - 1, m.betIndex + delta));
    this.audio.playButtonClick('gold');
    this._renderCabinetScreen(m, performance.now() * 0.001);
    this._notifyUI();
  }

  setMaxBet(cab = null) {
    const m = cab ? this.getMachineByCabinet(cab) : this.activeMachine;
    if (!m || this._isRoundLocked(m)) return;
    let bestIdx = 0;
    for (let i = 0; i < m.betSteps.length; i++) {
      const cost = m.overdrive ? Math.round(m.betSteps[i] * GAME_CONFIG.OVERDRIVE_BET_MULT) : m.betSteps[i];
      if (this.economy.canAfford(cost)) bestIdx = i;
    }
    m.betIndex = bestIdx;
    this.audio.playButtonClick('heavy');
    this._renderCabinetScreen(m, performance.now() * 0.001);
    this._notifyUI();
  }

  toggleOverdrive(cab = null) {
    const m = cab ? this.getMachineByCabinet(cab) : this.activeMachine;
    if (!m || !m.cab.isBlackLabel || this._isRoundLocked(m)) return;
    m.overdrive = !m.overdrive;
    this.cabinetBuilder.setOverdriveVisual(m.cab, m.overdrive);
    this.audio.playButtonClick('switch');
    this._renderCabinetScreen(m, performance.now() * 0.001);
    this._notifyUI();
  }

  toggleTurbo(cab = null) {
    const m = cab ? this.getMachineByCabinet(cab) : this.activeMachine;
    if (!m) return false;
    m.turbo = !m.turbo;
    this.audio.playButtonClick('switch');
    this._renderCabinetScreen(m, performance.now() * 0.001);
    this._notifyUI();
    return m.turbo;
  }

  slamStop(cab = null) {
    const m = cab ? this.getMachineByCabinet(cab) : this.activeMachine;
    if (!m || m.phase !== 'SPINNING') return false;
    let idx = 0;
    let slammed = false;
    for (let c = 0; c < m.cols; c++) {
      const rs = m.reelStates[c];
      if (rs.spinning) {
        rs.stopTime = Math.min(rs.stopTime, m.phaseTimer + 0.015 + idx * 0.025);
        idx++;
        slammed = true;
      }
    }
    if (!slammed) return false;
    m.nearMissActive = false;
    if (m.freeSpinsLeft === 0) m.cab.beaconActive = false;
    if (typeof this.audio.playSlamStop === 'function') {
      this.audio.playSlamStop();
    } else {
      this.audio.playReelStop(0, false, m.cab.isBlackLabel);
    }
    this.cabinetBuilder.triggerButtonPress?.(m.cab, 'spin');
    return true;
  }

  toggleAutoSpin(count = 25, cab = null) {
    const m = cab ? this.getMachineByCabinet(cab) : this.activeMachine;
    if (!m) return;
    if (m.autoSpinsRemaining > 0) {
      m.autoSpinsRemaining = 0;
      this.audio.playButtonClick('gold');
      this._notifyUI();
      return;
    }
    m.autoSpinsRemaining = Math.max(1, Math.min(MAX_AUTO_SPINS, Math.floor(count) || 1));
    this.audio.playButtonClick('gold');
    if (m.phase === 'IDLE' || m.phase === 'EFFECT_PAUSE') this.requestSpin(m.cab);
    this._notifyUI();
  }

  buyFeaturePass(tier = 'standard') {
    const m = this.activeMachine;
    if (!m || !m.cab.isBlackLabel || m.phase !== 'IDLE' || m.freeSpinsLeft > 0 || m.stickyRespinsLeft > 0) return false;
    const baseBet = this.getBaseBet(m);
    // Price comes from the pay model itself, so the bonus buy keeps the same
    // certified RTP as the machine (see scripts/tune_math.mjs).
    const cost = getFeaturePassCost(m.slot, baseBet, tier);
    if (!this.economy.spendChips(cost)) {
      if (this.onInsufficientChips) this.onInsufficientChips();
      return false;
    }
    this.economy.flush();
    this.audio.playWinFanfare('BIG');
    this.economy.awardSpinXp(cost * 0.35);
    this.requestSpin(m.cab, { featureBuyTier: tier, alreadyPaid: true });
    return true;
  }

  requestSpin(cab = null, opts = {}) {
    const m = cab ? this.getMachineByCabinet(cab) : this.activeMachine;
    if (!m || m.cab.isLocked) return false;
    if (this._resolvingSpin) return false; // re-entrancy guard (double click)

    // 1. Slam-stop cleanly if already spinning!
    if (m.phase === 'SPINNING') {
      return this.slamStop(m.cab);
    }

    // 2. Skip remainder of celebration count-up cleanly after 0.35s!
    if (m.phase === 'CELEBRATING') {
      if (m.phaseTimer > 0.35) {
        m.celebrationDisplayWin = m.celebrationTargetWin;
        m.winRollupValue = m.lastWin;
        m.winRollupTimer = 0;
        m.bonusIntroTimer = 0;
        m.bookCeremonyTimer = 0;
        m.wheelBonusTimer = 0;
        m.phaseTimer = 99;
        if (this._winBannerMachine === m) {
          this._drawFloating3DBanner(m.celebrationTier, m.celebrationTargetWin, performance.now() * 0.001);
          this.winBannerTimer = Math.min(this.winBannerTimer, 0.55);
        }
        this.audio.playButtonClick('gold');
        this.cabinetBuilder.triggerButtonPress?.(m.cab, opts.viaLever ? 'lever' : 'spin');
        this._renderCabinetScreen(m, performance.now() * 0.001);
        this._notifyUI();
        return true;
      }
      return false;
    }

    // 3. Fast-forward short EFFECT_PAUSE (including Bonus Intro / Outro) so SPIN is NEVER dead!
    if (m.phase === 'EFFECT_PAUSE') {
      m.bonusIntroTimer = 0;
      m.bonusOutroTimer = 0;
      m.bookCeremonyTimer = 0;
      m.wheelBonusTimer = 0;
      m.winRollupValue = m.lastWin;
      m.winRollupTimer = 0;
      m.phase = 'IDLE';
      m.phaseTimer = 0;
    } else if (m.phase !== 'IDLE') {
      return false;
    }

    this.vramManager.ensureHighResLoaded(m.slot.id);

    const isStickyRespin = m.stickyRespinsLeft > 0 && !opts.featureBuyTier;
    const inBonus = m.freeSpinsLeft > 0 || m.vaultRespinsLeft > 0;
    const isFreeSpin = inBonus || isStickyRespin;
    const baseBet = this.getBaseBet(m);
    const cost = opts.alreadyPaid ? 0 : this.getTotalSpinCost(m);

    if (!isFreeSpin && !opts.alreadyPaid) {
      if (!this.economy.spendChips(cost)) {
        m.autoSpinsRemaining = 0;
        if (this.onInsufficientChips) this.onInsufficientChips();
        this._notifyUI();
        return false;
      }
      // The wager is committed to storage BEFORE the reels resolve: refreshing
      // mid-spin can never rewind a bet (and can never farm a free spin).
      this.economy.flush();
      this.economy.awardSpinXp(cost);
    }

    if (!cab || this.activeMachine === m) this.audio.setMachineProfile(m.slot);
    this.cabinetBuilder.triggerButtonPress?.(m.cab, opts.viaLever ? 'lever' : 'spin');
    if (opts.viaLever) {
      this.cabinetBuilder.triggerLeverPull(m.cab);
      this.audio.playLeverPull();
    } else {
      this.audio.playButtonClick('heavy');
    }
    if (typeof this.audio.playSpinStart === 'function') this.audio.playSpinStart();

    if (isStickyRespin) {
      m.stickyRespinsLeft--;
      m.inStickyRespin = true;
    } else {
      m.inStickyRespin = false;
      m.stickyWildCols = [];
      if (m.freeSpinsLeft > 0) { m.freeSpinsLeft--; m.bonusSpinsPlayed++; }
      else if (m.vaultRespinsLeft > 0) m.vaultRespinsLeft--;
      else {
        m.bonusSpinsPlayed = 0;
        m.globalMultiplier = 1;
        m.excavationRowsUnlocked = m.slot.grid.activeStartRows || m.maxRows;
        m.sixthReelUnlocked = !m.slot.hasLockedSixthReel;
        m.podsUnlocked = false;
        m.purgedLowCount = 0;
        m.collectorCount = 0;
      }
    }

    // Snapshot previous wild coordinates for Jumping Wild arc choreography in Bonus!
    const prevWilds = [];
    if (inBonus && (m.slot.hasJumpingWilds || m.archetype === ARCHETYPE_IDS.LOCKDOWN)) {
      for (let c = 0; c < m.cols; c++) {
        const lim = m.colHeights[c] || m.maxRows;
        for (let r = 0; r < lim; r++) {
          if (m.gridCells[c]?.[r]?.sym?.tier === 'wild') {
            prevWilds.push({ col: c, row: r });
          }
        }
      }
    }
    m.prevWildPositions = prevWilds;

    const forceBonus = Boolean(opts.featureBuyTier) || this.forceNextBonus;
    const isSuper = opts.featureBuyTier === 'super';
    this.forceNextBonus = false;

    const outcome = simulateSingleSpinMath(m.slot, m, baseBet, { inBonus, forceBonus, isSuper });
    m._pendingOutcome = outcome;
    m.gridCells = outcome.cells;
    m.colHeights = outcome.colHeights;
    m.subwayCarts = outcome.events.subwayCarts;

    // Keep locked prism wild columns visibly wild during a Chroma Flux Sticky Respin
    if (m.inStickyRespin && m.stickyWildCols.length > 0) {
      const wildSym = m.slot.symbols.find((s) => s.tier === 'wild');
      if (wildSym) {
        for (let i = 0; i < m.stickyWildCols.length; i++) {
          const sc = m.stickyWildCols[i];
          if (sc >= 0 && sc < m.cols) {
            for (let r = 0; r < m.colHeights[sc]; r++) {
              m.gridCells[sc][r].sym = wildSym;
            }
          }
        }
      }
    }

    m.activeWaysCount = this._computeWays(m);

    this._setPhase(m, 'SPINNING');
    m.lastWin = 0;
    m.winRollupValue = 0;
    m.winRollupTimer = 0;
    m.orbZapTimer = 0;
    m.displayTotalOrbMult = m.slot.id === 'jade-ziggurat' ? 1 : (m.globalMultiplier || 1);
    m.wildJumpArcs = [];
    m.wildJumpTimer = 0;
    m.duelFxTimer = 0;
    m.fxBanner = m.inStickyRespin ? 'PRISM STICKY RESPIN!' : null;
    m.nearMissActive = false;
    m.cascadePopups = [];
    m.vaultLockedOrbs = [];
    m.collectorArcs = [];
    if (!m.inStickyRespin) m.expandedCols = [];

    const isSkyDrop = m.archetype === ARCHETYPE_IDS.SKYDROP;
    let scattersSoFar = 0;
    let stopT = m.turbo ? 0.22 : (isSkyDrop ? 0.42 : 0.46);
    const stepDelay = m.turbo
      ? 0.08
      : (isSkyDrop ? 0.13 : (m.slot.engineType === 'classic_stepper' ? 0.15 : 0.19));
    // True +0.90s Near-Miss Tease extension on remaining reels after 2+ scatters land!
    const nearMissDelay = m.turbo ? 0.35 : 0.90;

    for (let c = 0; c < m.cols; c++) {
      const rs = m.reelStates[c];
      const isLockedStickyCol = m.inStickyRespin && m.stickyWildCols.includes(c);

      if (isLockedStickyCol) {
        rs.spinning = false;
        rs.bounceTime = 99;
        rs.hasScatter = false;
        rs.stopTime = 0;
        continue;
      }

      rs.spinning = true;
      rs.bounceTime = 99;
      rs.scrollOffset = Math.random() * 50;

      const visLim = m.slot.hasExcavationGrid ? m.excavationRowsUnlocked : m.colHeights[c];
      let hasScat = false;
      for (let r = 0; r < visLim; r++) {
        if (m.gridCells[c][r].sym.tier === 'scatter') hasScat = true;
      }
      rs.hasScatter = hasScat;

      stopT += (c >= 2 && scattersSoFar >= 2) ? nearMissDelay : stepDelay;
      rs.stopTime = stopT;
      if (hasScat) scattersSoFar++;
    }

    m.phaseTimer = 0;
    this._notifyUI();
    return true;
  }

  _finishSpin(m) {
    // The outcome is consumed exactly once. A second call for the same spin is
    // impossible, which is what makes double-clicking SPIN harmless.
    const out = m._pendingOutcome;
    m._pendingOutcome = null;
    if (!out) { this._setPhase(m, 'IDLE'); return; }
    this._setPhase(m, 'EVALUATING');
    const slot = m.slot;
    if (this.activeMachine === m) this.audio.setMachineProfile(slot);
    const baseBet = this.getBaseBet(m);
    const lang = this.economy.state.lang;
    const activeCols = (slot.hasLockedSixthReel && !m.sixthReelUnlocked) ? m.cols - 1 : m.cols;

    m.fxBanner = out.events.fxBanner;

    // 1. Sawblade / Cleaver Cut / Halving Blade FX
    if (out.events.sawbladeRow >= 0) {
      m.sawbladeRow = out.events.sawbladeRow;
      if (slot.hasHalvingBlade) {
        m.halvingBladeTimer = 1.4;
        m.fxBanner = m.fxBanner || 'HALVING BLADE: REEL 5 x2!';
      } else if (slot.hasCleaverCut) {
        m.cleaverSlashTimer = 1.35;
        m.fxBanner = m.fxBanner || 'CLEAVER CUT: ROW SPLIT x2!';
      } else {
        m.sawbladeFxTimer = 1.45;
        m.fxBanner = m.fxBanner || 'SAWBLADE SLICE: ROW DOUBLED!';
      }
      this.audio.playSawbladeSlice();
      this.engine.triggerScreenShake(0.026);
    }

    // 1b. Jumping Wild Arcs in Bonus (#01 Cellblock 99 & #06 Anarchy Alley)
    if ((slot.hasJumpingWilds || m.archetype === ARCHETYPE_IDS.LOCKDOWN) && m.prevWildPositions.length > 0) {
      const nextWilds = [];
      for (let c = 0; c < activeCols; c++) {
        for (let r = 0; r < m.colHeights[c]; r++) {
          if (m.gridCells[c][r].sym.tier === 'wild') {
            nextWilds.push({ col: c, row: r, mult: Math.max(2, m.gridCells[c][r].mult || 2) });
          }
        }
      }
      if (nextWilds.length > 0) {
        const arcs = [];
        const count = Math.min(m.prevWildPositions.length, nextWilds.length);
        for (let i = 0; i < count; i++) {
          const p = m.prevWildPositions[i];
          const n = nextWilds[i];
          if (p.col !== n.col || p.row !== n.row) {
            arcs.push({ fromCol: p.col, fromRow: p.row, toCol: n.col, toRow: n.row, mult: n.mult });
          }
        }
        if (arcs.length > 0) {
          m.wildJumpArcs = arcs;
          m.wildJumpTimer = 0.85;
          this.audio.playFractureSplit();
        }
      }
    }

    // 2. Detonator Wilds Fuse -> Fireball Blast FX (#02 Blast Shaft 666)
    if (out.events.detonatorHits.length > 0) {
      m.detonatorFx = out.events.detonatorHits.map((h) => ({ ...h, timer: 1.55, maxTimer: 1.55 }));
      m._detonatorBlastPlayed = false;
      m.fxBanner = m.fxBanner || `DETONATOR BLAST! ${m.globalMultiplier}x MULT`;
      if (typeof this.audio.playFuseSizzle === 'function') {
        this.audio.playFuseSizzle(0.34);
      } else {
        m._detonatorBlastPlayed = true;
        this.audio.playDetonatorExplosion();
        this.engine.triggerScreenShake(0.032);
      }
    }

    // 3. Torpedo Tube Salvo FX (#17 Depth Charge)
    if (out.events.torpedoFired) {
      m.torpedoFxTimer = 1.45;
      m.fxBanner = m.fxBanner || 'TORPEDO SALVO: REELS 2–5 x2!';
      if (typeof this.audio.playSonarPing === 'function') this.audio.playSonarPing();
      this.audio.playPistonNudge(2);
    }

    // 4. Piston Wild Hydraulic Step Nudges & Crossfire Duel (#05, #17, #19)
    if (slot.hasPistonWilds) {
      let maxPiston = 0;
      for (let c = 0; c < activeCols; c++) {
        if (m.gridCells[c][0] && m.gridCells[c][0].pistonSteps > maxPiston) {
          maxPiston = m.gridCells[c][0].pistonSteps;
        }
      }
      if (maxPiston > 0) {
        m.pistonFxTimer = 1.55;
        m._pistonStepPlayed = 0;
        this.audio.playPistonNudge(1);
        this.engine.triggerScreenShake(0.018);
      }
    }
    if (m.archetype === ARCHETYPE_IDS.PISTON_DUEL) {
      const duelTargets = [];
      for (let c = 0; c < activeCols; c++) {
        for (let r = 0; r < m.colHeights[c]; r++) {
          if (m.gridCells[c][r].sym.tier === 'wild' || (m.freeSpinsLeft > 0 && m.gridCells[c][r].isWinning)) {
            duelTargets.push({ col: c, row: r });
          }
        }
      }
      if (duelTargets.length > 0 && (m.freeSpinsLeft > 0 || out.awardedFreeSpins > 0 || out.totalWin >= baseBet * 4)) {
        m.duelTargets = duelTargets.slice(0, 4);
        m.duelFxTimer = 1.15;
        this.audio.playDuelGunshot?.();
      }
    }

    // 5. Subway Enhancer Rail Drop Beams (#06 Anarchy Alley)
    if (slot.hasSubwayEnhancer && m.subwayCarts.some(Boolean)) {
      m.subwayDropTimer = 1.45;
      this.audio.playFractureSplit();
    }

    // 6. Bio-Shift Mutation Glow (#16 Ward 13)
    if (slot.hasBioShift) {
      let hasVoltageOrWin = false;
      for (let c = 0; c < activeCols && !hasVoltageOrWin; c++) {
        for (let r = 0; r < m.colHeights[c]; r++) {
          if (m.gridCells[c][r].voltageFrame || m.gridCells[c][r].isWinning) {
            hasVoltageOrWin = true;
            break;
          }
        }
      }
      if (hasVoltageOrWin || m.freeSpinsLeft > 0) {
        m.bioShiftFxTimer = 1.45;
      }
    }

    // 7. Multi-Step Visual Cascades & Flying Lightning Orbs (#04, #07 scatter_cascade & #10, #15 step_mult_cascade)
    if (out.events.cascadeSteps > 0 || (slot.engineType === 'scatter_cascade' && out.totalWin > 0)) {
      const steps = Math.max(1, out.events.cascadeSteps || (out.totalWin >= baseBet * 4 ? 3 : 2));
      m.cascadeStepsActive = steps;
      m.cascadeMaxTimer = 1.75;
      m.cascadeFxTimer = 1.75;
      const popups = [];
      const winCells = [];
      let orbSum = 0;
      for (let c = 0; c < activeCols; c++) {
        for (let r = 0; r < m.colHeights[c]; r++) {
          const cl = m.gridCells[c][r];
          if (cl.sym.id === 'orb_mult' && cl.mult > 1) orbSum += cl.mult;
          if (cl.isWinning) winCells.push({ col: c, row: r, mult: cl.mult });
        }
      }
      if (orbSum > 0) {
        m.displayTotalOrbMult = orbSum;
        m.orbZapTimer = 1.35;
        this.audio.playOrbZap?.(orbSum);
      } else if (slot.id === 'jade-ziggurat') {
        m.displayTotalOrbMult = Math.pow(2, Math.max(0, steps - 1));
      }
      const multLabels = slot.shiftingWays
        ? [`+${(m.globalMultiplier || 1) + 1}x CHAIN`, `+${(m.globalMultiplier || 1) + 2}x CHAIN`, `+${(m.globalMultiplier || 1) + 3}x CHAIN`]
        : ['+2x CASCADE', '+4x CASCADE', '+8x CASCADE'];
      for (let i = 0; i < Math.min(3, steps); i++) {
        const anchor = winCells[Math.floor((i * winCells.length) / Math.max(1, Math.min(3, steps)))] || { col: Math.min(m.cols - 1, 1 + i), row: 1 };
        const label = (slot.engineType === 'scatter_cascade' && anchor.mult > 1)
          ? `${anchor.mult}x ORB!`
          : multLabels[i % multLabels.length];
        popups.push({
          col: anchor.col,
          row: anchor.row,
          text: label,
          color: slot.palette.primary || '#fde047',
          delay: i * 0.16
        });
      }
      m.cascadePopups = popups;
      this.audio.playClusterShatter?.(0);
    }

    // 8. Expanding Prism Sticky Wild Respins (#08 Chroma Flux)
    if (slot.engineType === 'dual_expanding_wild') {
      if (out.events.expandedCols.length > 0) {
        m.expandedCols = [...out.events.expandedCols];
        m.expandedColFxTimer = 1.75;
        if (!m.inStickyRespin) {
          m.stickyWildCols = [...out.events.expandedCols];
          m.stickyRespinsLeft = 1;
          m.fxBanner = m.fxBanner || 'PRISM WILD LOCK • FREE RESPIN!';
          this.audio.playStickyLock?.();
        } else {
          m.inStickyRespin = false;
          m.stickyWildCols = [];
        }
      } else if (m.inStickyRespin) {
        m.expandedCols = [...m.stickyWildCols];
        m.expandedColFxTimer = 1.35;
        m.inStickyRespin = false;
        m.stickyWildCols = [];
      }
    }

    // 9. Expanding Relic Golden Pillars (#03 Codex of the Sun King & #20 Obsidian Crown Penthouse)
    if (slot.engineType === 'expanding_relic' && out.events.expandedCols.length > 0) {
      m.expandedCols = [...out.events.expandedCols];
      m.expandedColFxTimer = 1.95;
      const relicSym = slot.symbols.find((s) => s.id === m.chosenRelicId) || slot.symbols[6];
      const relicName = relicSym ? (lang === 'no' ? relicSym.nameNo : relicSym.nameEn) : 'GOLDEN RELIC';
      m.fxBanner = m.fxBanner || `EXPANDING RELIC: ${relicName.toUpperCase()}!`;
      this.audio.playGoldenReelExpand?.(out.events.expandedCols[0] || 0);
      if (slot.penthouseShow) {
        this.hall.triggerHallCelebration(1.2, 2.8);
      }
    }

    // 10. Hold & Spin Vault Lock Orbs & Royal Wheel (#11 Frostfang Ridge, #14 Sovereign Wheel, #20 Penthouse)
    if (slot.engineType === 'vault_lock_respin') {
      const orbTags = ['2x', '5x', '10x', '25x', '50x', 'MINOR', 'MAJOR', 'GRAND'];
      const orbCells = [];
      for (let c = 0; c < activeCols; c++) {
        for (let r = 0; r < m.colHeights[c]; r++) {
          if (m.gridCells[c][r].sym.id === 'aurora_orb') {
            orbCells.push({ col: c, row: r });
          }
        }
      }
      const isVaultTrigger = out.events.fxBanner === 'AURORA VAULT BONUS!' || out.awardedFreeSpins > 0;
      if (isVaultTrigger || orbCells.length > 0) {
        m.vaultLockedOrbs = orbCells.map((pos, idx) => {
          const isJackpot = isVaultTrigger && idx === orbCells.length - 1 && orbCells.length >= 4;
          const label = isJackpot
            ? (out.totalWin >= baseBet * 25 ? 'GRAND' : out.totalWin >= baseBet * 12 ? 'MAJOR' : 'MINOR')
            : orbTags[(pos.col * 3 + pos.row + idx) % 5];
          return {
            col: pos.col,
            row: pos.row,
            label,
            isJackpot,
            locked: isVaultTrigger
          };
        });
      }
      if (isVaultTrigger) {
        m.vaultLockFxTimer = 2.4;
        this.audio.playVaultLock?.();
        if (slot.has3DWheelTopper) {
          m.wheelBonusTimer = 2.25;
          m.wheelTickStep = 0;
          m.wheelTargetAngle = ((out.totalWin || 1) % 12) * ((Math.PI * 2) / 12);
          this.cabinetBuilder.triggerWheelTopperBurst?.(m.cab);
          this.audio.playWheelTick?.();
        }
      }
    }

    // 11. Collector Trail & Sequential Fishing Lines (#09 Fjord Trawler)
    if (slot.engineType === 'collector_bonus') {
      const captains = [];
      const fish = [];
      for (let c = 0; c < activeCols; c++) {
        for (let r = 0; r < m.colHeights[c]; r++) {
          const cl = m.gridCells[c][r];
          if (cl.sym.tier === 'wild') captains.push({ col: c, row: r });
          if (cl.cashVal > 0) fish.push({ col: c, row: r, cashVal: cl.cashVal });
        }
      }
      if (captains.length > 0 && fish.length > 0) {
        const arcs = [];
        for (let i = 0; i < fish.length; i++) {
          const f = fish[i];
          let target = captains[0];
          let bestDist = 99;
          for (let j = 0; j < captains.length; j++) {
            const d = Math.abs(captains[j].col - f.col) + Math.abs(captains[j].row - f.row);
            if (d < bestDist) { bestDist = d; target = captains[j]; }
          }
          arcs.push({ fromCol: f.col, fromRow: f.row, toCol: target.col, toRow: target.row, cashVal: f.cashVal });
        }
        m.collectorArcs = arcs;
        m.collectorArcTimer = 1.75;
        if (m.freeSpinsLeft > 0 || out.awardedFreeSpins > 0) {
          m.collectorCount = Math.min(12, m.collectorCount + captains.length);
        }
        this.audio.playFishingCastAndReel?.(0);
      }
    }

    // 12. Bonus / Free Spins Session Lifecycle (Intro Poster -> Bonus Mode -> Outro Summary!)
    const wasInBonusSession = Boolean(m.inBonusSession);
    let awardedSpins = Math.max(0, Math.floor(out.awardedFreeSpins) || 0);
    if (awardedSpins > 0) {
      const remaining = Math.max(0, MAX_BONUS_SPINS_PER_ROUND - (m.bonusSpinsPlayed || 0));
      awardedSpins = Math.min(awardedSpins, remaining);
    }

    const totalWin = out.totalWin;
    m.lastWin = totalWin;
    if (totalWin > 0) {
      m.winRollupValue = 0;
      m.winRollupTimer = m.turbo ? 0.45 : 0.85;
    }

    let minChoreoPause = 0;
    if (awardedSpins > 0) {
      this._setPhase(m, 'BONUS');
      const wasPodsLocked = !m.podsUnlocked;
      m.freeSpinsLeft = Math.min(MAX_FREE_SPINS_QUEUE, m.freeSpinsLeft + awardedSpins);
      m.freeSpinsTotal = Math.max(m.freeSpinsTotal, m.freeSpinsLeft);
      m.podsUnlocked = true;
      if (slot.hasLockdownPods && wasPodsLocked) {
        m.podUnlockFxTimer = 1.7;
        this.audio.playPadlockShatter();
      }
      m.sixthReelUnlocked = true;
      if (slot.hasExcavationGrid) m.excavationRowsUnlocked = m.maxRows;
      if (slot.hasLowRemovalBonus) m.purgedLowCount = 2;
      if (slot.engineType === 'expanding_relic' && !m.chosenRelicId) {
        // Pick a rich thematic high/relic symbol for the Golden Book!
        const highSyms = slot.symbols.filter((s) => s.tier === 'high');
        m.chosenRelicId = (highSyms[(out.totalWin || 2) % highSyms.length] || slot.symbols[6]).id;
      }
      if (!wasInBonusSession) {
        m.inBonusSession = true;
        m.bonusSessionWin = totalWin;
        m.bonusSessionSpins = awardedSpins;
        m.bonusIntroTimer = m.turbo ? 1.1 : 1.7;
        minChoreoPause = Math.max(minChoreoPause, m.bonusIntroTimer + 0.1);
        if (m.archetype === ARCHETYPE_IDS.EXCAVATION) m.inBonusCollectorView = true;
        if (slot.id === 'codex-sun-king') {
          m.bookCeremonyTimer = 1.9;
          m.bookFlipSoundStep = 0;
          minChoreoPause = Math.max(minChoreoPause, 1.95);
        } else if (slot.id === 'sovereign-fortune-wheel' || slot.id === 'obsidian-crown-penthouse') {
          m.wheelBonusTimer = 2.25;
          m.wheelTickStep = 0;
          m.wheelTargetAngle = ((totalWin || 3) % 12) * ((Math.PI * 2) / 12);
          minChoreoPause = Math.max(minChoreoPause, 2.3);
        }
        if (this.activeMachine === m) this.audio.setBonusMusicMode?.(true, m.archetype);
      } else {
        m.bonusSessionWin += totalWin;
        m.bonusSessionSpins += awardedSpins;
      }
      m.cab.beaconActive = true;
      if (slot.hasLockdownPods && wasPodsLocked && typeof this.audio.playLockdownSlam === 'function') {
        this.audio.playLockdownSlam();
      }
      if (typeof this.audio.playBonusIntro === 'function') {
        this.audio.playBonusIntro();
      } else {
        this.audio.playWinFanfare('MEGA');
      }
      this.engine.pulseHaptics('both', 0.95, 180);
    } else if (wasInBonusSession) {
      m.bonusSessionWin += totalWin;
      if (m.freeSpinsLeft === 0) {
        // Bonus Round Completed -> Trigger Grand TOTAL BONUS WIN Outro Poster!
        m.inBonusSession = false;
        m.inBonusCollectorView = false;
        m.cab.beaconActive = false;
        m.freeSpinsTotal = 0;
        m.chosenRelicId = null;
        m.bonusOutroTimer = m.turbo ? 1.3 : 2.05;
        minChoreoPause = Math.max(minChoreoPause, m.bonusOutroTimer + 0.05);
        if (this.activeMachine === m) {
          this.audio.setBonusMusicMode?.(false);
          this.audio.playWinFanfare('BIG');
        }
      }
    } else if (m.freeSpinsLeft === 0) {
      if (m.freeSpinsTotal > 0 && typeof this.audio.playBonusOutro === 'function') {
        this.audio.playBonusOutro();
      }
      m.cab.beaconActive = false;
      m.freeSpinsTotal = 0;
      m.chosenRelicId = null;
    }

    // tiered scatter gongs (1 -> 3+) and archetype flourishes
    if (out.scatterCount > 0 && out.scatterCount < 3 && typeof this.audio.playScatterGong === 'function') {
      this.audio.playScatterGong(out.scatterCount);
    }
    if (slot.engineType === 'classic_stepper' && out.totalWin > 0 && typeof this.audio.playBell777 === 'function') {
      this.audio.playBell777();
    }
    if (slot.shiftingWays && typeof this.audio.playReelShift === 'function') {
      this.audio.playReelShift();
    }

    if (m.cascadeFxTimer > 0 && m.archetype === ARCHETYPE_IDS.SKYDROP) {
      minChoreoPause = Math.max(minChoreoPause, m.turbo ? 0.95 : 1.55);
    }
    if (m.expandedColFxTimer > 0 && slot.engineType === 'expanding_relic') {
      minChoreoPause = Math.max(minChoreoPause, m.turbo ? 0.95 : 1.55);
    }
    if (m.detonatorFx.length > 0) {
      minChoreoPause = Math.max(minChoreoPause, m.turbo ? 0.85 : 1.25);
    }

    if (totalWin > 0) {
      this.economy.addChips(totalWin, { isSlotWin: true, betAmount: baseBet });
      this.economy.flush();
      const mult = baseBet > 0 ? totalWin / baseBet : 0;

      if (slot.penthouseShow && mult >= 8) {
        this.hall.triggerHallCelebration(1.6, 5.5);
      }

      if (out.hitMaxCap || mult >= GAME_CONFIG.WIN_TIERS.BIG) {
        let tier = 'BIG';
        let labelKey = 'winBig';
        if (out.hitMaxCap) { tier = 'GRAND'; labelKey = 'winMax'; }
        else if (mult >= GAME_CONFIG.WIN_TIERS.GRAND) { tier = 'GRAND'; labelKey = 'winGrand'; }
        else if (mult >= GAME_CONFIG.WIN_TIERS.EPIC) { tier = 'EPIC'; labelKey = 'winEpic'; }
        else if (mult >= GAME_CONFIG.WIN_TIERS.MEGA) { tier = 'MEGA'; labelKey = 'winMega'; }

        this._setPhase(m, 'CELEBRATING');
        m.phaseTimer = 0;
        m.celebrationTargetWin = totalWin;
        m.celebrationDisplayWin = 0;
        m.celebrationTier = t(lang, labelKey);
        m.cab.beaconActive = true;

        this.audio.playWinFanfare(tier);
        this.engine.pulseHaptics('both', 1.0, 220);

        const coinX = slot.pos.x + Math.sin(slot.pos.rotY) * 0.92;
        const coinZ = slot.pos.z + Math.cos(slot.pos.rotY) * 0.92;
        this.spawnCoinRain(coinX, slot.pos.y + 1.85, coinZ, slot.pos.y, mult >= 25 ? 180 : 120);
        this._showFloating3DBanner(m.cab, m.celebrationTier, 0, m, performance.now() * 0.001);
        this.hall.triggerHallCelebration(mult >= 50 ? 1.5 : 1.0, 4.5);

        if (mult >= GAME_CONFIG.WIN_TIERS.MEGA) {
          this.hall.recordBigWinOnTicker('YOU', slot.name, `${Math.round(mult)}x`, totalWin);
        }
      } else {
        this.audio.playWinFanfare('WIN');
        this._setPhase(m, 'EFFECT_PAUSE');
        const basePause = m.stickyRespinsLeft > 0 ? 0.72 : (m.turbo ? 0.34 : 0.65);
        m.phaseTimer = Math.max(basePause, minChoreoPause);
      }
    } else {
      const needsPause = minChoreoPause > 0 || m.stickyRespinsLeft > 0 || m.freeSpinsLeft > 0 || m.autoSpinsRemaining > 0;
      this._setPhase(m, needsPause ? 'EFFECT_PAUSE' : 'IDLE');
      const basePause = m.stickyRespinsLeft > 0 ? 0.62 : (m.turbo ? 0.20 : 0.36);
      m.phaseTimer = Math.max(basePause, minChoreoPause);
    }

    this._renderCabinetScreen(m, performance.now() * 0.001);
    this._notifyUI();
  }

  demoTriggerMegaWin() {
    const m = this.activeMachine || this.machines.values().next().value;
    if (!m) return;
    const baseBet = this.getBaseBet(m);
    const winAmount = baseBet * 65;
    this.economy.addChips(winAmount, { isSlotWin: true, betAmount: baseBet });
    m.lastWin = winAmount;
    this._setPhase(m, 'CELEBRATING');
    m.phaseTimer = 0;
    m.celebrationTargetWin = winAmount;
    m.celebrationDisplayWin = 0;
    m.celebrationTier = t(this.economy.state.lang, 'winMega');
    m.cab.beaconActive = true;

    const slot = m.slot;
    const coinX = slot.pos.x + Math.sin(slot.pos.rotY) * 0.92;
    const coinZ = slot.pos.z + Math.cos(slot.pos.rotY) * 0.92;
    this.spawnCoinRain(coinX, slot.pos.y + 1.85, coinZ, slot.pos.y, 180);
    this._showFloating3DBanner(m.cab, m.celebrationTier, 0, m, performance.now() * 0.001);
    this.hall.triggerHallCelebration(1.5, 5.0);
    this.hall.recordBigWinOnTicker('YOU', slot.name, '65x', winAmount);
    this.audio.playWinFanfare('MEGA');
    this._renderCabinetScreen(m, performance.now() * 0.001);
    this._notifyUI();
  }

  _notifyUI() {
    // Any visible state change (bet, chips, win, free spins, mode) forces one
    // repaint of the seated machine even if its phase is IDLE.
    if (this.activeMachine) this.activeMachine._repaintRequested = true;
    if (this.onStateUpdate) this.onStateUpdate(this.activeMachine);
  }

  // ==========================================================================
  // 1024x1024 MODULAR 6-ARCHETYPE LIVE CABINET SCREEN RENDERER
  // ==========================================================================
  _renderCabinetScreen(m, elapsed) {
    const vramEntry = this.vramManager.getEntry(m.slot.id);
    if (!vramEntry || !vramEntry.hiResLoaded || !vramEntry.hiResCtx) return;

    const ctx = vramEntry.hiResCtx;
    const lang = this.economy.state.lang;
    m._lang = lang;

    // 1. Thematic WebP backdrop, bonus color grading & zero-alloc ambient particles
    drawBackdropAndTint(ctx, m, vramEntry, elapsed);

    // 2. Dispatch to the slot's bespoke Archetype Renderer (A–F)
    switch (m.archetype) {
      case ARCHETYPE_IDS.LOCKDOWN:
        renderLockdownArchetype(ctx, m, vramEntry, elapsed);
        break;
      case ARCHETYPE_IDS.EXCAVATION:
        renderExcavationArchetype(ctx, m, vramEntry, elapsed);
        break;
      case ARCHETYPE_IDS.PISTON_DUEL:
        renderPistonDuelArchetype(ctx, m, vramEntry, elapsed);
        break;
      case ARCHETYPE_IDS.SKYDROP:
        renderSkyDropArchetype(ctx, m, vramEntry, elapsed);
        break;
      case ARCHETYPE_IDS.STEPPER_WHEEL:
        renderStepperWheelArchetype(ctx, m, vramEntry, elapsed);
        break;
      case ARCHETYPE_IDS.BOOK_COLLECTOR:
      default:
        renderBookCollectorArchetype(ctx, m, vramEntry, elapsed);
        break;
    }

    // 3. Full-Screen Bonus Intro / Bonus Outro Splash Posters (when active)
    if (m.bonusIntroTimer > 0 || m.bonusOutroTimer > 0) {
      drawBonusIntroOrOutroOverlay(ctx, m, vramEntry, elapsed, lang);
    }

    // 4. Gold Pulsing Celebration Glow Border (3D Floating Banner handles big-tier plaque)
    if (m.phase === 'CELEBRATING') {
      const gp = 0.55 + 0.45 * Math.sin(elapsed * 12);
      ctx.save();
      ctx.strokeStyle = `rgba(253, 224, 71, ${0.75 + 0.25 * gp})`;
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 24;
      ctx.lineWidth = 10 + gp * 5;
      ctx.strokeRect(24, 120, 976, 754);
      ctx.restore();
    }

    // 5. Crisp Footer Meters
    const spinCost = this.getTotalSpinCost(m) || this.getBaseBet(m);
    const displayedWin = m.phase === 'CELEBRATING'
      ? m.celebrationDisplayWin
      : Math.round(m.winRollupTimer > 0 ? m.winRollupValue : m.lastWin);
    drawFooterMeters(ctx, m, spinCost, displayedWin, this.economy.state.chips, lang);

    vramEntry.hiResTex.needsUpdate = true;
  }

  // ==========================================================================
  // SMART CANVAS SCHEDULER + PROXIMITY LAZY-LOAD & VRAM EVICTION
  // ==========================================================================
  update(dt, elapsed) {
    this._frameCounter++;
    this.engine.getViewerPosAndForward(_viewerPos, _viewerFwd);

    const allCabs = this.cabinetBuilder.cabinets;
    _protectedSet.clear();
    if (this.activeMachine) _protectedSet.add(this.activeMachine.slot.id);

    for (let i = 0; i < allCabs.length; i++) {
      const cab = allCabs[i];
      const m = this.machines.get(cab.slot.id);
      if (!m) continue;

      let dirty = false;
      if (m.phase === 'SPINNING') {
        _protectedSet.add(m.slot.id);
        m.phaseTimer += dt;
        let anySpinning = false;
        let stoppedScatters = 0;

        for (let c = 0; c < m.cols; c++) {
          const rs = m.reelStates[c];
          if (rs.spinning) {
            const speed = m.nearMissActive ? 13 : (m.turbo ? 32 : 22);
            rs.scrollOffset += dt * speed;
            // Drive physical 3D mechanical drum reels on Type C Heritage Stepper!
            if (cab.drumReels && cab.drumReels[c]) {
              cab.drumReels[c].rotation.x = rs.scrollOffset * 0.9;
            }
            if (m.phaseTimer >= rs.stopTime) {
              rs.spinning = false;
              rs.bounceTime = 0;
              if (this.activeMachine === m) {
                if (m.archetype === ARCHETYPE_IDS.SKYDROP && typeof this.audio.playSkyDropLand === 'function') {
                  this.audio.playSkyDropLand(c, cab.slot.id === 'jade-ziggurat');
                  if (rs.hasScatter) this.audio.playReelStop(c, true, false);
                } else {
                  this.audio.playReelStop(c, rs.hasScatter, cab.isBlackLabel);
                }
                this.engine.pulseHaptics('right', rs.hasScatter ? 0.65 : 0.28, 35);
              }
            } else {
              anySpinning = true;
            }
          } else {
            if (rs.bounceTime < 0.35) rs.bounceTime += dt;
            if (rs.hasScatter) stoppedScatters++;
          }
        }

        m.nearMissActive = anySpinning && stoppedScatters >= 2;
        if (m.nearMissActive) {
          cab.beaconActive = true;
          m.nearMissSoundTimer -= dt;
          if (m.nearMissSoundTimer <= 0 && this.activeMachine === m) {
            const accel = Math.min(0.22, m.phaseTimer * 0.08);
            m.nearMissSoundTimer = Math.max(0.22, 0.42 - accel);
            this.audio.playNearMissPulse(1.1 + m.phaseTimer * 0.35, cab.isBlackLabel);
          }
        }
        dirty = true;
        if (!anySpinning) {
          m.nearMissActive = false;
          this._finishSpin(m);
        }
      } else if (m.phase === 'CELEBRATING') {
        _protectedSet.add(m.slot.id);
        m.phaseTimer += dt;
        const dur = m.turbo ? 1.5 : 2.6;
        const p = Math.min(1, m.phaseTimer / dur);
        m.celebrationDisplayWin = Math.round(m.celebrationTargetWin * (1 - Math.pow(1 - p, 3)));
        if (this.activeMachine === m && p < 0.98) {
          this.audio.playWinTick?.(p);
        }
        dirty = true;

        // Smoothly update the single 3D floating winBannerSprite every ~3 frames during live count-up!
        if (this._winBannerMachine === m && this.winBannerSprite.visible) {
          if (this._frameCounter % 3 === 0 || p >= 1) {
            this._drawFloating3DBanner(m.celebrationTier, m.celebrationDisplayWin, elapsed);
          }
          this.winBannerTimer = Math.max(this.winBannerTimer, 0.75);
        }

        if (m.phaseTimer >= dur + 0.85) {
          this._setPhase(m, (m.stickyRespinsLeft > 0 || m.freeSpinsLeft > 0 || m.autoSpinsRemaining > 0) ? 'EFFECT_PAUSE' : 'IDLE');
          m.phaseTimer = 0.4;
          if (m.freeSpinsLeft === 0) cab.beaconActive = false;
          if (this._winBannerMachine === m) {
            this._drawFloating3DBanner(m.celebrationTier, m.celebrationTargetWin, elapsed);
            this.winBannerTimer = 0.65;
            this._winBannerMachine = null;
          }
          this._notifyUI();
        }
      } else if (m.phase === 'EFFECT_PAUSE') {
        _protectedSet.add(m.slot.id);
        m.phaseTimer -= dt;
        dirty = true;
        if (m.phaseTimer <= 0) {
          this._setPhase(m, 'IDLE');
          // Only the seated machine auto-advances. A machine left mid-bonus
          // (EXIT TO HALL) freezes its round and resumes when re-seated,
          // instead of spinning invisibly in the background.
          if (this.activeMachine === m) {
            if (m.stickyRespinsLeft > 0) this.requestSpin(cab);
            else if (m.freeSpinsLeft > 0) this.requestSpin(cab);
            else if (m.autoSpinsRemaining > 0) { m.autoSpinsRemaining--; this.requestSpin(cab); }
            else this._notifyUI();
          } else {
            m.autoSpinsRemaining = 0;
            this._notifyUI();
          }
        }
      }

      if (m.sawbladeFxTimer > 0) { m.sawbladeFxTimer = Math.max(0, m.sawbladeFxTimer - dt); dirty = true; }
      if (m.cleaverSlashTimer > 0) { m.cleaverSlashTimer = Math.max(0, m.cleaverSlashTimer - dt); dirty = true; }
      if (m.halvingBladeTimer > 0) { m.halvingBladeTimer = Math.max(0, m.halvingBladeTimer - dt); dirty = true; }
      if (m.torpedoFxTimer > 0) { m.torpedoFxTimer = Math.max(0, m.torpedoFxTimer - dt); dirty = true; }
      if (m.cascadeFxTimer > 0) { m.cascadeFxTimer = Math.max(0, m.cascadeFxTimer - dt); dirty = true; }
      if (m.expandedColFxTimer > 0) { m.expandedColFxTimer = Math.max(0, m.expandedColFxTimer - dt); dirty = true; }
      if (m.vaultLockFxTimer > 0) { m.vaultLockFxTimer = Math.max(0, m.vaultLockFxTimer - dt); dirty = true; }
      if (m.collectorArcTimer > 0) { m.collectorArcTimer = Math.max(0, m.collectorArcTimer - dt); dirty = true; }
      if (m.subwayDropTimer > 0) { m.subwayDropTimer = Math.max(0, m.subwayDropTimer - dt); dirty = true; }
      if (m.bioShiftFxTimer > 0) { m.bioShiftFxTimer = Math.max(0, m.bioShiftFxTimer - dt); dirty = true; }
      if (m.pistonFxTimer > 0) {
        const prevP = m.pistonFxTimer;
        m.pistonFxTimer = Math.max(0, m.pistonFxTimer - dt);
        const stepIdx = Math.floor((1.55 - m.pistonFxTimer) / 0.18);
        if (this.activeMachine === m && stepIdx > m._pistonStepPlayed && stepIdx <= 2) {
          m._pistonStepPlayed = stepIdx;
          this.audio.playPistonNudge(stepIdx + 1);
          this.engine.triggerScreenShake(0.02);
        }
        if (prevP > 0) dirty = true;
      }
      if (m.podUnlockFxTimer > 0) { m.podUnlockFxTimer = Math.max(0, m.podUnlockFxTimer - dt); dirty = true; }
      if (m.bonusIntroTimer > 0) { m.bonusIntroTimer = Math.max(0, m.bonusIntroTimer - dt); dirty = true; }
      if (m.bonusOutroTimer > 0) { m.bonusOutroTimer = Math.max(0, m.bonusOutroTimer - dt); dirty = true; }
      if (m.duelFxTimer > 0) { m.duelFxTimer = Math.max(0, m.duelFxTimer - dt); dirty = true; }
      if (m.orbZapTimer > 0) { m.orbZapTimer = Math.max(0, m.orbZapTimer - dt); dirty = true; }
      if (m.wildJumpTimer > 0) { m.wildJumpTimer = Math.max(0, m.wildJumpTimer - dt); dirty = true; }
      if (m.seatAmbientTimer > 0) { m.seatAmbientTimer = Math.max(0, m.seatAmbientTimer - dt); dirty = true; }
      if (m.bookCeremonyTimer > 0) {
        m.bookCeremonyTimer = Math.max(0, m.bookCeremonyTimer - dt);
        const step = Math.floor((1.9 - m.bookCeremonyTimer) * 14);
        if (this.activeMachine === m && step > m.bookFlipSoundStep && step < 18) {
          m.bookFlipSoundStep = step;
          this.audio.playBookPageFlip?.(step);
        }
        dirty = true;
      }
      if (m.wheelBonusTimer > 0) {
        m.wheelBonusTimer = Math.max(0, m.wheelBonusTimer - dt);
        const wProg = 1 - m.wheelBonusTimer / 2.25;
        const tickStep = Math.floor((1 - Math.pow(1 - wProg, 3)) * 22);
        if (this.activeMachine === m && tickStep > m.wheelTickStep) {
          m.wheelTickStep = tickStep;
          this.audio.playWheelTick?.();
        }
        dirty = true;
      }
      if (m.winRollupTimer > 0) {
        const durR = m.turbo ? 0.45 : 0.85;
        m.winRollupTimer = Math.max(0, m.winRollupTimer - dt);
        const rp = 1 - m.winRollupTimer / durR;
        m.winRollupValue = Math.round(m.lastWin * (1 - Math.pow(1 - rp, 2.4)));
        if (this.activeMachine === m && m.winRollupTimer > 0) {
          this.audio.playWinTick?.(rp);
        }
        dirty = true;
      }
      if (m.detonatorFx.length > 0) {
        let shouldExplodeNow = false;
        for (let j = m.detonatorFx.length - 1; j >= 0; j--) {
          m.detonatorFx[j].timer -= dt;
          const age = (m.detonatorFx[j].maxTimer || 1.55) - m.detonatorFx[j].timer;
          if (!m._detonatorBlastPlayed && age >= 0.35) {
            shouldExplodeNow = true;
          }
          if (m.detonatorFx[j].timer <= 0) m.detonatorFx.splice(j, 1);
        }
        if (shouldExplodeNow) {
          m._detonatorBlastPlayed = true;
          if (this.activeMachine === m) {
            this.audio.playDetonatorExplosion();
            this.engine.triggerScreenShake(0.038);
          }
        }
        dirty = true;
      }

      // Proximity check for Meta Quest VRAM Lazy-Loading (< 4.5m & looked at)
      let isLookedAtClose = false;
      _toCab.set(cab.slot.pos.x - _viewerPos.x, (cab.slot.pos.y + 1.45) - _viewerPos.y, cab.slot.pos.z - _viewerPos.z);
      const distSq = _toCab.lengthSq();
      if (distSq < 18.0) {
        _toCab.normalize();
        if (_toCab.dot(_viewerFwd) > 0.62) {
          isLookedAtClose = true;
          _protectedSet.add(m.slot.id);
          if (this._frameCounter % 12 === 0) {
            this.vramManager.ensureHighResLoaded(m.slot.id, () => {
              this._renderCabinetScreen(m, elapsed);
            });
          }
        }
      }

      // FRAME BUDGET: the seated machine repaints every frame; every other
      // machine (and the 19 background cabinets) is throttled to at most one
      // 1024x1024 repaint per 4th frame, so they can never steal Quest GPU
      // time from the machine the player is actually spinning.
      if (this.activeMachine === m) {
        // An idle cabinet has a completely static canvas (nothing animates in
        // the idle branch of the renderer), so skip the 1024x1024 repaint AND
        // the 4 MB texture upload. This is the single biggest Quest win: the
        // seated machine only costs GPU time while it is actually doing
        // something. Any state change requests a repaint via _notifyUI().
        if (dirty || m._repaintRequested) {
          this._renderCabinetScreen(m, elapsed);
          m._repaintRequested = false;
        }
      } else if ((dirty || isLookedAtClose) && this._frameCounter % 4 === 0) {
        this._renderCabinetScreen(m, elapsed);
      }
    }

    // Enforce strict max 3 active 1024x1024 machines in VRAM every 30 frames!
    if (this._frameCounter % 30 === 0) {
      this.vramManager.enforceVRAMLruLimit(_protectedSet);
    }

    // NOTE: background cabinets are deliberately NOT prefetched. Their 256x256
    // preview.webp is what the player sees from a distance; hi-res canvases are
    // only created by focus/proximity, which keeps the VRAM budget at 3 and
    // stops the loader from thrashing textures while the player walks the hall.

    if (this.winBannerTimer > 0) {
      this.winBannerTimer -= dt;
      if (this._winBannerMachine) {
        this.winBannerSprite.position.y = this._winBannerBaseY + Math.sin(elapsed * 3.5) * 0.035;
      } else {
        this.winBannerSprite.position.y += dt * 0.05;
      }
      if (this.winBannerTimer <= 0) {
        this.winBannerSprite.visible = false;
        this._winBannerMachine = null;
      }
    }

    // Update 180-Coin InstancedMesh Pool
    let anyCoin = false;
    for (let i = 0; i < this.maxCoins; i++) {
      const c = this.coins[i];
      if (!c.active) continue;
      anyCoin = true;
      c.life += dt;
      if (c.life >= c.maxLife) {
        c.active = false;
        this.coinMesh.setMatrixAt(i, _zeroScaleMat);
        continue;
      }
      c.vy -= 9.4 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      if (c.y <= c.floorY) {
        c.y = c.floorY;
        if (Math.abs(c.vy) > 0.85) {
          c.vy = -c.vy * 0.48;
          c.vx *= 0.78;
          c.vz *= 0.78;
          if (Math.random() < 0.08) this.audio.playCoinClink();
        } else {
          c.vy = 0;
        }
      }
      c.rx += c.vrx * dt;
      c.ry += c.vry * dt;
      const fade = c.life > c.maxLife - 0.5 ? Math.max(0.01, (c.maxLife - c.life) / 0.5) : 1.0;
      _coinPos.set(c.x, c.y, c.z);
      _coinEuler.set(c.rx, c.ry, c.rz);
      _coinQuat.setFromEuler(_coinEuler);
      _coinScale.set(fade, fade, fade);
      _coinMat.compose(_coinPos, _coinQuat, _coinScale);
      this.coinMesh.setMatrixAt(i, _coinMat);
    }
    if (anyCoin) this.coinMesh.instanceMatrix.needsUpdate = true;
  }
}
