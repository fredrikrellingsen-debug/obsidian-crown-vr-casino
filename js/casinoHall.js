// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/casinoHall.js
// Dark Atmospheric Luxury Vegas Hall w/ Real High-Res .webp PBR Marble, Carpet,
// Concrete & Steel Maps, Subtle Planar Floor Reflection, 3-Tier Crystal Chandelier,
// Volumetric Spotlight Cones, Curved Live Jackpot Ticker, Cashier & 3D Bonus Wheel,
// Black Label Extreme Alcove & Elevated VIP High-Limit Lounge
// ============================================================================

import * as THREE from 'three';
import { Reflector } from './vendor/Reflector.js';
import { GAME_CONFIG, formatChips } from './config.js';

function createGlowSpriteTexture(innerHex = '#ffffff', midHex = '#fbbf24') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.28, midHex);
  g.addColorStop(0.65, midHex + '33');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNeonBannerTexture(title, subtitle, borderColor = '#fbbf24', glowColor = '#fde047', bg = '#080b14') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, c.width - 28, c.height - 28);
  ctx.strokeStyle = glowColor;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(26, 26, c.width - 52, c.height - 52);

  ctx.save();
  ctx.shadowColor = glowColor;
  ctx.shadowBlur = 24;
  ctx.font = '900 54px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(title, c.width / 2, subtitle ? 104 : 128, c.width - 80);

  if (subtitle) {
    ctx.shadowBlur = 12;
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = borderColor;
    ctx.fillText(subtitle, c.width / 2, 174, c.width - 80);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class CasinoHall {
  constructor(engine, slotCatalog) {
    this.engine = engine;
    this.scene = engine.scene;
    this.slotCatalog = slotCatalog;

    this.reflector = null;
    this.chandelierGroup = new THREE.Group();
    this.chandelierHalos = [];
    this.celebrationTimer = 0;
    this.celebrationIntensity = 0;

    this.lobbyWheelMesh = null;
    this.lobbyWheelBulbs = [];
    this.lobbyWheelSpinVel = 0.45;

    this.jackpots = { ...GAME_CONFIG.GLOBAL_JACKPOTS };
    this.tickerFeed = [
      { player: 'ValkyrieXR', machine: 'Dustwood Gallows', mult: '412x', amount: 206000 },
      { player: 'NoirBaron', machine: 'Aether Spire', mult: '185x', amount: 92500 },
      { player: 'ObsidianDuke', machine: 'Blast Shaft 666', mult: '640x', amount: 160000 },
      { player: 'VelvetMonarch', machine: 'Codex of the Sun King', mult: '128x', amount: 64000 }
    ];
    this.tickerScrollX = 0;
    this._tickerFrameCounter = 0;
    this._simEventTimer = 0;
  }

  async init() {
    await this._loadWebPPBRMaterials();
    this._buildMainHallArchitecture();
    this._buildCrystalChandelier();
    this._buildVolumetricCones();
    this._buildGlobalCurvedTicker();
    this._buildBlackLabelAlcove();
    this._buildVipHighLimitLounge();
    this._buildCashierAndRewardsDesk();
  }

  async _loadWebPPBRMaterials() {
    const loader = new THREE.TextureLoader();
    const aniso = this.engine.maxAnisotropy;

    const [
      mAlbedo, mNormal, mRough,
      cAlbedo, cNormal, cRough,
      conAlbedo, conNormal, conRough,
      stAlbedo, stNormal, stRough,
      relNormal
    ] = await Promise.all([
      loader.loadAsync('./assets/hall/marble_albedo.webp'),
      loader.loadAsync('./assets/hall/marble_normal.webp'),
      loader.loadAsync('./assets/hall/marble_rough.webp'),
      loader.loadAsync('./assets/hall/carpet_albedo.webp'),
      loader.loadAsync('./assets/hall/carpet_normal.webp'),
      loader.loadAsync('./assets/hall/carpet_rough.webp'),
      loader.loadAsync('./assets/hall/concrete_albedo.webp'),
      loader.loadAsync('./assets/hall/concrete_normal.webp'),
      loader.loadAsync('./assets/hall/concrete_rough.webp'),
      loader.loadAsync('./assets/hall/steel_albedo.webp'),
      loader.loadAsync('./assets/hall/steel_normal.webp'),
      loader.loadAsync('./assets/hall/steel_rough.webp'),
      loader.loadAsync('./assets/hall/gold_relief_normal.webp')
    ]);

    for (const srgb of [mAlbedo, cAlbedo, conAlbedo, stAlbedo]) {
      srgb.colorSpace = THREE.SRGBColorSpace;
    }

    const setupRepeat = (texList, rx, ry) => {
      for (const t of texList) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(rx, ry);
        t.anisotropy = aniso;
      }
    };
    setupRepeat([mAlbedo, mNormal, mRough], 10, 12);
    setupRepeat([cAlbedo, cNormal, cRough], 4, 9);
    setupRepeat([conAlbedo, conNormal, conRough], 4, 6);
    setupRepeat([stAlbedo, stNormal, stRough], 2, 4);
    setupRepeat([relNormal], 2, 2);

    this.marbleFloorMat = new THREE.MeshStandardMaterial({
      map: mAlbedo,
      normalMap: mNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: mRough,
      metalness: 0.16,
      roughness: 0.18,
      transparent: true,
      opacity: 0.84,
      envMapIntensity: 1.85
    });

    this.solidMarbleMat = new THREE.MeshStandardMaterial({
      map: mAlbedo,
      normalMap: mNormal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughnessMap: mRough,
      metalness: 0.22,
      roughness: 0.22,
      envMapIntensity: 1.75
    });

    this.carpetMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#881337'),
      map: cAlbedo,
      normalMap: cNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughnessMap: cRough,
      emissive: new THREE.Color('#1a0510'),
      emissiveIntensity: 0.14,
      metalness: 0.04,
      roughness: 0.84
    });

    this.concreteMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      map: conAlbedo,
      normalMap: conNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: conRough,
      metalness: 0.18,
      roughness: 0.78,
      envMapIntensity: 1.35
    });

    this.gunmetalMat = new THREE.MeshStandardMaterial({
      color: '#7c8ba1',
      map: stAlbedo,
      normalMap: stNormal,
      roughnessMap: stRough,
      metalness: 0.85,
      roughness: 0.34,
      envMapIntensity: 1.75
    });

    this.brassMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      normalMap: relNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      metalness: 0.94,
      roughness: 0.20,
      envMapIntensity: 2.05
    });

    this.darkObsidianWallMat = new THREE.MeshStandardMaterial({
      color: '#0e1426',
      emissive: new THREE.Color('#060914'),
      emissiveIntensity: 0.16,
      roughnessMap: mRough,
      metalness: 0.34,
      roughness: 0.42
    });
  }

  _buildMainHallArchitecture() {
    // Planar floor mirror beneath translucent veined black marble (disabled automatically in VR stereo)
    this.reflector = new Reflector(new THREE.PlaneGeometry(36, 42), {
      clipBias: 0.003,
      textureWidth: Math.min(768, window.innerWidth),
      textureHeight: Math.min(768, window.innerHeight),
      color: 0x6a738f
    });
    this.reflector.userData.noBatch = true; // planar mirror has its own pass
    this.reflector.rotation.x = -Math.PI / 2;
    this.reflector.position.set(0, -0.005, -5);
    this.scene.add(this.reflector);

    this.engine.onXRSessionChange = (presenting) => {
      if (this.reflector) this.reflector.visible = !presenting;
    };

    // Veined Nero Marquina Marble Floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 42), this.marbleFloorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -5);
    this.scene.add(floor);

    // Central Art-Deco Inlaid Gold Ring beneath Ruby 777 Heritage
    const medRing = new THREE.Mesh(new THREE.RingGeometry(2.05, 2.38, 48), this.brassMat);
    medRing.rotation.x = -Math.PI / 2;
    medRing.position.set(0, 0.006, 2.2);
    this.scene.add(medRing);

    // Plush Royal Woven Carpets under West & East Slot Islands
    const carpetGeo = new THREE.BoxGeometry(4.4, 0.02, 11.6);
    const trimGeo = new THREE.BoxGeometry(4.52, 0.012, 11.72);
    [-5.9, 5.9].forEach((ix) => {
      const cMesh = new THREE.Mesh(carpetGeo, this.carpetMat);
      cMesh.position.set(ix, 0.01, -0.8);
      this.scene.add(cMesh);

      const tMesh = new THREE.Mesh(trimGeo, this.brassMat);
      tMesh.position.set(ix, 0.005, -0.8);
      this.scene.add(tMesh);

      // Subtle Neon Perimeter Accent along Carpet Island!
      const neonStrip = new THREE.Mesh(
        new THREE.BoxGeometry(4.56, 0.016, 11.76),
        new THREE.MeshBasicMaterial({ color: ix < 0 ? '#38bdf8' : '#fbbf24', wireframe: false, transparent: true, opacity: 0.28, toneMapped: false })
      );
      neonStrip.position.set(ix, 0.003, -0.8);
      this.scene.add(neonStrip);
    });

    // Dark Coffered Ceiling & Warm Indirect Amber Cove Strips
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(36, 42), this.darkObsidianWallMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 9.2, -5);
    this.scene.add(ceiling);

    const coveMat = new THREE.MeshBasicMaterial({ color: '#d97706', toneMapped: false });
    [8.5, 1.5, -5.0, -12.0, -19.0].forEach((cz) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(22, 0.05, 0.10), coveMat);
      strip.position.set(0, 9.12, cz);
      this.scene.add(strip);
    });

    // Outer Walls hidden in soft dark depth fog.
    // The colliders are measured from each wall's real world-space Box3, so the
    // AABB the player slides along is the wall that is actually rendered.
    const wallConfigs = [
      [0, 4.7, -25.8, 36, 9.4, 0.5],
      [0, 4.7, 15.8, 36, 9.4, 0.5],
      [-17.8, 4.7, -5, 0.5, 9.4, 42],
      [17.8, 4.7, -5, 0.5, 9.4, 42]
    ];
    for (const [wx, wy, wz, sw, sh, sd] of wallConfigs) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, sd), this.darkObsidianWallMat);
      w.position.set(wx, wy, wz);
      this.scene.add(w);
      this.engine.addColliderFromObject(w, 'outer_wall');
    }

    // Grand Fluted Marble Columns with Gilded Capitals & Warm Sconce Rings
    const colPositions = [
      [-9.6, 6.2], [9.6, 6.2],
      [-9.6, -0.8], [9.6, -0.8],
      [-9.6, -7.8], [9.6, -7.8],
      [-10.5, -16.5], [10.5, -16.5]
    ];
    const shaftGeo = new THREE.CylinderGeometry(0.50, 0.56, 8.4, 20);
    const baseGeo = new THREE.BoxGeometry(1.42, 0.44, 1.42);
    const capGeo = new THREE.CylinderGeometry(0.82, 0.52, 0.55, 20);
    const ringGeo = new THREE.TorusGeometry(0.60, 0.03, 8, 24);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#fbbf24', toneMapped: false });

    for (const [cx, cz] of colPositions) {
      const g = new THREE.Group();
      g.position.set(cx, 0, cz);
      const b = new THREE.Mesh(baseGeo, this.brassMat);
      b.position.y = 0.22;
      g.add(b);
      const s = new THREE.Mesh(shaftGeo, this.solidMarbleMat);
      s.position.y = 4.5;
      g.add(s);
      const c = new THREE.Mesh(capGeo, this.brassMat);
      c.position.y = 8.85;
      g.add(c);
      const r = new THREE.Mesh(ringGeo, ringMat);
      r.position.y = 3.1;
      g.add(r);
      this.scene.add(g);
      // Measured box of the fluted column base (1.42 x 1.42 m) + a small margin.
      this.engine.addColliderFromObject(b, 'column');
    }
  }

  _buildCrystalChandelier() {
    this._haloPositions = [];
    this.chandelierGroup.position.set(0, 9.18, -1.0);
    this.chandelierGroup.userData.noBatch = true; // group rotates + light show
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#ffedd5',
      emissiveIntensity: 1.25,
      metalness: 0.15,
      roughness: 0.06
    });
    const haloTex = createGlowSpriteTexture('#ffffff', '#fbbf24');

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 12), this.brassMat);
    rod.position.y = -1.5;
    this.chandelierGroup.add(rod);

    const prismGeo = new THREE.OctahedronGeometry(0.14, 0);
    prismGeo.scale(0.65, 2.8, 0.65);

    const tiers = [
      { radius: 3.1, y: -0.9, count: 28 },
      { radius: 2.1, y: -1.85, count: 20 },
      { radius: 1.1, y: -2.7, count: 12 }
    ];

    for (const tier of tiers) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(tier.radius, 0.06, 10, 36), this.brassMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = tier.y;
      this.chandelierGroup.add(ring);

      for (let i = 0; i < tier.count; i++) {
        const a = (i / tier.count) * Math.PI * 2;
        const px = Math.cos(a) * tier.radius;
        const pz = Math.sin(a) * tier.radius;
        const prism = new THREE.Mesh(prismGeo, crystalMat);
        prism.position.set(px, tier.y - 0.42, pz);
        this.chandelierGroup.add(prism);

        if (i % 4 === 0) {
          // one shared halo material for every crystal, so the whole cloud can
          // be merged into a single additive Points draw call later
          this._haloPositions.push(px, tier.y - 0.15, pz);
        }
      }
    }

    // All crystal halos in ONE additive Points draw call (was 16 sprites).
    this.chandelierHaloMat = new THREE.PointsMaterial({
      map: haloTex,
      color: '#fde047',
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.88,
      size: 1.15,
      sizeAttenuation: true
    });
    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(this._haloPositions, 3));
    this.chandelierHalos = new THREE.Points(haloGeo, this.chandelierHaloMat);
    this.chandelierHalos.frustumCulled = false;
    this.chandelierGroup.add(this.chandelierHalos);

    const coreHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTex,
      color: '#ffedd5',
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.56
    }));
    coreHalo.position.set(0, -1.75, 0);
    coreHalo.scale.set(2.2, 2.2, 1);
    this.chandelierGroup.add(coreHalo);
    this.coreHalo = coreHalo;

    this.scene.add(this.chandelierGroup);
  }

  _buildVolumetricCones() {
    const spots = [
      { x: 0, z: 2.2, r: 2.2, color: '#fde047', op: 0.075 },
      { x: -5.9, z: 1.5, r: 2.8, color: '#fbbf24', op: 0.06 },
      { x: -5.9, z: -3.2, r: 2.8, color: '#38bdf8', op: 0.055 },
      { x: 5.9, z: 1.5, r: 2.8, color: '#fbbf24', op: 0.06 },
      { x: 5.9, z: -3.2, r: 2.8, color: '#34d399', op: 0.055 },
      { x: -14.8, z: -1.6, r: 3.2, color: '#ef4444', op: 0.088 },
      { x: 0, z: -11.5, r: 3.0, color: '#fde047', op: 0.08 }
    ];

    for (const ct of spots) {
      const cone = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, ct.r, 7.6, 20, 1, true),
        new THREE.MeshBasicMaterial({
          color: ct.color,
          transparent: true,
          opacity: ct.op,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false
        })
      );
      cone.position.set(ct.x, 5.1, ct.z);
      this.scene.add(cone);
    }
  }

  _buildGlobalCurvedTicker() {
    this.tickerCanvas = document.createElement('canvas');
    this.tickerCanvas.width = 2048;
    this.tickerCanvas.height = 256;
    this.tickerCtx = this.tickerCanvas.getContext('2d');

    this.tickerTex = new THREE.CanvasTexture(this.tickerCanvas);
    this.tickerTex.colorSpace = THREE.SRGBColorSpace;
    this.tickerTex.anisotropy = 4;

    const radius = 6.8;
    const height = 1.48;
    const arc = Math.PI * 0.68;
    const cylGeo = new THREE.CylinderGeometry(radius, radius, height, 48, 1, true, -arc / 2, arc);

    const tickerGroup = new THREE.Group();
    tickerGroup.position.set(0, 6.72, -13.4);

    tickerGroup.add(new THREE.Mesh(cylGeo, new THREE.MeshBasicMaterial({
      map: this.tickerTex,
      side: THREE.FrontSide,
      toneMapped: false
    })));
    tickerGroup.add(new THREE.Mesh(cylGeo, new THREE.MeshStandardMaterial({
      color: '#080a12',
      metalness: 0.7,
      roughness: 0.3,
      side: THREE.BackSide
    })));

    const rimGeo = new THREE.TorusGeometry(radius + 0.04, 0.07, 10, 48, arc);
    const topRim = new THREE.Mesh(rimGeo, this.brassMat);
    topRim.rotation.x = Math.PI / 2;
    topRim.rotation.z = Math.PI * 0.5 - arc / 2;
    topRim.position.y = height / 2 + 0.04;
    tickerGroup.add(topRim);

    const botRim = topRim.clone();
    botRim.position.y = -height / 2 - 0.04;
    tickerGroup.add(botRim);

    this.scene.add(tickerGroup);
    this._renderTickerCanvas();
  }

  recordBigWinOnTicker(playerName, machineName, multText, chipsWon) {
    this.tickerFeed.unshift({ player: playerName, machine: machineName, mult: multText, amount: Math.round(chipsWon) });
    if (this.tickerFeed.length > 8) this.tickerFeed.pop();
    this._renderTickerCanvas();
  }

  triggerHallCelebration(intensity = 1.0, durationSec = 4.5) {
    this.celebrationIntensity = Math.max(this.celebrationIntensity, intensity);
    this.celebrationTimer = Math.max(this.celebrationTimer, durationSec);
  }

  _renderTickerCanvas() {
    const ctx = this.tickerCtx;
    const w = 2048;
    const h = 256;

    ctx.fillStyle = '#080b16';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);

    const pots = [
      { label: 'GRAND CROWN JACKPOT', val: this.jackpots.grand, color: '#fde047' },
      { label: 'MAJOR JACKPOT', val: this.jackpots.major, color: '#f472b6' },
      { label: 'MINOR JACKPOT', val: this.jackpots.minor, color: '#38bdf8' },
      { label: 'MINI JACKPOT', val: this.jackpots.mini, color: '#4ade80' }
    ];
    const colW = w / 4;
    pots.forEach((p, idx) => {
      const cx = colW * idx + colW / 2;
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(p.label, cx, 42);
      ctx.font = '900 46px "Cinzel", Georgia, serif';
      ctx.fillStyle = p.color;
      ctx.fillText(formatChips(p.val, 'en'), cx, 94);
    });

    ctx.fillStyle = 'rgba(251,191,36,0.35)';
    ctx.fillRect(20, 128, w - 40, 3);

    const feedStr = this.tickerFeed
      .map((f) => `★ ${f.player} WON +${formatChips(f.amount, 'en')} CHIPS (${f.mult}) ON ${f.machine.toUpperCase()}!   `)
      .join('   •   ');

    ctx.font = '800 32px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fef08a';
    const textW = Math.max(w, ctx.measureText(feedStr).width);
    const drawX = -(this.tickerScrollX % textW);
    ctx.fillText(feedStr, drawX, 198);
    ctx.fillText(feedStr, drawX + textW + 80, 198);

    this.tickerTex.needsUpdate = true;
  }

  _buildBlackLabelAlcove() {
    // Raw Concrete & Brushed Gunmetal Industrial Zone (-17.5 .. -11.8, Z: -7.2 .. +4.2)
    const slab = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.04, 11.8), this.concreteMat);
    slab.position.set(-14.6, 0.02, -1.6);
    this.scene.add(slab);

    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.6, 0.45), this.gunmetalMat);
    leftPost.position.set(-11.8, 2.8, 4.1);
    this.scene.add(leftPost);
    this.engine.addCollider(-12.1, -11.5, 3.8, 4.4, 'alcove_post');

    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.6, 0.45), this.gunmetalMat);
    rightPost.position.set(-11.8, 2.8, -7.3);
    this.scene.add(rightPost);
    this.engine.addCollider(-12.1, -11.5, -7.6, -7.0, 'alcove_post');

    const gantry = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 11.8), this.gunmetalMat);
    gantry.position.set(-11.8, 5.4, -1.6);
    this.scene.add(gantry);

    const blTex = createNeonBannerTexture(
      'BLACK LABEL EXTREME',
      'INDUSTRIAL HIGH-VOLATILITY ZONE • MAX WIN UP TO 50,000x',
      '#ef4444',
      '#f97316',
      '#120406'
    );
    const blSign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.8, 1.45),
      new THREE.MeshBasicMaterial({ map: blTex, side: THREE.FrontSide, toneMapped: false })
    );
    blSign.rotation.y = Math.PI / 2;
    blSign.position.set(-11.48, 5.42, -1.6);
    this.scene.add(blSign);
  }

  _buildVipHighLimitLounge() {
    const vipPlatform = new THREE.Mesh(new THREE.BoxGeometry(35.2, 0.72, 12.8), this.solidMarbleMat);
    vipPlatform.position.set(0, 0.36, -19.2);
    this.scene.add(vipPlatform);

    const vipCarpet = new THREE.Mesh(new THREE.RingGeometry(4.0, 9.2, 40, 1, 0, Math.PI), this.carpetMat);
    vipCarpet.rotation.x = -Math.PI / 2;
    vipCarpet.rotation.z = Math.PI;
    vipCarpet.position.set(0, 0.73, -15.2);
    this.scene.add(vipCarpet);

    // 6-Step Marble Staircase
    for (let i = 0; i < 6; i++) {
      const h = ((i + 1) / 6) * 0.72;
      const z = -10.2 - i * (2.6 / 6);
      const step = new THREE.Mesh(new THREE.BoxGeometry(6.4, h, 0.48), this.solidMarbleMat);
      step.position.set(0, h / 2, z);
      this.scene.add(step);

      const nosing = new THREE.Mesh(new THREE.BoxGeometry(6.42, 0.03, 0.05), this.brassMat);
      nosing.position.set(0, h + 0.005, z + 0.22);
      this.scene.add(nosing);
    }

    // Brass Stanchions & Draped Red Velvet Ropes
    const ropeMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.78, metalness: 0.06 });
    const postGeo = new THREE.CylinderGeometry(0.05, 0.06, 1.02, 12);
    const ballGeo = new THREE.SphereGeometry(0.085, 12, 12);

    const buildVelvetSpan = (xStart, xEnd, zPos) => {
      const posts = 5;
      for (let i = 0; i <= posts; i++) {
        const px = xStart + ((xEnd - xStart) * i) / posts;
        const pGroup = new THREE.Group();
        pGroup.position.set(px, 0.72, zPos);
        const post = new THREE.Mesh(postGeo, this.brassMat);
        post.position.y = 0.51;
        pGroup.add(post);
        const finial = new THREE.Mesh(ballGeo, this.brassMat);
        finial.position.y = 1.05;
        pGroup.add(finial);
        this.scene.add(pGroup);

        if (i < posts) {
          const nextX = xStart + ((xEnd - xStart) * (i + 1)) / posts;
          const curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(px, 1.58, zPos),
            new THREE.Vector3((px + nextX) / 2, 1.28, zPos),
            new THREE.Vector3(nextX, 1.58, zPos)
          );
          this.scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.034, 8, false), ropeMat));
        }
      }
      this.engine.addCollider(Math.min(xStart, xEnd), Math.max(xStart, xEnd), zPos - 0.22, zPos + 0.22, 'vip_rope');
    };

    buildVelvetSpan(-15.5, -4.2, -12.85);
    buildVelvetSpan(4.2, 15.5, -12.85);

    // Unobstructed VIP Archway & Neon Sign
    [-4.05, 4.05].forEach((ax) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.55, 5.2, 0.55), this.brassMat);
      pillar.position.set(ax, 3.1, -12.85);
      this.scene.add(pillar);
    });

    const headerBack = new THREE.Mesh(new THREE.BoxGeometry(8.65, 1.78, 0.36), this.brassMat);
    headerBack.position.set(0, 5.15, -12.82);
    this.scene.add(headerBack);

    const vipSignTex = createNeonBannerTexture(
      'VIP LOUNGE – LEVELS 5 TO 50',
      'HIGH-LIMIT CABINETS • SHATTER GOLDEN PADLOCKS AS YOU LEVEL UP',
      '#fde047',
      '#fbbf24',
      '#140b04'
    );
    const vipSign = new THREE.Mesh(
      new THREE.PlaneGeometry(7.9, 1.62),
      new THREE.MeshBasicMaterial({ map: vipSignTex, side: THREE.FrontSide, toneMapped: false })
    );
    vipSign.position.set(0, 5.15, -12.61);
    this.scene.add(vipSign);
  }

  _buildCashierAndRewardsDesk() {
    // 1. Daily Bonus Wheel Kiosk (X = -5.4, Z = +8.5)
    const wheelKiosk = new THREE.Group();
    wheelKiosk.position.set(-5.4, 0, 8.5);
    wheelKiosk.rotation.y = 0.42;

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 1.05, 24), this.solidMarbleMat);
    ped.position.y = 0.525;
    wheelKiosk.add(ped);

    const pedRim = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.08, 24), this.brassMat);
    pedRim.position.y = 1.06;
    wheelKiosk.add(pedRim);

    const standPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.2, 0.28), this.brassMat);
    standPost.position.set(0, 2.0, -0.22);
    wheelKiosk.add(standPost);

    const wCanvas = document.createElement('canvas');
    wCanvas.width = 512;
    wCanvas.height = 512;
    const wCtx = wCanvas.getContext('2d');
    const segs = GAME_CONFIG.MEGA_WHEEL_SEGMENTS;
    const segAngle = (Math.PI * 2) / segs.length;

    segs.forEach((s, i) => {
      const a0 = i * segAngle;
      const a1 = a0 + segAngle;
      wCtx.beginPath();
      wCtx.moveTo(256, 256);
      wCtx.arc(256, 256, 246, a0, a1);
      wCtx.closePath();
      wCtx.fillStyle = s.color;
      wCtx.fill();
      wCtx.lineWidth = 5;
      wCtx.strokeStyle = '#fbbf24';
      wCtx.stroke();

      wCtx.save();
      wCtx.translate(256, 256);
      wCtx.rotate(a0 + segAngle / 2);
      wCtx.font = '900 34px system-ui, sans-serif';
      wCtx.fillStyle = s.accent;
      wCtx.textAlign = 'right';
      wCtx.textBaseline = 'middle';
      wCtx.fillText(s.label, 212, 0);
      wCtx.restore();
    });

    const wTex = new THREE.CanvasTexture(wCanvas);
    wTex.colorSpace = THREE.SRGBColorSpace;

    this.lobbyWheelMesh = new THREE.Group();
    this.lobbyWheelMesh.userData.noBatch = true; // spins + bulb chase animation
    this.lobbyWheelMesh.position.set(0, 2.35, 0.05);

    const wheelDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.12, 0.14, 36),
      [this.brassMat, new THREE.MeshBasicMaterial({ map: wTex, toneMapped: false }), this.brassMat]
    );
    wheelDisc.rotation.x = Math.PI / 2;
    this.lobbyWheelMesh.add(wheelDisc);

    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 16), this.brassMat);
    hub.position.z = 0.08;
    this.lobbyWheelMesh.add(hub);

    // 16 chase bulbs -> ONE InstancedMesh with two shared materials rather than
    // 16 meshes with 16 unique materials. The chase still scales each instance.
    const bulbGeo = new THREE.SphereGeometry(0.045, 8, 8);
    this.bulbGoldMat = new THREE.MeshBasicMaterial({ color: '#fde047', toneMapped: false });
    this.bulbWhiteMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    this.bulbGold = new THREE.InstancedMesh(bulbGeo, this.bulbGoldMat, 8);
    this.bulbWhite = new THREE.InstancedMesh(bulbGeo, this.bulbWhiteMat, 8);
    this.bulbGold.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bulbWhite.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bulbGold.frustumCulled = false;
    this.bulbWhite.frustumCulled = false;
    this.lobbyWheelMesh.add(this.bulbGold);
    this.lobbyWheelMesh.add(this.bulbWhite);
    for (let b = 0; b < 16; b++) {
      this.lobbyWheelBulbs.push({ index: b >> 1, gold: b % 2 === 0, scale: 1 });
    }
    this._bulbDummy = new THREE.Object3D();
    wheelKiosk.add(this.lobbyWheelMesh);

    const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.26, 8), this.brassMat);
    pointer.rotation.z = Math.PI;
    pointer.position.set(0, 3.52, 0.14);
    wheelKiosk.add(pointer);

    const wSignBack = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.68, 0.08), this.brassMat);
    wSignBack.position.set(0, 4.02, -0.045);
    wheelKiosk.add(wSignBack);

    const wSignTex = createNeonBannerTexture('DAILY BONUS WHEEL', '7-DAY STREAK • UP TO 100,000 CHIPS', '#fbbf24', '#fde047');
    const wSign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.5, 0.62),
      new THREE.MeshBasicMaterial({ map: wSignTex, side: THREE.FrontSide, toneMapped: false })
    );
    wSign.position.set(0, 4.02, 0);
    wheelKiosk.add(wSign);

    const wheelHit = new THREE.Mesh(new THREE.BoxGeometry(2.4, 4.2, 1.6), new THREE.MeshBasicMaterial({ visible: false }));
    wheelHit.position.y = 2.1;
    wheelKiosk.add(wheelHit);
    this.engine.registerInteractable(wheelHit, { type: 'kiosk_wheel' });

    this.scene.add(wheelKiosk);
    this.engine.addCollider(-6.6, -4.2, 7.5, 9.5, 'kiosk_wheel');

    // 2. Chip Vault & Refer Friends Lounge (X = +5.4, Z = +8.5)
    const vaultDesk = new THREE.Group();
    vaultDesk.position.set(5.4, 0, 8.5);
    vaultDesk.rotation.y = -0.42;

    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.12, 1.1), this.solidMarbleMat);
    counter.position.y = 0.56;
    vaultDesk.add(counter);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.08, 1.24), this.brassMat);
    counterTop.position.y = 1.14;
    vaultDesk.add(counterTop);

    const barGeo = new THREE.CylinderGeometry(0.025, 0.025, 1.55, 8);
    for (let gx = -1.35; gx <= 1.35; gx += 0.3) {
      const bar = new THREE.Mesh(barGeo, this.brassMat);
      bar.position.set(gx, 1.95, -0.35);
      vaultDesk.add(bar);
    }
    const topArch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 0.24), this.brassMat);
    topArch.position.set(0, 2.75, -0.35);
    vaultDesk.add(topArch);

    const ingotGeo = new THREE.BoxGeometry(0.28, 0.1, 0.16);
    for (let s = 0; s < 9; s++) {
      const ingot = new THREE.Mesh(ingotGeo, this.brassMat);
      ingot.position.set(-0.45 + (s % 3) * 0.45, 1.23 + Math.floor(s / 3) * 0.105, 0.05);
      vaultDesk.add(ingot);
    }

    const vSignBack = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.88, 0.08), this.brassMat);
    vSignBack.position.set(0, 3.35, -0.245);
    vaultDesk.add(vSignBack);

    const vSignTex = createNeonBannerTexture('CHIP VAULT & REFER FRIENDS', '3X FIRST BONUS • +15,000 CHIPS TWO-WAY REFERRAL', '#38bdf8', '#fde047');
    const vSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.3, 0.82),
      new THREE.MeshBasicMaterial({ map: vSignTex, side: THREE.FrontSide, toneMapped: false })
    );
    vSign.position.set(0, 3.35, -0.2);
    vaultDesk.add(vSign);

    const vaultHit = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.8, 1.6), new THREE.MeshBasicMaterial({ visible: false }));
    vaultHit.position.y = 1.9;
    vaultDesk.add(vaultHit);
    this.engine.registerInteractable(vaultHit, { type: 'kiosk_vault' });

    this.scene.add(vaultDesk);
    this.engine.addCollider(4.0, 6.8, 7.5, 9.5, 'kiosk_vault');
  }

  spinLobbyWheelBurst() {
    this.lobbyWheelSpinVel = 9.5;
  }

  update(dt, elapsed) {
    this.chandelierGroup.rotation.y = elapsed * 0.08;

    if (this.celebrationTimer > 0) {
      this.celebrationTimer -= dt;
      const pulse = 0.6 + Math.abs(Math.sin(elapsed * 14)) * 0.9 * this.celebrationIntensity;
      this.engine.chandelierLight.intensity = 145 + pulse * 140;
      this.chandelierHaloMat.opacity = Math.min(1, 0.72 + pulse * 0.28);
    } else {
      this.celebrationIntensity = 0;
      this.engine.chandelierLight.intensity = 145 + Math.sin(elapsed * 1.8) * 10;
      this.chandelierHaloMat.opacity = 0.88;
    }

    if (this.lobbyWheelMesh) {
      this.lobbyWheelMesh.rotation.z -= this.lobbyWheelSpinVel * dt;
      if (this.lobbyWheelSpinVel > 0.45) {
        this.lobbyWheelSpinVel = Math.max(0.45, this.lobbyWheelSpinVel * Math.pow(0.32, dt));
      }
      const chase = Math.floor(elapsed * 8) % 8;
      const dummy = this._bulbDummy;
      let goldDirty = false;
      let whiteDirty = false;
      for (let i = 0; i < 16; i++) {
        const lit = (i >> 1) === chase;
        const ba = (i / 16) * Math.PI * 2;
        dummy.position.set(Math.cos(ba) * 1.06, Math.sin(ba) * 1.06, 0.09);
        dummy.scale.setScalar(lit ? 1.35 : 0.92);
        dummy.updateMatrix();
        const imp = i % 2 === 0 ? this.bulbGold : this.bulbWhite;
        imp.setMatrixAt(i >> 1, dummy.matrix);
        if (i % 2 === 0) goldDirty = true; else whiteDirty = true;
      }
      if (goldDirty) this.bulbGold.instanceMatrix.needsUpdate = true;
      if (whiteDirty) this.bulbWhite.instanceMatrix.needsUpdate = true;
    }

    this.jackpots.grand += dt * 42.5;
    this.jackpots.major += dt * 14.2;
    this.jackpots.minor += dt * 4.8;
    this.jackpots.mini += dt * 1.6;
    this.tickerScrollX += dt * 115;

    this._simEventTimer += dt;
    if (this._simEventTimer > 26) {
      this._simEventTimer = 0;
      const alias = GAME_CONFIG.SIMULATED_HIGH_ROLLERS[Math.floor(Math.random() * GAME_CONFIG.SIMULATED_HIGH_ROLLERS.length)];
      const slot = this.slotCatalog[Math.floor(Math.random() * this.slotCatalog.length)];
      const mult = 35 + Math.floor(Math.random() * 240);
      this.recordBigWinOnTicker(alias, slot.name, `${mult}x`, mult * 250);
    }

    this._tickerFrameCounter++;
    if (this._tickerFrameCounter % 4 === 0) {
      this._renderTickerCanvas();
    }
  }
}
