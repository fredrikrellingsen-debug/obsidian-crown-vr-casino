import { readFile, writeFile } from 'node:fs/promises';
const lit = (await readFile('js/slotMath.tuning.js.txt', 'utf8')).trim();
let src = await readFile('js/slotMath.js', 'utf8');
const start = src.indexOf('export const SLOT_MATH_TUNING = {');
if (start < 0) throw new Error('anchor');
const end = src.indexOf('\n};', start) + 3;
src = src.slice(0, start) + lit + src.slice(end);
await writeFile('js/slotMath.js', src, 'utf8');
console.log('applied tuning literal (' + lit.split('\n').length + ' lines)');