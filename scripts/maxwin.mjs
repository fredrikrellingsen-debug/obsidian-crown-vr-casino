import { readFile, writeFile } from 'node:fs/promises';
import { SLOT_CATALOG } from '../js/slotCatalog.js';
import { computeMaxWinMult } from '../js/slotMath.js';

const values = {};
for (const s of SLOT_CATALOG) {
  const ceiling = computeMaxWinMult(s);
  const shown = Math.max(100, Math.round(ceiling / 100) * 100);
  values[s.id] = shown;
  console.log(String(s.index).padStart(2, '0'), s.id.padEnd(28), String(s.maxWinMult).padStart(6), '->', String(shown).padStart(6));
}

let src = await readFile('js/slotCatalog.js', 'utf8');
let patched = 0;
for (const s of SLOT_CATALOG) {
  const re = new RegExp("(id: '" + s.id + "'[\\s\\S]{0,700}?maxWinMult: )\\d+");
  const next = src.replace(re, (m, p1) => p1 + values[s.id]);
  if (next !== src) { src = next; patched++; }
}
await writeFile('js/slotCatalog.js', src, 'utf8');
console.log('patched', patched, 'catalog entries');