// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/cabinetBuilder.js
// 5 Completely Distinct 3D Sculpted Cabinet Models (Zero Cloned Boxes!):
//   Type A — Imperial Temple / Luxury Gold (Carved Gold Lotus Columns, Marble Base)
//   Type B — Sleek Curved Neon Vista (Piano-Black Panorama, Floating RGB Neon, Glass Edge)
//   Type C — Classic Heritage Stepper (Chrome Dome, Red Velvet, 3 Real 3D Drum Reels!)
//   Type D — Black Label Extreme Industrial (Gunmetal 0.85/0.32, Chains, Grates,
//            Rivets, Hazard Plinth, Rotating Beacon, Overdrive & Feature Pass)
//   Type E — Royal VIP Penthouse / Wheel Topper (24K Gold & Marble, Giant 3D Wheel
//            or Crown Monument + Shatterable Golden Padlock Hologram)
// ============================================================================

import * as THREE from 'three';

const _deckMat = new THREE.Matrix4();
const _leverArmMat = new THREE.Matrix4();
const _leverKnobMat = new THREE.Matrix4();
const _leverTmp = new THREE.Matrix4();
const _lockTmp = new THREE.Matrix4();
const _rotorTmp = new THREE.Matrix4();
const _lockBody = new THREE.Object3D();
const _lockShackle = new THREE.Object3D();
const _lockRing = new THREE.Object3D();
const _zeroLock = new THREE.Matrix4().makeScale(0, 0, 0);

function createCurvedScreenGeo(width, height, curveDepth = 0.05, segX = 20, segY = 12) {
  const geo = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = geo.attributes.position;
  const halfW = width * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i) / halfW;
    pos.setZ(i, (nx * nx) * curveDepth);
  }
  geo.computeVertexNormals();
  return geo;
}

function createButtonTopTexture(label, bgHex, borderHex, textHex = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 192, 96);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 184, 88);
  ctx.font = '900 25px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textHex;
  ctx.fillText(label, 96, 49);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHazardPlinthTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#b45309';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#090d16';
  for (let x = -64; x < 320; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 18, 0);
    ctx.lineTo(x + 42, 64);
    ctx.lineTo(x + 24, 64);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(9, 13, 22, 0.38)';
  ctx.fillRect(0, 0, 256, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDrumReelStripTexture() {
  // CylinderGeometry maps u (width) around the circumference and v (height) along the cylinder axis.
  // After drumGeo.rotateZ(Math.PI / 2), canvas +Y maps left-to-right (+X in 3D) and canvas -X maps top-to-bottom (-Y in 3D).
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 256;
  const ctx = c.getContext('2d');

  const bgGrad = ctx.createLinearGradient(0, 0, 0, 256);
  bgGrad.addColorStop(0, '#e5dcc5');
  bgGrad.addColorStop(0.15, '#fffdf5');
  bgGrad.addColorStop(0.85, '#fffdf5');
  bgGrad.addColorStop(1, '#e5dcc5');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 2048, 256);

  // Dark metallic rim borders on left/right edges of each physical drum
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 2048, 12);
  ctx.fillRect(0, 244, 2048, 12);
  ctx.fillStyle = '#d4af37';
  ctx.fillRect(0, 12, 2048, 5);
  ctx.fillRect(0, 239, 2048, 5);

  const items = [
    { txt: '777', c: '#dc2626', stroke: '#fde047', sub: 'RUBY WILD' },
    { txt: 'BAR', c: '#0f172a', stroke: '#94a3b8', sub: 'TRIPLE BAR' },
    { txt: 'BELL', c: '#b45309', stroke: '#fde047', sub: 'GOLD BELL' },
    { txt: '777', c: '#b91c1c', stroke: '#fbbf24', sub: '5X MULTI' },
    { txt: 'BAR', c: '#334155', stroke: '#cbd5e1', sub: 'CHROME BAR' },
    { txt: 'RUBY', c: '#e11d48', stroke: '#fecdd3', sub: 'HERITAGE' },
    { txt: '777', c: '#dc2626', stroke: '#fde047', sub: 'JACKPOT' },
    { txt: 'BAR', c: '#78350f', stroke: '#fbbf24', sub: 'DOUBLE GOLD' }
  ];
  const stepW = 2048 / items.length;
  items.forEach((it, idx) => {
    const cx = idx * stepW + stepW * 0.5;
    const cy = 128;

    // Divider tick lines between reel stops
    ctx.strokeStyle = 'rgba(180, 130, 40, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(idx * stepW, 20);
    ctx.lineTo(idx * stepW, 236);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 2);

    // Framed plaque on drum stop
    ctx.fillStyle = 'rgba(127, 29, 29, 0.08)';
    ctx.fillRect(-98, -96, 196, 192);
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.strokeRect(-98, -96, 196, 192);

    ctx.font = '900 66px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = it.stroke;
    ctx.strokeText(it.txt, 0, -14);
    ctx.fillStyle = it.c;
    ctx.fillText(it.txt, 0, -14);

    ctx.font = '900 22px system-ui, sans-serif';
    ctx.fillStyle = '#451a03';
    ctx.fillText(it.sub, 0, 48);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVipLockBadgeTexture(level, slotName) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(8, 10, 20, 0.90)';
  ctx.fillRect(10, 24, 492, 208);
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 24, 492, 208);
  ctx.font = '900 36px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047';
  ctx.fillText(`LOCKED – REACH LEVEL ${level}`, 256, 106);
  ctx.font = '700 23px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(slotName.toUpperCase(), 256, 162, 460);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CabinetBuilder {
  constructor(engine, vramManager) {
    this.engine = engine;
    this.scene = engine.scene;
    this.vramManager = vramManager;
    this.cabinets = [];
    this.shatterBursts = [];
    this.deckInstancers = [];
    this._pressedSlots = new Set();
    this._rotorCabs = [];
    this._lockedCabs = [];
    this._lockInstancers = null;
  }

  async initMaterials() {
    const loader = new THREE.TextureLoader();
    const aniso = this.engine.maxAnisotropy;

    const [
      marbleMap, marbleNormal, marbleRough,
      steelMap, steelNormal, steelRough,
      reliefMap, reliefNormal, reliefRough,
      basaltMap, basaltNormal
    ] = await Promise.all([
      loader.loadAsync('./assets/hall/marble_albedo.webp'),
      loader.loadAsync('./assets/hall/marble_normal.webp'),
      loader.loadAsync('./assets/hall/marble_rough.webp'),
      loader.loadAsync('./assets/hall/steel_albedo.webp'),
      loader.loadAsync('./assets/hall/steel_normal.webp'),
      loader.loadAsync('./assets/hall/steel_rough.webp'),
      loader.loadAsync('./assets/hall/gold_relief.webp'),
      loader.loadAsync('./assets/hall/gold_relief_normal.webp'),
      loader.loadAsync('./assets/hall/gold_relief_rough.webp'),
      loader.loadAsync('./assets/hall/basalt_albedo.webp'),
      loader.loadAsync('./assets/hall/basalt_normal.webp')
    ]);

    for (const srgb of [marbleMap, steelMap, reliefMap, basaltMap]) {
      srgb.colorSpace = THREE.SRGBColorSpace;
    }
    for (const t of [marbleMap, marbleNormal, marbleRough, steelMap, steelNormal, steelRough, reliefMap, reliefNormal, reliefRough, basaltMap, basaltNormal]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = aniso;
    }

    this.mats = {
      marbleBase: new THREE.MeshStandardMaterial({
        map: marbleMap,
        normalMap: marbleNormal,
        roughnessMap: marbleRough,
        metalness: 0.2,
        roughness: 0.18,
        envMapIntensity: 1.5
      }),
      basalt: new THREE.MeshStandardMaterial({
        map: basaltMap,
        normalMap: basaltNormal,
        metalness: 0.3,
        roughness: 0.28,
        envMapIntensity: 1.3
      }),
      carvedGold: new THREE.MeshStandardMaterial({
        color: '#ffe074',
        map: reliefMap,
        normalMap: reliefNormal,
        normalScale: new THREE.Vector2(1.1, 1.1),
        roughnessMap: reliefRough,
        metalness: 0.93,
        roughness: 0.25,
        envMapIntensity: 1.75
      }),
      polishedGold: new THREE.MeshStandardMaterial({
        color: '#ffd54f',
        normalMap: reliefNormal,
        normalScale: new THREE.Vector2(0.18, 0.18),
        metalness: 0.96,
        roughness: 0.16,
        envMapIntensity: 1.9
      }),
      pianoBlack: new THREE.MeshStandardMaterial({
        color: '#070910',
        metalness: 0.55,
        roughness: 0.09,
        envMapIntensity: 1.65
      }),
      frostedGlass: new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        metalness: 0.1,
        roughness: 0.12,
        transmission: 0.55,
        transparent: true,
        opacity: 0.62
      }),
      mirrorChrome: new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        metalness: 0.98,
        roughness: 0.08,
        envMapIntensity: 2.0
      }),
      crimsonVelvet: new THREE.MeshStandardMaterial({
        color: '#7f1d1d',
        normalMap: basaltNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        metalness: 0.05,
        roughness: 0.85
      }),
      // Exact Black Label Spec: dark brushed weapon-steel (metalness: 0.85, roughness: 0.32)
      gunmetalSteel: new THREE.MeshStandardMaterial({
        color: '#7e8896',
        map: steelMap,
        normalMap: steelNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: steelRough,
        metalness: 0.85,
        roughness: 0.32,
        envMapIntensity: 1.5
      }),
      rustedIron: new THREE.MeshStandardMaterial({
        color: '#5c4033',
        map: steelMap,
        normalMap: steelNormal,
        metalness: 0.78,
        roughness: 0.54
      }),
      hazardPlinth: new THREE.MeshStandardMaterial({
        map: createHazardPlinthTexture(),
        metalness: 0.35,
        roughness: 0.46
      }),
      drumStrip: (() => {
        const dt = createDrumReelStripTexture();
        return new THREE.MeshStandardMaterial({
          map: dt,
          emissiveMap: dt,
          emissive: new THREE.Color('#fff5e0'),
          emissiveIntensity: 0.62,
          metalness: 0.08,
          roughness: 0.26
        });
      })()
    };

    this.stdScreenGeo = createCurvedScreenGeo(0.94, 0.94, 0.045);
    this.vistaScreenGeo = createCurvedScreenGeo(0.98, 1.06, 0.095);

    this.btnCaps = {
      betMinus: createButtonTopTexture('BET -', '#0f172a', '#94a3b8'),
      betPlus: createButtonTopTexture('BET +', '#0f172a', '#94a3b8'),
      auto: createButtonTopTexture('AUTO', '#1e3a8a', '#60a5fa'),
      maxBet: createButtonTopTexture('MAX BET', '#78350f', '#fbbf24'),
      spinGold: createButtonTopTexture('SPIN', '#15803d', '#fde047', '#fef08a'),
      spinRed: createButtonTopTexture('SPIN', '#991b1b', '#fde047', '#ffffff'),
      featurePass: createButtonTopTexture('BUY BONUS', '#7f1d1d', '#fde047', '#fde047')
    };
  }

  async buildAll(slotCatalog, currentPlayerLevel = 1) {
    await this.initMaterials();
    for (const slot of slotCatalog) {
      const isLocked = currentPlayerLevel < slot.unlockLevel;
      const cab = this._buildCabinetByType(slot, isLocked);
      this.cabinets.push(cab);
    }
    this._buildDeckInstances();
    this._buildLeverInstances();
    this._buildLockInstances();
    this._buildRotorInstances();
    return this.cabinets;
  }

  _buildCabinetByType(slot, isLocked) {
    const root = new THREE.Group();
    root.position.set(slot.pos.x, slot.pos.y, slot.pos.z);
    root.rotation.y = slot.pos.rotY;

    const isBlackLabel = slot.cabinetType === 'D';
    const screenMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    const marqueeTex = this.vramManager.getMarqueeTexture(slot.id);
    const marqueeMat = new THREE.MeshBasicMaterial({ map: marqueeTex, toneMapped: false });

    const ledMat = new THREE.MeshBasicMaterial({ color: slot.palette.led, toneMapped: false });

    const cab = {
      slot,
      root,
      cabinetType: slot.cabinetType,
      isBlackLabel,
      isLocked,
      screenMat,
      marqueeMat,
      ledMat,
      beaconRotor: null,
      beaconGlow: null,
      beaconActive: false,
      cabinet3DWheel: null,
      drumReels: null,
      leverPivot: null,
      leverAngle: 0,
      leverPulling: false,
      deckButtons: {},
      wheelBurstTimer: 0,
      overdriveTargetRotZ: 0.35,
      overdriveSwitchPivot: null,
      overdriveLedMat: null,
      lockGroup: null
    };

    switch (slot.cabinetType) {
      case 'A':
        this._assembleTypeA_ImperialTemple(cab, root);
        break;
      case 'B':
        this._assembleTypeB_CurvedNeonVista(cab, root);
        break;
      case 'C':
        this._assembleTypeC_ClassicStepper(cab, root);
        break;
      case 'D':
        this._assembleTypeD_BlackLabelIndustrial(cab, root);
        break;
      case 'E':
        this._assembleTypeE_RoyalVipPenthouse(cab, root);
        break;
    }

    if (isLocked) {
      this._attachVipPadlockHologram(cab, root);
    }

    // Attach lightweight thematic 3D particle aura (sparks / gold dust / neon motes)
    const pGeo = new THREE.BufferGeometry();
    const pCount = 14;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const a = (i / pCount) * Math.PI * 2;
      pPos[i * 3] = Math.cos(a) * (0.58 + (i % 3) * 0.12);
      pPos[i * 3 + 1] = 0.5 + (i / pCount) * 2.1;
      pPos[i * 3 + 2] = Math.sin(a) * 0.42 + 0.12;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const auraPoints = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        color: slot.palette.led,
        size: 0.032,
        transparent: true,
        opacity: 0.65,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );
    root.add(auraPoints);
    cab.auraPoints = auraPoints;

    this.scene.add(root);
    this.engine.addCollider(slot.pos.x - 0.74, slot.pos.x + 0.74, slot.pos.z - 0.70, slot.pos.z + 0.70, `cab_${slot.id}`);
    return cab;
  }

  // ==========================================================================
  // TYPE A — IMPERIAL TEMPLE / LUXURY GOLD
  // Carved Gold Lotus Pillars, Stepped Marble Plinth, Warm Amber Sconces, Brass Lever
  // ==========================================================================
  _assembleTypeA_ImperialTemple(cab, root) {
    const m = this.mats;

    // Stepped Marble & Gold Plinth
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.14, 0.98), m.marbleBase);
    step1.position.y = 0.07;
    root.add(step1);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 0.88), m.polishedGold);
    step2.position.y = 0.18;
    root.add(step2);

    // Tapered Basalt & Carved Gold Relief Temple Body (recessed cleanly behind screen)
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.88, 0.68), m.basalt);
    body.position.set(0, 1.16, -0.12);
    root.add(body);
    this.engine.registerInteractable(body, { type: 'cabinet', cabinet: cab });

    const frontRelief = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.48, 0.05), m.carvedGold);
    frontRelief.position.set(0, 0.56, 0.25);
    root.add(frontRelief);

    // Twin Lathe-Sculpted Fluted 24K Gold Columns with Blooming Capitals!
    const colPoints = [
      new THREE.Vector2(0.11, 0.0),
      new THREE.Vector2(0.12, 0.06),
      new THREE.Vector2(0.085, 0.12),
      new THREE.Vector2(0.078, 1.56),
      new THREE.Vector2(0.135, 1.72),
      new THREE.Vector2(0.15, 1.78),
      new THREE.Vector2(0.10, 1.82)
    ];
    const colGeo = new THREE.LatheGeometry(colPoints, 20);
    [-0.56, 0.56].forEach((sx) => {
      const col = new THREE.Mesh(colGeo, m.carvedGold);
      col.position.set(sx, 0.24, 0.24);
      root.add(col);

      // Warm Amber Brazier Sconce Ring
      const amberOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 12, 12),
        new THREE.MeshBasicMaterial({ color: '#fbbf24', toneMapped: false })
      );
      amberOrb.position.set(sx + (sx < 0 ? -0.10 : 0.10), 1.66, 0.30);
      root.add(amberOrb);
    });

    // Main Curved Screen
    const screen = new THREE.Mesh(this.stdScreenGeo, cab.screenMat);
    screen.position.set(0, 1.52, 0.315);
    screen.rotation.x = -0.04;
    root.add(screen);
    this.engine.registerInteractable(screen, { type: 'cabinet', cabinet: cab });

    // Sweeping Temple Cornice + Curved Marquee Pediment
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.14, 0.68), m.polishedGold);
    cornice.position.set(0, 2.18, -0.04);
    root.add(cornice);

    const topperFrame = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.56, 0.22), m.carvedGold);
    topperFrame.position.set(0, 2.52, 0.0);
    root.add(topperFrame);

    const marquee = new THREE.Mesh(createCurvedScreenGeo(1.02, 0.46, 0.025, 10, 4), cab.marqueeMat);
    marquee.position.set(0, 2.52, 0.125);
    root.add(marquee);

    // Solar Crest Finial
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), m.polishedGold);
    crest.position.set(0, 2.92, 0.04);
    root.add(crest);

    this._addControlDeck(cab, root, m.polishedGold, false);
    this._addMechanicalLever(cab, root, 0.64, m.polishedGold, '#fde047');
  }

  // ==========================================================================
  // TYPE B — SLEEK CURVED NEON VISTA
  // Swept Piano-Black Monolith, Floating S-Curve RGB/Neon LED Tubes & Frosted Glass Edge
  // ==========================================================================
  _assembleTypeB_CurvedNeonVista(cab, root) {
    const m = this.mats;

    // Oval Futuristic Pedestal Base with Neon Underglow Ring
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.70, 0.16, 28), m.pianoBlack);
    base.position.y = 0.08;
    root.add(base);

    const underglow = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.022, 8, 32), cab.ledMat);
    underglow.rotation.x = Math.PI / 2;
    underglow.position.y = 0.03;
    root.add(underglow);

    // Swept Curved Monolith Spine (recessed cleanly behind concave panorama screen & topper)
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.56, 2.52, 24), m.pianoBlack);
    spine.scale.set(1.04, 1, 0.56);
    spine.position.set(0, 1.40, -0.24);
    root.add(spine);
    this.engine.registerInteractable(spine, { type: 'cabinet', cabinet: cab });

    // Transparent Frosted Glass Halo Wing Frame
    const glassWing = new THREE.Mesh(new THREE.BoxGeometry(1.24, 2.15, 0.03), m.frostedGlass);
    glassWing.position.set(0, 1.72, 0.11);
    root.add(glassWing);

    // Floating Curved 3D RGB/Theme LED Tubes along left & right flanks!
    [-1, 1].forEach((side) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.54, 0.35, 0.24),
        new THREE.Vector3(side * 0.64, 1.15, 0.34),
        new THREE.Vector3(side * 0.58, 1.95, 0.28),
        new THREE.Vector3(side * 0.48, 2.72, 0.18)
      ]);
      const neonTube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.024, 8, false), cab.ledMat);
      root.add(neonTube);
    });

    // Deeply Curved Panorama Vista Screen
    const screen = new THREE.Mesh(this.vistaScreenGeo, cab.screenMat);
    screen.position.set(0, 1.54, 0.25);
    screen.rotation.x = -0.05;
    root.add(screen);
    this.engine.registerInteractable(screen, { type: 'cabinet', cabinet: cab });

    // Seamless Upper Tilted Panorama Marquee
    const marqueeBacking = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.50, 0.10), m.pianoBlack);
    marqueeBacking.position.set(0, 2.40, 0.14);
    marqueeBacking.rotation.x = 0.16;
    root.add(marqueeBacking);

    const marquee = new THREE.Mesh(createCurvedScreenGeo(0.98, 0.44, 0.05, 14, 4), cab.marqueeMat);
    marquee.position.set(0, 2.40, 0.20);
    marquee.rotation.x = 0.16;
    root.add(marquee);

    this._addControlDeck(cab, root, m.mirrorChrome, false);
    this._addMechanicalLever(cab, root, 0.63, m.mirrorChrome, cab.slot.palette.led);
  }

  // ==========================================================================
  // TYPE C — CLASSIC HERITAGE STEPPER (#13 Ruby 777 Heritage)
  // Heavy Mirror Chrome Arched Dome, Red Velvet Panels & 3 Real 3D Drum Reels!
  // ==========================================================================
  _assembleTypeC_ClassicStepper(cab, root) {
    const m = this.mats;

    // Heavy Chrome Stepped Pedestal
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.20, 0.94), m.mirrorChrome);
    base.position.y = 0.10;
    root.add(base);

    // Quilted Deep Red Velvet Lower Belly with Chrome Trim Ribs (cleanly below stepper screen)
    const belly = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.84, 0.76), m.crimsonVelvet);
    belly.position.set(0, 0.62, -0.06);
    root.add(belly);

    for (let rx = -0.44; rx <= 0.45; rx += 0.22) {
      const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.78, 8), m.mirrorChrome);
      rib.position.set(rx, 0.58, 0.36);
      root.add(rib);
    }

    // Upper Chrome Jukebox-Style Rounded Arch Housing
    const upperBox = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.88, 0.74), m.mirrorChrome);
    upperBox.position.set(0, 1.70, -0.06);
    root.add(upperBox);

    const domeArch = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.74, 28, 1, false, 0, Math.PI), m.mirrorChrome);
    domeArch.rotation.y = Math.PI / 2;
    domeArch.rotation.z = Math.PI / 2;
    domeArch.position.set(0, 2.14, -0.06);
    root.add(domeArch);

    // 3 REAL PHYSICAL ROTATING 3D MECHANICAL BARREL REELS inside upper backlit window!
    const drumWindowFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 0.10), m.polishedGold);
    drumWindowFrame.position.set(0, 2.02, 0.27);
    root.add(drumWindowFrame);

    const drumWindowRecess = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.33, 0.12), m.pianoBlack);
    drumWindowRecess.position.set(0, 2.02, 0.28);
    root.add(drumWindowRecess);

    cab.drumReels = [];
    const drumGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.25, 32);
    drumGeo.rotateZ(Math.PI / 2);
    [-0.28, 0, 0.28].forEach((dx) => {
      const drum = new THREE.Mesh(drumGeo, [m.drumStrip, m.mirrorChrome, m.mirrorChrome]);
      drum.userData.noBatch = true; // spinning mechanical drum reel
      drum.position.set(dx, 2.02, 0.27);
      root.add(drum);
      cab.drumReels.push(drum);
    });

    // Red Payline Indicator Wire across the 3 physical 3D drums
    const payWire = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.010, 0.010), cab.ledMat);
    payWire.position.set(0, 2.02, 0.43);
    root.add(payWire);

    // Main Interactive Stepper Screen below the 3D Drums
    const screen = new THREE.Mesh(createCurvedScreenGeo(0.90, 0.76, 0.03), cab.screenMat);
    screen.position.set(0, 1.43, 0.34);
    root.add(screen);
    this.engine.registerInteractable(screen, { type: 'cabinet', cabinet: cab });

    // Illuminated Vintage Jukebox Marquee mounted cleanly IN FRONT OF the Chrome Arch Crown (dome front = 0.31)!
    const topSignFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.38, 0.08), m.polishedGold);
    topSignFrame.position.set(0, 2.40, 0.31);
    topSignFrame.rotation.x = 0.06;
    root.add(topSignFrame);

    const marquee = new THREE.Mesh(new THREE.PlaneGeometry(0.90, 0.33), cab.marqueeMat);
    marquee.position.set(0, 2.40, 0.358);
    marquee.rotation.x = 0.06;
    root.add(marquee);

    this._addControlDeck(cab, root, m.mirrorChrome, false);
    // Oversized Vintage Chrome One-Armed-Bandit Side Lever!
    this._addMechanicalLever(cab, root, 0.65, m.mirrorChrome, '#ef4444', 1.25);
  }

  // ==========================================================================
  // TYPE D — BLACK LABEL EXTREME INDUSTRIAL (8 Cabinets)
  // Brushed Gunmetal (0.85/0.32), Rivets, Metal Grate Wings, Hanging 3D Chains,
  // Hazard Base, Rotating Beacon, Physical OVERDRIVE Switch & FEATURE PASS
  // ==========================================================================
  _assembleTypeD_BlackLabelIndustrial(cab, root) {
    const m = this.mats;

    // Yellow/Black Hazard Armored Base Plinth + Hex Bolts
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.22, 0.96), m.hazardPlinth);
    plinth.position.y = 0.11;
    root.add(plinth);

    // Heavy Armored Gunmetal Bunker Body
    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.82, 0.84), m.gunmetalSteel);
    lowerHull.position.set(0, 0.62, -0.02);
    root.add(lowerHull);

    const upperVault = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.18, 0.70), m.gunmetalSteel);
    upperVault.position.set(0, 1.56, -0.08);
    root.add(upperVault);
    this.engine.registerInteractable(upperVault, { type: 'cabinet', cabinet: cab });

    // Structural Side I-Beams, Rivet Studs, Metal Wire Grates & Hanging 3D Torus Chains!
    const rivetGeo = new THREE.SphereGeometry(0.017, 6, 6);
    const chainLinkGeo = new THREE.TorusGeometry(0.035, 0.009, 6, 12);

    [-1, 1].forEach((side) => {
      const sx = side * 0.62;
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.05, 0.76), m.rustedIron);
      beam.position.set(sx, 1.20, -0.04);
      root.add(beam);

      const ledBar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.92, 8), cab.ledMat);
      ledBar.position.set(sx + side * 0.03, 1.20, 0.34);
      root.add(ledBar);

      for (let ry = 0.36; ry <= 2.04; ry += 0.24) {
        const riv = new THREE.Mesh(rivetGeo, m.mirrorChrome);
        riv.position.set(sx + side * 0.042, ry, 0.22);
        root.add(riv);
      }

      // Protruding 3D Metal Grate Wing ("metallgitter")
      const grateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.92, 0.03), m.rustedIron);
      grateFrame.position.set(side * 0.72, 1.58, 0.12);
      grateFrame.rotation.y = side * 0.25;
      root.add(grateFrame);

      // Hanging 3D Interlocking Iron Chain Links!
      for (let l = 0; l < 9; l++) {
        const link = new THREE.Mesh(chainLinkGeo, m.rustedIron);
        link.position.set(side * 0.70, 2.08 - l * 0.058, 0.26 + Math.sin(l * 0.35) * 0.03);
        link.rotation.y = (l % 2 === 0) ? 0 : Math.PI / 2;
        root.add(link);
      }
    });

    // Main Curved Screen
    const screen = new THREE.Mesh(this.stdScreenGeo, cab.screenMat);
    screen.position.set(0, 1.54, 0.295);
    screen.rotation.x = -0.04;
    root.add(screen);
    this.engine.registerInteractable(screen, { type: 'cabinet', cabinet: cab });

    // Cantilevered Industrial Cage Topper
    const cageTopper = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.52, 0.24), m.rustedIron);
    cageTopper.position.set(0, 2.42, -0.04);
    cageTopper.rotation.x = 0.08;
    root.add(cageTopper);

    const marquee = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.44), cab.marqueeMat);
    marquee.position.set(0, 2.42, 0.09);
    marquee.rotation.x = 0.08;
    root.add(marquee);

    // Rotating Red/Orange Warning Beacon on Top of Cabinet!
    const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.07, 14), m.gunmetalSteel);
    beaconBase.position.set(0, 2.72, -0.04);
    root.add(beaconBase);

    const domeMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.88,
      roughness: 0.12
    });
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 0.19, 14), domeMat);
    dome.position.set(0, 2.84, -0.04);
    root.add(dome);

    const rotor = new THREE.Group();
    rotor.userData.noBatch = true; // rotating warning beacon
    rotor.position.set(0, 2.84, -0.04);
    root.add(rotor);
    cab.beaconRotor = rotor;
    cab.beaconAngle = 0;
    this._rotorCabs.push(cab);
    cab.beaconGlow = domeMat;

    this._addControlDeck(cab, root, m.gunmetalSteel, true);
    this._addMechanicalLever(cab, root, 0.68, m.gunmetalSteel, '#dc2626');
  }

  // ==========================================================================
  // TYPE E — ROYAL VIP PENTHOUSE / WHEEL TOPPER (#14 & #20)
  // 24K Gold-Plated & Black Marble High-Limit Throne + Giant 3D Wheel or Crown!
  // ==========================================================================
  _assembleTypeE_RoyalVipPenthouse(cab, root) {
    const m = this.mats;

    // Grand Wide Veined Black Marble & 24K Gold Imperial Pedestal
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.24, 1.06), m.marbleBase);
    base.position.y = 0.12;
    root.add(base);

    const goldStep = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.08, 0.94), m.polishedGold);
    goldStep.position.y = 0.26;
    root.add(goldStep);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.22, 1.92, 0.76), m.carvedGold);
    body.position.set(0, 1.24, -0.06);
    root.add(body);
    this.engine.registerInteractable(body, { type: 'cabinet', cabinet: cab });

    [-0.64, 0.64].forEach((sx) => {
      const pilaster = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 1.96, 16), m.polishedGold);
      pilaster.position.set(sx, 1.24, 0.28);
      root.add(pilaster);

      const led = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.88, 8), cab.ledMat);
      led.position.set(sx + (sx < 0 ? -0.05 : 0.05), 1.24, 0.32);
      root.add(led);
    });

    const screen = new THREE.Mesh(this.stdScreenGeo, cab.screenMat);
    screen.position.set(0, 1.54, 0.34);
    screen.rotation.x = -0.04;
    root.add(screen);
    this.engine.registerInteractable(screen, { type: 'cabinet', cabinet: cab });

    const topperFrame = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.50, 0.22), m.polishedGold);
    topperFrame.position.set(0, 2.46, 0.0);
    root.add(topperFrame);

    const marquee = new THREE.Mesh(new THREE.PlaneGeometry(1.10, 0.42), cab.marqueeMat);
    marquee.position.set(0, 2.46, 0.12);
    root.add(marquee);

    if (cab.slot.has3DWheelTopper) {
      // Giant Physical Rotating 3D Sovereign Fortune Wheel!
      const wheelGroup = new THREE.Group();
      wheelGroup.userData.noBatch = true; // rotating 3D fortune wheel
      wheelGroup.position.set(0, 3.26, 0.02);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 12, 32), m.polishedGold);
      wheelGroup.add(rim);

      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.08, 32), m.carvedGold);
      disc.rotation.x = Math.PI / 2;
      wheelGroup.add(disc);

      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.10, 0.10), cab.ledMat);
        spoke.rotation.z = a;
        wheelGroup.add(spoke);
      }
      root.add(wheelGroup);
      cab.cabinet3DWheel = wheelGroup;
    } else {
      // Sculpted 3D Illuminated 24K Gold & Diamond Imperial Crown Monument for #20 Obsidian Crown Penthouse!
      const crownGoldMat = new THREE.MeshStandardMaterial({
        color: '#ffe066',
        emissive: '#d97706',
        emissiveIntensity: 0.52,
        metalness: 0.95,
        roughness: 0.14
      });
      const crownDiamondMat = new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: '#fef08a',
        emissiveIntensity: 0.65,
        metalness: 0.25,
        roughness: 0.06
      });
      const crownGroup = new THREE.Group();
      crownGroup.userData.noBatch = true; // rotating crown monument
      crownGroup.position.set(0, 2.96, 0.08);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.31, 0.28, 8, 1, true), crownGoldMat);
      crownGroup.add(band);
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.26, 6), crownGoldMat);
        spire.position.set(Math.cos(a) * 0.36, 0.22, Math.sin(a) * 0.36);
        crownGroup.add(spire);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), crownDiamondMat);
        gem.position.set(Math.cos(a) * 0.36, 0.37, Math.sin(a) * 0.36);
        crownGroup.add(gem);
      }
      root.add(crownGroup);
      cab.cabinet3DWheel = crownGroup;
    }

    this._addControlDeck(cab, root, m.polishedGold, false);
    this._addMechanicalLever(cab, root, 0.70, m.polishedGold, '#fef08a');
  }

  _addControlDeck(cab, root, trimMat, isBlackLabel) {
    const deck = new THREE.Group();
    deck.position.set(0, 0.94, 0.42);
    deck.rotation.x = 0.30;

    // The deck plate stays a normal mesh (merged with the cabinet's static
    // geometry). The buttons themselves are NOT created here: identical buttons
    // across cabinets are drawn with one InstancedMesh (see _buildDeckInstances),
    // which is what removes ~800 draw calls without touching their look.
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.34), trimMat);
    deck.add(plate);

    cab.deckGroup = deck;
    cab.deckTrim = trimMat;
    cab.deckSpecs = [];
    const spec = (x, z, w, d, capTex, action) => {
      cab.deckSpecs.push({ x, z, w, d, y: 0.052, capTex, action });
    };

    spec(-0.41, 0.04, 0.14, 0.11, this.btnCaps.betMinus, 'bet_minus');
    spec(-0.24, 0.04, 0.14, 0.11, this.btnCaps.betPlus, 'bet_plus');
    spec(-0.07, 0.04, 0.15, 0.11, this.btnCaps.auto, 'auto');
    spec(0.11, 0.04, 0.17, 0.11, this.btnCaps.maxBet, 'max_bet');
    spec(0.36, 0.03, 0.23, 0.14, isBlackLabel ? this.btnCaps.spinRed : this.btnCaps.spinGold, 'spin');

    if (isBlackLabel) {
      const swHousing = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.04, 0.10), this.mats.rustedIron);
      swHousing.position.set(-0.32, 0.05, -0.09);
      deck.add(swHousing);

      const swPivot = new THREE.Group();
      swPivot.userData.noBatch = true; // overdrive toggle animates
      swPivot.position.set(-0.34, 0.07, -0.09);
      swPivot.rotation.z = 0.35;
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.08, 8),
        new THREE.MeshStandardMaterial({ color: '#ef4444', metalness: 0.6, roughness: 0.25 })
      );
      rod.position.y = 0.035;
      swPivot.add(rod);
      deck.add(swPivot);
      cab.overdriveSwitchPivot = swPivot;

      const diodeMat = new THREE.MeshBasicMaterial({ color: '#450a0a', toneMapped: false });
      const diode = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), diodeMat);
      diode.position.set(-0.26, 0.075, -0.09);
      deck.add(diode);
      cab.overdriveLedMat = diodeMat;

      this.engine.registerInteractable(swHousing, { type: 'cabinet_button', action: 'toggle_overdrive', cabinet: cab });
      spec(0.08, -0.09, 0.26, 0.095, this.btnCaps.featurePass, 'feature_pass');
    }

    root.add(deck);
  }

  /**
   * One InstancedMesh per (button, label texture, trim material) combination.
   * Two draw calls per batch (label face + trim faces), ~30 in total for the
   * whole hall instead of ~850.
   */
  _createDeckButtonGeometry(w, d) {
    const box = new THREE.BoxGeometry(w, 0.044, d);
    const geo = box.toNonIndexed();
    box.dispose();
    const pos = geo.getAttribute('position');
    const nor = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    // BoxGeometry face order: +X(0-5) -X(6-11) +Y(12-17) -Y(18-23) +Z(24-29) -Z(30-35)
    const order = [];
    for (let i = 0; i < 36; i++) if (i < 12 || i >= 18) order.push(i);
    const topCount = 6;
    for (let i = 12; i < 18; i++) order.push(i);

    const n = order.length;
    const p = new Float32Array(n * 3);
    const nrm = new Float32Array(n * 3);
    const uvs = new Float32Array(n * 2);
    for (let dst = 0; dst < n; dst++) {
      const src = order[dst];
      p[dst * 3] = pos.getX(src);
      p[dst * 3 + 1] = pos.getY(src);
      p[dst * 3 + 2] = pos.getZ(src);
      nrm[dst * 3] = nor.getX(src);
      nrm[dst * 3 + 1] = nor.getY(src);
      nrm[dst * 3 + 2] = nor.getZ(src);
      uvs[dst * 2] = uv.getX(src);
      uvs[dst * 2 + 1] = uv.getY(src);
    }
    geo.dispose();
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(p, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    // group 0 = label (top face), group 1 = trim (all five other faces)
    out.addGroup(0, n - topCount, 1);
    out.addGroup(n - topCount, topCount, 0);
    out.computeBoundingSphere();
    return out;
  }

  _buildRotorInstances() {
    if (!this._rotorCabs.length) return;
    this._rotorMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.12, 0.12, 0.03),
      new THREE.MeshBasicMaterial({ color: '#fde047', toneMapped: false }),
      this._rotorCabs.length
    );
    this._rotorMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._rotorMesh.frustumCulled = false;
    this._rotorMesh.name = 'beacon-rotors';
    this.engine.scene.add(this._rotorMesh);
  }

  _buildDeckInstances() {
    this.deckInstancers = [];
    const groups = new Map();
    for (const cab of this.cabinets) {
      if (!cab.deckSpecs || !cab.deckGroup) continue;
      cab.deckGroup.updateWorldMatrix(true, false);
      for (const s of cab.deckSpecs) {
        const key = s.action + '|' + s.capTex.uuid + '|' + cab.deckTrim.uuid;
        let g = groups.get(key);
        if (!g) {
          g = { action: s.action, capTex: s.capTex, trim: cab.deckTrim, w: s.w, d: s.d, items: [] };
          groups.set(key, g);
        }
        g.items.push({ cab, s, deck: cab.deckGroup });
      }
    }

    for (const g of groups.values()) {
      const geo = this._createDeckButtonGeometry(g.w, g.d);
      const labelMat = new THREE.MeshBasicMaterial({ map: g.capTex, toneMapped: false });
      const mesh = new THREE.InstancedMesh(geo, [labelMat, g.trim], g.items.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.name = 'deck:' + g.action;
      const cabinets = [];
      const slots = [];
      g.items.forEach((it, i) => {
        const local = new THREE.Matrix4().makeTranslation(it.s.x, it.s.y, it.s.z);
        const base = new THREE.Matrix4().multiplyMatrices(it.deck.matrixWorld, local);
        mesh.setMatrixAt(i, base);
        cabinets.push(it.cab);
        const slot = { mesh, index: i, base: base.clone(), deck: it.deck, x: it.s.x, y: it.s.y, z: it.s.z, timer: 0 };
        slots.push(slot);
        if (!it.cab._deckSlots) it.cab._deckSlots = {};
        it.cab._deckSlots[g.action] = slot;
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.userData.interactable = { type: 'cabinet_button', action: g.action, cabinets };
      this.engine.registerInteractable(mesh, mesh.userData.interactable);
      this.engine.scene.add(mesh);
      this.deckInstancers.push({ mesh, slots });
    }
  }

  _addMechanicalLever(cab, root, xOffset, armMat, knobColor, scale = 1.0) {
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.10, 12), armMat);
    mount.rotation.z = Math.PI / 2;
    mount.position.set(xOffset - 0.03, 1.26, 0.06);
    root.add(mount);

    // The arm and the knob are drawn by two InstancedMeshes for the whole hall
    // (see _buildLeverInstances); the pivot group stays as the animation anchor.
    const pivot = new THREE.Group();
    pivot.userData.noBatch = true;
    pivot.position.set(xOffset, 1.26, 0.06);
    pivot.scale.setScalar(scale);
    root.add(pivot);
    cab.leverPivot = pivot;
    cab.leverSpec = { knobColor, scale };
  }

  _buildLeverInstances() {
    const cabs = this.cabinets.filter((c) => c.leverPivot && c.leverSpec);
    if (!cabs.length) return;
    const armGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.56, 12);
    const knobGeo = new THREE.SphereGeometry(0.072, 16, 16);
    this.leverArmMesh = new THREE.InstancedMesh(armGeo, this.mats.mirrorChrome, cabs.length);
    this.leverKnobMesh = new THREE.InstancedMesh(
      knobGeo,
      new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.82, roughness: 0.16 }),
      cabs.length
    );
    this.leverArmMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.leverKnobMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.leverArmMesh.frustumCulled = false;
    this.leverKnobMesh.frustumCulled = false;
    this.leverArmMesh.name = 'lever-arms';
    this.leverKnobMesh.name = 'lever-knobs';
    const cabinets = [];
    cabs.forEach((cab, i) => {
      cab._leverIndex = i;
      cabinets.push(cab);
      this.leverKnobMesh.setColorAt(i, new THREE.Color(cab.leverSpec.knobColor));
      this._updateLeverMatrix(cab, 0);
    });
    if (this.leverKnobMesh.instanceColor) this.leverKnobMesh.instanceColor.needsUpdate = true;
    this.leverKnobMesh.userData.interactable = { type: 'cabinet_lever', action: 'lever_spin', cabinets };
    this.engine.registerInteractable(this.leverKnobMesh, this.leverKnobMesh.userData.interactable);
    this.engine.scene.add(this.leverArmMesh);
    this.engine.scene.add(this.leverKnobMesh);
  }

  _updateLeverMatrix(cab, angle) {
    if (cab._leverIndex === undefined) return;
    const i = cab._leverIndex;
    const pivot = cab.leverPivot;
    pivot.rotation.x = angle;
    pivot.updateMatrixWorld(true);
    const armLocal = _leverArmMat.makeTranslation(0, 0.26, 0);
    const knobLocal = _leverKnobMat.makeTranslation(0, 0.55, 0);
    _leverTmp.multiplyMatrices(pivot.matrixWorld, armLocal);
    this.leverArmMesh.setMatrixAt(i, _leverTmp);
    _leverTmp.multiplyMatrices(pivot.matrixWorld, knobLocal);
    this.leverKnobMesh.setMatrixAt(i, _leverTmp);
    this.leverArmMesh.instanceMatrix.needsUpdate = true;
    this.leverKnobMesh.instanceMatrix.needsUpdate = true;
  }

  _attachVipPadlockHologram(cab, root) {
    const lockGroup = new THREE.Group();
    lockGroup.userData.noBatch = true; // hologram rotates until unlocked
    lockGroup.position.set(0, 1.54, 0.48);

    // Only the level badge is unique per cabinet; body, shackle and ring are
    // drawn by three InstancedMeshes for all locked VIP machines.
    const badgePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.42),
      new THREE.MeshBasicMaterial({ map: createVipLockBadgeTexture(cab.slot.unlockLevel, cab.slot.name), transparent: true, toneMapped: false })
    );
    badgePlane.position.set(0, -0.22, 0.02);
    lockGroup.add(badgePlane);

    root.add(lockGroup);
    cab.lockGroup = lockGroup;
    this._lockedCabs.push(cab);
  }

  _buildLockInstances() {
    const cabs = this._lockedCabs;
    if (!cabs.length) return;
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#fde047', emissive: '#b45309', emissiveIntensity: 0.6, metalness: 0.94, roughness: 0.15 });
    const ringMat = new THREE.MeshBasicMaterial({ color: '#fde047', side: THREE.DoubleSide, transparent: true, opacity: 0.78, toneMapped: false });
    const body = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.22, 0.08), bodyMat, cabs.length);
    const shackle = new THREE.InstancedMesh(new THREE.TorusGeometry(0.085, 0.024, 10, 20, Math.PI), this.mats.polishedGold, cabs.length);
    const ring = new THREE.InstancedMesh(new THREE.RingGeometry(0.30, 0.34, 32), ringMat, cabs.length);
    for (const m of [body, shackle, ring]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      this.engine.scene.add(m);
    }
    body.name = 'lock-bodies';
    shackle.name = 'lock-shackles';
    ring.name = 'lock-rings';
    cabs.forEach((cab, i) => { cab._lockIndex = i; });
    this._lockInstancers = { body, shackle, ring };
    this._updateLockMatrices(0);
  }

  _updateLockMatrices(elapsed) {
    const L = this._lockInstancers;
    if (!L) return;
    const cabs = this._lockedCabs;
    for (let i = 0; i < cabs.length; i++) {
      const cab = cabs[i];
      if (!cab.lockGroup) continue;
      cab.lockGroup.updateMatrixWorld(true);
      const base = cab.lockGroup.matrixWorld;
      _lockBody.position.set(0, 0.12, 0);
      _lockBody.rotation.set(0, elapsed * 1.8, 0);
      _lockBody.updateMatrix();
      _lockTmp.multiplyMatrices(base, _lockBody.matrix);
      L.body.setMatrixAt(i, _lockTmp);
      _lockShackle.position.set(0, 0.23, 0);
      _lockShackle.rotation.set(0, elapsed * 1.8, 0);
      _lockShackle.updateMatrix();
      _lockTmp.multiplyMatrices(base, _lockShackle.matrix);
      L.shackle.setMatrixAt(i, _lockTmp);
      _lockRing.position.set(0, 0.16, 0);
      _lockRing.rotation.set(0, 0, -elapsed * 1.2);
      _lockRing.updateMatrix();
      _lockTmp.multiplyMatrices(base, _lockRing.matrix);
      L.ring.setMatrixAt(i, _lockTmp);
    }
    L.body.instanceMatrix.needsUpdate = true;
    L.shackle.instanceMatrix.needsUpdate = true;
    L.ring.instanceMatrix.needsUpdate = true;
  }

  triggerLeverPull(cab) {
    if (!cab) return;
    cab.leverPulling = true;
    cab.leverAngle = 0.01;
  }

  triggerButtonPress(cab, action) {
    if (!cab) return;
    if (action === 'lever') {
      this.triggerLeverPull(cab);
      return;
    }
    const slot = cab._deckSlots && cab._deckSlots[action];
    if (slot) {
      slot.timer = 0.22;
      this._pressedSlots.add(slot);
    }
  }

  triggerWheelTopperBurst(cab) {
    if (!cab) return;
    cab.wheelBurstTimer = 3.4;
  }

  setOverdriveVisual(cab, active) {
    if (!cab) return;
    cab.overdriveTargetRotZ = active ? -0.35 : 0.35;
    if (cab.overdriveLedMat) cab.overdriveLedMat.color.set(active ? '#ef4444' : '#450a0a');
  }

  unlockVipCabinet(slotId) {
    const cab = this.cabinets.find((c) => c.slot.id === slotId);
    if (!cab || !cab.isLocked) return;
    cab.isLocked = false;
    // hide this cabinet's instanced lock parts (body, shackle, ring)
    if (cab._lockIndex !== undefined && this._lockInstancers) {
      const i = cab._lockIndex;
      for (const mesh of [this._lockInstancers.body, this._lockInstancers.shackle, this._lockInstancers.ring]) {
        mesh.setMatrixAt(i, _zeroLock);
        mesh.instanceMatrix.needsUpdate = true;
      }
      cab._lockIndex = undefined;
    }
    if (cab.lockGroup) {
      const wp = new THREE.Vector3();
      cab.lockGroup.getWorldPosition(wp);
      cab.root.remove(cab.lockGroup);
      cab.lockGroup = null;
      this._spawnShatterParticles(wp);
    }
  }

  /** Force every machine playable (owner promo). Hides all 3D VIP padlocks. */
  unlockAll() {
    let unlocked = 0;
    for (const cab of this.cabinets) {
      if (cab.isLocked) {
        this.unlockVipCabinet(cab.slot.id);
        unlocked++;
      }
    }
    return unlocked;
  }

  syncUnlockedLevels(playerLevel) {
    for (const cab of this.cabinets) {
      if (cab.isLocked && playerLevel >= cab.slot.unlockLevel) {
        this.unlockVipCabinet(cab.slot.id);
      }
    }
  }

  _spawnShatterParticles(origin) {
    const group = new THREE.Group();
    group.position.copy(origin);
    const geo = new THREE.OctahedronGeometry(0.045, 0);
    const mat = new THREE.MeshBasicMaterial({ color: '#fde047', toneMapped: false });
    const shards = [];
    for (let i = 0; i < 42; i++) {
      const m = new THREE.Mesh(geo, mat);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 3.2;
      shards.push({ mesh: m, vx: Math.cos(a) * spd, vy: 1.2 + Math.random() * 2.8, vz: Math.sin(a) * spd });
      group.add(m);
    }
    this.scene.add(group);
    this.shatterBursts.push({ group, shards, age: 0 });
  }

  update(dt, elapsed, jackpots) {
    for (let i = 0; i < this.cabinets.length; i++) {
      const cab = this.cabinets[i];

      // Instanced deck buttons: the physical press is a per-instance Y offset.
      if (cab._deckSlots && this._pressedSlots.size > 0) {
        for (const action in cab._deckSlots) {
          const slot = cab._deckSlots[action];
          if (slot.timer <= 0) continue;
          slot.timer = Math.max(0, slot.timer - dt);
          const baseY = slot.y;
          let dy = 0;
          if (slot.timer > 0) {
            const progress = 1 - (slot.timer / 0.22);
            dy = -Math.sin(progress * Math.PI) * 0.022;
          }
          _deckMat.makeTranslation(slot.x, baseY + dy, slot.z);
          _deckMat.premultiply(slot.deck.matrixWorld);
          slot.mesh.setMatrixAt(slot.index, _deckMat);
          slot.mesh.instanceMatrix.needsUpdate = true;
          if (slot.timer <= 0) this._pressedSlots.delete(slot);
        }
      }

      if (cab.overdriveSwitchPivot) {
        const targetRotZ = cab.overdriveTargetRotZ !== undefined ? cab.overdriveTargetRotZ : 0.35;
        cab.overdriveSwitchPivot.rotation.z += (targetRotZ - cab.overdriveSwitchPivot.rotation.z) * Math.min(1, dt * 14);
      }

      if (cab.leverPivot && (cab.leverPulling || cab.leverAngle > 0)) {
        if (cab.leverPulling) {
          cab.leverAngle += dt * 7.2;
          if (cab.leverAngle >= 1.15) cab.leverPulling = false;
        } else {
          cab.leverAngle = Math.max(0, cab.leverAngle - dt * 5.4);
        }
        this._updateLeverMatrix(cab, cab.leverAngle);
      }

      // lock holograms are instanced (see _updateLockMatrices)

      let burstBoost = 0;
      if (cab.wheelBurstTimer > 0) {
        cab.wheelBurstTimer = Math.max(0, cab.wheelBurstTimer - dt);
        const t = cab.wheelBurstTimer / 3.4;
        burstBoost = 14.0 * t * t;
      }

      if (cab.cabinet3DWheel) {
        if (cab.slot.has3DWheelTopper) {
          cab.cabinet3DWheel.rotation.z -= dt * ((cab.beaconActive ? 6.5 : 0.7) + burstBoost);
        } else {
          cab.cabinet3DWheel.rotation.y += dt * ((cab.beaconActive ? 3.5 : 0.45) + burstBoost * 0.45);
        }
      }

      if (cab.beaconRotor) {
        cab.beaconAngle += dt * (cab.beaconActive ? 15.0 : 1.4);
        cab.beaconGlow.emissiveIntensity = cab.beaconActive ? (1.5 + Math.sin(elapsed * 22) * 0.6) : 0.30;
      }

      // auras are merged into one static Points cloud (see batchCasino)
    }

    if (this._rotorMesh) {
      for (let i = 0; i < this._rotorCabs.length; i++) {
        const cab = this._rotorCabs[i];
        cab.beaconRotor.updateMatrixWorld(true);
        _rotorTmp.makeRotationY(cab.beaconAngle);
        _rotorTmp.premultiply(cab.beaconRotor.matrixWorld);
        this._rotorMesh.setMatrixAt(i, _rotorTmp);
      }
      this._rotorMesh.instanceMatrix.needsUpdate = true;
    }
    this._updateLockMatrices(elapsed);

    for (let b = this.shatterBursts.length - 1; b >= 0; b--) {
      const burst = this.shatterBursts[b];
      burst.age += dt;
      for (const s of burst.shards) {
        s.vy -= 7.8 * dt;
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        s.mesh.rotation.x += 8 * dt;
        s.mesh.scale.setScalar(Math.max(0.01, 1 - burst.age / 1.4));
      }
      if (burst.age >= 1.4) {
        this.scene.remove(burst.group);
        this.shatterBursts.splice(b, 1);
      }
    }
  }
}
