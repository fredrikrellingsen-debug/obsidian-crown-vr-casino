// scripts/drawcalls.mjs — draw-call breakdown probe (headless Chromium via CDP)
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:8123/';
const port = Number(process.argv[3] || 9444);
const CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
];
const exe = CANDIDATES.find((p) => existsSync(p));
const profile = await mkdtemp(join(tmpdir(), 'obsidian-dc-'));
const browser = spawn(exe, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + profile,
  '--no-first-run', '--mute-audio', '--window-size=1280,800', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let target = null;
for (let i = 0; i < 80 && !target; i++) {
  try {
    const res = await fetch('http://127.0.0.1:' + port + '/json/list');
    const list = await res.json();
    target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) || null;
  } catch { /* wait */ }
  if (!target) await sleep(250);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 1;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const n = id++;
  pending.set(n, { resolve, reject });
  ws.send(JSON.stringify({ id: n, method, params }));
});
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails.exception || r.exceptionDetails.text));
  return r.result.value;
};

async function bootProbe() {
  const t0 = performance.now();
  while (!window.__OBSIDIAN_CROWN__ && performance.now() - t0 < 120000) {
    await new Promise((r) => setTimeout(r, 250));
  }
  return Boolean(window.__OBSIDIAN_CROWN__);
}

async function breakdown() {
  const S = window.__OBSIDIAN_CROWN__;
  const { engine, cabinetBuilder } = S;
  const renderer = engine.renderer;
  const scene = engine.scene;
  const camera = engine.camera;
  const draw = () => { renderer.info.reset(); renderer.render(scene, camera); return renderer.info.render.calls; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await sleep(1200);

  const res = {};
  res.total = draw();
  res.triangles = renderer.info.render.triangles;
  let reflector = null;
  scene.traverse((o) => { if (!reflector && o.isMesh && o.material && o.material.uniforms && o.material.uniforms.tDiffuse) reflector = o; });
  if (reflector) { reflector.visible = false; res.noReflector = draw(); reflector.visible = true; }

  const cabs = cabinetBuilder.cabinets;
  const hide = (list) => {
    const shown = list.filter((o) => o && o.visible);
    for (const o of shown) o.visible = false;
    const n = draw();
    for (const o of shown) o.visible = true;
    return n;
  };

  const decks = [];
  cabs.forEach((c) => Object.values(c.deckButtons || {}).forEach((b) => decks.push(b)));
  res.deckButtonMeshes = decks.length;
  res.withoutButtons = hide(decks);

  const marquees = [];
  const screens = [];
  cabs.forEach((c) => c.root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.material === c.marqueeMat) marquees.push(o);
    if (o.material === c.screenMat) screens.push(o);
  }));
  res.withoutMarquees = hide(marquees);
  res.withoutScreens = hide(screens);
  res.withoutLocks = hide(cabs.map((c) => c.lockGroup).filter(Boolean));
  res.withoutAuras = hide(cabs.map((c) => c.auraPoints).filter(Boolean));

  let chandelier = null;
  scene.traverse((o) => { if (!chandelier && o.isGroup && o.children.length > 40) chandelier = o; });
  res.chandelierChildren = chandelier ? chandelier.children.length : 0;
  if (chandelier) res.withoutChandelier = hide([chandelier]);

  let cabinetMeshes = 0;
  cabs.forEach((c) => c.root.traverse((o) => { if (o.isMesh) cabinetMeshes++; }));
  res.cabinetMeshCount = cabinetMeshes;
  res.withoutAllCabinets = hide(cabs.map((c) => c.root));

  let lights = 0; let sprites = 0; let points = 0; let meshes = 0; let instanced = 0;
  scene.traverse((o) => {
    if (o.isLight) lights++;
    if (o.isSprite) sprites++;
    if (o.isPoints) points++;
    if (o.isInstancedMesh) instanced++;
    else if (o.isMesh) meshes++;
  });
  res.sceneMeshes = meshes;
  res.sprites = sprites;
  res.points = points;
  res.instancedMeshes = instanced;
  res.lights = lights;
  const byMat = new Map();
  const cabSet = new Set(cabs.map((c) => c.root));
  let cabDraws = 0; let hallDraws = 0; let instancedDraws = 0;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const groups = (o.geometry && o.geometry.groups && o.geometry.groups.length) || 1;
    let inCab = false;
    for (let a = o; a; a = a.parent) if (cabSet.has(a)) { inCab = true; break; }
    if (o.isInstancedMesh) instancedDraws += groups;
    else if (inCab) cabDraws += groups;
    else hallDraws += groups;
    const key = (o.material && !Array.isArray(o.material) ? (o.material.name || o.material.type) : 'multi') + '|' + groups;
    byMat.set(key, (byMat.get(key) || 0) + groups);
  });
  res.meshDrawsCabinet = cabDraws;
  res.meshDrawsHall = hallDraws;
  res.meshDrawsInstanced = instancedDraws;
  res.topMaterials = [...byMat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const heavy = [];
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const groups = (o.geometry && o.geometry.groups && o.geometry.groups.length) || 1;
    const draws = Array.isArray(o.material) ? groups : 1;
    heavy.push({
      n: o.name || o.type,
      mat: Array.isArray(o.material) ? 'multi' : (o.material && o.material.type),
      g: draws,
      parent: o.parent ? (o.parent.name || o.parent.type) : '',
      verts: o.geometry && o.geometry.getAttribute('position') ? o.geometry.getAttribute('position').count : 0
    });
  });
  res.heavy = heavy.sort((a, b) => b.g - a.g).slice(0, 12);
  res.heavyCount = heavy.length;
  res.heavyDraws = heavy.reduce((a, h) => a + h.g, 0);
  res.programs = renderer.info.programs.length;
  res.textures = renderer.info.memory.textures;
  res.geometries = renderer.info.memory.geometries;
  return res;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url });
await evaluate('(' + bootProbe.toString() + ')()');
const out = await evaluate('(' + breakdown.toString() + ')()');
console.log(JSON.stringify(out, null, 2));
try { ws.close(); } catch { /* noop */ }
browser.kill();