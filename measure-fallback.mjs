// On a case too large for the fast table, the entry falls back to the reference;
// measure both so the fallback's cost is evidence, not a guess.
import { diffPatch } from './reference/makefun-diff/index.js';
import { run } from './solve.js';

const old = Array.from({ length: 20000 }, (_, i) => `line ${i}`).join('\n') + '\n';
const neu = Array.from({ length: 20000 }, (_, i) => `other ${i}`).join('\n') + '\n';
const input = { old, new: neu };

const t0 = Date.now();
const mine = String(run(input));
const tMine = Date.now() - t0;
const t1 = Date.now();
const ref = String(diffPatch(input));
const tRef = Date.now() - t1;

console.log(JSON.stringify({ identical: mine === ref, mineMs: tMine, referenceMs: tRef, answerBytes: mine.length }, null, 2));
