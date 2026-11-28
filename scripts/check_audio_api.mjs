import { readFile, readdir } from 'node:fs/promises';
const audioSrc = await readFile('js/audio.js', 'utf8');
const methods = new Set([...audioSrc.matchAll(/^  ([a-zA-Z_][a-zA-Z0-9_]*)\(/gm)].map(m => m[1]));
const used = new Set();
for (const f of await readdir('js')) {
  if (!f.endsWith('.js') || f === 'audio.js') continue;
  const src = await readFile('js/' + f, 'utf8');
  for (const m of src.matchAll(/audio\.([a-zA-Z0-9_]+)\s*\(/g)) used.add(m[1]);
}
const html = await readFile('index.html', 'utf8');
for (const m of html.matchAll(/audio\.([a-zA-Z0-9_]+)\s*\(/g)) used.add(m[1]);
const missing = [...used].filter(u => !methods.has(u) && u !== 'unlock' || (u === 'unlock' && !methods.has(u)));
console.log('methods:', methods.size);
console.log('used:', [...used].sort().join(', '));
console.log('MISSING:', missing.length ? missing.join(', ') : 'none');
