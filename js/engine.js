// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/engine.js
// AAA WebXR + PC + iPad Engine (72–90 FPS Quest Ready, Zero EffectComposer,
// 1K Interior PMREM HDRI, Soft Depth Fog, Dramatic Island Spotlights,
// Smooth VIP Staircase Ramp & Pre-Allocated Zero-GC Render Loop)
// ============================================================================

import * as THREE from 'three';

// Pre-allocated math objects — ZERO per-frame `new THREE.*` allocations!
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _camWorldPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _box3 = new THREE.Box3();          // build-time collider measurement only
const _hitPoint = new THREE.Vector3();   // reused by the controller raycast

/** Player capsule radius in metres — one constant for every collision test. */
export const PLAYER_RADIUS = 0.45;
/** Hard world bounds far outside the hall; the AABBs do the real work. */
const WORLD_LIMIT = { minX: -30, maxX: 30, minZ: -40, maxZ: 30 };

function build1KLuxuryInteriorPMREM(renderer) {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // High-contrast dark interior studio skybox for razor-sharp gold, chrome & gunmetal reflections
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#2a1806');
  sky.addColorStop(0.28, '#120f1d');
  sky.addColorStop(0.55, '#070912');
  sky.addColorStop(1.0, '#020306');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const highlights = [
    { x: w * 0.50, y: h * 0.14, rx: 150, ry: 38, c: 'rgba(255, 236, 179, 0.95)' },
    { x: w * 0.22, y: h * 0.22, rx: 90, ry: 26, c: 'rgba(251, 191, 36, 0.85)' },
    { x: w * 0.78, y: h * 0.22, rx: 90, ry: 26, c: 'rgba(251, 191, 36, 0.85)' },
    { x: w * 0.12, y: h * 0.42, rx: 50, ry: 80, c: 'rgba(239, 68, 68, 0.72)' },
    { x: w * 0.65, y: h * 0.40, rx: 55, ry: 75, c: 'rgba(56, 189, 248, 0.65)' },
    { x: w * 0.35, y: h * 0.40, rx: 55, ry: 75, c: 'rgba(244, 114, 182, 0.55)' }
  ];

  for (const s of highlights) {
    const g = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, Math.max(s.rx, s.ry));
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.32, s.c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(s.rx / Math.max(s.rx, s.ry), s.ry / Math.max(s.rx, s.ry));
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(s.rx, s.ry), 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return envRT.texture;
}

export class CasinoEngine {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#030409');
    // Soft depth fog hides distant outer walls in moody velvet darkness
    this.scene.fog = new THREE.FogExp2('#030409', 0.025);

    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.08, 90);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      stencil: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');
    this.container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.scene.environment = build1KLuxuryInteriorPMREM(this.renderer);
    this.scene.environmentIntensity = 1.28;

    this.playerRig = new THREE.Group();
    this.playerRig.position.set(0, 0, 11.2);
    this.yaw = 0;
    this.pitch = -0.02;
    this.eyeHeight = 1.66;
    this.camera.position.set(0, this.eyeHeight, 0);
    this.playerRig.add(this.camera);
    this.scene.add(this.playerRig);

    this.colliders = [];
    this.interactables = [];
    this.hoveredInteractable = null;

    this.focusedCabinet = null;
    this._glideActive = false;
    this._glideTargetPos = new THREE.Vector3();
    this._glideTargetLook = new THREE.Vector3();
    this.screenShake = 0;

    this.keys = new Set();
    this.pointerDown = false;
    this.pointerMoved = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.touchMoveVec = { x: 0, y: 0 };
    this.isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

    this.raycaster = new THREE.Raycaster();
    this.pointerNDC = new THREE.Vector2(0, 0);

    this.xrSnapLatch = false;
    this.leftController = null;
    this.rightController = null;
    this.laserLine = null;
    this.laserHitDot = null;
    this.leverGrabState = null;

    this.onInteract = null;
    this.onHoverChange = null;
    this.onKeySpin = null;
    this.onKeyExit = null;
    this.onKeyPrevMachine = null;
    this.onKeyNextMachine = null;
    this.onXRSessionChange = null;

    this._setupDramaticLighting();
    this._setupXRControllers();
    this._bindDOMEvents();
  }

  _setupDramaticLighting() {
    // Low ambient light so spotlights & neon accents carve out dramatic contrast!
    const hemi = new THREE.HemisphereLight('#2b2338', '#05070f', 0.24);
    this.scene.add(hemi);

    // Central Chandelier & Ruby 777 Heritage warm amber pool
    this.chandelierLight = new THREE.PointLight('#ffcf70', 44, 24, 1.45);
    this.chandelierLight.position.set(0, 5.5, -0.5);
    this.scene.add(this.chandelierLight);

    // West & East Slot Island Dramatic Overhead Spotlights
    const addIslandPool = (x, z, color, intensity = 30) => {
      const p = new THREE.PointLight(color, intensity, 15, 1.5);
      p.position.set(x, 4.6, z);
      this.scene.add(p);
      return p;
    };
    addIslandPool(-5.8, 1.2, '#fbbf24', 28);
    addIslandPool(-5.8, -3.5, '#38bdf8', 26);
    addIslandPool(5.8, 1.2, '#fbbf24', 28);
    addIslandPool(5.8, -3.5, '#34d399', 26);

    // Lobby Cashier & 3D Fortune Wheel warm golden pool
    addIslandPool(-5.2, 8.2, '#fde047', 26);
    addIslandPool(5.2, 8.2, '#38bdf8', 24);

    // Black Label Extreme Alcove: Gritty Crimson & Industrial Sodium pools
    this.alcoveLight = new THREE.PointLight('#ef4444', 36, 17, 1.4);
    this.alcoveLight.position.set(-14.2, 4.4, 0.8);
    this.scene.add(this.alcoveLight);
    addIslandPool(-14.2, -3.8, '#f97316', 32);

    // Elevated VIP High-Limit Lounge: Royal Gold & Cyber-Magenta wash
    this.vipLight = new THREE.PointLight('#fde047', 40, 24, 1.4);
    this.vipLight.position.set(0, 5.4, -18.2);
    this.scene.add(this.vipLight);
  }

  _setupXRControllers() {
    this.leftController = this.renderer.xr.getController(0);
    this.rightController = this.renderer.xr.getController(1);
    this.playerRig.add(this.leftController);
    this.playerRig.add(this.rightController);

    const wandGeo = new THREE.CylinderGeometry(0.014, 0.02, 0.13, 12);
    wandGeo.rotateX(Math.PI / 2);
    const wandMat = new THREE.MeshStandardMaterial({ color: '#111827', metalness: 0.85, roughness: 0.25 });
    this.leftController.add(new THREE.Mesh(wandGeo, wandMat));
    this.rightController.add(new THREE.Mesh(wandGeo, wandMat));

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -5.5)
    ]);
    this.laserLine = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.85 })
    );
    this.laserLine.visible = false;
    this.rightController.add(this.laserLine);

    this.laserHitDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 12, 12),
      new THREE.MeshBasicMaterial({ color: '#fde047', toneMapped: false })
    );
    this.laserHitDot.visible = false;
    this.scene.add(this.laserHitDot);

    const handleTriggerSelect = (controller) => {
      if (!this.renderer.xr.isPresenting) return;
      const hit = this._raycastFromController(controller);
      const data = this._resolveInteractable(hit);
      if (data) {
        if (data.type === 'cabinet_lever') {
          this.leverGrabState = { cabinet: data.cabinet, controller, startY: controller.position.y };
        }
        this.pulseHaptics('right', 0.65, 45);
        if (this.onInteract) this.onInteract(data, hit);
      }
    };

    this.rightController.addEventListener('selectstart', () => handleTriggerSelect(this.rightController));
    this.rightController.addEventListener('selectend', () => { this.leverGrabState = null; });
    this.rightController.addEventListener('squeezestart', () => handleTriggerSelect(this.rightController));
    this.rightController.addEventListener('squeezeend', () => { this.leverGrabState = null; });

    this.renderer.xr.addEventListener('sessionstart', () => {
      this.laserLine.visible = true;
      // Carry the desktop look direction into the rig so entering VR never
      // snaps the player around; the headset owns camera rotation from here.
      this.playerRig.rotation.y = this.yaw;
      this.camera.position.set(0, 0, 0);
      document.body.classList.add('xr-presenting');
      this.hoveredInteractable = null;
      if (this.onXRSessionChange) this.onXRSessionChange(true);
    });

    this.renderer.xr.addEventListener('sessionend', () => {
      this.laserLine.visible = false;
      this.laserHitDot.visible = false;
      document.body.classList.remove('xr-presenting');
      // Hand the rig rotation back to the desktop yaw without a jump.
      this.yaw = this.playerRig.rotation.y;
      this.playerRig.rotation.y = 0;
      this.camera.position.set(0, this.eyeHeight, 0);
      if (this.onXRSessionChange) this.onXRSessionChange(false);
    });
  }

  async toggleVRSession() {
    if (!navigator.xr) return { ok: false, reason: 'NO_WEBXR' };
    if (this.renderer.xr.isPresenting) {
      const s = this.renderer.xr.getSession();
      if (s) await s.end();
      return { ok: true, active: false };
    }
    try {
      const supported = await navigator.xr.isSessionSupported('immersive-vr');
      if (!supported) return { ok: false, reason: 'UNSUPPORTED' };
      const session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
      });
      await this.renderer.xr.setSession(session);
      return { ok: true, active: true };
    } catch (err) {
      return { ok: false, reason: String(err) };
    }
  }

  pulseHaptics(hand = 'right', intensity = 0.6, durationMs = 60) {
    const session = this.renderer.xr.getSession();
    if (!session) return;
    for (const src of session.inputSources) {
      if (hand !== 'both' && src.handedness && src.handedness !== hand) continue;
      const gp = src.gamepad;
      if (gp && gp.hapticActuators && gp.hapticActuators.length > 0) {
        try { gp.hapticActuators[0].pulse(Math.min(1, Math.max(0, intensity)), durationMs); } catch {}
      }
    }
  }

  addCollider(minX, maxX, minZ, maxZ, tag = 'solid') {
    if (![minX, maxX, minZ, maxZ].every(Number.isFinite)) return null;
    const c = { minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX), minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ), tag };
    this.colliders.push(c);
    return c;
  }

  /**
   * Measure a mesh's real world-space Box3 and register it as an AABB collider.
   * Called once at build time (never per frame), so hall geometry can be
   * measured instead of hand-guessed.
   */
  addColliderFromObject(object3d, tag = 'solid', inset = 0) {
    if (!object3d) return null;
    object3d.updateWorldMatrix(true, true);
    _box3.setFromObject(object3d);
    if (!Number.isFinite(_box3.min.x) || _box3.isEmpty()) return null;
    return this.addCollider(
      _box3.min.x + inset, _box3.max.x - inset,
      _box3.min.z + inset, _box3.max.z - inset,
      tag
    );
  }

  registerInteractable(mesh, metadata) {
    mesh.userData.interactable = metadata;
    this.interactables.push(mesh);
  }

  getFloorHeight(x, z) {
    if (z <= -12.8) return 0.72;
    if (z < -10.0 && z > -12.8 && Math.abs(x) <= 3.25) {
      const t = (-10.0 - z) / 2.8;
      return Math.max(0, Math.min(0.72, t * 0.72));
    }
    return 0.0;
  }

  /**
   * Smooth AABB wall sliding for a capsule of PLAYER_RADIUS.
   * X is resolved against the *current* Z, then Z against the resolved X, so a
   * player pressing diagonally into a cabinet glides along it instead of
   * stopping dead or clipping through. Resolution always pushes OUT to the
   * side the player came from, which makes tunnelling impossible as long as
   * the previous position was valid (it always is: spawn is validated).
   */
  _resolvePositionWithCollisions(curX, curZ, nextX, nextZ) {
    const R = PLAYER_RADIUS;
    let x = Math.max(WORLD_LIMIT.minX, Math.min(WORLD_LIMIT.maxX, Number.isFinite(nextX) ? nextX : curX));
    let z = Math.max(WORLD_LIMIT.minZ, Math.min(WORLD_LIMIT.maxZ, Number.isFinite(nextZ) ? nextZ : curZ));

    // Ledge guard: the VIP platform (y = 0.72) can only be entered through the
    // central staircase. Without this the player would step up a 0.72 m wall.
    const curFloor = this.getFloorHeight(curX, curZ);
    if (Math.abs(x) > 3.05) {
      if (curFloor < 0.35 && z < -10.35 && z > -13.3) z = -10.35;
      else if (curFloor >= 0.35 && z > -12.55) z = -12.55;
    }

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (z + R <= c.minZ || z - R >= c.maxZ) continue;
      if (x + R <= c.minX || x - R >= c.maxX) continue;
      const center = (c.minX + c.maxX) * 0.5;
      x = curX <= center ? Math.min(x, c.minX - R) : Math.max(x, c.maxX + R);
    }

    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      if (x + R <= c.minX || x - R >= c.maxX) continue;
      if (z + R <= c.minZ || z - R >= c.maxZ) continue;
      const center = (c.minZ + c.maxZ) * 0.5;
      z = curZ <= center ? Math.min(z, c.minZ - R) : Math.max(z, c.maxZ + R);
    }

    return { x, z };
  }

  focusCabinet(cabinetObj) {
    if (!cabinetObj) return;
    this.focusedCabinet = cabinetObj;
    const slot = cabinetObj.slot;
    const isGrandTopper = slot.cabinetType === 'E';
    const baseDist = isGrandTopper ? 2.58 : 2.22;
    const aspect = Math.max(0.42, window.innerWidth / Math.max(1, window.innerHeight));
    const portraitScale = aspect < 1.05 ? Math.min(1.68, 1.08 / aspect) : 1.0;
    const dist = baseDist * portraitScale;
    const lookY = isGrandTopper ? 1.84 : 1.68;
    const fx = slot.pos.x + Math.sin(slot.pos.rotY) * dist;
    const fz = slot.pos.z + Math.cos(slot.pos.rotY) * dist;

    this._glideTargetPos.set(fx, slot.pos.y, fz);
    this._glideTargetLook.set(slot.pos.x, slot.pos.y + lookY, slot.pos.z);
    this._glideActive = true;
  }

  exitCabinetFocus() {
    if (!this.focusedCabinet) return;
    const slot = this.focusedCabinet.slot;
    const backDist = 2.45;
    const rx = slot.pos.x + Math.sin(slot.pos.rotY) * backDist;
    const rz = slot.pos.z + Math.cos(slot.pos.rotY) * backDist;
    this.playerRig.position.set(rx, this.getFloorHeight(rx, rz), rz);
    this.focusedCabinet = null;
    this._glideActive = false;
  }

  triggerScreenShake(intensity = 0.025) {
    this.screenShake = Math.max(this.screenShake, intensity);
  }

  _bindDOMEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      if (this.focusedCabinet && !this.renderer.xr.isPresenting) {
        this.focusCabinet(this.focusedCabinet);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (this._isModalOpen()) return; // a modal owns the keyboard
      this.keys.add(e.code);
      if (e.code === 'Space' && this.focusedCabinet && this.onKeySpin) {
        e.preventDefault();
        this.onKeySpin();
      } else if (e.code === 'Escape' && this.onKeyExit) {
        this.onKeyExit();
      } else if (e.code === 'BracketLeft' && this.onKeyPrevMachine) {
        e.preventDefault();
        this.onKeyPrevMachine();
      } else if (e.code === 'BracketRight' && this.onKeyNextMachine) {
        e.preventDefault();
        this.onKeyNextMachine();
      } else if (e.code === 'KeyE') {
        this._interactNearestOrHovered();
      }
    });

    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.pointerDown = true;
      this.pointerMoved = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this._updatePointerNDC(e.clientX, e.clientY);
    });

    window.addEventListener('pointermove', (e) => {
      this._updatePointerNDC(e.clientX, e.clientY);
      if (!this.pointerDown) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      if (Math.abs(dx) + Math.abs(dy) > 4) this.pointerMoved = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (!this.focusedCabinet && !this.renderer.xr.isPresenting) {
        this.yaw -= dx * 0.0034;
        this.pitch = Math.max(-0.70, Math.min(0.68, this.pitch - dy * 0.0028));
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      if (!this.pointerMoved && e.target === canvas) {
        this._updatePointerNDC(e.clientX, e.clientY);
        this.raycaster.setFromCamera(this.pointerNDC, this.camera);
        const hits = this.raycaster.intersectObjects(this.interactables, false);
        if (hits.length > 0 && hits[0].distance < 18) {
          const data = this._resolveInteractable(hits[0]);
          if (data && this.onInteract) this.onInteract(data, hits[0]);
        }
      }
    });
  }

  _updatePointerNDC(clientX, clientY) {
    this.pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
    this.pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;
    this._hoverDirty = true;
  }

  /** True while a 2D modal is open: the world must stop accepting input. */
  _isModalOpen() {
    if (!this._modalEl) this._modalEl = document.getElementById('modal-backdrop');
    return !!this._modalEl && !this._modalEl.classList.contains('hidden');
  }

  _interactNearestOrHovered() {
    if (this.hoveredInteractable && this.onInteract) {
      this.onInteract(this.hoveredInteractable);
      return;
    }
    let best = null;
    let bestDist = 3.0;
    for (let i = 0; i < this.interactables.length; i++) {
      const obj = this.interactables[i];
      const data = obj.userData.interactable;
      if (!data || (data.type !== 'cabinet' && data.type !== 'kiosk_wheel' && data.type !== 'kiosk_vault')) continue;
      obj.getWorldPosition(_v1);
      const d = _v1.distanceTo(this.playerRig.position);
      if (d < bestDist) {
        bestDist = d;
        best = data;
      }
    }
    if (best && this.onInteract) this.onInteract(best);
  }

  /**
   * Instanced interactables (deck buttons, cabinet bodies) carry a list of
   * cabinets; the hit's instanceId says which one was clicked. Everything else
   * resolves to its plain userData.interactable.
   */
  _resolveInteractable(hit) {
    if (!hit || !hit.object || !hit.object.userData) return null;
    const data = hit.object.userData.interactable;
    if (!data) return null;
    if (data.cabinets && typeof hit.instanceId === 'number') {
      return Object.assign({}, data, { cabinet: data.cabinets[hit.instanceId] || null });
    }
    return data;
  }

  _raycastFromController(controller) {
    _mat4.identity().extractRotation(controller.matrixWorld);
    this.raycaster.ray.origin.setFromMatrixPosition(controller.matrixWorld);
    this.raycaster.ray.direction.set(0, 0, -1).applyMatrix4(_mat4);
    const hits = this.raycaster.intersectObjects(this.interactables, false);
    return hits.length > 0 && hits[0].distance < 7.5 ? hits[0] : null;
  }

  _updateXRLocomotion(dt) {
    const session = this.renderer.xr.getSession();
    if (!session) return;

    let moveX = 0;
    let moveZ = 0;
    let turnX = 0;

    for (const src of session.inputSources) {
      if (!src.gamepad || !src.gamepad.axes) continue;
      const axes = src.gamepad.axes;
      const ax = axes.length >= 4 ? axes[2] : axes[0] || 0;
      const ay = axes.length >= 4 ? axes[3] : axes[1] || 0;
      if (src.handedness === 'left') {
        if (Math.abs(ax) > 0.14) moveX = ax;
        if (Math.abs(ay) > 0.14) moveZ = ay;
      } else if (src.handedness === 'right') {
        turnX = ax;
      }
    }

    if (Math.abs(turnX) > 0.68) {
      if (!this.xrSnapLatch) {
        this.xrSnapLatch = true;
        const xrCam = this.renderer.xr.getCamera();
        xrCam.getWorldPosition(_camWorldPos);
        this.playerRig.rotation.y += (turnX > 0 ? -1 : 1) * (Math.PI / 6);
        this.yaw = this.playerRig.rotation.y;
        xrCam.updateMatrixWorld(true);
        xrCam.getWorldPosition(_v2);
        this.playerRig.position.x += (_camWorldPos.x - _v2.x);
        this.playerRig.position.z += (_camWorldPos.z - _v2.z);
        this.pulseHaptics('right', 0.25, 25);
      }
    } else if (Math.abs(turnX) < 0.28) {
      this.xrSnapLatch = false;
    }

    if (moveX !== 0 || moveZ !== 0) {
      if (this.focusedCabinet) this.focusedCabinet = null;
      const xrCam = this.renderer.xr.getCamera();
      xrCam.getWorldDirection(_forward);
      _forward.y = 0;
      if (_forward.lengthSq() > 0.0001) _forward.normalize();
      _right.set(-_forward.z, 0, _forward.x);

      const speed = 3.6 * dt;
      const nx = this.playerRig.position.x + (-moveZ * _forward.x + moveX * _right.x) * speed;
      const nz = this.playerRig.position.z + (-moveZ * _forward.z + moveX * _right.z) * speed;
      const res = this._resolvePositionWithCollisions(this.playerRig.position.x, this.playerRig.position.z, nx, nz);
      this.playerRig.position.x = res.x;
      this.playerRig.position.z = res.z;
    }
    if (!this.focusedCabinet) {
      const targetY = this.getFloorHeight(this.playerRig.position.x, this.playerRig.position.z);
      this.playerRig.position.y += (targetY - this.playerRig.position.y) * Math.min(1, dt * 12);
    }

    // Laser picking every 2nd frame: at 90 Hz the extra precision is
    // invisible and the raycast allocates a hit array per call.
    this._xrRayTick = (this._xrRayTick + 1) % 2;
    if (this._xrRayTick === 0) {
      const hit = this._raycastFromController(this.rightController);
      this._lastXRHit = hit;
    }
    const hit = this._lastXRHit;
    if (hit) {
      this.laserHitDot.visible = true;
      this.laserHitDot.position.copy(hit.point);
    } else {
      this.laserHitDot.visible = false;
    }

    if (this.leverGrabState) {
      const dy = this.leverGrabState.startY - this.leverGrabState.controller.position.y;
      if (dy > 0.12) {
        const cab = this.leverGrabState.cabinet;
        this.leverGrabState = null;
        this.pulseHaptics('right', 0.9, 90);
        if (this.onInteract) {
          this.onInteract({ type: 'cabinet_button', action: 'lever_spin', cabinet: cab });
        }
      }
    }
  }

  _updateDesktopAndTouchMovement(dt) {
    if (this._isModalOpen()) {
      // Freeze locomotion while a modal is open, so a WASD key held when the
      // Chip Vault opened cannot walk the player through the hall unseen.
      this.keys.clear();
      this.touchMoveVec.x = 0;
      this.touchMoveVec.y = 0;
    }
    if (this._glideActive && this.focusedCabinet) {
      this.playerRig.position.lerp(this._glideTargetPos, Math.min(1, dt * 7.5));
      _v1.copy(this.playerRig.position);
      _v1.y += this.eyeHeight;
      _targetLook.copy(this._glideTargetLook).sub(_v1);
      const desiredYaw = Math.atan2(-_targetLook.x, -_targetLook.z);
      const desiredPitch = Math.atan2(_targetLook.y, Math.hypot(_targetLook.x, _targetLook.z));

      let diff = desiredYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 8.0);
      this.pitch += (desiredPitch - this.pitch) * Math.min(1, dt * 8.0);

      if (this.playerRig.position.distanceToSquared(this._glideTargetPos) < 0.002 && Math.abs(diff) < 0.01) {
        this._glideActive = false;
      }
    } else if (!this.focusedCabinet) {
      let fwd = 0;
      let strafe = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe -= 1;

      if (Math.abs(this.touchMoveVec.y) > 0.05) fwd -= this.touchMoveVec.y;
      if (Math.abs(this.touchMoveVec.x) > 0.05) strafe += this.touchMoveVec.x;

      if (this.keys.has('KeyQ')) this.yaw += 1.8 * dt;
      if (this.keys.has('KeyR')) this.yaw -= 1.8 * dt;

      if (fwd !== 0 || strafe !== 0) {
        const len = Math.hypot(fwd, strafe) || 1;
        fwd /= len;
        strafe /= len;
        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        const speed = (this.keys.has('ShiftLeft') ? 6.6 : 4.4) * dt;
        const res = this._resolvePositionWithCollisions(
          this.playerRig.position.x,
          this.playerRig.position.z,
          this.playerRig.position.x + (-sinY * fwd + cosY * strafe) * speed,
          this.playerRig.position.z + (-cosY * fwd - sinY * strafe) * speed
        );
        this.playerRig.position.x = res.x;
        this.playerRig.position.z = res.z;
      }
      const targetY = this.getFloorHeight(this.playerRig.position.x, this.playerRig.position.z);
      this.playerRig.position.y += (targetY - this.playerRig.position.y) * Math.min(1, dt * 12);
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.screenShake > 0.0005) {
      shakeX = (Math.random() - 0.5) * this.screenShake;
      shakeY = (Math.random() - 0.5) * this.screenShake;
      this.screenShake *= Math.pow(0.02, dt);
    } else {
      this.screenShake = 0;
    }

    this.playerRig.rotation.y = 0;
    _euler.set(this.pitch + shakeY, this.yaw + shakeX, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
    this.camera.position.set(0, this.eyeHeight, 0);

    // Hover picking is throttled to every 3rd frame (and repeated immediately
    // after the pointer moves). Raycasting 20 cabinets + deck buttons at 90 Hz
    // costs an array allocation and hundreds of box tests for no visible gain.
    this._hoverTick = (this._hoverTick + 1) % 3;
    if (this._hoverTick === 0 || this._hoverDirty) {
      this._hoverDirty = false;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactables, false);
      const nextHover = (hits.length > 0 && hits[0].distance < 8.0) ? hits[0].object.userData.interactable : null;
      if (nextHover !== this.hoveredInteractable) {
        this.hoveredInteractable = nextHover;
        this.renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
        if (this.onHoverChange) this.onHoverChange(nextHover);
      }
    }
  }

  getViewerPosAndForward(outPos, outForward) {
    const activeCam = this.renderer.xr.isPresenting ? this.renderer.xr.getCamera() : this.camera;
    activeCam.getWorldPosition(outPos);
    activeCam.getWorldDirection(outForward);
  }

  start(onFrame) {
    let lastTime = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      if (this.renderer.xr.isPresenting) {
        this._updateXRLocomotion(dt);
      } else {
        this._updateDesktopAndTouchMovement(dt);
      }

      if (onFrame) onFrame(dt, now * 0.001);
      this.renderer.render(this.scene, this.camera);
    });
  }
}
