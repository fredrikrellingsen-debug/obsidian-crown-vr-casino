import { readFile, writeFile } from 'node:fs/promises';

const files = ['scale_0.json','scale_1.json','scale_2.json','scale_3.json','scale_4.json'];
const all = {};
for (const f of files) {
  const data = JSON.parse(await readFile(f, 'utf8'));
  Object.assign(all, data);
}
const keys = ['lowFrom','highFrom','lowWeight','highWeight','wildWeight','scatterWeight','anyCount','stepperLines','payScale','overdriveScale','fpStandardMult','fpSuperMult','rtp'];
const order = ['cellblock-99-lockdown','blast-shaft-666','codex-sun-king','aether-spire','iron-spur-no-mercy','anarchy-alley','velvet-patisserie','chroma-flux','fjord-trawler','jade-ziggurat','frostfang-ridge','red-mesa-stampede','ruby-777-heritage','sovereign-fortune-wheel','neon-syndicate','ward-13-blackout','depth-charge','wasteland-hoarder','dustwood-gallows','obsidian-crown-penthouse'];
const lines = ['export const SLOT_MATH_TUNING = {'];
for (const id of order) {
  const e = all[id];
  if (!e) throw new Error('missing ' + id);
  const t = e.tuning;
  const parts = [];
  for (const k of keys) {
    if (t[k] === undefined) continue;
    const v = typeof t[k] === 'number' ? Number(Number(t[k]).toFixed(6)) : t[k];
    parts.push(k + ': ' + v);
  }
  lines.push("  '" + id + "': { " + parts.join(', ') + ' },');
}
lines.push('};');

let src = await readFile('js/slotMath.js', 'utf8');
const start = src.indexOf('export const SLOT_MATH_TUNING = {');
const end = src.indexOf('};', start) + 2;
if (start < 0) throw new Error('anchor missing');
src = src.slice(0, start) + lines.join('\n') + src.slice(end);
await writeFile('js/slotMath.js', src, 'utf8');
console.log('merged ' + order.length + ' entries');
for (const id of order) {
  const t = all[id].tuning;
  const d = all[id].diag;
  console.log(String(all[id].index).padStart(2,'0'), id.padEnd(28), 'scale=' + t.payScale, 'od=' + t.overdriveScale, 'fp=' + t.fpStandardMult + '/' + t.fpSuperMult, 'rtp=' + t.rtp, '| rawErr ' + (d.base.relErr*100).toFixed(2) + '% n=' + d.base.spins);
}