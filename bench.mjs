// Timing harness: solve.js against baseline-ref on the practice cases and a stress set (large, large
// CRLF, repetitive, disjoint, tie-heavy). CPU time per run (process.cpuUsage), median over rounds;
// every run's answer must equal the baseline's. Usage: node bench.mjs [rounds]
// Self-contained: the stress set is generated here, so the harness runs with nothing
// but this repository. A kit path may be given with MAKEFUN_KIT to add its practice set.

import { readFileSync } from 'node:fs';
import { run as mine } from './solve.js';
import { run as base } from './baseline-ref/solve.js';

const rounds = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 20);

// ---------------------------------------------------------------- the stress set (the same lines every run)

let seed = 0x9e3779b9;
function rnd() {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
}
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = (arr) => arr[int(0, arr.length - 1)];

const WORDS = [];
for (let i = 0; i < 400; i++) {
  let w = '';
  const syllables = ['ka', 'lo', 'mi', 'ne', 'ru', 'ta', 'shi', 'vo', 'zen', 'pa', 'dor', 'el', 'fa', 'gu'];
  for (let s = int(1, 4); s > 0; s--) w += pick(syllables);
  WORDS.push(w);
}
const REPEATED = ['', '}', '  }', '};', 'end', '    return;'];

/** Lines with edits scattered, CRLF optional: the official shape, larger. */
function largePair(lines, changed, crlf) {
  const old = [];
  for (let i = 0; i < lines; i++) {
    old.push(rnd() < 0.25 ? pick(REPEATED) : `${'  '.repeat(int(0, 4))}${pick(WORDS)}${pick(['', ';', ',', ' {', ':'])}`);
  }
  const neu = old.slice();
  let moved = 0;
  for (let c = 0; c < changed; c++) {
    const at = int(0, neu.length - 1);
    const op = moved < 350 ? int(0, 3) : int(0, 2);
    if (op === 0) neu[at] = pick(WORDS);
    else if (op === 1) neu.splice(at, int(1, 3));
    else if (op === 2) neu.splice(at, 0, pick(WORDS));
    else {
      const len = int(4, 30);
      const from = int(0, neu.length - len - 1);
      const block = neu.splice(from, len);
      neu.splice(Math.max(0, Math.min(neu.length, from + int(50, 2000))), 0, ...block);
      moved += len;
    }
  }
  const sep = crlf ? '\r\n' : '\n';
  return { old: old.join(sep) + sep, new: neu.join(sep) + sep };
}

/** Runs of repeated lines grown and shrunk: equally short scripts keep different copies of a pattern. */
function repetitivePair(lines) {
  const pattern = ['', '}', '  break;'];
  const old = [];
  const runs = [];
  while (old.length < lines) {
    if (rnd() < 0.5) {
      const run = Array.from({ length: int(1, 3) }, () => pick(pattern));
      const times = int(4, 12);
      runs.push({ at: old.length, run, times });
      for (let t = 0; t < times; t++) old.push(...run);
    } else old.push(pick(pattern));
  }
  old.length = lines;
  const runAt = new Map(runs.map((r) => [r.at, r]));
  const neu = [];
  for (let i = 0; i < old.length; i++) {
    const r = runAt.get(i);
    if (r !== undefined) {
      const times = Math.max(1, r.times + int(1, 3) * (rnd() < 0.5 ? 1 : -1));
      for (let t = 0; t < times; t++) neu.push(...r.run);
      i += r.times * r.run.length - 1;
      continue;
    }
    neu.push(old[i]);
  }
  return { old: old.join('\n') + '\n', new: neu.join('\n') + '\n' };
}

/** No line of either text is in the other: the search's quadratic path, skipped. */
function disjointPair(lines) {
  const old = [];
  const neu = [];
  for (let i = 0; i < lines; i++) {
    old.push(`old line ${i} ${pick(WORDS)}`);
    neu.push(`new line ${i} ${pick(WORDS)}`);
  }
  return { old: old.join('\n') + '\n', new: neu.join('\n') + '\n' };
}

/** A two-line vocabulary, shifted: many equally short scripts, the tie-break decides. */
function tiePair(lines, drop) {
  const old = Array.from({ length: lines }, () => (rnd() < 0.5 ? 'x\n' : 'y\n')).join('');
  const neu = Array.from({ length: lines - drop }, () => (rnd() < 0.5 ? 'x\n' : 'y\n')).join('');
  return { old, new: neu };
}

const stress = [
  { id: 'stress-large', input: largePair(40000, 1600, false) },
  { id: 'stress-large-crlf', input: largePair(25000, 1200, true) },
  { id: 'stress-repetitive', input: repetitivePair(20000) },
  { id: 'stress-disjoint', input: disjointPair(1000) },
  { id: 'stress-tie', input: tiePair(2000, 450) },
];
const pathological = [{ id: 'pathological-disjoint', input: disjointPair(20000) }];

const practice = process.env.MAKEFUN_KIT
  ? JSON.parse(readFileSync(`${process.env.MAKEFUN_KIT}/practice/input/cases.json`, 'utf8')).map((c) => ({ id: c.id, input: c.input }))
  : [];

/** One run's wall-clock ms (this machine's CPU clock is quantized too coarsely for one case). */
function cpuMs(fn, input) {
  const t0 = process.hrtime.bigint();
  const out = fn(input);
  return [Number(process.hrtime.bigint() - t0) / 1e6, out];
}
function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
const ms = (x) => (x < 1 ? x.toFixed(3) : x.toFixed(1));
const lineCount = (t) => {
  let n = 0;
  for (let i = t.indexOf('\n'); i >= 0; i = t.indexOf('\n', i + 1)) n++;
  return n + (t.length > 0 && t[t.length - 1] !== '\n' ? 1 : 0);
};

// Identity first: every answer must be the same string as the baseline's.
const all = [...practice, ...stress];
let mismatches = 0;
for (const c of all) {
  if (mine(c.input) !== base(c.input)) {
    mismatches++;
    console.log(`MISMATCH ${c.id}`);
  }
}
console.log(`identity: ${all.length - mismatches}/${all.length} cases identical to baseline-ref`);

const mineTimes = new Map(all.map((c) => [c.id, []]));
const baseTimes = new Map(all.map((c) => [c.id, []]));
for (const c of all) {
  mine(c.input);
  base(c.input);
}
for (let r = 0; r < rounds; r++) {
  for (const c of all) {
    const [mt, mout] = cpuMs(mine, c.input);
    mineTimes.get(c.id).push(mt);
    const [bt, bout] = cpuMs(base, c.input);
    baseTimes.get(c.id).push(bt);
    if (mout !== bout) throw new Error(`${c.id}: answer changed between runs`);
  }
}

console.log('');
console.log('per run, wall-clock ms (single-threaded and CPU-bound; this OS\'s CPU clock is quantized to 15.6 ms)');
console.log('case                    lines       mine ms   baseline ms   speedup');
let mineTotal = 0;
let baseTotal = 0;
for (const c of all) {
  const mt = median(mineTimes.get(c.id));
  const bt = median(baseTimes.get(c.id));
  mineTotal += mt;
  baseTotal += bt;
  console.log(`${c.id.padEnd(22)} ${String(lineCount(c.input.old)).padStart(7)} ${ms(mt).padStart(12)} ${ms(bt).padStart(13)} ${(bt / mt).toFixed(2).padStart(8)}x`);
}
console.log(`${'total'.padEnd(22)} ${''.padStart(7)} ${ms(mineTotal).padStart(12)} ${ms(baseTotal).padStart(13)} ${(baseTotal / mineTotal).toFixed(2).padStart(8)}x`);

// The pathological class: a disjoint 40k-line pair, where the baseline's quadratic search is slow.
for (const c of pathological) {
  mine(c.input);
  const times = [];
  for (let r = 0; r < rounds; r++) times.push(cpuMs(mine, c.input)[0]);
  const t0 = Date.now();
  base(c.input);
  const baseOne = Date.now() - t0;
  console.log(`${c.id.padEnd(22)} ${String(lineCount(c.input.old)).padStart(7)} ${ms(median(times)).padStart(12)} ${String(baseOne + "ms").padStart(13)} ${(baseOne / Math.max(0.1, median(times))).toFixed(1).padStart(8)}x  (one baseline run)`);
}
