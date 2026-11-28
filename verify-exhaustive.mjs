// Exhaustive small-input equivalence: every pair of texts over a 2-letter
// alphabet up to length 4, with and without a trailing newline. This is the
// adversarial tie-break surface (deletion/insertion reaching the same point),
// checked by enumeration rather than by plausibility.
import { diffPatch } from './reference/makefun-diff/index.js';
import { run } from './solve.js';

const texts = [''];
for (let n = 1; n <= 4; n++) {
  for (let bits = 0; bits < 1 << n; bits++) {
    let s = '';
    for (let i = 0; i < n; i++) s += (bits >> i) & 1 ? 'b' : 'a';
    texts.push(s + '\n');
    texts.push(s);
  }
}

let cases = 0, same = 0;
const bad = [];
for (const a of texts) for (const b of texts) {
  const input = { old: a, new: b };
  const mine = String(run(input));
  const ref = String(diffPatch(input));
  cases++;
  if (mine === ref) same++; else if (bad.length < 3) bad.push({ a, b, mine: mine.slice(0, 80), ref: ref.slice(0, 80) });
}
console.log(JSON.stringify({ texts: texts.length, cases, identical: same, mismatches: bad }, null, 2));
process.exit(bad.length ? 1 : 0);
