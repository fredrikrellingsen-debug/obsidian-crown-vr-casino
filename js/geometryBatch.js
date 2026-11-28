// ============================================================================
// OBSIDIAN CROWN VR CASINO — js/geometryBatch.js
// Static-geometry batching for Meta Quest.
// ----------------------------------------------------------------------------
// Nothing here changes how the casino LOOKS: every material, texture, light and
// transform is preserved. The only thing that changes is how many times the GPU
// is asked to draw. Two primitives are used:
//
//   mergeGeometries()    concatenates BufferGeometries that share a material
//                        into one buffer (one draw call for the whole batch)
//   batchStaticMeshes()  finds every static mesh under a root, bakes its
//                        transform, groups by material and replaces the group
//                        with ONE merged mesh
//
// Anything animated, clickable or physically simulated is marked
// userData.noBatch = true and is left completely untouched.
// ============================================================================

import * as THREE from 'three';

/** Keep only the attributes every lit/basic material needs, so buffers match. */
const KEEP = ['position', 'normal', 'uv'];

function normalizeGeometry(source) {
  const geo = source.index ? source.toNonIndexed() : source.clone();
  for (const name of Object.keys(geo.attributes)) {
    if (KEEP.indexOf(name) === -1) geo.deleteAttribute(name);
  }
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  if (!geo.getAttribute('uv')) {
    const count = geo.getAttribute('position').count;
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  geo.morphAttributes = {};
  return geo;
}

/**
 * Merge an array of BufferGeometries into a single non-indexed BufferGeometry.
 * All inputs must already be in the same coordinate space.
 */
export function mergeGeometries(geometries) {
  const list = geometries.filter(Boolean).map(normalizeGeometry);
  if (list.length === 0) return null;
  if (list.length === 1) return list[0];

  let total = 0;
  for (const g of list) total += g.getAttribute('position').count;

  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  let offset = 0;
  for (const g of list) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const u = g.getAttribute('uv');
    position.set(p.array, offset * 3);
    normal.set(n.array, offset * 3);
    uv.set(u.array, offset * 2);
    offset += p.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

function isBatchable(object, excluded, stopAt) {
  if (!object || !object.isMesh || object.isInstancedMesh) return false;
  if (Array.isArray(object.material) || !object.material) return false;
  if (object.userData.noBatch) return false;
  if (excluded && excluded.has(object)) return false;
  // Walk up to (but NOT including) the container we are batching inside: an
  // animated group is flagged noBatch itself, yet its static children must
  // still merge so the group keeps animating as one.
  for (let p = object.parent; p && p !== stopAt; p = p.parent) {
    if (p.userData && p.userData.noBatch) return false;
  }
  return true;
}

/**
 * Merge every static mesh below root into one mesh per material.
 * root itself is never removed, so an animated group keeps animating.
 */
export function batchStaticMeshes(root, options = {}) {
  const excluded = options.excluded || null;
  const keepLocal = options.keepLocal !== false;
  root.updateMatrixWorld(true);

  const inverseRoot = new THREE.Matrix4();
  if (keepLocal) inverseRoot.copy(root.matrixWorld).invert();
  else inverseRoot.identity();

  const buckets = new Map();
  const victims = [];
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    for (const child of node.children) {
      if (child.userData && child.userData.noBatch) continue;
      if (isBatchable(child, excluded, root)) victims.push(child);
      else if (child.children && child.children.length) stack.push(child);
    }
  }

  for (const mesh of victims) {
    const key = mesh.material.uuid;
    if (!buckets.has(key)) buckets.set(key, { material: mesh.material, geometries: [] });
    const local = new THREE.Matrix4().multiplyMatrices(inverseRoot, mesh.matrixWorld);
    buckets.get(key).geometries.push(mesh.geometry.clone().applyMatrix4(local));
  }

  let mergedCount = 0;
  for (const bucket of buckets.values()) {
    const geometry = mergeGeometries(bucket.geometries);
    if (!geometry) continue;
    const mesh = new THREE.Mesh(geometry, bucket.material);
    mesh.name = 'batched:' + (bucket.material.name || bucket.material.uuid.slice(0, 8));
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    root.add(mesh);
    mergedCount++;
  }

  for (const mesh of victims) {
    if (mesh.parent) mesh.parent.remove(mesh);
  }
  root.updateMatrixWorld(true);

  return { before: victims.length, after: mergedCount, merged: mergedCount };
}

/** Merge a set of Points objects (identical material) into one draw call. */
export function mergePoints(pointsList) {
  const list = pointsList.filter((p) => p && p.isPoints && p.geometry);
  if (list.length < 2) return null;
  const material = list[0].material;
  const positions = [];
  const tmp = new THREE.Vector3();
  for (const pts of list) {
    pts.updateMatrixWorld(true);
    const attr = pts.geometry.getAttribute('position');
    for (let i = 0; i < attr.count; i++) {
      tmp.fromBufferAttribute(attr, i).applyMatrix4(pts.matrixWorld);
      positions.push(tmp.x, tmp.y, tmp.z);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeBoundingSphere();
  const merged = new THREE.Points(geometry, material);
  merged.matrixAutoUpdate = false;
  merged.updateMatrix();
  return merged;
}

/**
 * Material signature: everything that actually changes the shader, EXCEPT the
 * base colour. Two materials that differ only in colour can share one draw
 * call if the colour is baked into a per-vertex colour attribute instead.
 */
function materialSignature(m) {
  return [
    m.type,
    m.map ? m.map.uuid : '',
    m.normalMap ? m.normalMap.uuid : '',
    m.roughnessMap ? m.roughnessMap.uuid : '',
    m.metalnessMap ? m.metalnessMap.uuid : '',
    m.emissiveMap ? m.emissiveMap.uuid : '',
    m.emissive ? m.emissive.getHexString() : '',
    m.emissiveIntensity,
    m.metalness,
    m.roughness,
    m.opacity,
    m.transparent ? 1 : 0,
    m.side,
    m.blending,
    m.depthWrite ? 1 : 0,
    m.toneMapped ? 1 : 0,
    m.envMapIntensity,
    m.alphaTest
  ].join('|');
}

/**
 * Collect static meshes from several roots, bake their WORLD transform, and
 * merge them into ONE mesh per material *signature* — with each source
 * material's colour baked into vertex colours. This is what collapses ~100
 * colour variants into a couple of dozen draw calls without changing a pixel.
 */
export function batchStaticWorld(roots, target, options = {}) {
  const excluded = options.excluded || null;
  const buckets = new Map();
  const victims = [];
  for (const root of roots) {
    if (!root) continue;
    root.updateMatrixWorld(true);
    if (root.isMesh && isBatchable(root, excluded, null)) {
      victims.push(root);
      continue;
    }
    const stack = [root];
    while (stack.length) {
      const node = stack.pop();
      for (const child of node.children) {
        if (child.userData && child.userData.noBatch) continue;
        if (isBatchable(child, excluded, null)) victims.push(child);
        else if (child.children && child.children.length) stack.push(child);
      }
    }
  }

  for (const mesh of victims) {
    const key = materialSignature(mesh.material);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: mesh.material, entries: [] };
      buckets.set(key, bucket);
    }
    bucket.entries.push(mesh);
  }

  let mergedCount = 0;
  for (const bucket of buckets.values()) {
    const geoms = [];
    const colors = [];
    let total = 0;
    for (const mesh of bucket.entries) {
      const g = normalizeGeometry(mesh.geometry.clone().applyMatrix4(mesh.matrixWorld));
      const count = g.getAttribute('position').count;
      total += count;
      geoms.push(g);
      const c = mesh.material.color || new THREE.Color(0xffffff);
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        arr[i * 3] = c.r;
        arr[i * 3 + 1] = c.g;
        arr[i * 3 + 2] = c.b;
      }
      colors.push(arr);
    }
    if (total === 0) continue;

    const position = new Float32Array(total * 3);
    const normal = new Float32Array(total * 3);
    const uv = new Float32Array(total * 2);
    const color = new Float32Array(total * 3);
    let offset = 0;
    for (let i = 0; i < geoms.length; i++) {
      const g = geoms[i];
      const p = g.getAttribute('position');
      const n = g.getAttribute('normal');
      const u = g.getAttribute('uv');
      position.set(p.array, offset * 3);
      normal.set(n.array, offset * 3);
      uv.set(u.array, offset * 2);
      color.set(colors[i], offset * 3);
      offset += p.count;
      g.dispose();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();

    const material = bucket.material.clone();
    if (material.color) material.color.setRGB(1, 1, 1);
    material.vertexColors = true;
    material.needsUpdate = true;

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'batch:' + bucket.material.type;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    target.add(mesh);
    mergedCount++;
  }

  for (const mesh of victims) {
    if (mesh.parent) mesh.parent.remove(mesh);
  }
  return { before: victims.length, after: mergedCount };
}

/**
 * Pack all 20 marquee banners into ONE 2048x640 canvas atlas and merge the 20
 * marquee planes into a single mesh (1 draw call instead of 20), then release
 * the 20 individual textures.
 */
export function buildMarqueeAtlas(cabinetBuilder, vramManager, target) {
  const cabinets = cabinetBuilder.cabinets;
  const COLS = 4;
  const ROWS = 5;
  const TW = 512;
  const TH = 128;
  const canvas = document.createElement('canvas');
  canvas.width = COLS * TW;
  canvas.height = ROWS * TH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#05070d';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tiles = new Map();
  cabinets.forEach((cab, index) => {
    const col = index % COLS;
    const row = Math.floor(index / COLS) % ROWS;
    const tex = vramManager.getMarqueeTexture(cab.slot.id);
    if (tex && tex.image) {
      try { ctx.drawImage(tex.image, col * TW, row * TH, TW, TH); } catch { /* ignore */ }
    }
    tiles.set(cab.slot.id, { col, row });
  });

  const atlasTex = new THREE.CanvasTexture(canvas);
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = vramManager.maxAnisotropy;
  atlasTex.needsUpdate = true;

  const geometries = [];
  const victims = [];
  for (const cab of cabinets) {
    const tile = tiles.get(cab.slot.id);
    if (!tile) continue;
    cab.root.updateMatrixWorld(true);
    cab.root.traverse((o) => {
      if (!o.isMesh || o.material !== cab.marqueeMat) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      const geo = normalizeGeometry(g);
      g.dispose();
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i);
        const v = uv.getY(i);
        uv.setXY(i, (tile.col + u) / COLS, 1 - (tile.row + 1 - v) / ROWS);
      }
      uv.needsUpdate = true;
      geometries.push(geo);
      victims.push(o);
    });
  }

  for (const v of victims) if (v.parent) v.parent.remove(v);
  if (geometries.length) {
    const merged = mergeGeometries(geometries);
    if (merged) {
      const mesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ map: atlasTex, toneMapped: false }));
      mesh.name = 'marquee-atlas';
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      target.add(mesh);
    }
  }

  // release the 20 separate 1024x256 textures
  for (const cab of cabinets) {
    const tex = vramManager.getMarqueeTexture(cab.slot.id);
    if (tex) tex.dispose();
  }
  return { planes: victims.length, atlasBytes: canvas.width * canvas.height * 4 };
}

/**
 * One-shot optimisation of the whole casino. Cabinets and hall architecture
 * are merged in WORLD space (they never move), while animated groups are
 * merged inside themselves so their animation keeps working.
 */
export function batchCasino(engine, hall, cabinetBuilder) {
  const scene = engine.scene;
  const excluded = new Set(engine.interactables);
  const cabRoots = cabinetBuilder.cabinets.map((c) => c.root);
  const preserved = new Set();
  for (const o of [hall.reflector, hall.chandelierGroup, hall.lobbyWheelMesh,
    engine.playerRig, engine.laserHitDot, engine.coinMesh, engine.winBannerSprite]) {
    if (o) preserved.add(o);
  }
  // Static clickable meshes (cabinet hulls, overdrive switch housings) become
  // invisible raycast proxies, so their visible geometry can join the static
  // batch. The screen is deliberately excluded: its texture changes every frame.
  const screenMats = new Set(cabinetBuilder.cabinets.map((c) => c.screenMat));
  const proxies = [];
  for (const obj of Array.from(engine.interactables)) {
    const data = obj.userData && obj.userData.interactable;
    if (!data || data.type !== 'cabinet') continue;
    if (Array.isArray(obj.material) || screenMats.has(obj.material)) continue;
    const p = swapForRaycastProxy(obj, engine);
    if (p) proxies.push(p);
  }

  const marquee = buildMarqueeAtlas(cabinetBuilder, cabinetBuilder.vramManager, scene);
  const screenAtlas = new ScreenAtlas(cabinetBuilder.cabinets, cabinetBuilder.vramManager);
  screenAtlas.buildMesh(cabinetBuilder.cabinets, scene);
  cabinetBuilder.screenAtlas = screenAtlas;

  const hallRoots = scene.children.filter((o) => !cabRoots.includes(o) && !preserved.has(o) && proxies.indexOf(o) === -1);
  const a = batchStaticWorld(cabRoots, scene, { excluded });
  // The VIP fortune wheel / crown rotate as a group: merge their children in
  // LOCAL space so the rotation keeps working, but with 1-2 draw calls instead
  // of 14 / 17.
  for (const cab of cabinetBuilder.cabinets) {
    if (cab.cabinet3DWheel) batchStaticMeshes(cab.cabinet3DWheel, { excluded });
  }
  // 20 aura particle rings -> one additive Points cloud with per-vertex colour.
  const auraCloud = mergePointsColored(cabinetBuilder.cabinets.map((c) => c.auraPoints).filter(Boolean));
  if (auraCloud) {
    scene.add(auraCloud);
    for (const cab of cabinetBuilder.cabinets) {
      if (cab.auraPoints && cab.auraPoints.parent) {
        cab.auraPoints.parent.remove(cab.auraPoints);
        cab.auraPoints = null;
      }
    }
  }
  const b = batchStaticWorld(hallRoots, scene, { excluded });
  const c = batchStaticMeshes(hall.chandelierGroup, { excluded });
  const d = batchStaticMeshes(hall.lobbyWheelMesh, { excluded });
  scene.updateMatrixWorld(true);
  return {
    cabinets: a,
    hall: b,
    chandelier: c,
    lobbyWheel: d,
    marquee,
    screenAtlas: { tiles: screenAtlas.tiles.size },
    totalBefore: a.before + b.before + c.before + d.before,
    totalAfter: a.after + b.after + c.after + d.after
  };
}

/**
 * Replace a visible, clickable mesh with an invisible raycast proxy so its
 * geometry can be merged into the static batch. The player sees the merged
 * geometry; the raycaster still hits the same shape in the same place.
 */
export function swapForRaycastProxy(mesh, engine) {
  if (!mesh || !mesh.isMesh || mesh.userData._proxy) return null;
  mesh.updateWorldMatrix(true, false);
  const proxy = new THREE.Mesh(mesh.geometry, mesh.material);
  proxy.visible = false;
  proxy.userData.noBatch = true;
  proxy.userData._proxy = true;
  proxy.matrixAutoUpdate = false;
  proxy.matrix.copy(mesh.matrixWorld);
  proxy.matrixWorld.copy(mesh.matrixWorld);
  proxy.userData.interactable = mesh.userData.interactable;
  engine.scene.add(proxy);
  const idx = engine.interactables.indexOf(mesh);
  if (idx !== -1) engine.interactables[idx] = proxy;
  mesh.userData.interactable = null;
  return proxy;
}

/**
 * Merge Points objects that use DIFFERENT materials but the same settings by
 * baking each source material's colour into a per-vertex colour attribute.
 */
export function mergePointsColored(pointsList) {
  const list = pointsList.filter((p) => p && p.isPoints && p.geometry);
  if (list.length < 2) return null;
  const base = list[0].material;
  const positions = [];
  const colors = [];
  const tmp = new THREE.Vector3();
  let size = base.size;
  for (const pts of list) {
    pts.updateMatrixWorld(true);
    const attr = pts.geometry.getAttribute('position');
    const col = pts.material.color || new THREE.Color(0xffffff);
    for (let i = 0; i < attr.count; i++) {
      tmp.fromBufferAttribute(attr, i).applyMatrix4(pts.matrixWorld);
      positions.push(tmp.x, tmp.y, tmp.z);
      colors.push(col.r, col.g, col.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  const material = new THREE.PointsMaterial({
    size,
    vertexColors: true,
    transparent: base.transparent,
    opacity: base.opacity,
    depthWrite: base.depthWrite,
    blending: base.blending,
    sizeAttenuation: base.sizeAttenuation,
    toneMapped: base.toneMapped
  });
  const merged = new THREE.Points(geometry, material);
  merged.matrixAutoUpdate = false;
  merged.updateMatrix();
  return merged;
}

/**
 * One dynamic 2048x2048 atlas for the 19 attract screens.
 * The active machine keeps its own 1024x1024 live screen mesh; every other
 * machine is drawn from its atlas tile, so 20 screens cost 2 draw calls.
 */
export class ScreenAtlas {
  constructor(cabinets, vramManager) {
    this.size = 2048;
    this.cols = 5;
    this.rows = 5;
    this.tile = this.size / this.cols;
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.size;
    this.canvas.height = this.size;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.fillStyle = '#05070d';
    this.ctx.fillRect(0, 0, this.size, this.size);
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = vramManager ? vramManager.maxAnisotropy : 4;
    this.tiles = new Map();
    cabinets.forEach((cab, i) => {
      const col = i % this.cols;
      const row = Math.floor(i / this.cols) % this.rows;
      this.tiles.set(cab.slot.id, { col, row, i });
      const entry = vramManager ? vramManager.getEntry(cab.slot.id) : null;
      const img = entry ? entry.previewCanvas : null;
      if (img) this.drawImage(img, cab.slot.id);
    });
    this.tex.needsUpdate = true;
  }

  pixelRect(slotId) {
    const t = this.tiles.get(slotId);
    if (!t) return null;
    return { x: t.col * this.tile, y: t.row * this.tile, w: this.tile, h: this.tile };
  }

  drawImage(source, slotId) {
    const r = this.pixelRect(slotId);
    if (!r || !source) return;
    this.ctx.drawImage(source, r.x, r.y, r.w, r.h);
    this.tex.needsUpdate = true;
  }

  /** Remap a screen quad's UVs onto its tile. */
  remapUv(geometry, slotId) {
    const t = this.tiles.get(slotId);
    if (!t) return;
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      const v = uv.getY(i);
      uv.setXY(i, (t.col + u) / this.cols, 1 - (t.row + 1 - v) / this.rows);
    }
    uv.needsUpdate = true;
  }

  /** Merge all 20 cabinet screens into a single mesh showing the atlas. */
  buildMesh(cabinets, target) {
    const geometries = [];
    for (const cab of cabinets) {
      cab.root.updateMatrixWorld(true);
      cab.screenMeshes = [];
      cab.root.traverse((o) => {
        if (!o.isMesh || o.material !== cab.screenMat) return;
        cab.screenMeshes.push(o);
        const world = o.geometry.clone().applyMatrix4(o.matrixWorld);
        const geo = normalizeGeometry(world);
        world.dispose();
        this.remapUv(geo, cab.slot.id);
        geometries.push(geo);
      });
      for (const m of cab.screenMeshes) m.visible = false;
    }
    const merged = mergeGeometries(geometries);
    if (!merged) return null;
    const mesh = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    mesh.name = 'screen-atlas';
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    target.add(mesh);
    this.mesh = mesh;
    return mesh;
  }
}
