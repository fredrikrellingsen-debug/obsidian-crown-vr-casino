// ============================================================================
// scripts/verify_browser.mjs — headless Chrome/Edge QA for OBSIDIAN CROWN
// ----------------------------------------------------------------------------
// Drives a real Chromium through the DevTools Protocol (no npm dependencies):
//   * collects every console error, uncaught exception and HTTP >= 400
//   * boots the game and waits for window.__OBSIDIAN_CROWN__
//   * cycles 10 different cabinets and samples renderer.info.memory.textures
//   * exercises the coin-rain pool until it drains back to 0
//   * fuzzes the capsule collision solver across the whole hall
//   * reports the FSM violation counter and the live frame rate
//
//   node scripts/verify_browser.mjs [--port=8123] [--url=http://127.0.0.1:8123/]
// ============================================================================

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const getArg = (k, d) => {
  const hit = args.find((a) => a.startsWith('--' + k + '='));
  return hit ? hit.split('=')[1] : d;
};
const URL_ = getArg('url', 'http://127.0.0.1:8123/');
const DEBUG_PORT = Number(getArg('debugPort', 9333));

const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe'
];
const browserPath = CANDIDATES.find((p) => existsSync(p));
if (!browserPath) { console.error('No Chromium browser found'); process.exit(2); }

const profile = await mkdtemp(join(tmpdir(), 'obsidian-qa-'));
const browser = spawn(browserPath, [
  '--headless=new',
  '--remote-debugging-port=' + DEBUG_PORT,
  '--user-data-dir=' + profile,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-extensions',
  '--mute-audio',
  '--autoplay-policy=no-user-gesture-required',
  '--window-size=1280,800',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--disable-dev-shm-usage',
  'about:blank'
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function findTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch('http://127.0.0.1:' + DEBUG_PORT + '/json/list');
      const list = await res.json();
      const page = list.find((t) => t.type === 'page');
      if (page && page.webSocketDebuggerUrl) return page;
    } catch { /* not up yet */ }
    await sleep(250);
  }
  throw new Error('DevTools endpoint never came up');
}

const target = await findTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

let nextId = 1;
const pending = new Map();
const consoleErrors = [];
const pageErrors = [];
const httpErrors = [];
const requestFailures = [];

ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
    return;
  }
  const { method, params } = msg;
  if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
    consoleErrors.push((params.args || []).map((a) => a.value || a.description || a.type).join(' '));
  } else if (method === 'Runtime.exceptionThrown') {
    const d = params.exceptionDetails || {};
    pageErrors.push((d.exception && (d.exception.description || d.exception.value)) || d.text || 'unknown exception');
  } else if (method === 'Log.entryAdded' && params.entry && params.entry.level === 'error') {
    const e = params.entry;
    if (e.source === 'network') httpErrors.push(e.text + ' ' + (e.url || ''));
    else consoleErrors.push(e.text);
  } else if (method === 'Network.responseReceived') {
    const r = params.response;
    if (r.status >= 400) httpErrors.push(r.status + ' ' + r.url);
  } else if (method === 'Network.loadingFailed') {
    requestFailures.push((params.errorText || 'failed') + ' ' + params.requestId);
  }
};

function send(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression, timeoutMs = 180000) {
  const res = await Promise.race([
    send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, allowUnsafeEvalBlockedByCSP: false }),
    new Promise((_, rej) => setTimeout(() => rej(new Error('evaluate timeout')), timeoutMs))
  ]);
  if (res.exceptionDetails) {
    throw new Error('page exception: ' + JSON.stringify(res.exceptionDetails.exception || res.exceptionDetails.text));
  }
  return res.result.value;
}

await send('Runtime.enable');
await send('Log.enable');
await send('Network.enable');
await send('Page.enable');
await send('Page.navigate', { url: URL_ });

const boot = await evaluate(`(async () => {
  const t0 = performance.now();
  while (!window.__OBSIDIAN_CROWN__ && performance.now() - t0 < 120000) {
    await new Promise((r) => setTimeout(r, 250));
  }
  if (!window.__OBSIDIAN_CROWN__) return { ok: false, reason: 'BOOT_TIMEOUT' };
  await new Promise((r) => setTimeout(r, 2500));
  return { ok: true, bootMs: Math.round(performance.now() - t0) };
})()`);

const report = { boot, checks: {} };

// Verify WASD gesture alone unlocks WebAudio and schedules music notes before any manual unlock()
await send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
await send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
await sleep(450);

const checks = await evaluate(`(async () => {
  const S = window.__OBSIDIAN_CROWN__;
  const { engine, slotManager, cabinetBuilder, vramManager, economy } = S;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const out = {};

  out.gestureUnlockedAudio = Boolean(S.audio && S.audio.ctx && S.audio.ctx.state === 'running');
  out.gestureNotesScheduled = S.audio ? S.audio.getScheduledNoteCount() : 0;

  out.eyeHeight = engine.eyeHeight;
  out.fov = engine.camera.fov;
  out.exposure = engine.renderer.toneMappingExposure;
  out.fogDensity = engine.scene.fog ? engine.scene.fog.density : 0;
  out.envIntensity = engine.scene.environmentIntensity;

  out.cabinets = cabinetBuilder.cabinets.length;
  out.machines = slotManager.machines.size;
  out.colliders = engine.colliders.length;
  out.colliderTags = engine.colliders.reduce((a, c) => { a[c.tag] = (a[c.tag] || 0) + 1; return a; }, {});
  out.textureBaseline = engine.renderer.info.memory.textures;
  out.geometryBaseline = engine.renderer.info.memory.geometries;
  out.pixelRatio = engine.renderer.getPixelRatio();
  out.hasEffectComposer = typeof THREE !== 'undefined' && !!THREE.EffectComposer;

  // --- 0. draw calls: PC (planar reflection on) vs VR (reflection auto-off)
  const drawOnce = () => { engine.renderer.info.reset(); engine.renderer.render(engine.scene, engine.camera); return { calls: engine.renderer.info.render.calls, tris: engine.renderer.info.render.triangles }; };
  const pc = drawOnce();
  let reflector = null;
  engine.scene.traverse((o) => { if (!reflector && o.isMesh && o.material && o.material.uniforms && o.material.uniforms.tDiffuse) reflector = o; });
  if (reflector) reflector.visible = false;
  const vr = drawOnce();
  if (reflector) reflector.visible = true;
  out.drawCallsPC = pc.calls;
  out.drawCallsVR = vr.calls;
  out.trianglesPC = pc.tris;
  out.trianglesVR = vr.tris;
  out.texturesAfterBoot = engine.renderer.info.memory.textures;
  out.batchStats = S.batchStats || null;

  // --- 0b. raycast reachability: every cabinet and every deck button clickable
  const probeRay = new engine.raycaster.constructor();
  let cabHits = 0;
  for (const cab of cabinetBuilder.cabinets) {
    const s = cab.slot;
    const from = { x: s.pos.x + Math.sin(s.pos.rotY) * 2.2, z: s.pos.z + Math.cos(s.pos.rotY) * 2.2 };
    probeRay.set(
      new engine.camera.position.constructor(from.x, s.pos.y + 1.5, from.z),
      new engine.camera.position.constructor(s.pos.x - from.x, -0.1, s.pos.z - from.z).normalize()
    );
    const hits = probeRay.intersectObjects(engine.interactables, false);
    if (hits.length && hits[0].distance < 4) cabHits++;
  }
  out.cabinetRaycastHits = cabHits;

  let buttonHits = 0;
  const actions = new Set();
  for (const cab of cabinetBuilder.cabinets) {
    if (!cab._deckSlots) continue;
    for (const action of Object.keys(cab._deckSlots)) {
      if (actions.has(action)) continue;
      const slot = cab._deckSlots[action];
      const btnWorld = new engine.camera.position.constructor();
      btnWorld.setFromMatrixPosition(slot.base);
      const dir = new engine.camera.position.constructor(0, 0, 1).transformDirection(cab.root.matrixWorld).normalize();
      const origin = btnWorld.clone().add(dir.multiplyScalar(0.9));
      probeRay.set(origin, btnWorld.clone().sub(origin).normalize());
      const hits = probeRay.intersectObjects(engine.interactables, false);
      if (hits.length) {
        const data = engine._resolveInteractable(hits[0]);
        if (data && data.action === action && data.cabinet === cab) buttonHits++;
      }
      actions.add(action);
    }
  }
  out.buttonRaycastHits = buttonHits;
  out.buttonActions = actions.size;

  // --- 1. frame rate over 2 s (SwiftShader software renderer: baseline only)
  const f0 = engine.renderer.info.render.frame;
  const t0 = performance.now();
  await sleep(2000);
  out.fps = Math.round(((engine.renderer.info.render.frame - f0) / (performance.now() - t0)) * 1000);

  // --- 2. cycle 10 machines, assert VRAM stays bounded
  const ids = cabinetBuilder.cabinets.slice(0, 10).map((c) => c.slot.id);
  const samples = [];
  for (const id of ids) {
    const cab = cabinetBuilder.cabinets.find((c) => c.slot.id === id);
    S.focusMachineById(id);
    await vramManager.ensureHighResLoaded(id);
    await slotManager.setActiveCabinet(cab);
    for (let f = 0; f < 8; f++) { await sleep(40); }
    vramManager.enforceVRAMLruLimit(new Set([id]));
    samples.push({ id, textures: engine.renderer.info.memory.textures, hiRes: vramManager.getActiveHiResCount() });
  }
  out.vramSamples = samples;
  out.textureMax = Math.max(...samples.map((s) => s.textures));
  out.maxHiRes = Math.max(...samples.map((s) => s.hiRes));

  // --- 3. leave every machine, evict everything, assert texture count returns
  engine.exitCabinetFocus();
  out.pitchAfterExit = engine.pitch;
  await slotManager.setActiveCabinet(null);
  vramManager.enforceVRAMLruLimit(new Set());
  await sleep(600);
  vramManager.enforceVRAMLruLimit(new Set());
  out.textureAfterCycle = engine.renderer.info.memory.textures;
  out.hiResAfterCycle = vramManager.getActiveHiResCount();
  out.textureDelta = out.textureAfterCycle - out.textureBaseline;

  // --- 4. coin rain pool drains back to 0
  // Step the simulation manually: under software rendering the real frame rate
  // is ~2 fps, so wall-clock waiting would never advance enough game time.
  slotManager.spawnCoinRain(0, 2.0, 0, 0, 180);
  out.coinsSpawned = slotManager.getActiveCoinCount();
  for (let i = 0; i < 160; i++) slotManager.update(0.05, i * 0.05);
  out.coinsAfterDrain = slotManager.getActiveCoinCount();

  // --- 4b. per-frame render cost (the number that matters on a Quest)
  engine.renderer.render(engine.scene, engine.camera);
  out.drawCalls = engine.renderer.info.render.calls;
  out.triangles = engine.renderer.info.render.triangles;
  out.programs = engine.renderer.info.programs.length;

  // --- 4c. exactly ONE live screen visible at a time (atlas handles the rest)
  let liveScreens = 0;
  for (const cab of cabinetBuilder.cabinets) {
    const vis = (cab.screenMeshes || []).filter((m) => m.visible).length;
    if (vis > 0) liveScreens += vis;
  }
  out.liveScreenMeshes = liveScreens;
  out.screenAtlasPresent = Boolean(cabinetBuilder.screenAtlas && cabinetBuilder.screenAtlas.mesh);

  // --- 5. collision fuzz: never end up inside a collider, and every cabinet
  //        must be approachable to within PLAYER_RADIUS
  const R = 0.45;
  let inside = 0, tested = 0;
  for (let x = -18; x <= 18; x += 0.5) {
    for (let z = -25; z <= 15; z += 0.5) {
      const p = engine._resolvePositionWithCollisions(x, z, x, z);
      tested++;
      for (const c of engine.colliders) {
        if (p.x + R > c.minX + 1e-6 && p.x - R < c.maxX - 1e-6 && p.z + R > c.minZ + 1e-6 && p.z - R < c.maxZ - 1e-6) { inside++; break; }
      }
    }
  }
  out.collisionTested = tested;
  out.collisionInside = inside;

  // walk into each cabinet from 3 m in front; must stop at the AABB, not inside
  let approachBad = 0;
  const approach = [];
  for (const cab of cabinetBuilder.cabinets) {
    const s = cab.slot;
    let px = s.pos.x + Math.sin(s.pos.rotY) * 3.0;
    let pz = s.pos.z + Math.cos(s.pos.rotY) * 3.0;
    for (let step = 0; step < 40; step++) {
      const nx = px - Math.sin(s.pos.rotY) * 0.1;
      const nz = pz - Math.cos(s.pos.rotY) * 0.1;
      const r = engine._resolvePositionWithCollisions(px, pz, nx, nz);
      px = r.x; pz = r.z;
    }
    const d = Math.hypot(px - s.pos.x, pz - s.pos.z);
    approach.push({ id: s.id, dist: +d.toFixed(2) });
    if (d > 2.2) approachBad++;
  }
  out.cabinetApproach = approach;
  out.cabinetApproachBad = approachBad;

  // --- 6. FSM integrity after a burst of simulated input
  const fsm = [];
  for (const m of slotManager.machines.values()) fsm.push(m.fsmViolations || 0);
  out.fsmViolations = fsm.reduce((a, b) => a + b, 0);

  // --- 6b. owner/promo code through the REAL WebCrypto path
  const promoInput = String.fromCharCode(70, 114, 101, 100, 114, 105, 107, 50, 53);
  const beforePromo = economy.state.chips;
  const promo1 = await economy.redeemPromoCode(promoInput);
  const promo2 = await economy.redeemPromoCode(promoInput.toLowerCase());
  out.promoOk = Boolean(promo1.ok && promo2.ok);
  out.promoGain = promo1.chipsGranted;
  out.promoRepeatable = (economy.state.chips - beforePromo) === 200000000;
  out.promoBalance = economy.state.chips;
  out.promoHasSubtle = Boolean(typeof crypto !== 'undefined' && crypto.subtle && crypto.subtle.digest);
  out.promoLevel = economy.state.level;
  out.promoAllUnlocked = economy.state.allUnlocked === true;
  out.unlockedCabinets = cabinetBuilder.cabinets.filter((c) => !c.isLocked).length;
  out.lockHologramsLeft = cabinetBuilder.cabinets.filter((c) => c.lockGroup).length;

  // --- 6c. audio: every SFX method must run without throwing
  const audio = S.audio || window.__OBSIDIAN_CROWN__.audio;
  audio.unlock();
  const proto = Object.getPrototypeOf(audio);
  const sfxNames = Object.getOwnPropertyNames(proto).filter((n) => n.startsWith('play') && typeof audio[n] === 'function');
  const audioErrors = [];
  for (const n of sfxNames) {
    try { audio[n](); } catch (err) { audioErrors.push(n + ': ' + (err && err.message)); }
  }
  out.audioSfxCount = sfxNames.length;
  out.audioErrors = audioErrors;
  out.audioContinuousNoise = /loop\s*=\s*true/.test(S.audioSource || '');
  const audioTimbres = [];
  for (const c of cabinetBuilder.cabinets) {
    audio.setMachineProfile(c.slot);
    if (audio.activeProfile && audio.activeProfile.timbre) {
      audioTimbres.push(audio.activeProfile.timbre);
    }
  }
  out.uniqueAudioTimbres = new Set(audioTimbres).size;

  audio.setMusicChannel('lounge');
  out.audioChannel = audio.getSettings().musicChannel;
  audio.setMusicChannel('jazz');
  audio.unlock();
  await new Promise((r) => setTimeout(r, 1400));
  out.audioCtxState = audio.ctx ? audio.ctx.state : 'none';
  out.audioNotesScheduled = audio.getScheduledNoteCount();
  out.audioMusicPlaying = audio.isMusicPlaying();
  audio.setMusicChannel('jazz');

  // --- 7. economy invariants
  out.chips = economy.state.chips;
  out.chipsIsInteger = Number.isInteger(economy.state.chips);
  out.chipsNonNegative = economy.state.chips >= 0;
  out.level = economy.state.level;

  // --- 8. tiered tiers: 12 luxury + 8 black label
  out.blackLabel = cabinetBuilder.cabinets.filter((c) => c.isBlackLabel).length;

  return out;
})()`);

report.checks = checks;
report.errors = { console: consoleErrors, page: pageErrors, http: httpErrors, network: requestFailures };
report.ok =
  pageErrors.length === 0 &&
  consoleErrors.length === 0 &&
  httpErrors.length === 0 &&
  checks.gestureUnlockedAudio === true &&
  checks.gestureNotesScheduled > 0 &&
  checks.eyeHeight >= 1.95 && checks.eyeHeight <= 2.25 &&
  checks.fov >= 65 && checks.fov <= 75 &&
  checks.pitchAfterExit === 0 &&
  checks.exposure >= 1.45 &&
  checks.fogDensity > 0 && checks.fogDensity <= 0.012 &&
  checks.envIntensity >= 1.7 &&
  checks.uniqueAudioTimbres === 20 &&
  checks.textureDelta <= 12 &&
  checks.maxHiRes <= 3 &&
  checks.collisionInside === 0 &&
  checks.coinsAfterDrain === 0 &&
  checks.fsmViolations === 0 &&
  checks.chipsIsInteger && checks.chipsNonNegative &&
  checks.drawCallsVR < 250 &&
  checks.cabinetRaycastHits === checks.cabinets &&
  checks.buttonRaycastHits === checks.buttonActions &&
  checks.screenAtlasPresent === true &&
  checks.liveScreenMeshes <= 1 &&
  checks.promoOk === true &&
  checks.promoRepeatable === true &&
  checks.promoGain === 100000000 &&
  checks.promoAllUnlocked === true &&
  checks.unlockedCabinets === 20 &&
  checks.lockHologramsLeft === 0 &&
  checks.audioErrors.length === 0 &&
  checks.audioSfxCount >= 30 &&
  checks.audioChannel === 'lounge' &&
  checks.audioNotesScheduled > 0 &&
  (checks.audioCtxState === 'running' || checks.audioCtxState === 'suspended');

console.log(JSON.stringify(report, null, 2));

try { ws.close(); } catch { /* noop */ }
browser.kill();
process.exitCode = report.ok ? 0 : 1;
