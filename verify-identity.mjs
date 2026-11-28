// Corpus identity harness: compare solve.js against the reference makefun-diff
// implementation on generated cases, byte for byte.
import { readFileSync } from 'node:fs';
const mine = (await import('./solve.js')).run;
const refMod = await import('./baseline-ref/vendor/makefun-diff/index.js');
const ref = refMod.diffPatch ?? refMod.run ?? refMod.default;

const rnd = (seed) => { let s = seed; return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; };
function makeCase(seed, n, mode) {
  const r = rnd(seed);
  const words = ['alpha', 'beta', 'gamma', 'delta', 'eps', '', '  x', 'y\r', 'zz', 'q'];
  const old = Array.from({ length: n }, (_, i) => (mode === 'rep' ? words[i % 3] : words[Math.floor(r() * words.length)] + i));
  const neu = old.map((l, i) => (r() < 0.15 ? l + ' changed' : l));
  if (mode === 'disjoint') return { old: old.join('\n') + '\n', new: neu.map((l) => 'other ' + l).join('\n') + '\n' };
  return { old: old.join('\n') + (mode === 'nonl' ? '' : '\n'), new: neu.join('\n') + (mode === 'nonl' ? '' : '\n') };
}

const cases = [];
for (let i = 0; i < 60; i++) cases.push(makeCase(1000 + i, 20 + (i * 37) % 400, ['plain', 'rep', 'disjoint', 'nonl'][i % 4]));
for (const n of [1, 2, 5, 500, 2000]) cases.push(makeCase(77 + n, n, 'plain'));

let same = 0;
const bad = [];
for (const [i, c] of cases.entries()) {
  const a = String(mine(c)), b = String(ref(c));
  if (a === b) same++; else bad.push({ i, oldLen: c.old.length, newLen: c.new.length });
}
console.log(JSON.stringify({ cases: cases.length, identical: same, mismatches: bad.slice(0, 3) }, null, 2));
process.exit(bad.length ? 1 : 0);
